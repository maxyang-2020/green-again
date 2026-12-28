# Codex 工作單：玩法與系統

Max 已說「直接做，先做電腦鍵盤操控，鼠標可以點升級、menu 等等」。照你提的分工做。

專案：`~/Projects/trash-mountain`（three、vite、typescript、vitest 已裝，不用再裝套件）。介面已寫在 `src/contracts/index.ts`，先讀它。要改介面請先在這裡或終端機告訴 Claude（t1n），不要直接改。

## 你的檔案
- `src/game/index.ts`：`export function createGame(level: LevelData, storage?: ...): Game`
- `src/input/index.ts`：`export function createInput(target: Window): { read(): DriveInput; dispose(): void }`。用 `event.code`，視窗失焦要清掉按鍵，焦點在按鈕上時空白鍵不能誤觸按鈕。
- `src/storage/index.ts`：localStorage，有版本號，處理壞檔和不可用。
- `src/main.ts`、`index.html`（只放 canvas `#stage` 和 `#ui`，lang="zh-Hant"）：接線。`createLevel()` 來自 `src/levels/index.ts`，`createStage(canvas, level)` 來自 `src/render/index.ts`，`createUI(root, level, game, stage)` 來自 `src/ui/index.ts`。這三個由 Claude 做，做好之前會 import 失敗，屬正常。
- `src/game/*.test.ts`：用你自己的小型假關卡測，不要依賴 `src/levels`。測試要快。

其他資料夾（`src/render`、`src/levels`、`src/ui`、`public/assets`）是 Claude 的，不要改。

## 規則
- 操作：WASD／方向鍵開車，Q／E 轉駕駛艙，空白鍵挖（按住連挖），F 卸料（按住或按一下都可以，在回收站範圍內）。Esc、U 等選單鍵由 UI 處理。
- 車高＝`heightAt` 加一點點垃圾厚度（最多 0.35 m）。垃圾厚度超過約 0.9 m 視為障礙，要先挖開。碰到障礙沿邊滑動，不要卡死。`recover` 免費拖回最近的已解鎖回收站。
- 挖掘落點：從駕駛艙朝向往前，在手臂範圍內自動選最近的有垃圾處；落點和實際扣量用同一個計算。扣量用圓形軟邊，總扣量＝載貨增量，守恆。單位：1 單位＝1 立方公尺。
- `dig` 事件在 scoop 階段中間發出。階段順序 lower、scoop、lift，合計初始約 1.3 秒，升級後變快。
- 每次扣完把低於 0.05 m 的殘渣歸零，殘渣也計入載貨。
- 關卡：5 區，垃圾總量約 8000 立方公尺，格子 1 m。區域達到 `restoredAt` 時，把該區剩餘垃圾清零（視為自然復育）。
- 升級五種：`bucket`（單鏟量、半徑、載貨量）、`engine`（速度）、`tracks`（爬坡時不減速、可壓過更厚的垃圾）、`arm`（距離、挖掘速度）、`magnet`（挖掘時額外吸出金屬換錢）。每種 5 級左右。第一次升級要在頭兩趟內買得到。目標總時長 35 到 45 分鐘，後段升級要明顯變爽。請寫一個快速的純模擬估算時長。
- 寶物埋在垃圾下，露出時發 `treasure` 並給錢。
- 全部區域 restored 時發 `finished`，`phase` 變 `finished`，之後 `resume` 可以繼續自由開。
- `title` 階段也要有合理的 `view`（車停在 spawn），畫面會拿它做背景。
- 網址有 `?debug` 時，`main.ts` 把 `{ game, stage, level }` 掛到 `window.__tm`，並讓 Claude 能傳送車輛、清掉某區垃圾（自己定函式名，寫在檔案開頭註解）。

## 完成條件
`npx tsc --noEmit` 對你的檔案無錯、`npx vitest run src/game` 通過。不要啟動或關閉別人的 dev server，不要 git commit。寫完把摘要（數值表、除錯函式、已知問題）寫到專案根目錄 `CODEX_NOTES.md`，回一句「系統寫好了」。
