// Makes a save with an older build and continues it in the new one, then measures frame times. Usage: node tools/oldsave.mjs <old.html> <new.html>
import puppeteer from 'puppeteer-core';
const [old, now] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1600, height: 900 } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 55000).unref();
const p = await b.newPage(), log = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)); p.on('pageerror', (e) => log.push(e.message)); p.on('console', (m) => m.type() === 'error' && log.push(m.text()));
const open = async (f) => { await p.goto(`file://${f}?debug`); await p.waitForFunction('window.__tm'); };
const state = `(()=>{const v=__tm.game.view;return {money:Math.round(v.money),found:v.treasuresFound.length,zone0:v.zones[0].restored,total:+v.totalProgress.toFixed(3),dog:v.dog?.active,bucket:v.upgrades.bucket}})()`;
await open(old); await p.evaluate(`document.querySelector('[data-act=new]').click();__tm.clearZone(0);__tm.game.dispatch({type:'buy',id:'bucket'});__tm.game.dispatch({type:'pause'})`);
console.log('old', JSON.stringify(await p.evaluate(state))); const save = await p.evaluate(`JSON.stringify(localStorage)`);
await open(now); await p.evaluate((s) => { for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, save); await open(now);
await p.evaluate(`document.querySelector('[data-act=continue]').click()`); await wait(4000); console.log('new', JSON.stringify(await p.evaluate(state)));
const frames = () => p.evaluate(`new Promise(r=>{const a=[];let l=0;const f=(t)=>{if(l)a.push(t-l);l=t;a.length<240?requestAnimationFrame(f):r(a.sort((x,y)=>x-y).filter((_,i)=>i===120||i===228).map(x=>x.toFixed(1)).join(' / '))};requestAnimationFrame(f)})`);
await p.evaluate(`__tm.teleport(-3,12,0)`); await wait(1500); console.log('p50 / p95 plain', await frames());
await p.evaluate(`__tm.happen('rain')`); await wait(4000); console.log('rain', await frames());
await p.evaluate(`__tm.teleport(-7,36.4,0)`); await wait(1500); console.log('museum', await frames());
console.log(await p.evaluate(`(()=>{const t=performance.now();document.querySelector('[data-act=album]').click();return 'album first open '+Math.round(performance.now()-t)+' ms'})()`), log.join('\n') || 'no errors');
await Promise.race([b.close(), wait(3000)]); process.exit(0);
