// The three wildlife ways, the nature notes and the facts in the museum. Usage: node tools/wild.mjs <file.html> <name> <w> <h> <zh|en> <0|1|2|cards>   0 to 2 is one wildlife way
// Pictures: shots/<name>-<zone>wait, -<zone>walk, -note, -album, -wild, -exhibit
import puppeteer from 'puppeteer-core';
const [file, name, w, h, lang, part] = process.argv.slice(2), phone = +w < 900;
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: +w, height: +h, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone } });
setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 40000).unref();
const p = await b.newPage(), log = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), run = (s) => p.evaluate(s), shot = (n) => p.screenshot({ path: `shots/${name}-${n}.png` });
p.on('pageerror', (e) => log.push(e.message)); p.on('console', (m) => m.type() === 'error' && log.push(m.text()));
await p.goto(`file://${file}?debug&lang=${lang}`); await p.waitForFunction('window.__tm'); await wait(1800);
if (phone) { const r = await run(`(()=>{const q=document.querySelector('[data-act=new]').getBoundingClientRect();return [q.x+q.width/2,q.y+q.height/2]})()`); await p.touchscreen.tap(...r); await wait(200); } else await run(`document.querySelector('[data-act=new]').click()`);
// Clears the way, stands beside it with some garbage in front, and digs: every dig makes the game check the ways.
const open = async (i) => {
  await run(`(()=>{const v=__tm.game.view,c=v.corridors[${i}],L=__tm.level,n=c.path[Math.floor(c.path.length*.4)],at=(x,z)=>Math.floor(z-L.originZ)*L.cols+Math.floor(x-L.originX);window.clean=()=>{for(const q of v.corridors[${i}].path)for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)v.trash[at(q.x+a,q.z+b)]=0};__tm.teleport(n.x,n.z+1,0);for(let d=2;d<8;d++)for(let a=-1;a<2;a++)v.trash[at(n.x+a,n.z+1-d)]=.8})()`);
  await wait(200); await p.keyboard.down('Space');
  for (let k = 0; k < 20 && !(await run(`(clean(),__tm.game.view.corridors[${i}].open)`)); k++) await wait(300);
  await p.keyboard.up('Space'); if (!(await run(`__tm.game.view.corridors[${i}].open`))) log.push(`way ${i} stays shut`);
};
if (part !== 'cards') {
  const i = +part; await run(`for(let k=0;k<=${i};k++)__tm.clearZone(k)`); await wait(300);
  await run(`(()=>{const a=__tm.level.corridors[${i}].a;__tm.teleport(a.x+4,a.z+6,0)})()`); await wait(5600); await shot(`${i + 1}wait`);
  await open(i); await wait(2600); await run(`document.querySelectorAll('.banner,.toasts').forEach(e=>e.style.visibility='hidden')`); await shot(`${i + 1}walk`);
} else {
  await run(`for(let i=0;i<4;i++)__tm.clearZone(i);__tm.game.view.treasuresFound.length`); await wait(400); await open(1); await wait(1200);
  await p.waitForFunction(`document.querySelector('.note').classList.contains('on')`, { timeout: 30000 }); if (phone) await run(`document.querySelector('#ui').classList.add('touch')`); await wait(700); await shot('note');
  await run(`document.querySelector('[data-act=album]').click()`); await wait(300); await run(`document.querySelector('[data-piece="8"]').click()`); await wait(500); await shot('album');
  await run(`document.querySelector('[data-wild=otter]').click()`); await wait(300); await shot('wild'); console.log('fits', await run(`(()=>{const d=document.querySelector('.album');return d.scrollHeight+' in '+d.clientHeight})()`));
  await run(`document.querySelector('[data-act=album]').click();(()=>{const q=__tm.level.museum.plinths.find(q=>q.id===8);__tm.teleport(q.x,36.4,0)})()`); await wait(2500); await shot('exhibit');
}
console.log(name, log.length, 'errors', log.slice(0, 5).join(' | ')); await Promise.race([b.close(), wait(2000)]); process.exit(0);
