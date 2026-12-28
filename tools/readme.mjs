// Pictures for the READMEs. Usage: node tools/readme.mjs <file.html> <zh|en>
// Pictures: shots/rm-<lang>-title, -before, -dig, -after
import puppeteer from 'puppeteer-core';
const [file, lang] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1280, height: 760 } });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 50000).unref();
const p = await b.newPage(), log = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), run = (s) => p.evaluate(s), shot = (n) => p.screenshot({ path: `shots/rm-${lang}-${n}.png` });
p.on('pageerror', (e) => log.push(e.message));
await p.goto(`file://${file}?debug&lang=${lang}`); await p.waitForFunction('window.__tm'); await wait(2500); await shot('title');
await run(`document.querySelector('[data-act=new]').click()`); await wait(2500);
// Same place, before and after one area is cleaned.
await run(`(()=>{const c=__tm.level.corridors[0].a;window.spot=[__tm.game.view.vehicle.x,__tm.game.view.vehicle.z]})()`);
await wait(500); await shot('before');
await p.keyboard.down('KeyW'); await wait(900); await p.keyboard.up('KeyW'); await p.keyboard.down('Space'); await wait(2600); await shot('dig'); await p.keyboard.up('Space');
await run(`__tm.clearZone(0);__tm.teleport(spot[0],spot[1],0)`); await wait(9000); await run(`document.querySelectorAll('.banner,.toasts').forEach(e=>e.style.visibility='hidden')`); await shot('after');
console.log(lang, log.length, 'errors', log.slice(0, 3).join(' | ')); await Promise.race([b.close(), wait(2000)]); process.exit(0);
