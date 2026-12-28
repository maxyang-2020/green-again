// GPU frame cost per feature at fixed resolution. Rounds are interleaved and the minimum kept, so other apps on the machine disturb it less.
// Usage: node tools/perf.mjs green|trash
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'], defaultViewport: { width: 1600, height: 900 } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 58000).unref();
const p = await b.newPage(); await p.goto('http://127.0.0.1:5188/?debug'); await p.waitForFunction('window.__tm');
await p.evaluate(`__tm.stage.parts.scene.userData.fixedRes=true;document.querySelector('[data-act=new]').click()`);
const kind = process.argv[2];
if (kind === 'green') { await p.evaluate(`for(let i=0;i<5;i++)__tm.clearZone(i)`); await new Promise((r) => setTimeout(r, 5000)); await p.evaluate(`document.querySelector('.end [data-act=resume]').click(); __tm.teleport(-3,-76,0.4)`); } else await p.evaluate(`__tm.teleport(-3,12,0)`);
await new Promise((r) => setTimeout(r, 4000));
const P = '__tm.stage.parts', vis = (o) => [`${o}.visible=false`, `${o}.visible=true`];
const V = { base: ['', ''], noShadow: [`${P}.sky.sun.castShadow=false`, `${P}.sky.sun.castShadow=true`], noBloom: [`${P}.bloom.enabled=false`, `${P}.bloom.enabled=true`], noFlora: vis(`${P}.flora.group`), noTrash: vis(`${P}.trash.group`), noSurface: vis(`${P}.trash.group.children[0]`), noTerrain: vis(`${P}.scene.children[1]`), noWater: vis(`${P}.scene.children[2]`), noMachine: vis(`${P}.machine.root`), noFx: vis(`${P}.fx.group`) };
const best = {};
for (let round = 0; round < 3; round++) for (const [n, [on, off]] of Object.entries(V)) {
  await p.evaluate(on); await new Promise((r) => setTimeout(r, 60));
  const t = await p.evaluate(`new Promise(r=>{const gl=${P}.renderer.getContext(),px=new Uint8Array(4),a=[];let l=0;const f=()=>{gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const t=performance.now();if(l)a.push(t-l);l=t;a.length<24?requestAnimationFrame(f):r(a.reduce((x,y)=>x+y)/24)};requestAnimationFrame(f)})`);
  best[n] = Math.min(best[n] ?? 1e9, t); await p.evaluate(off);
}
console.log(kind, Object.entries(best).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' | '));
await b.close();
