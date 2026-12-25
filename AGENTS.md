# secret-ballot 專案規範

- 遵循同層 `../webapp-kit/AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 與 `docs/TASTE.md`。
- 本 App 為純靜態、零伺服器、一機傳投（Pass & Vote）的匿名投票工具，**嚴格禁止**記錄投票順序、單票時間戳或任何可反推身分的資料，本機儲存僅保留選項累計票數與總選票數。
- **適用裝置**：一般全裝置工具（行動裝置優先）。
- **R053 分享歸類**：成果／互動型，分享結果圖卡與純文字按鈕置於開票結果畫面，投票進行中隱藏。
- **專案例外**：
  - `offline.html` 白名單放行 `https://peterkuo.github.io/webApps/`（R042 說明頁底部作者公開清單連結）與 `https://peterkuo.github.io/webApps/feedback/`（意見與許願箱）。
  - 頁首版號目前採 `v001 · Beta`（依 `publishing.md` 試作標記；日後經作者實機打磨並通過 5 角色黑盒假人驗貨後再轉正移除 `Beta`）。

## 常用指令

```powershell
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/prepare-preview.mjs
node tools/preview.mjs
```
