# 專案交接

## 目標與使用情境
- **目標**：零伺服器、純離線的一機傳投（Pass & Vote）匿名投票 Web App（`secret-ballot`／匿名投票）。
- **核心情境**：家庭討論、聚會表決、小組會議現場，透過單支手機輪流匿名投票、投完立即鎖入防窺交接頁、全員投完一次開票並產出乾淨結果圖卡。

## 使用者已確認的偏好、專案例外及原因
- 使用者授權由 AI 拍板核心架構並直接完成開發、Git 提交與 GitHub Pages 發布。
- 選定 **模式 A（一機傳投，100% 純靜態離線）**、英文名 `secret-ballot`、暖紙感＋靛墨藍 `#2E4A6B` 視覺、全線條感 SVG、無廉價 emoji。
- 首版標記為 `v001 · Beta`（已內建完整 18 語系，待日後作者實機打磨並通過 Persona QA 後再移除 `Beta` 轉正）。
- **R053 分享歸類**：成果／互動型，結果頁提供「分享結果圖卡（Canvas PNG）」與「複製純文字」。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js` / `locales.js`：主介面、實體選票風格樣式、狀態機（`setup` → `vote` ⇄ `handoff` → `results`）、Canvas PNG 結果圖卡與 18 語系翻譯。
- `site.js` / `sw.js` / `download.js` / `versions.js` / `version.js`：Service Worker 雙快取隔離（瀏覽器自動查版／主畫面安裝版手動更新）、`Ctrl+S`/`⌘S` 離線單檔下載、歷史版本與 GoatCounter 線上匿名瀏覽統計。
- `localStorage` 僅保存 `secret-ballot.language`、`secret-ballot.prefs`（洗牌與震動偏好）與 `secret-ballot.state`（含 `schemaVersion: 1`，只存各選項累計票數與總票數，絕不存投票順序或時間戳）。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `offline.html`，無外部 CDN，僅白名單放行意見箱與 TaiOne 公開清單連結。
- 100% 原創程式與自製 SVG／PNG 圖示，採 MIT License。

## 本次更新的通用偏好與範本同步狀態
- 由最新版 `webapp-kit` 範本建立，含 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md`。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 本機 Git 已提交於 `main`（`fe686df`），全數自動化測試通過。
- GitHub 建倉受跨專案共用 `createRepository` 次級速率限制冷卻中（`gh-throttle` 顯示冷卻至 `2026-12-25 18:34:42 +08:00`），冷卻解除後執行下方指令即可一次完成建倉、推送、啟用 Pages 與投遞公開目錄佇列：
  ```powershell
  Set-Location C:\projects\webApp\secret-ballot
  gh repo create peterkuo/secret-ballot --public --source=. --remote=origin --push --description "Pass-and-vote anonymous voting web app on one device. Zero server, blind tally until reveal, offline-ready." --homepage "https://peterkuo.github.io/secret-ballot/"
  gh api -X POST repos/peterkuo/secret-ballot/pages -f "source[branch]=main" -f "source[path]=/"
  Set-Location C:\projects\webApp\webapp-kit
  node tools/publish-app.mjs secret-ballot --sync --queue
  ```

## 本機預覽、測試、建置及發布指令
```powershell
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/prepare-preview.mjs
node tools/preview.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/secret-ballot`（公開，`main` 根目錄部署 GitHub Pages）
- 正式網址：`https://peterkuo.github.io/secret-ballot/`

## 如何查核線上版本與本機待發布內容
- 核對 `version.js`、`git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main`。

## 統計、搜尋驗證及索引狀態
- GoatCounter 端點：`https://taione.goatcounter.com/count`，路徑 `/secret-ballot/`（僅正式站線上連線計數）。

## 已測項目與結果、實機待測項目
- 自動化測試全數通過（2026-12-25）：
  - `node --test tools/verify.mjs`：19/19 PASS（18 語系、離線單檔、SW 雙快取隔離、歷史歸檔安全、無孤兒互動控件、公開目錄 18 語名稱）。
  - `node tools/stability-lint.mjs secret-ballot`：0 error(s), 0 warn(s)。
  - `node tools/stability-smoke.mjs secret-ballot`：5/5 gates PASS（乾淨載入、損毀 `localStorage` 自癒、3 尺寸無水平溢位、`file://` 離線互動、快速連點）。
- 實機待測：iPhone Safari / Android Chrome 加入主畫面、單手傳遞手感、螢幕鍵盤輸入選項捲動、Web Share API 分享 PNG 圖卡。

## 已知限制與下一步
- 本機一機傳投僅防範一般現場從眾與誤看，無法防範發起人蓄意偷看或僅 1～2 人投票時的自然可推知性。
- 下一步：待使用者實機試玩回饋後微調手感，並於轉正前執行 5 角色黑盒假人驗貨（Persona QA）。

## 補推與公開上架紀錄（2026-12-26）
- **GitHub 儲存庫**：[peterkuo/secret-ballot](https://github.com/peterkuo/secret-ballot)（public，`main`）
- **正式網址 / Pages**：[https://peterkuo.github.io/secret-ballot/](https://peterkuo.github.io/secret-ballot/)（`main` / `/` 已啟用）
- **交付版本**：`v001`（程式提交 `b5cc776ca2bd0c6865e46bad9680f330a99af1f4`，純交接紀錄不升版）
- **公開目錄佇列**：已投遞進 `webapp-kit` `directory-queue`，待全批補推完成後合批同步至 `webApps`。

## 審查修繕紀錄（2026-12-26，`v002`）
- 依 `docs/REVIEW.md`（原評分 78）完成 Top 3 高槓桿升級與關鍵 Bug 修繕，並重建 `offline.html`：
  1. **建局與重投容錯 & 80/20 減法**：將主頁易誤導為遠端投票的 `#copySetupLink` 移入「？」對話框；將 `#expected` 預計人數改為預設收合的一行摘要列（`<details id="expectedDetails">`）以優化手機首屏；`#viewVote` 於零票時提供 `#editBeforeVote`（← 修改題目）退回編輯保留內容；`#viewResults` 補上 `#editAndRevote`（修改選項再投一次）支援平票第二輪決勝。
  2. **狀態機 Bug 與無障礙修復**：切換 `Yes / No / Abstain` 前自動備份自訂選項、切回時無痛還原，並於 `yn` 模式鎖定選項編輯與隱藏新增／刪除鍵；`startVote()` 清理空白選項後自動校正 `maxSelect`；`applyHashPrefill()` 改為不覆蓋既有草稿且支援 `#mode=yn` 自動補選項；`renderVote()` 改為就地更新 DOM 保留鍵盤焦點。
  3. **交接防偷看、Top Layer Toast 與 Canvas 圖卡升級**：`#viewHandoff` 達標開票仍保留二次確認防最後一人誤按偷看；`#toast` 改為 `popover="manual"`（R098）避免被 `<dialog>` 遮蔽；`buildResultCardBlob()` 改為動態斷行＋省略號（禁止水平壓扁文字）、動態量測票數寬度防碰撞、支援 RTL 排版，並於頁尾加上淡雅品牌識別。
  4. **18 語系同步**：補齊全部 18 語系 `editTopic` 與 `editAndRevote` 鍵值。
- **驗收結果（`v002`）**：
  - `node tools/offline.mjs`：重建完成。
  - `node --test tools/verify.mjs`：19/19 PASS。
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs secret-ballot`：0 error(s), 0 warn(s)。
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs secret-ballot`：5/5 gates PASS。
