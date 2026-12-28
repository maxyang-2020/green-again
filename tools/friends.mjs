// Batch 2 checks. Usage: node tools/friends.mjs look | time <file.html>
// look: close-ups of otter, monkey (sitting, throwing) and bees. time: frame times during a flood and with thousands of flowers.
import puppeteer from 'puppeteer-core';
const [mode, file] = process.argv.slice(2), look = mode === 'look';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: look ? { width: 1000, height: 640 } : { width: 1600, height: 900 } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 55000).unref();
const p = await b.newPage(), log = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)); p.on('pageerror', (e) => log.push(e.message)); p.on('console', (m) => m.type() === 'error' && log.push(m.text()));
await p.goto(file ? `file://${file}?debug` : 'http://127.0.0.1:5188/?debug'); await p.waitForFunction('window.__tm');
const near = `document.querySelector('#stage').dispatchEvent(new WheelEvent('wheel',{deltaY:-450}))`;
const shot = (n) => p.screenshot({ path: `shots/f-${n}.png` });
const frames = () => p.evaluate(`new Promise(r=>{const a=[];let l=0;const f=(t)=>{if(l)a.push(t-l);l=t;a.length<200?requestAnimationFrame(f):r(a.sort((x,y)=>x-y).filter((_,i)=>i===100||i===190||i===199).map(x=>x.toFixed(1)).join(' / '))};requestAnimationFrame(f)})`);
await p.evaluate(`document.querySelector('[data-act=new]').click();__tm.clearZone(0);__tm.clearZone(1)`);
if (look) {
  await p.evaluate(`${near};__tm.teleport(1,-49,-0.3)`); await wait(9000); await p.evaluate(`document.querySelectorAll('.hud .banner,.banner').forEach(e=>e.style.visibility='hidden')`); await wait(6000); await shot('otter');
  await p.evaluate(`__tm.clearZone(2);__tm.clearZone(3);__tm.teleport(-3,-88,0)`); await wait(8000); await shot('ride');
  const state = await p.evaluate(`new Promise(r=>{const i=setInterval(()=>{const m=__tm.game.view.monkey;if(m.mode==='throw'&&m.t>.25){clearInterval(i);r(JSON.stringify(m))}},10);setTimeout(()=>{clearInterval(i);r('none')},14000)})`); await shot('throw'); console.log(state);
} else {
  await p.evaluate(`__tm.teleport(4,-49,0)`); await wait(7000);
  await p.evaluate(`(()=>{const g=__tm.game,L=__tm.level,v=g.view,d=v.dams[0];for(let k=0;k<v.trash.length;k++){const x=L.originX+k%L.cols+.5,z=L.originZ+Math.floor(k/L.cols)+.5;if(Math.abs(z-d.z)<1.6&&Math.abs(x-d.x)<4)v.trash[k]=Math.min(v.trash[k],.1)}__tm.teleport(d.x-5,d.z+6,-.6)})()`);
  await p.keyboard.down('Space'); await p.waitForFunction('__tm.game.view.flood', { timeout: 9000 }); await p.keyboard.up('Space'); console.log('p50 / p95 / max flood', await frames());
  await p.evaluate(`__tm.clearZone(2);__tm.clearZone(3)`); await wait(7000);
  await p.evaluate(`(()=>{const v=__tm.game.view,L=__tm.level;const have=new Set(v.flowers);for(let k=0;k<v.trash.length;k++){const z=L.originZ+Math.floor(k/L.cols);if(z>-60&&z<0&&!have.has(k)&&Math.abs(L.originX+k%L.cols)<34)v.flowers.push(k)}__tm.teleport(-3,-20,0)})()`); await wait(2500);
  await p.evaluate(`(()=>{const f=__tm.stage.parts.friends,u=f.update.bind(f);window.cost=[];f.update=(...a)=>{const t=performance.now();u(...a);cost.push(performance.now()-t)}})()`);
  await p.keyboard.down('KeyW'); console.log('driving through flowers', await p.evaluate('__tm.game.view.flowers.length'), await frames());
  console.log('friends.update p50 / max ms', await p.evaluate(`cost.sort((a,b)=>a-b).filter((_,i)=>i===cost.length>>1||i===cost.length-1).map(x=>x.toFixed(1)).join(' / ')`));
}
console.log(log.join('\n') || 'no errors');
await Promise.race([b.close(), wait(3000)]); process.exit(0);
