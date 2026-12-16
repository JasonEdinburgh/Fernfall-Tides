// Check the automatic forecast and manual controls. Add "touch" for mobile.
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
    assert(await p.isChecked('#cycle')&&await p.isChecked('#autoWeather'));
    assert((await status()).clock>16.5);
    await press('#skyClock');await show('panel',200);
    await press('[data-hour="17.8"]');await press('#skyClock');await show('golden');
    assert.equal((await status()).clock,17.8);
    assert(await p.isChecked('#autoWeather'));
    await press('#skyClock');await press('[data-hour="0"]');await press('#skyClock');await show('night');
    await press('#sound');await press('#skyClock');await press('[data-hour="12"]');await press('[data-weather="ahead"]');await press('#skyClock');
    await show('ahead',2350);assert.equal((await status()).rain,0);
    assert(!await p.isChecked('#autoWeather'));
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
    await press('#skyClock');await press('#autoWeather');await press('#skyClock');
    // Accelerate the same weather update through two whole days. Leave the
    // camera fixed except for one trip outside a passing rain shower.
    const forecast=await p.evaluate(()=>{
      const {weather:w,camera,terrain}=opts;
      const start=w.hour,strikes=w.strike;
      let light=0,dark=0,showers=0,raining=false,left=false,paused=false;
      let minCloud=1,maxCloud=0;
      for(let i=0;i<4800;i++){
        w.update(.1,camera,terrain);
        if(w.day>.98)light++;
        if(w.day<.02)dark++;
        minCloud=Math.min(minCloud,w.cloud);maxCloud=Math.max(maxCloud,w.cloud);
        if(w.rain>.3&&!raining){
          showers++;raining=true;
          if(showers===1){
            const hour=w.hour,storm=w.storm.clone();
            for(let k=0;k<100;k++)w.update(.1,camera,terrain,true);
            paused=hour===w.hour&&storm.equals(w.storm);
            camera.position.x+=1500;
            w.update(0,camera,terrain);
            left=w.rain===0&&storm.equals(w.storm);
            camera.position.x-=1500;
          }
        }else if(w.rain===0)raining=false;
      }
      return {hourError:Math.abs(w.hour-start),flashes:w.strike-strikes,showers,
        left,paused,light,dark,minCloud,maxCloud};
    });
    console.log('Two days',forecast);
    assert(forecast.light&&forecast.dark&&forecast.hourError<1e-8);
    assert(forecast.minCloud<.2&&forecast.maxCloud>.4);
    assert(forecast.showers>=2&&forecast.left&&forecast.paused);
    assert.equal(forecast.flashes,0);
    console.log('weather',mobile?'touch':'desktop','ok',errors.length);
    assert.equal(errors.length,0);
    await p.close();
  }
}finally{await browser.close();}
