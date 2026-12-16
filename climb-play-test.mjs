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
     myGame=function(opts){
       window.opts=opts;
       let previous=0;
       const custom=orig(opts);
       window.impacts=[];
       return (t,dt)=>{
         custom?.(t,dt);
         const a=opts.playerRex?.actor;
         if(!a)return;
         if(previous-a.speed>3&&opts.flora.breaks.moving)
           impacts.push({before:previous,after:a.speed,x:a.x,z:a.z,down:opts.flora.damage.snapshot()});
         previous=a.speed;
       };
     };
   }
   return set(fn,...args);
 }});
 const wait=async n=>p.evaluate(n=>new Promise(resolve=>{function tick(){if(--n<=0)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick)}),n);
 const press=selector=>mobile?p.tap(selector):p.click(selector);

 await p.goto(pathToFileURL(resolve(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html')).href);
 await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
 const cdp=mobile?await p.context().newCDPSession(p):null;
 async function drive(active){
   if(mobile){
     const b=await p.locator('#stick').boundingBox(),r=await p.locator('#run').boundingBox();
     await cdp.send('Input.dispatchTouchEvent',{type:active?'touchStart':'touchEnd',touchPoints:active?[
       {x:b.x+b.width*.5,y:b.y+b.height*.09,id:1},{x:r.x+r.width*.5,y:r.y+r.height*.5,id:2}
     ]:[]});
   }else if(active){await p.keyboard.down('Shift');await p.keyboard.down('w');}
   else{await p.keyboard.up('w');await p.keyboard.up('Shift');}
 }
 async function start(label){
   await press('#mapFace');
   const button=p.getByRole('button',{name:label});
   if(mobile){await button.tap();await press('#beRex');}
   else{await button.click();await p.keyboard.press('v');}
   await wait(6);
   assert(await p.evaluate(()=>opts.playerRex?.active));
   await p.evaluate(()=>impacts.length=0);
 }
 const snap=label=>p.screenshot({path:'hills-'+tag+'-'+label+'.jpg',quality:91});
 for(const [name,kind,x,z,d] of [[/Cherry grove/,'blossom',332,-360,14],[/Pine valley/,'pine',255,124,39]]){
   await start(name);
   await drive(true);
   await p.waitForFunction(([x,z,d])=>Math.hypot(opts.playerRex.actor.x-x,opts.playerRex.actor.z-z)>d,[x,z,d]);
   await snap(kind+'-approach');
   await p.waitForFunction(kind=>impacts.some(e=>e.down.some(row=>row[0]===kind)),kind,{timeout:15000});
   const hit=await p.evaluate(kind=>impacts.find(e=>e.down.some(row=>row[0]===kind)),kind);
   console.log(tag,kind,hit.before,hit.after,hit.x,hit.z);
   assert(hit.before>=11&&hit.after>4&&hit.after<hit.before*.76);
   await drive(false);
   await p.waitForTimeout(420);await snap(kind+'-falling');
   await p.waitForFunction(()=>opts.playerRex.actor.speed<.05&&!opts.flora.breaks.moving);
   assert(await p.evaluate(()=>opts.flora.group.getObjectByName('Snapped wood').count>=1));
   await snap(kind+'-down');
 }
 // Stream the first tree back in, then approach it again. The same
 // fallen trunk must stay down and cannot claim momentum twice.
 await start(/Cherry grove/);
 const restored=await p.evaluate(()=>{
   const mesh=opts.flora.group.getObjectByName('blossom'),m=mesh.instanceMatrix.array;
   for(let i=0;i<mesh.count*16;i+=16)
     if(Math.hypot(m[i+12]-350.26,m[i+14]+345.83)<1.5)return Math.hypot(m[i+4],m[i+6]);
   return 0;
 });
 assert(restored>.65,'Mature tree did not stay down');
 await drive(true);
 await p.waitForFunction(()=>Math.hypot(opts.playerRex.actor.x-332,opts.playerRex.actor.z+360)>22);
 await drive(false);
 assert(await p.evaluate(()=>!impacts.some(e=>Math.hypot(e.x-332,e.z+360)<21)));
 assert.deepEqual(errors,[]);
 console.log(tag,'large tree impact, recovery and return passed');
}finally{await browser.close();}
