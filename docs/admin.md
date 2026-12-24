# 審稿後台（Review Console）實作說明

- **網址**：https://demo-project.web.app （Firebase Hosting 預設站，`admin` target）
- **技術**：React 18 + TypeScript（strict）+ Vite，`admin/` workspace
- **登入**：Firebase Auth（Google）。只有 Firestore `admins/{email}` 白名單內、而且 email 已驗證的帳號能讀資料
- **讀取**：Firestore 即時監聽（`onSnapshot`），只讀，由安全規則限制為管理員
- **寫入**：一律呼叫文章 API，帶 `Authorization: Bearer <Firebase ID token>`，由 API 負責版本、操作紀錄和 slug 索引的一致性

## 設計重點（可以給其他後台沿用）

| 決定 | 理由 |
|---|---|
| **產線式的狀態軌道**當作唯一的視覺重點 | 文章狀態本來就是有順序的流程（草稿 → 待審 → 已排程 → 已發布），每一站的件數就是排隊長度，是操作需要的資訊，不是裝飾用的 KPI |
| 狀態色有固定意義：待審琥珀、已排程藍、已發布綠、草稿和已封存灰 | 軌道、狀態標籤、清單上的提示都用同一組顏色，一眼就能辨識 |
| 底部固定一列大按鈕（52px），按鈕文字就是動作本身 | 符合工業介面的偏好；按鈕寫「立即發布」，完成後的提示就寫「已發布」，用詞一致 |
| 有未儲存的修改時，隱藏狀態按鈕，只顯示「儲存修改／放棄修改」 | 避免「改了沒存就發布」的錯誤 |
| 發布、封存、排程、退回都會先跳出自訂的確認視窗（`<dialog>`） | 不可逆或會公開的操作要先確認；有警告詞時，視窗內會再提醒一次 |
| 頂列的連線燈號：即時同步中、離線、沒有權限、同步中斷 | 「即時狀態」要看得見，離線時才不會誤以為畫面上是最新資料 |
| **不分網站的單一清單**：所有網站的文章放在同一個佇列，每一列標出網站網域 | 審稿人不用切換網站；網站數量少、文章量小，一個 Firestore 監聽就夠 |
| **勾選多篇一次處理**：清單上方有全選與批次動作列（發布、退回、封存等，依目前狀態而定） | 批次前會列出所有勾選的標題並提醒注意用詞；逐篇呼叫 API，失敗的篇數與原因會顯示在提示訊息。排程需要逐篇設定時間，所以不提供批次排程 |
| 預覽用的 Markdown 處理跟前台是同一支程式（`web/src/lib/markdown.ts`） | 預覽看到的就是上線後的樣子；警告詞只標示在文字內容上，不會破壞 HTML |

## 狀態流程（API `POST /articles/{id}/transition`，管理員可用全部動作；`local-script` key 只能排程與取消排程）

| 動作 | 從 | 到 | 備註 |
|---|---|---|---|
| `submit` 送審 | 草稿 | 待審 | |
| `publish` 立即發布 | 待審、已排程 | 已發布 | 第一次發布時寫入 `publishedAt` |
| `schedule` 排程 | 待審、已排程 | 已排程 | `publishAt` 至少要在 1 分鐘之後；後台以台灣時間輸入 |
| `unschedule` 取消排程 | 已排程 | 待審 | |
| `reject` 退回 | 待審、已排程 | 草稿 | 可以填寫原因，會記錄在操作紀錄 |
| `archive` 封存 | 草稿、待審、已排程、已發布 | 已封存 | 從網站下架 |
| `restore` 還原 | 已封存 | 草稿 | |

所有動作都可以帶 `expectedVersion`，如果文章在你開啟之後被別人改過，會回傳 409，避免覆蓋。

## 檔案結構

```
admin/src/
  lib/firebase.ts     Firebase 初始化（設定 VITE_EMULATORS=1 時改連本機模擬器）
  lib/api.ts          API 呼叫、把錯誤轉成看得懂的中文訊息（describeFailure）
  lib/status.ts       狀態名稱、每個狀態可以做的動作、時間格式（台灣時間）
  lib/draft.ts        表單的資料模型、只送出有變動的欄位、送出前的檢查
  lib/preview.ts      Markdown 轉成畫面並標示警告詞
  lib/sites.ts        讀取 sites/*/site.json（依 siteId 找網站設定、顯示網域）
  hooks/              useAuth、useArticles（即時清單）、useHistory（版本與操作紀錄）
  components/         TopBar、StatusRail、QueueList、ArticlePane、EditorForm、Preview、HistoryPanel、Dialog、SignIn
```

## 管理員白名單

```bash
node scripts/set-admins.mjs add demo-fa5fbf8a03@example.com
node scripts/set-admins.mjs remove demo-fa5fbf8a03@example.com
node scripts/set-admins.mjs list
```
使用 gcloud 的 Application Default Credentials；授予權限屬於敏感操作，請由站長本人執行。

## 本機完整測試（不需要真的 Google 帳號）

```bash
npm run build -w functions
firebase emulators:start --only auth,firestore,functions --project demo-farm-sites   # 需要 Java 21
# 另開一個終端機：
FARM_API_URL=http://127.0.0.1:5001/demo-farm-sites/asia-east1/api FARM_API_KEY=dev-key \
  node scripts/import-articles.mjs content/daily-health
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_PROJECT=demo-farm-sites \
  node scripts/set-admins.mjs add reviewer@example.com
npm run dev:emulators -w admin     # http://localhost:5173，登入時選「Add new account」並填 reviewer@example.com
```
`functions/.secret.local` 放的是模擬器專用的假 key（`dev-key`），已加入 `.gitignore`。

## 部署

```bash
npm run build -w admin
firebase deploy --only hosting:admin
```
（M4 之後會改成 push 到 main 時由 GitHub Actions 自動部署。）

## 已知限制與待辦
- 「已發布」的文章要等前台網站重新建置才會出現；自動觸發重建在 M4 處理
- 排程時間到了之後，網站重新建置時會自動顯示該文章，但文章狀態仍然是 `scheduled`；M4 會加一個定時工作，把到期的文章改成 `published`
- 封面圖目前是手動貼上網址；之後可以接 Unsplash API 搜圖
- 只有站長一種角色；分站權限等有第二位編輯時再加
