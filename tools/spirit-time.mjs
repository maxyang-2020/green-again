// Frame times on the summit: before, during and after the fight. Usage: node tools/spirit-time.mjs <file.html>
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1280, height: 760 } });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 50000).unref();
const p = await b.newPage(), wait = (ms) => new Promise((r) => setTimeout(r, ms)); await p.goto(`file://${process.argv[2]}?debug`); await p.waitForFunction('window.__tm');
const frames = () => p.evaluate(`new Promise(r=>{const a=[];let l=0;const f=(t)=>{if(l)a.push(t-l);l=t;a.length<200?requestAnimationFrame(f):(a.sort((x,y)=>x-y),r([100,190,199].map(i=>a[i].toFixed(1)).join(' / ')))};requestAnimationFrame(f)})`);
await p.evaluate(`document.querySelector('[data-act=new]').click();for(let i=0;i<4;i++)__tm.clearZone(i);__tm.teleport(-1,-101,0)`); await wait(6000); console.log('p50 / p95 / max before', await frames());
console.log('making it:', await p.evaluate(`new Promise(r=>{__tm.clearZone(4);let l=performance.now(),m=0,n=0;const f=()=>{const t=performance.now();m=Math.max(m,t-l);l=t;++n<20?requestAnimationFrame(f):r(Math.round(m)+' ms longest frame')};requestAnimationFrame(f)})`));
await p.waitForFunction(`__tm.game.view.spirit.mode==='throw'`); await wait(800); console.log('fight', await frames());
await p.evaluate(`__tm.game.view.spirit.layer=3;__tm.game.view.spirit.mode='calm'`); await wait(2500); console.log('calm', await frames());
await Promise.race([b.close(), wait(2000)]); process.exit(0);
