// Usage: node tools/shot.mjs <name> "<js run in page>" [waitMs] ... (repeat triples). Uses its own headless Chrome.
import puppeteer from 'puppeteer-core';
const [width, height] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1600,900'], defaultViewport: { width, height } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 55000).unref();
const p = await b.newPage(); const log = [];
p.on('console', (m) => ['error', 'warn'].includes(m.type()) && log.push(m.text().slice(0, 900))); p.on('pageerror', (e) => log.push('PAGEERROR ' + e.message));
await p.goto(process.env.URL ?? 'http://127.0.0.1:5188/?debug', { waitUntil: 'load' });
await p.waitForFunction('window.__tm', { timeout: 15000 }).catch(() => {});
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i += 3) {
  const out = await p.evaluate(a[i + 1] || '0').catch((e) => 'ERR ' + e.message);
  await new Promise((r) => setTimeout(r, Number(a[i + 2] ?? 1500)));
  if (a[i] !== '-') await p.screenshot({ path: `shots/${a[i]}.png` });
  if (out !== undefined && out !== 0) console.log(a[i], typeof out === 'object' ? JSON.stringify(out) : out);
}
console.log([...new Set(log)].slice(0, 8).join('\n') || 'no console errors');
await b.close();
