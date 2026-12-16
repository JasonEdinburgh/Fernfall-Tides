import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const mobile=process.argv.includes('touch'),tag=mobile?'touch':'desk';
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
 const errors=[];
 p.on('console',m=>{if(['warning','error'].includes(m.type())){console.log(m.type(),m.text().slice(-1100));errors.push(m.text())}});
 p.on('pageerror',m=>{console.log('error',m);errors.push(String(m))});
 p.on('request',req=>{if(req.url().startsWith('http'))errors.push('external request')});
 await p.addInitScript(()=>{const set=window.setTimeout;window.setTimeout=function(fn,...args){
   if(args[0]===70&&typeof myGame==='function'&&!window.chosen){
     const orig=myGame;window.chosen=true;
     myGame=function(opts){window.opts=opts;return orig(opts);};
   }
   return set(fn,...args);
 }});
 const wait=async n=>p.evaluate(n=>new Promise(resolve=>{function tick(){if(--n<=0)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick)}),n);
 const press=selector=>mobile?p.tap(selector):p.click(selector);
 await p.goto(pathToFileURL(resolve(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html')).href);
 await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
 assert.equal(await p.title(),'Fernfall Tides · Alice’s Wilds');
 await press('#mapFace');await press('[data-site="run"]');await wait(5);
 const measure=()=>p.evaluate(()=>{
   const {actor:a}=opts.playerRex,c=opts.camera.position;
   const dx=a.x-c.x,dz=a.z-c.z;
   return {distance:Math.hypot(dx,dz),yaw:Math.atan2(dz*Math.cos(a.a)-dx*Math.sin(a.a),dx*Math.cos(a.a)+dz*Math.sin(a.a))};
 });
 const after=async seconds=>{
   const begin=await p.evaluate(()=>opts.playerRex.state.time);
   await p.waitForFunction(t=>opts.playerRex.state.time>t,begin+seconds);
 };
 const initial=await measure();
 assert(Math.abs(initial.yaw)<.02);
 const cdp=mobile?await p.context().newCDPSession(p):null;
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 const at=(x,y,id=1)=>({x,y,id});
 if(mobile){
   await touch('touchStart',at(115,370),at(240,370,2));
   await touch('touchMove',at(94,370),at(261,370,2));await touch('touchEnd');
 }else{
   await p.mouse.move(570,340);await p.mouse.wheel(0,-280);
 }
 await after(.8);
 const zoomed=await measure();
 assert(zoomed.distance<initial.distance*.83);
 assert(Math.abs(zoomed.yaw)<.02);
 if(mobile){
   await touch('touchStart',at(106,380));
   await touch('touchMove',at(256,380));
 }else{
   await p.mouse.move(570,340);await p.mouse.down();await p.mouse.move(720,340,{steps:5});
 }
 await after(.6);
 assert(Math.abs((await measure()).yaw)>.85);
 await p.keyboard.down('w');await after(1.05);
 assert(Math.abs((await measure()).yaw)>.85,'Holding the pointer must keep orbit');
 if(mobile)await touch('touchEnd');else await p.mouse.up();
 await after(2.05);
 const returned=await measure();
 assert(Math.abs(returned.yaw)<.04 && Math.abs(returned.distance-zoomed.distance)<.65);
 await p.keyboard.up('w');await after(.7);
 if(!mobile){
   await p.mouse.dblclick(555,320);await after(1);
   assert(Math.abs((await measure()).distance-initial.distance)<.35);
 }
 await press('#view');await after(1.4);
 assert.equal(await p.evaluate(()=>opts.playerRex.viewMode),1);
 await p.keyboard.down('w');await after(1.1);await p.keyboard.up('w');
 assert(Math.abs((await measure()).yaw)>1,'Side view does not automatically centre');
 await p.screenshot({path:'follow-'+tag+'-side.jpg',quality:92});
 await press('#view');await wait(4);assert.equal(await p.evaluate(()=>opts.camera.near),.032);
 await press('#view');await wait(4);await press('#view');await after(1.6);
 assert(Math.abs((await measure()).yaw)<.04);
 assert.deepEqual(errors,[]);
 console.log(tag,'Orbit, zoom, auto-follow on release, view cycle passed.',initial,zoomed,returned);
}finally{await browser.close();}
