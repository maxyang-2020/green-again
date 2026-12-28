# 狗狗模型比稿

Max 覺得現在的阿黃（`src/render/life.ts` 的 `Dog`）難看：身體是幾顆球和圓柱拼的、接縫明顯、碎面像皺紙、坐下時後腿像插上去的棍子。Max 要我們兩個各做一隻，看圖挑一隻。

你只新增一個檔：`src/render/dogs/codex.ts`。其他檔案不要改，也請先不要看 `src/render/dogs/claude.ts`，兩邊才會是各自的想法。

```ts
export function createDog(): { root: THREE.Group; pose(name: 'stand' | 'sit' | 'run', time: number): void };
```

- 角色：阿黃，黃色的台灣米克斯／柴犬感，紅色領巾，討喜、一眼看得出是狗。
- 面向 -Z，腳底在 y = 0，站立時頭頂（不含耳朵）高約 1.35，身長約 1.4。
- `pose` 直接把姿勢擺成那個時間點的樣子，三種都要自然。跑步是循環動作，坐著時尾巴會搖。
- 全部用程式產生，不用外部檔案，也不裝套件。只用 three.js。
- 陰影開啟。整隻不超過 15,000 個三角形，建立不超過 150 ms，每幀更新不重建幾何。
- 風格配合遊戲：低多邊形的樹、暖色陽光、乾淨的顏色。遊戲裡大多從斜上方看，也會拉近看。
- 渲染是 ACES tone mapping，色彩用 vertex color 或材質都可以。

做完跑 `npx tsc --noEmit`，自己用無頭 Chrome 截圖看過再交。截圖工具和暫存檔放 `/tmp`，不要動 Max 正在用的瀏覽器。完成後在終端機用繁體中文回一段話說明做法。
