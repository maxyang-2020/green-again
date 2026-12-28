// CPU cost of each per-frame part on the fully restored mountain.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: 1600, height: 900 } });
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 45000).unref();
const p = await b.newPage(); await p.goto('http://127.0.0.1:5188/?debug'); await p.waitForFunction('window.__tm');
await p.evaluate(`document.querySelector('[data-act=new]').click();for(let i=0;i<5;i++)__tm.clearZone(i)`); await new Promise((r) => setTimeout(r, 5000));
await p.evaluate(`document.querySelector('.end [data-act=resume]').click(); __tm.teleport(-3,-76,0.4)`); await new Promise((r) => setTimeout(r, 4000));
console.log(await p.evaluate(`(()=>{const q=__tm.stage.parts,v=__tm.game.view,o={};const T=(n,f)=>{const a=[];for(let i=0;i<30;i++){const t=performance.now();f();a.push(performance.now()-t)}a.sort((x,y)=>x-y);o[n]=+a[15].toFixed(2)};
T('field',()=>q.field.update(v,0.016));T('machine',()=>q.machine.update(v,0,0.016));T('props',()=>q.props.update(v,0,0.016));T('wildlife',()=>q.wildlife.update(v,0.016));T('fx',()=>q.fx.update(0.016));T('sky',()=>q.sky.update(1,0.016,{position:{x:0,y:0,z:0}},1));T('game',()=>__tm.game.update(0.016,{drive:0,turn:0,swing:0,dig:false,unload:false}));
T('sceneOnly',()=>q.renderer.render(q.scene,q.scene.userData.camera));q.renderer.shadowMap.needsUpdate=true;T('composer',()=>q.composer.render(0.016));return JSON.stringify(o)})()`));
await b.close();
