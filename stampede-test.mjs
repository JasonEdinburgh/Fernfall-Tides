import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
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

 const shots=label=>p.screenshot({path:'stampede-'+tag+'-'+label+'.jpg',quality:94});
 const load=async file=>{
   await p.goto(pathToFileURL(resolve(file)).href);
   await p.locator('#loading').waitFor({state:'hidden',timeout:60000});
 };
 const travel=async site=>{await press('#mapFace');await press('[data-site="'+site+'"]');await wait(5);};
 const saved=mkdtempSync(resolve(tmpdir(),'wilds-'));
 const download=async(id,file)=>{
   const pending=p.waitForEvent('download');await press(id);
   const name=resolve(saved,file);
   await (await pending).saveAs(name);return name;
 };
 const snapshot=()=>p.evaluate(()=>opts.flora.damage.snapshot());
 const state=()=>p.evaluate(()=>{
   const {debris,fauna,flora,playerRex:{actor:a}}=opts;
   const herd=fauna.herd.slice(-4);
   const data=flora.trail.uniforms.grassPress.value.image.data;
   return {distance:Math.hypot(a.x+896,a.z-383),speed:a.speed,
     alarm:herd.filter(h=>h.panic>.5).length,hoof:herd.reduce((sum,h)=>sum+h.hoof,0),
     grazers:herd.filter(h=>h.skin.visible).length,running:herd.filter(h=>h.speed>2.6).length,
     pressed:data.reduce((sum,x,i)=>sum+Number(i%4===3&&x>110),0),
     broken:flora.damage.snapshot().length,moving:flora.breaks.moving,
     stumps:flora.group.getObjectByName('Snapped wood')?.count||0,...debris.stats};
 });
 const checkPose=async()=>p.evaluate(()=>{
   // The meadow's first sapling, shrub and matching far proxy must all
   // remain down after travel, a slider change, or reopening the file.
   const {flora}=opts;
   const group=flora.group;
   function pose(name,d,side){
     const x=-896+Math.sin(.68)*d+Math.cos(.68)*side,z=383-Math.cos(.68)*d+Math.sin(.68)*side;
     const m=group.getObjectByName(name),a=m.instanceMatrix.array;
     for(let k=0;k<m.count*16;k+=16)if(Math.hypot(a[k+12]-x,a[k+14]-z)<.5){
       return [a[k+4],a[k+5],a[k+6]];
     }
     throw Error('missing '+name);
   }
   return {trunk:pose('canopy',12,1.4),crown:pose('canopy crown',12,1.4),bush:pose('thicket',5.2,-1.1)};
 });
 const at=d=>p.waitForFunction(d=>Math.hypot(opts.playerRex.actor.x+896,opts.playerRex.actor.z-383)>d,d,{timeout:45000});
 await load(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html');
 await press('#sound');
 assert.equal(await p.getAttribute('#sound','aria-pressed'),'true');
 await travel('run');
 const calm=await state();
 assert.equal(calm.alarm,0);assert.equal(calm.grazers,4);assert.equal(calm.broken,0);
 await shots('calm');
 const cdp=mobile?await p.context().newCDPSession(p):null;
 if(mobile){
   const b=await p.locator('#stick').boundingBox(),r=await p.locator('#run').boundingBox();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
     {x:b.x+b.width*.5,y:b.y+b.height*.09,id:1},{x:r.x+r.width*.5,y:r.y+r.height*.5,id:2}
   ]});
 }else{
   await p.keyboard.down('Shift');await p.keyboard.down('w');
 }
 await at(10.3);const impact=await state();console.log(tag,'first hit',impact);await shots('hit');
 assert(impact.alarm>=3&&impact.running>=3&&impact.hoof>0);
 assert(impact.stumps>=1&&impact.moving>=1&&impact.fragments>0&&impact.dust>0);
 await at(22);await shots('split');
 await at(39);
 const run=await state();console.log(tag,'sprint',run);
 assert(run.speed>17&&run.stumps>=3&&run.broken>run.stumps&&run.pressed>125);
 if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 else{await p.keyboard.up('w');await p.keyboard.up('Shift');}
 await p.waitForFunction(()=>opts.playerRex.actor.speed<.05&&!opts.flora.breaks.moving);
 await p.evaluate(()=>{opts.playerRex.holdOrbit(true);opts.playerRex.look(394,55);opts.playerRex.zoom(.58);});
 const time=await p.evaluate(()=>opts.playerRex.state.time);
 await p.waitForFunction(t=>opts.playerRex.state.time>t,time+1.6);
 await shots('trail');
 const down=await checkPose(),rows=await snapshot();
 console.log(tag,'settled',down,rows.length);
 assert(Math.hypot(down.trunk[0],down.trunk[2])>.25&&Math.hypot(...down.crown)<.001&&down.bush[1]<.3);
 const compare=async()=>{
   const q=await checkPose();
   for(const name in q)for(let i=0;i<3;i++)assert(Math.abs(q[name][i]-down[name][i])<.001,name+' regrew');
   assert.deepEqual(await snapshot(),rows);
 };
 await travel('reef');await travel('run');await compare();
 await press('#menu');
 for(const n of [0,100]){
   await p.locator('#treeDensity').evaluate((input,n)=>{
     input.value=n;input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'));
   },n);
   if(!n)assert.equal((await state()).stumps,0);
 }
 await compare();
 const savedGame=await download('#save','saved.html');
 await load(savedGame);await press('#menu');await press('#rexSettings summary');await press('#stampede');await wait(5);await compare();
 if(mobile)await press('#call');else await p.keyboard.press('r');
 await p.waitForFunction(()=>opts.fauna.herd.slice(-4).every(h=>h.panic>.6&&h.speed>2.5));
 const roar=await state();assert.equal(roar.distance,0);assert.equal(roar.alarm,4);
 await shots('roar');
 assert.deepEqual(await snapshot(),rows);
 await press('#menu');await press('#newWorld');
 const fresh=await download('#downloadWorld','clean.html');
 assert.match(readFileSync(fresh,'utf8'),/brokenPlants: \[\]/);
 await press('#worldClose');const savedAgain=await download('#save','again.html');
 await load(savedAgain);await travel('run');await compare();
 assert.deepEqual(errors,[]);
 console.log(tag,'charge, herd, grass, density, travel, muted roar, clean seed and two save cycles passed.');
}finally{await browser.close();}
