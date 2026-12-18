# SkyWind's Toolbox

天風的個人工具箱。主站提供工具目錄、即時搜尋、收藏、排列、開發計畫與網站設定。各工具從各自的 GitHub Pages 專案發佈。

## 本機預覽

使用 Node.js 22 以上版本。在專案根目錄執行：

```powershell
node scripts/serve.mjs
```

| 頁面 | 預覽網址 |
| --- | --- |
| 個人主站 | http://127.0.0.1:4173/ |
| 獨立工具模板 | http://127.0.0.1:4173/skywind-tool-template/ |
| 404 驗證 | http://127.0.0.1:4173/unavailable/example |

主站使用 JSON 索引。從 HTTP 預覽可使用瀏覽器的模組與資料載入功能。

## 檔案配置

| 檔案或目錄 | 用途 |
| --- | --- |
| `site/` | 主站頁面、品牌素材、樣式、JavaScript、資料索引 |
| `site/data/tools.json` | 工具索引，控制工具入口、開發狀態與上架資料 |
| `site/data/updates.json` | 主站版本紀錄 |
| `tool-template/` | 可複製到獨立 Repository 的工具模板 |
| `scripts/build.mjs` | 建立含 canonical、Open Graph、Sitemap、404 的主站部署檔 |
| `scripts/test-browser.cjs` | 瀏覽器驗收，測試資料只在測試程序中加入 |
| `.github/workflows/pages.yml` | 主站 GitHub Pages 部署 |

## 新增工具

1. 將 `tool-template/` 的內容複製到獨立專案的 Repository 根目錄。保留該目錄內的 `.github/`。
2. 調整 HTML、工具程式與 LocalStorage 鍵的工具專屬前綴。更新模板的版本資訊。在獨立 Repository 設定 GitHub Actions 為 Pages 發布來源，並設定 Repository 變數 `SWT_MAIN_SITE` 為主站 HTTPS 網址。
3. 先直接開啟已部署的工具網址，確認操作、靜態資源和返回主站都正常。
4. 在主站 JSON 新增或更新該工具。改成 `published` 後，工具會進入正式目錄並出現在最新上架紀錄。保留既有工具 ID，才能延續收藏和使用紀錄。

| 索引欄位 | 說明 |
| --- | --- |
| `id`、`name`、`summary` | 唯一穩定 ID、工具名稱、簡介。ID 使用小寫英數字與短橫線 |
| `category`、`keywords`、`icon` | 分類、關鍵字陣列、Lucide 圖示鍵 |
| `status` | `planned`、`design`、`development`、`testing`、`published` |
| `url`、`version`、`publishedAt`、`updatedAt` | 正式發布必填。公開工具使用 HTTPS，版本採 SemVer，日期為 `YYYY-MM-DD` |
| `publishedVersion`、`changelog` | 選填。前者保留初次上架版本，後者填寫含 `date`、`version`、`summary` 的陣列 |

## 部署主站

將主站來源推送到已授權的 `SkyWindROC/SkyWind-Toolbox` 儲存庫的 `master` 分支，並在 `Settings → Pages` 選用 `GitHub Actions`。Repository 變數 `SWT_RELEASE_DATE` 可記錄實際首次發布日期，格式為 `YYYY-MM-DD`。從 Actions 面板執行 `Deploy SkyWind's Toolbox`，驗證 HTTPS、首頁、深層不存在網址的 404、Sitemap 及分享圖。公開目錄由 `site/` 建置，設計規格或驗收截圖無須放入發布目錄。

## 本機瀏覽器驗收

安裝 Playwright 後執行：

```powershell
npm install --no-save playwright
npx playwright install chromium
node --test scripts/test-browser.cjs
```

可用 `SWT_BROWSER` 指定已安裝的 Chromium 瀏覽器執行檔，用 `SWT_TEST_OUTPUT` 指定預覽圖輸出目錄。

## 實作細節

- 星空速度 100% 對應每點約 12–48 CSS px/s 的水平漂移，預設 25% 約 3–12 CSS px/s。光暈 100% 對應星雲圖層完整不透明度，預設 50%。
- 第一顆流星約在 6.5 秒後出現，後續間隔約 6.5–13 秒。分頁進入背景時停止繪製。跟隨系統減少動態時保留靜態星點。
- 自訂排列提供置頂優先及獨立收藏順序。新索引項目接在同組已有自訂順序的後方。
- 中文優先使用裝置上的 Noto Sans TC，依序以微軟正黑體、蘋方與系統字型替補。Toolbox 介面字樣優先使用裝置上的 Space Grotesk，獨立輸出的組合 Logo 使用向量筆畫。所有網站資源可由自己的 Pages 網域提供。
- 品牌素材位於 `site/assets/`。御風 S、簽名和組合標誌皆有 SVG 與 PNG，分頁圖示另有 16、32、48 px 的 ICO。分享圖為 1200 × 630 px。
- Pokémon GO 搜尋助手已上架，另外五項候選工具列於開發計畫。首次開啟主站時，首頁顯示最新上架工具。
