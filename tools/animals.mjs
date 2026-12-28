// Draws a dog model in six views. Usage: node tools/animals.mjs dog|deer|rabbit|otter|monkey
import puppeteer from 'puppeteer-core';
const who = process.argv[2], b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1200, height: 800 } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 25000).unref();
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log(m.text()));
await p.goto(`http://127.0.0.1:5188/animals.html?who=${who}`); await p.waitForFunction('window.info', { timeout: 15000 }); console.log(JSON.stringify(await p.evaluate('info'))); await p.screenshot({ path: `shots/animal-${who}.png` });
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 2000))]); process.exit(0);
