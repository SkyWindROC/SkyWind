# 獨立工具模板

將本目錄內容複製到新工具 Repository 的根目錄。維持 `assets/`、`styles/` 的相對路徑及 `.github/workflows/pages.yml`。

1. 更新標題、工具內容、版本紀錄和自己的 LocalStorage 鍵。
2. 在 Repository 設定 `SWT_MAIN_SITE` 為個人主站的 HTTPS 網址。
3. 在 Pages 選擇 GitHub Actions，執行 `Deploy independent tool`。
4. 驗證工具專案網址可直接開啟且能回到工具箱。完成後把該網址加入主站工具索引。

可在 `styles/tool.css` 覆寫 `--tool-accent` 為分類色。共用的 `styles/base.css` 提供主題、玻璃材質、按鈕與鍵盤焦點。
