# 還山

開挖土機把垃圾山挖乾淨、讓山活過來的網頁小遊戲。Three.js + TypeScript，所有模型和音效都由程式產生，沒有外部素材。

- 直接玩：雙擊 `dist/還山.html`
- 操作：電腦用鍵盤；手機和平板拖曳畫面開車，右下角按鈕挖和卸料，雙指縮放
- 內容設計：`docs/DESIGN_RICHNESS.md`（夥伴、博物館、隨機事件、水壩、動物廊道、垃圾大魔王和山神結局，三批都已完成）
- 小知識的出處：`docs/FACTS.md`
- 語言：繁體中文和英文，依瀏覽器自動選，標題和選單可切換；`?lang=en` 可指定。文字都在 `src/i18n.ts`
- 開發：`npm run dev`（http://127.0.0.1:5188，加 `?debug` 有除錯函式 `window.__tm`）
- 打包：`npm run build`；測試：`npm test`

| 資料夾 | 內容 |
| --- | --- |
| `src/contracts` | 玩法和畫面之間的共用介面 |
| `src/game`、`src/input`（鍵盤和觸控）、`src/storage`、`src/audio` | 玩法、數值（`tuning.ts`）、操控、存檔、音效 |
| `src/levels`、`src/render`、`src/ui` | 關卡、3D 畫面、介面 |
| `tools` | 截圖和效能量測 |
| `docs` | 分工單、數值表、審查紀錄 |
