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
 const snap=async label=>{
  await wait(3);
  const stats=await p.evaluate(()=>{
   const {camera,scene}=opts, plants={},pos=camera.position;
   let tris=0;
   for(const m of scene.getObjectByName('World vegetation').children){
     const n=m.count;
     tris+=n*(m.geometry.index?.count||m.geometry.attributes.position.count)/3;
     if(!m.name.endsWith(' crown'))plants[m.name]=n;
   }
   return {xyz:pos.toArray().map(x=>+x.toFixed(2)),plants,tris,device:document.getElementById('device').textContent};
  });
  console.log(label,JSON.stringify(stats));
  await p.screenshot({path:'wilds-'+tag+'-'+label+'.jpg',quality:92});
  return stats;
 };
 await p.goto(pathToFileURL(resolve(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html')).href);
 await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
 assert.equal(await p.title(),'Fernfall Tides · Alice’s Wilds');
 await snap('lagoon');
 await press('#mapFace');await p.screenshot({path:'wilds-'+tag+'-atlas.jpg',quality:90});
 await press('[data-site="run"]');
 const meadow=await snap('run');
 assert(await p.evaluate(()=>opts.playerRex?.active && Math.hypot(opts.playerRex.actor.x+896,opts.playerRex.actor.z-383)<1));
 assert(meadow.plants['Hillside scrub']>0);
 assert(meadow.plants['Meadow blades']>0 && meadow.plants.thicket>0 && meadow.plants.wildflower>0);
 if(!mobile){
   await p.keyboard.down('Shift');await p.keyboard.down('w');
   await p.waitForFunction(()=>Math.hypot(opts.playerRex.actor.x+896,opts.playerRex.actor.z-383)>24);
   await p.keyboard.up('w');await p.keyboard.up('Shift');await snap('sprint');
 }
 await press('#explore');await snap('walk');
 await press('#mapFace');await press('[data-site="reef"]');await snap('reef');
 assert(await p.evaluate(()=>opts.weather.underwater));
 if(mobile)assert(await p.evaluate(()=>document.querySelector('#message').getBoundingClientRect().bottom<=document.querySelector('#tips').getBoundingClientRect().top));
 assert(await p.evaluate(()=>['Feather kelp','Plate coral','Eelgrass','Bannerfish'].every(n=>opts.scene.getObjectByName(n)?.count>0)));
 if(!mobile)for(const [id,label] of [[5,'pines'],[8,'meadow'],[2,'mangrove'],[4,'cherry']]){
  await press('#mapFace');await p.locator('#atlas nav button').nth(id).click();await snap(label);
 }
 assert.deepEqual(errors,[]);
 console.log('Wilds playthrough passed',tag);
} finally {await browser.close();}
