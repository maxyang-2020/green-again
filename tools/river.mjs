// The stream right after the start and after a long session, close and far, half dirty and clean. Usage: node tools/river.mjs <file.html> <name>
import puppeteer from 'puppeteer-core';
const [file, name] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 900, height: 640 } });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 50000).unref();
const p = await b.newPage(), wait = (ms) => new Promise((r) => setTimeout(r, ms)); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.goto(`file://${file}?debug`); await p.waitForFunction('window.__tm');
const age = (s) => p.evaluate(`__tm.stage.parts.field.uniforms.uTime.value=${s}`), at = (x, z) => p.evaluate(`__tm.teleport(__tm.level.stream.xAt(${z})+${x},${z},0)`);
await p.evaluate(`document.querySelector('[data-act=new]').click();document.querySelector('#stage').dispatchEvent(new WheelEvent('wheel',{deltaY:-900}));__tm.clearZone(0)`); await wait(7000);
await at(-4, -6); await wait(1500); await age(2400); await wait(150); await p.screenshot({ path: `shots/${name}-0.png` }); await p.evaluate(`__tm.clearZone(1)`); await wait(5000);
await p.addStyleTag({ content: '#ui{visibility:hidden}' });
await at(-3.5, -10); await wait(1800); await age(20); await wait(150); await p.screenshot({ path: `shots/${name}-1.png` });
await age(2400); await wait(150); await p.screenshot({ path: `shots/${name}-2.png` });
await at(-4, 16); await wait(1800); await age(7200); await wait(150); await p.screenshot({ path: `shots/${name}-3.png` });
await p.evaluate(`document.querySelector('#stage').dispatchEvent(new WheelEvent('wheel',{deltaY:900}));__tm.clearZone(2)`); await at(-7, -40); await wait(12000); await age(2400); await wait(150); await p.screenshot({ path: `shots/${name}-4.png` });
await Promise.race([b.close(), wait(2000)]); process.exit(0);
