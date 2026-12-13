// Test the in-game route and manual graphics settings. Add "touch" for mobile.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const url=pathToFileURL(resolve('Fernfall-Tides.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  for(const mobile of (process.argv.includes("touch")?[true]:[false])){
    const errors=[];
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},
      hasTouch:mobile,isMobile:mobile});
    p.setDefaultTimeout(20000);
    p.on('console',m=>{if(['warning','error'].includes(m.type())){console.error(m.text().slice(-1500));errors.push(m.text());}});
    p.on('pageerror',err=>{console.error(err); errors.push(String(err));});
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
    const shot=async label=>p.screenshot({path:(mobile?'wx-touch-':'wx-')+label+'.jpg',type:'jpeg',quality:92});

    const status=async()=>p.evaluate(()=>{const w=opts.weather,c=opts.camera;return {time:w.time,clock:w.hour,cell:w.storm.toArray(),p:c.position.toArray(),sun:w.sun.toArray(),cover:w.cover,rain:w.rain,wind:w.wind,strike:w.strike,fps:document.querySelector('#fps').textContent}});
    const show=async(tag,ms=1200)=>{await p.waitForTimeout(ms);await shot(tag);console.log(tag,JSON.stringify(await status()));};
    if(errors.length)throw Error(errors[0]);
    await show('home',2000);
    await press('#skyClock');await show('panel',200);
    await press('[data-hour="17.8"]');await press('#skyClock');await show('golden');
    await press('#skyClock');await press('[data-hour="0"]');await press('#skyClock');await show('night');
    await press('#sound');await press('#skyClock');await press('[data-hour="12"]');await press('[data-weather="ahead"]');await press('#skyClock');
    await show('ahead',2350);assert.equal((await status()).rain,0);
    await press('#skyClock');await press('[data-weather="here"]');await press('#skyClock');await show('rain',2600);
    assert.ok((await status()).rain>.6);
    await p.waitForFunction(()=>opts.weather.strike>0);
    await p.waitForTimeout(1000);await press('#sound');
    await press('#fly');
    await p.evaluate(()=>{opts.camera.position.z-=720;opts.camera.position.y=115;});
    await show('away');assert.equal((await status()).rain,0);
    await press('#skyClock');await press('#cycle');await press('[data-weather="clear"]');await press('#skyClock');
    await p.waitForTimeout(1200);
    assert.ok((await status()).clock>12.01);
    console.log('weather',mobile?'touch':'desktop','ok',errors.length);
    assert.equal(errors.length,0);
    await p.close();
  }
}finally{await browser.close();}
