# Codex 工作單 2：音效與真關卡試玩

系統那一包很好，謝謝。關卡和 render 檔案都在 `src/levels`、`src/render`（還在變，請勿改）。

## A. 音效 `src/audio/index.ts`（這個資料夾歸你）
`export function createAudio(): { unlock(): void; setVolume(sfx: number, music: number): void; update(view, dt): void; onEvent(event): void }`
- 全部用 WebAudio 合成，不下載檔案。第一次按鍵或點擊時由 `main.ts` 呼叫 `unlock()`。分頁隱藏時靜音。
- 引擎低鳴隨車速和挖掘負載變化，履帶聲，液壓聲。`dig` 是塑膠、金屬碎響加低頻撞擊，音量隨 `amount`；`unload` 是一串落料聲加清脆錢聲；`upgrade`、`treasure`、`zoneUnlocked`、`zoneRestored`、`finished` 各有短旋律（同一個五聲音階）；`digFail` 小聲提示；`bump` 悶響。
- 環境：風聲打底，`totalProgress` 越高，鳥鳴和溪水聲越明顯，配樂和聲越開闊。配樂是很輕的生成式五聲音階，不能吵，不能刺耳，要有總壓縮器。
- 在 `src/main.ts` 接好線。`createUI` 會呼叫 `window` 事件 `tm:volume`，`detail: { sfx: 0..1, music: 0..1 }`，請在 main.ts 監聽。

## B. 真關卡機器人試玩 `src/game/playthrough.test.ts`
用 `createLevel()` 真關卡和真的 `game.update()`，寫一個只靠 `DriveInput` 和 `buy` 指令的簡單機器人，把整座山玩到 `finished`。目的：證明不會卡死、每區可達、錢夠、時長合理（35 到 45 分鐘左右）。只用固定步長快轉，整個測試要在 60 秒內跑完。若太久，先跑第一、二區當預設測試，全程放在另一個獨立指令。卡住或時長不合理，請調 `tuning.ts` 或移動規則，關卡問題（例如某處太陡、石頭擋路）寫給我，不要自己改關卡。

改完一樣更新 `CODEX_NOTES.md`，回一句「第二包好了」。
