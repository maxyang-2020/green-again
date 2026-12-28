// Triangles per litter mesh and per rendered frame.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'], defaultViewport: { width: 1600, height: 900 } });
setTimeout(() => process.exit(1), 40000).unref();
const p = await b.newPage(); await p.goto('http://127.0.0.1:5188/?debug'); await p.waitForFunction('window.__tm');
await p.evaluate(`document.querySelector('[data-act=new]').click();__tm.teleport(-3,12,0)`); await new Promise((r) => setTimeout(r, 3000));
console.log(await p.evaluate(`(()=>{const q=__tm.stage.parts,o={};let sum=0;q.trash.group.children.forEach((m,i)=>{if(!m.isInstancedMesh)return;const t=m.geometry.attributes.position.count/3;sum+=t*m.count;(o[t]??=0);o[t]+=m.count});const r=q.renderer,f={};r.info.autoReset=false;for(const s of [false,true]){r.info.reset();r.shadowMap.needsUpdate=s;r.render(q.scene,q.scene.userData.camera);f[s?'withShadow':'view']=[r.info.render.triangles,r.info.render.calls]}return JSON.stringify({shapes:o,total:Math.round(sum),f})})()`));
await b.close();
