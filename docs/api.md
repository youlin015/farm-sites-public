# 文章 API

給產文端（本機 script、之後的產文 Agent）使用。所有網站共用同一支 API，用 `siteId` 或 `domain` 指定要發到哪個網站。

- **Base URL**：`https://service.example.com`（Cloud Functions 第 2 代，`asia-east1`）
- **驗證**：header `X-API-Key: <key>`。每個產文端各有一把 key，只以 SHA-256 雜湊存放在 Secret Manager 的 `API_KEYS`（格式 `{"<producerId>":"<sha256>"}`）
- **回應格式**：一律是 `{ "code": string, "data": any, "message": string }`

## POST /articles：新增文章

| Header | 說明 |
|---|---|
| `Idempotency-Key` | 選填但建議帶。同一個產文端用同一個 key 重送時，會回傳第一次建立的結果（200），不會重複建立。保留 24 小時。 |

```json
{
  "siteId": "daily-health",            // 或 "domain": "ririhealth.com"
  "slug": "sleep-hygiene-habits",      // 小寫英數與連字號，同一網站內不可重複
  "title": "…", "summary": "…",
  "category": "sleep",                 // 必須是網站設定的分類 slug
  "tags": ["睡眠"],
  "bodyMarkdown": "…",                 // 200–50000 字，不可含原始 HTML
  "coverImage": { "url": "https://…", "alt": "…", "credit": "Photo by … on Unsplash", "sourceUrl": "https://unsplash.com/…" },
  "references": [{ "title": "…", "url": "https://…", "publisher": "WHO" }],  // YMYL 網站至少 2 則，只接受 https
  "status": "review",                  // draft | review（預設）| scheduled（網站需開啟 autoPublish）
  "publishAt": null,                   // scheduled 時必填，ISO 8601
  "generation": { "source": "my-agent", "model": "claude-…", "prompt": "…", "generatedAt": "2026-12-05T08:00:00+08:00" }
}
```

| 狀態碼 | code | 情境 |
|---|---|---|
| 201 | `CREATED` | 建立成功；`data` 是完整的文章，含 `termWarnings`（命中警告詞清單） |
| 200 | `OK` | 用相同的 Idempotency-Key 重送 |
| 400 | `INVALID_ARGUMENT` | 欄位驗證失敗；`data` 是 `[{path, message}]` |
| 403 | `FORBIDDEN` | 網站未開放免審，卻送了 `scheduled` |
| 409 | `CONFLICT` | 同一網站的 slug 已經存在 |
| 422 | `BLOCKED_TERMS` | 命中「直接退回」等級的禁用詞；`data.blocked` 列出命中的詞 |

## PATCH /articles/{id}：更新內容

可以只送要改的欄位：`slug`、`title`、`summary`、`category`、`tags`、`bodyMarkdown`、`coverImage`、`references`。建議同時帶 `expectedVersion`，如果版本已被別人改過，會回傳 409。每次更新都會讓 `version` 加 1、在 `versions/{n}` 留一份完整快照，並寫入 `audit` 紀錄。

## GET /articles?siteId=&since=&limit=：列出文章摘要

不含內文，依 `updatedAt` 由新到舊排序。讓產文端用來**避免主題重複**、**建立內部連結**。`limit` 預設 100，最多 500。

## POST /articles/{id}/transition：排程與取消排程

```json
{ "action": "schedule", "publishAt": "2026-12-18T09:00:00+08:00" }
{ "action": "unschedule" }
```

- `schedule`：待審或已排程 → 已排程，`publishAt` 至少要在 1 分鐘之後；對已排程的文章再送一次就是改時間。時間到了之後，定時工作（每 15 分鐘）會把文章改成已發布並觸發網站重建
- `unschedule`：已排程 → 待審
- API key 只有 `local-script` 能用這兩個動作（`functions/src/articles.ts` 的 `KEY_ACTIONS`），其他 key 與其他動作（立即發布、退回、封存等）一律回 403，只有管理員能做；完整動作表見 `docs/admin.md`
- 排程等於授權文章到時自動公開，所以只排站長指定的文章，送出前先用 `--dry-run` 給站長確認時間表

## 禁用詞（每個網站在 `site.json → ymyl.bannedTerms` 各自設定）
- `block`：一定是誇大宣稱的詞（例如「保證有效」「神效」），API 直接回傳 422
- `warn`：需要看上下文的詞（例如「治療」「根治」，可能出現在「目前無法根治」這類合理的句子），照樣收下，但記錄在 `termWarnings`，後台以黃色標示提醒審稿

## 本機匯入工具

```bash
node scripts/import-articles.mjs content/daily-health            # 整個資料夾
node scripts/import-articles.mjs content/daily-health/01-x.md    # 單一檔案
node scripts/import-articles.mjs content/daily-health --dry-run  # 只解析、不送出
```
檔案格式：YAML front matter 放上面 JSON 的欄位，`---` 之後是 Markdown 內文。API key 從 `FARM_API_KEY` 環境變數讀取，沒有的話讀 `~/.farm-sites/api-key-local-script.txt`。

## 本機排程工具

時間一律是台灣時間；過去的時段，以及同一網站已有文章排程的時段會自動跳過。
```bash
node scripts/schedule-articles.mjs financekinghd --start 2026-12-18 --times 09:00,18:00 --count 10 --dry-run  # 依檔名編號取前 10 篇待審
node scripts/schedule-articles.mjs financekinghd --start 2026-12-18 --times 09:00,18:00 what-is-ipo yield-curve  # 指定文章與順序
node scripts/schedule-articles.mjs financekinghd --unschedule what-is-ipo                                       # 取消排程
node scripts/schedule-articles.mjs financekinghd --list                                                         # 列出已排程
```

## 新增或撤銷產文端的 key
1. 產生隨機 key，計算它的 SHA-256
2. 在 `API_KEYS` 新增一個版本，JSON 內加入 `"<producerId>": "<sha256>"`；要撤銷就移除那一行
3. 重新部署 function（`firebase deploy --only functions`），讓它讀到最新版本的 secret

## 測試
```bash
npm test -w functions                 # 單元測試（禁用詞、欄位驗證、網站規則）
npm run test:emulator -w functions    # Firestore 模擬器：存取規則與 API 業務邏輯（需要 Java 21）
```
