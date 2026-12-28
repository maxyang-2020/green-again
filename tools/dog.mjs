// Close-ups of the dog sitting and running, and of the truck. Usage: node tools/dog.mjs
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1000, height: 640 } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 45000).unref();
const p = await b.newPage(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto('http://127.0.0.1:5188/?debug'); await p.waitForFunction('window.__tm');
await p.evaluate(`document.querySelector('[data-act=new]').click();__tm.clearZone(0);__tm.teleport(-5,20,2.4);document.querySelector('#stage').dispatchEvent(new WheelEvent('wheel',{deltaY:-900}))`);
await wait(9500); await p.screenshot({ path: 'shots/dog-sit.png' });
await p.keyboard.down('KeyD'); await p.keyboard.down('KeyW'); await wait(1500); await p.screenshot({ path: 'shots/dog-run.png' });
await Promise.race([b.close(), wait(3000)]); process.exit(0);
