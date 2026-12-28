// The last heap from the first rumble to the ending. Usage: node tools/spirit.mjs <file.html> <name> <w> <h> <lang> <part: fight|end>
import puppeteer from 'puppeteer-core';
const [file, name, w = '1280', h = '760', lang = 'zh', part = 'fight'] = process.argv.slice(2), phone = +w < 900;
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: +w, height: +h, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone } });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 75000).unref();
const p = await b.newPage(), wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0; p.on('pageerror', (e) => { bad++; console.log('ERR', e.message); }); p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log(m.text().slice(0, 900)); } });
await p.goto(`file://${file}?debug&lang=${lang}`); await p.waitForFunction('window.__tm'); await wait(2200);
const run = (s) => p.evaluate(s), shot = (n) => p.screenshot({ path: `shots/${name}-${n}.png` }), mode = (m, ms = 20000) => p.waitForFunction(`__tm.game.view.spirit.mode==='${m}'`, { timeout: ms });
// The interface listens for keys; the machine itself is moved by hand here.
await run(`window.ev=[];__tm.game.on(e=>ev.push(e.type));document.querySelector('[data-act=new]').click();for(let i=0;i<5;i++)__tm.clearZone(i);const s=__tm.level.spirit;__tm.teleport(s.x+1,s.z+26,0)`);
await wait(4500); await shot('1stir');
let finger; const hold = async (on) => { if (!phone) return p.keyboard[on ? 'down' : 'up']('Space'); if (!on) return finger?.end(); const at = await run(`(()=>{const r=document.querySelector('.t-dig').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); finger = await p.touchscreen.touchStart(at[0], at[1]); };
await run(`{const s=__tm.level.spirit;__tm.teleport(s.x+1,s.z+11,0)}`); await wait(3000); await shot('2wake');
await mode('throw'); await run(`{const s=__tm.level.spirit;__tm.teleport(s.x+1,s.z+11,0)}`); await wait(2300); await shot('3throw');
await run(`${part === 'end' ? '__tm.game.view.spirit.layer=2;' : ''}window.auto=setInterval(()=>{const v=__tm.game.view,s=v.spirit,L=__tm.level.spirit;if(s.mode==='tired'&&v.dig.phase==='idle'&&Math.hypot(v.vehicle.x-L.x,v.vehicle.z-L.z)>8)__tm.teleport(L.x+.6,L.z+L.r+3.4,0)},100)`);
await hold(true); await mode('tired'); await wait(part === 'fight' ? 2600 : 100); if (part === 'fight') await shot('4tired');
await p.waitForFunction('__tm.game.view.spirit.layer>=1', { timeout: 30000 }); if (part === 'fight') { await wait(700); await shot('5hurt'); await p.waitForFunction(`__tm.game.view.spirit.shots.some(q=>q.kind==='tyre'&&q.t>1.3)`, { timeout: 12000 }).catch(() => {}); await shot('6tyre'); }
else {
  await p.waitForFunction('__tm.game.view.spirit.mode==="free"', { timeout: 55000 }); await wait(2600); await shot('7free'); await mode('calm'); await hold(false); await run('clearInterval(auto)'); await wait(2500); await shot('8calm');
  await run(`{const B=__tm.level.spirit.bell;__tm.teleport(B.x,B.z+4.2,0)}`); await wait(1800); await shot('9bell'); await hold(true); await wait(1200); await hold(false);
  for (const [i, ms] of (phone ? [[1, 2200], [2, 2500]] : [[1, 2200], [2, 4000], [3, 4000], [4, 4000], [5, 5500]])) { await wait(ms); await shot(`e${i}`); }
  if (phone) { await run(`document.querySelector('[data-act=skip]').click()`); await wait(1500); await shot('e5'); }
}
console.log(name, bad, 'errors', await run(`JSON.stringify([ev.filter(e=>/spirit|bell|finish/.test(e)).join(' ').slice(-160),__tm.game.view.phase])`));
await Promise.race([b.close(), wait(2000)]); process.exit(0);
