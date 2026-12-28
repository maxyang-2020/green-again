// Checks the dog, museum and happenings on an emulated phone. Usage: node tools/extras.mjs <name> <width> <height> <lang>
import puppeteer from 'puppeteer-core';
const [name, w, h, lang] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: +w, height: +h, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 56000).unref();
const p = await b.newPage(), log = [], out = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms));
p.on('console', (m) => ['error', 'warn'].includes(m.type()) && log.push(m.text().slice(0, 300))); p.on('pageerror', (e) => log.push('PAGEERROR ' + e.message));
const base = process.env.URL ?? 'http://127.0.0.1:5188/?debug';
await p.goto(`${base}&lang=${lang}`, { waitUntil: 'load' }); await p.waitForFunction('window.__tm');
const tap = async (sel) => { const [x, y] = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel); await p.touchscreen.tap(x, y); await wait(700); };
// Off screen, too small to press, text spilling out, or two HUD parts on top of each other.
const check = async (step) => {
  await p.screenshot({ path: `shots/${name}-${step}.png` });
  const bad = await p.evaluate(() => {
    const seen = [...document.querySelectorAll('.hud .card, .hud button, .touch-layer button, .tip.on, .happening.on, .exhibit.on, .drawer.on, .drawer.on button')].filter((n) => { const s = getComputedStyle(n), r = n.getBoundingClientRect(); return s.visibility !== 'hidden' && s.opacity > 0.5 && r.width; });
    const list = seen.filter((n) => { const r = n.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || n.scrollWidth > n.clientWidth + 12 || (n.tagName === 'BUTTON' && Math.min(r.width, r.height) < 40); }).map((n) => `edge:${n.className || n.dataset.piece}`);
    const hud = seen.filter((n) => !n.closest('.drawer') && !(n.classList.contains('right')));
    if (!document.querySelector('.drawer.on')) hud.forEach((m, i) => hud.slice(i + 1).forEach((n) => { const a = m.getBoundingClientRect(), c = n.getBoundingClientRect(); if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 2 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 2) list.push(`overlap:${m.className}|${n.className}`); }));
    return list;
  });
  if (bad.length) out[step] = bad;
};
await wait(500); await tap('[data-act=new]'); await wait(600);
await p.evaluate(`__tm.game.view.treasuresFound.push(0,1,2,3,7,13); __tm.game.view.money=12900; __tm.teleport(-7,36.4,0)`); await wait(2600); await check('museum');
await tap('[data-act=album]'); await wait(900); await tap('[data-piece="7"]'); await check('album'); await tap('.album .close');
await p.evaluate(`__tm.teleport(-3,24,0); __tm.happen('rain')`); await wait(2200); await check('banner'); await wait(3800); await check('rain');
await p.evaluate(`(()=>{const v=__tm.game.view,q=v.pickups.find(q=>q.t>q.fall);q&&__tm.teleport(q.x,q.z)})()`); await wait(350); out.money = await p.evaluate('__tm.game.view.money'); await check('catch');
await p.evaluate(`__tm.clearZone(0)`); await wait(12500); await p.evaluate(`(()=>{const d=__tm.game.view.dog;__tm.teleport(d.x-3,d.z+1.5,0)})()`); await wait(1300); out.dog = await p.evaluate('__tm.game.view.dog.active'); await check('dog');
await p.evaluate(`__tm.game.dispatch({type:'recover'});__tm.teleport(-24,-19,0)`); await wait(9000); await check('trail');
console.log(name, JSON.stringify(out), [...new Set(log)].slice(0, 5).join('\n') || 'no console errors');
await Promise.race([b.close(), wait(3000)]); process.exit(0);
