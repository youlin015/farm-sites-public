# 部署與自動發布

## 整體流程

```
後台按「發布」 ─┐
排程時間到了 ───┼─► Firestore 文章變成 published
                │        │
                │        ▼ onArticleWritten（只有公開內容有變動時才觸發）
                │   GitHub repository_dispatch: publish
                │        │
push 到 main ───┤        ▼
每天 05:00 ─────┴──► GitHub Actions「deploy」
                        1. npm ci（push 時另外跑單元測試）
                        2. 用 Workload Identity Federation 登入 GCP（沒有任何金鑰檔）
                        3. 逐一建置 sites/* 的網站（從 Firestore 讀已發布的文章）
                        4. 建置後台
                        5. 只有 push 時：部署 functions、Firestore 規則和索引
                        6. 部署所有 Hosting 網站
```

發布到網站上線大約需要 3–5 分鐘。同一時間只會跑一個部署；部署期間又有新的觸發，會排在後面，不會中斷正在跑的部署。

## 雲端元件

| 元件 | 說明 |
|---|---|
| `api`（Cloud Functions） | 文章 API |
| `onArticleWritten` | 文章進入或離開「已發布」，或已發布的文章被修改時，呼叫 GitHub 觸發重建。失敗不會重試，由每天 05:00 的建置補上 |
| `promoteScheduled` | 每 15 分鐘把排程時間已到的文章改成「已發布」，並寫入操作紀錄（`by: system:scheduler`）。改完後由 `onArticleWritten` 觸發重建 |
| Secret `GITHUB_DISPATCH_TOKEN` | 用來呼叫 GitHub 的 fine-grained token。值不是 `github_pat_` 或 `ghp_` 開頭時，視為尚未設定，只記錄警告 |
| WIF pool `github` / provider `farm-sites` | 只信任 `youlin015/farm-sites` 的 `main` 分支 |
| Service account `github-deployer` | CI 部署專用的帳號，權限見下表 |

`github-deployer` 的權限：firebase.admin、cloudfunctions.admin、run.admin、artifactregistry.admin、cloudscheduler.admin、eventarc.admin、serviceUsageConsumer、datastore.viewer（建置時讀文章用）；兩個 secret 的 secretmanager.admin；預設 compute SA 和 App Engine 預設 SA（`demo-project@appspot`，Firebase CLI 部署 functions 時會檢查）的 serviceAccountUser。

## 設定或更換 GitHub token

1. 到 GitHub → Settings → Developer settings → Fine-grained tokens，建立一個新的 token：
   - Repository access：只選 `farm-sites`
   - Permissions：**Contents: Read and write**（呼叫 repository_dispatch 需要這個權限）
   - 到期日：最長一年，記得在行事曆提醒自己更換
2. 把 token 存成檔案，不要貼在終端機或對話裡：`~/.farm-sites/github-dispatch-token.txt`
3. 執行：
   ```bash
   gcloud secrets versions add GITHUB_DISPATCH_TOKEN --data-file="$HOME/.farm-sites/github-dispatch-token.txt" --project demo-project
   firebase deploy --only functions:onArticleWritten   # 讓函式讀到新的版本
   ```

## 手動操作

- 手動重新部署：GitHub → Actions → deploy → Run workflow
- 本機緊急部署（需要 gcloud ADC 和 firebase login）：
  ```bash
  for s in sites/*/; do SITE_ID=$(basename $s) npm run build -w web; done
  npm run build -w admin
  firebase deploy --only hosting
  ```
- 查看函式日誌：`gcloud functions logs read onArticleWritten --region asia-east1 --project demo-project`

## 新增網站時要做的事
在 `firebase.json` 的 `hosting` 加一個 target（`public: web/dist/<siteId>`），並在 `.firebaserc` 綁定對應的 Hosting site。CI 會自動建置 `sites/` 底下所有的網站。

完整的新網站上線流程（設定、產文、網域、HTTPS、GA4、AdSense、Search Console、驗證）整理在 `.claude/skills/farm-new-site/`，Claude Code 會在「建立新網站」相關的請求中自動使用。
