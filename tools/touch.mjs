// Plays one full loop with real touch events on an emulated phone. Usage: node tools/touch.mjs <name> <width> <height> <lang>
import puppeteer from 'puppeteer-core';
const [name, w, h, lang] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: +w, height: +h, deviceScaleFactor: 3, isMobile: true, hasTouch: true } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 55000).unref();
const p = await b.newPage(), log = [], out = {};
p.on('console', (m) => ['error', 'warn'].includes(m.type()) && log.push(m.text().slice(0, 300))); p.on('pageerror', (e) => log.push('PAGEERROR ' + e.message));
await p.evaluateOnNewDocument((l) => Object.defineProperty(navigator, 'language', { get: () => l }), lang);
// CAP=33 imitates a browser that limits the frame rate.
if (process.env.CAP) await p.evaluateOnNewDocument((ms) => { const raf = requestAnimationFrame.bind(window); let next = 0; window.requestAnimationFrame = (f) => raf(function go(t) { if (t < next) return raf(go); next = t + ms - 9; f(t); }); }, +process.env.CAP);
await p.goto(process.env.URL ?? 'http://127.0.0.1:5188/?debug', { waitUntil: 'load' });
await p.waitForFunction('window.__tm');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => p.screenshot({ path: `shots/${name}-${n}.png` });
const at = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
const tap = async (sel) => { const [x, y] = await at(sel); await p.touchscreen.tap(x, y); await wait(450); };
const view = (js) => p.evaluate(`(()=>{const v=__tm.game.view;return ${js}})()`);
await wait(800); await shot('title');
await tap('[data-act=new]'); await wait(2500); out.touch = await p.evaluate("document.querySelector('#ui').className");
const start = await view('[v.vehicle.x,v.vehicle.z]');
const x0 = w * 0.25, y0 = h * 0.65, f = await p.touchscreen.touchStart(x0, y0);
for (let i = 1; i <= 6; i++) await f.move(x0 + i * 4, y0 - i * 9);
await wait(1500); await shot('drive'); await f.end();
out.moved = (await view('[v.vehicle.x,v.vehicle.z]')).map((v, i) => +(v - start[i]).toFixed(1));
const d = await p.touchscreen.touchStart(...(await at('.t-dig'))); await wait(4500); await shot('dig'); await d.end();
out.cargo = +(await view('v.cargo')).toFixed(1);
await p.evaluate('__tm.teleport(-13,27,0)'); await wait(700); await shot('station'); await tap('.t-unload'); await wait(1500);
out.money = await view('v.money'); out.left = await view('v.cargo');
await p.evaluate('__tm.game.view.money=900'); await tap('[data-act=shop]'); await shot('shop'); await tap('[data-buy=engine]'); out.engine = await view('v.upgrades.engine');
await tap('.close'); if (process.env.CAP) await wait(9000); await tap('[data-act=menu]'); await shot('menu');
await tap(`.menu [data-lang=${lang.startsWith('zh') ? 'en' : 'zh'}]`); await shot('swapped'); out.lang = await p.evaluate('document.documentElement.lang'); await tap('[data-act=resume]');
out.ratio = await p.evaluate('+__tm.stage.parts.renderer.getPixelRatio().toFixed(2)');
// Anything outside the screen, and buttons too small to press.
out.bad = await p.evaluate(() => [...document.querySelectorAll('.hud button, .touch-layer button, .card, .tip.on')].filter((n) => { const s = getComputedStyle(n), r = n.getBoundingClientRect(); return s.visibility !== 'hidden' && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || (n.tagName === 'BUTTON' && Math.min(r.width, r.height) < 44)); }).map((n) => n.className));
console.log(name, JSON.stringify(out), [...new Set(log)].slice(0, 5).join('\n') || 'no console errors');
await Promise.race([b.close(), wait(3000)]); process.exit(0);
