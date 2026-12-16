// Test the in-game route and manual graphics settings. Add "touch" for mobile.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const url=pathToFileURL(resolve('Fernfall-Alices-Wilds.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  for(const mobile of (process.argv.includes("touch")?[true]:[false])){
    const errors=[];
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1920,height:1080},
      hasTouch:mobile,isMobile:mobile});
    p.setDefaultTimeout(20000);
    p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())});
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push('external request')});
    await p.addInitScript(()=>{
      const set=window.setTimeout;
      window.setTimeout=function(fn,...args){
        if(args[0]===70&&typeof myGame==='function'&&!window.chosen){
          const orig=myGame;window.chosen=true;
          myGame=function(opts){window.opts=opts;return orig(opts);};
        }
        return set(fn,...args);
      };
    });
    await p.goto(url);await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
    const press=id=>mobile?p.tap(id):p.click(id);
    const shot=async label=>p.screenshot({path:(mobile?'touch-':'pc-')+(process.argv.includes('storm')?'rain-':'')+label+'.jpg',type:'jpeg',quality:92});
    const pose=()=>p.evaluate(()=>[...opts.camera.position.toArray(),...opts.camera.rotation.toArray(),opts.terrain.history.length]);
    const measure=()=>p.evaluate(()=>{
      const stats={cover:0,trees:0,detail:0,groves:0};
      opts.scene.traverse(m=>{
        if(m.name==='Forest canopy')stats.groves+=m.geometry.instanceCount;
        if(!m.isInstancedMesh)return;
        if(/ crown$/.test(m.name))stats.trees+=m.count;
        else if(/^(grass|fern|reed|wildflower|rock)$/.test(m.name))stats.cover+=m.count;
        else if(m.castShadow)stats.detail+=m.count;
      });return stats;
    });
    const slider=async(key,value)=>{
      await p.locator('#'+key).evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));},value);
      assert.equal(await p.inputValue('#quality'),'custom');
    };
    assert.equal(p.url(),url);assert.equal(await p.title(),'Fernfall Tides · Alice’s Wilds');
    const before=await pose();
    const storm=process.argv.includes('storm');
    if(storm){
      await press('#skyClock');await press('[data-weather="here"]');await press('#skyClock');
    }
    await press('#menu');
    const gpu=await p.innerText('#device');assert(gpu.length);
    console.log('Browser renderer',gpu,await p.innerText('#resolution'));
    const low=await measure();
    for(const mode of (mobile?['fine']:['fine','ultra'])){
      await p.selectOption('#quality',mode);
      const stats=await measure();console.log(mode,stats);
      assert(stats.cover>low.cover&&stats.trees>low.trees&&stats.groves>low.groves);
      if(mobile)await shot('settings');
      // Keep the 160 m route inside the rainy core for the whole measurement.
      if(storm)await p.evaluate(()=>opts.weather.storm.set(250,57,415,1));
      await press('#runFlight');
      await p.waitForFunction(()=>document.querySelector('#flightProgress').value>.4);
      if(storm)assert(await p.evaluate(()=>opts.weather.rain>.8));
      const sample=await p.innerText('#fps');assert(/[1-9]/.test(sample));
      console.log(mode,'live',sample.replace(/\s+/g,' '));
      if(process.argv.includes('capture'))await shot(mode+'-flight');
      await p.locator('#result').waitFor({state:'visible'});
      const result=await p.innerText('#result');
      console.log(mode,result);assert(parseFloat(result)>0);
      assert.deepEqual(await pose(),before);
      assert.equal(parseFloat(await p.innerText('#fps')),parseFloat(result));
      await shot(mode+'-result');
    }
    const original=await measure();
    await p.selectOption('#density','1');const standard=await measure();
    await p.selectOption('#density','2');const dense=await measure();
    assert(dense.cover>standard.cover);assert.equal(dense.trees,standard.trees);
    await p.selectOption('#density','1');assert.deepEqual(await measure(),standard);
    await slider('horizon',mobile?2816:4096);
    assert((await measure()).groves>original.groves);
    await slider('trees',mobile?656:896);
    assert((await measure()).trees>original.trees);
    await slider('near',mobile?200:272);
    assert((await measure()).detail>original.detail);
    await slider('low',mobile?112:160);
    assert((await measure()).cover>standard.cover);
    await press('#effects');assert(!await p.isChecked('#effects'));
    assert(!await p.isVisible('#result'));
    if(mobile)await p.setViewportSize({width:844,height:390});
    await shot('custom');
    await press('#runFlight');await p.locator('#trial').waitFor({state:'visible'});
    if(mobile)await press('#stopFlight');else await p.keyboard.press('Escape');
    await p.locator('#settings').waitFor({state:'visible'});
    assert.deepEqual(await pose(),before);
    await p.selectOption('#quality','eco');await press('#resume');
    await p.waitForTimeout(1000);
    assert((await measure()).cover<dense.cover);
    assert.deepEqual(errors,[]);await p.close();
  }
  console.log('Graphics controls and repeatable flight passed.');
}finally{await browser.close()}
