import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
 const errors=[];
 const mobile=process.argv.includes('mobile');
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
 p.on('console',m=>{if(m.type()==='log') console.log(m.text()); if(['warning','error'].includes(m.type())){console.log(m.type(),m.text().slice(-800));errors.push(m.text())}});
 p.on('pageerror',m=>{console.log('error',m);errors.push(String(m))});
 p.on('request',req=>{if(req.url().startsWith('http'))errors.push('external request')});
 const load=async file=>{
  await p.goto(pathToFileURL(resolve(file)).href);await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(await p.title(),'Fernfall Tides · Alice’s Wilds');
 };
 p.setDefaultTimeout(12000);
 await p.addInitScript(()=>{const set=window.setTimeout;window.setTimeout=function(fn,...args){
   if(args[0]===70&&typeof myGame==='function'&&!window.chosen){
     const orig=myGame;window.chosen=true;
     myGame=function(opts){window.opts=opts;return orig(opts);};
   }
   return set(fn,...args);
 }});
 await load('Fernfall-Alices-Wilds.html');
 const measure=()=>p.evaluate(()=>[...opts.camera.position.toArray(),opts.camera.rotation.y,opts.terrain.height(0,39)].map(v=>Math.round(v*100)/100));
 const wait=async n=>p.evaluate(n=>new Promise(resolve=>{function tick(){if(--n<=0)resolve();else requestAnimationFrame(tick);}requestAnimationFrame(tick)}),n);
 const start=await measure();console.log({start});
 if(mobile){
   await p.screenshot({path:'portrait.png'});await p.tap('#fly');await wait(5);
   assert((await measure())[1]>start[1]);
   await p.setViewportSize({width:844,height:390});await wait(2);
   const cdp=await p.context().newCDPSession(p);
   const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await touch('touchStart',{x:55,y:310,id:0});
   await touch('touchMove',{x:51,y:260,id:0});await wait(4);await touch('touchEnd');
   await touch('touchStart',{x:602,y:227,id:1});await touch('touchMove',{x:661,y:227,id:1});await touch('touchEnd');
   const moved=await measure();console.log({moved});assert(moved[2]<start[2]);assert(moved[3]!==start[3]);
   await cdp.detach();await p.waitForTimeout(350);
   await p.tap('#sculpt');await p.tap('#build');await p.touchscreen.tap(427,300);
   assert(await p.locator('#undo').isEnabled());await p.tap('#undo');assert(await p.locator('#undo').isDisabled());await p.tap('#done');
   await p.tap('#menu');await p.tap('#home');assert.deepEqual((await measure()).slice(0,3),start.slice(0,3));
   await p.screenshot({path:'mobile.png'});
   await p.tap('#openAtlas');await p.locator('#atlas nav button').nth(5).tap();await wait(3);
   assert((await measure())[0]>200);
   await p.tap('#openAtlas');await p.locator('#atlas nav button').first().tap();await wait(2);
   assert.deepEqual((await measure()).slice(0,3),start.slice(0,3));
 }else{
   await p.keyboard.down('w');await wait(6);await p.keyboard.up('w');
   const walked=await measure();console.log({walked});assert(walked[2]<start[2]);
   await p.keyboard.press('f');await p.keyboard.down('Space');await wait(14);await p.keyboard.up('Space');
   const air=await measure();console.log({air});assert(air[1]>walked[1]);
   await p.mouse.move(640,370);await p.mouse.down();await p.mouse.move(577,438);await p.mouse.up();
   assert.notEqual((await measure())[3],0);
   await p.keyboard.press('f');
   await p.click('#menu');await p.click('#home');assert.deepEqual(start,await measure());
   await p.click('#sound');assert.equal(await p.getAttribute('#sound','aria-pressed'),'true');await p.click('#sound');
   await p.keyboard.press('e');await p.mouse.click(640,656);
   assert(await p.locator('#undo').isEnabled());await p.keyboard.press('Control+z');assert(await p.locator('#undo').isDisabled());
   await p.click('#build');await p.mouse.click(640,656);assert(await p.locator('#undo').isEnabled());
   await p.mouse.move(820,636);await p.screenshot({path:'build.png'});
   await p.click('#done');await p.click('#menu');await p.selectOption('#quality','eco');
   const download=p.waitForEvent('download');await p.click('#save');await (await download).saveAs('saved.html');
   const saved=readFileSync('saved.html','utf8');console.log(saved.match(/edits: .{0,95}/)?.[0]);
   assert(saved.includes('Third-party notices'));
   await load('saved.html');const entry=await p.evaluate(()=>island.edits);assert.equal(entry.length,1);
   const testY=()=>p.evaluate(([x,y,z])=>opts.terrain.height(x,z),entry[0]);
   const built=await testY();await p.keyboard.press('e');await p.click('#undo');const restored=await testY();
   console.log({built,restored});assert(built>restored+.35);
   await p.click('#done');
   const flyTo=async i=>{
     await p.keyboard.press('m');await p.locator('#atlas nav button').nth(i).click();await wait(3);
   };
   await flyTo(3);assert((await measure())[2]>200);
   await p.keyboard.press('e');await p.click('#build');await p.mouse.click(640,560);
   assert(await p.locator('#undo').isEnabled());
   const mark=await p.evaluate(()=>opts.terrain.history.at(-1));console.log({mark});
   const meshHeight=()=>p.evaluate(({x,z})=>{
     const {THREE,terrain}=opts;
     const r=new THREE.Raycaster(new THREE.Vector3(x,380,z),new THREE.Vector3(0,-1,0));
     return r.intersectObjects(terrain.group.children,false)[0]?.point.y;
   },mark);
   const before=await meshHeight();assert(before>mark.y+1.35);
   // Travel far enough to evict the edited tile, then retrieve the sculpture.
   await p.keyboard.press('m');await p.click('[aria-label="Zoom out"]');await wait(2);
   await p.locator('#atlas canvas').click({position:{x:50,y:60}});await wait(3);
   const trip=await measure();console.log({trip});
   assert(Math.hypot(trip[0]-mark.x,trip[2]-mark.z)>1800);
   const returnToEdit=async()=>{await p.click('#menu');await p.click('#last');await wait(3);};
   await returnToEdit();assert(Math.abs(await meshHeight()-before)<.001);
   await p.click('#menu');const remote=p.waitForEvent('download');await p.click('#save');
   await (await remote).saveAs('saved-far.html');await load('saved-far.html');await returnToEdit();
   const after=await meshHeight();assert(Math.abs(after-before)<.001);
   await p.keyboard.press('Control+z');await wait(2);const undone=await meshHeight();
   console.log({before,after,undone});assert(undone<before-1);
   await flyTo(1);await p.keyboard.down('Shift');await p.keyboard.down('Space');
   await p.waitForTimeout(1000);await p.keyboard.up('Space');await p.keyboard.down('w');
   await p.waitForFunction(()=>Math.hypot(opts.camera.position.x-38,opts.camera.position.z+179)>125,null,{timeout:35000});
   await p.keyboard.up('w');await p.keyboard.up('Shift');const flight=await measure();console.log({flight});
   assert(Math.hypot(flight[0]-38,flight[2]+179)>120);
 }
 assert.equal(errors.length,0);
 console.log('PASS');
}finally{await browser.close()}
