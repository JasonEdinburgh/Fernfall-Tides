import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const mobile=process.argv.includes('touch'),tag=mobile?'touch':'desk';
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1536,height:864},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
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
 await wait(3);
 const stats=()=>p.evaluate(()=>{
   const {scene,weather}=opts,volume=weather.voxelLight;
   let cells=0,stems=0,interior=0,trees=0,matching=true;
   scene.traverse(m=>{
     const v=m.geometry?.userData?.voxels;
     if(!v)return;
     cells+=m.geometry.instanceCount;stems+=v.trunks;interior+=v.interior;trees+=v.trees;
     matching&&=m.material.uniforms.projectionScale.value===weather.projection.scale;
   });
   const count=name=>scene.getObjectByName(name)?.count??0;
   return {cells,stems,interior,trees,matching,light:{...volume.stats},...weather.projection,
     range:volume.uniforms.ffLightRange.value,blades:count('Meadow blades'),fine:count('Fine meadow blades'),
     wings:count('Meadow butterflies'),lights:count('Meadow fireflies'),branches:count('pine')+count('canopy')+count('palm')};
 });
 const day=await stats();
 console.log(tag,'lagoon',day);
 assert(day.wings>0&&day.lights===0);
 assert(day.cells>10000&&day.stems>0&&day.interior>0&&day.matching);
 assert(day.light.enabled&&day.light.terrainCells>0&&day.light.canopyCells>0&&day.range>0);
 await press('#menu');
 assert(await p.locator('#blades').isVisible());
 assert.equal(await p.inputValue('#blades'),mobile?'32':'55');
 assert(await p.evaluate(()=>document.querySelector('#blades').getBoundingClientRect().bottom<innerHeight));
 await p.screenshot({path:'alice-'+tag+'-settings.jpg',quality:94});
 // Preview at a fixed time with voxel light on, off, and on again. Read
 // pixels synchronously before the browser discards its drawing buffer.
 const comparison=await p.evaluate(()=>{
   const gl=document.getElementById('world').getContext('webgl2');
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   function toggle(){
     document.getElementById('voxelLight').click();
     const rgba=new Uint8Array(w*h*4);
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
     return rgba;
   }
   const a=toggle(),b=toggle(),c=toggle(),d=toggle();
   let delta=0,noise=0,changed=0;
   for(let i=0;i<a.length;i+=4){
     const diff=Math.abs(c[i+1]-d[i+1]);
     delta+=diff;noise+=Math.abs(d[i+1]-b[i+1]);changed+=Number(diff>2);
   }
   return {delta,noise,changed};
 });
 console.log(tag,'voxel light comparison',comparison);
 assert(comparison.delta>comparison.noise+500&&comparison.changed>100);
 const slide=async (id,value)=>p.evaluate(([id,value])=>{
   const input=document.getElementById(id);
   input.value=value;input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'));
 },[id,value]);
 await slide('treeDensity',0);
 const bare=await stats();
 assert.equal(bare.cells,0);assert.equal(bare.light.canopyCells,0);
 await slide('treeDensity',100);
 assert((await stats()).light.canopyCells>0);
 const fov=await p.evaluate(()=>opts.camera.fov);
 async function project(angle){
   await p.evaluate(angle=>{
     opts.camera.fov=angle;opts.camera.updateProjectionMatrix();
     document.getElementById('blades').dispatchEvent(new Event('change'));
   },angle);
   return stats();
 }
 const wide=await project(135),zoomed=await project(32);
 console.log(tag,'wide and zoomed',wide.scale,zoomed.scale,wide.branches,zoomed.branches);
 assert(zoomed.focal>wide.focal&&zoomed.scale>wide.scale&&zoomed.branches>wide.branches);
 assert(wide.matching&&zoomed.matching&&zoomed.blades===wide.blades);
 await project(fov);
 await press('#resume');await press('#mapFace');await press('[data-site="run"]');
 await wait(5);
 const meadow=await stats();
 assert(meadow.wings>20);
 await press('#menu');await slide('blades',0);
 const off=await stats();
 assert(!off.blades&&!off.fine);assert.equal(await p.innerText('#bladesValue'),'Off');
 await slide('blades',100);assert.equal(await p.innerText('#bladesValue'),'100 m');
 const full=await stats();
 console.log(tag,'meadow',meadow.blades,full.blades,full.fine);
 assert(full.blades>meadow.blades*1.25&&full.fine===meadow.fine);
 await press('#showMap');
 if(await p.isChecked('#showFps'))await press('#showFps');
 await press('#resume');await wait(5);
 await p.waitForTimeout(3800);
 await p.screenshot({path:'alice-'+tag+'-meadow.jpg',quality:96});
 await press('#skyClock');await press('[data-hour="0"]');await press('#skyClock');
 await wait(5);
 const night=await stats();
 assert(!night.wings&&night.lights>10);
 await p.screenshot({path:'alice-'+tag+'-fireflies.jpg',quality:94});
 await press('#skyClock');await press('[data-hour="12"]');await press('#skyClock');
 await wait(5);
 assert((await stats()).wings>20);
 await press('#openAtlas');await press('[data-site="reef"]');await wait(4);
 const reef=await stats();
 assert(!reef.wings&&!reef.lights);
 assert.deepEqual(errors,[]);
 console.log('Alice’s Wilds checks passed',tag);
}finally{await browser.close();}
