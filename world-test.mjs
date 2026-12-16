// Exercise a fresh world and its saved copy without replacing the open game.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createField} from './src/field.js';

const out=process.env.FERNFALL_SHOTS||mkdtempSync(join(tmpdir(),'fernfall-world-'));
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1366,height:768},
      hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
    const errors=[],mode=mobile?'touch':'desktop';
    context.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
    context.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url());});
    await context.addInitScript(()=>{
      const timer=window.setTimeout;
      window.setTimeout=function(fn,...args){
        if(args[0]===70&&typeof myGame==='function'&&!window.captured){
          window.captured=true;
          const previous=myGame;
          myGame=o=>{window.game=o;return previous(o);};
        }
        return timer(fn,...args);
      };
    });
    const page=await context.newPage();
    const ready=p=>p.locator('#loading').waitFor({state:'hidden',timeout:60000});
    const path=name=>join(out,mode+'-'+name);
    const shot=name=>page.screenshot({path:path(name+'.jpg'),quality:90});
    const tap=id=>mobile?page.tap(id):page.click(id);
    const load=async file=>{await page.goto(pathToFileURL(resolve(file)).href);await ready(page);};
    const world=p=>p.evaluate(()=>[island.seed,island.gentleRivers,game.terrain.history.length,
      game.terrain.height(240,550),game.hydro.patches.length]);
    const download=async(id,file)=>{
      const result=page.waitForEvent('download');await tap(id);
      const item=await result;await item.saveAs(path(file));return item.suggestedFilename();
    };
    await load('Fernfall-Alices-Wilds.html');
    await tap('#mapFace');await tap('[data-site="water"]');await tap('#basin');await tap('#channel');
    await page.waitForFunction(()=>game.hydro.waterAt(.25,-4.75,35.25)?.depth>.02);
    await tap('#menu');
    const original=await world(page);assert.equal(original[2],2);
    await tap('#newWorld');
    assert.equal(await page.inputValue('#seedInput'),'7321');
    assert.equal(await page.inputValue('#riverBanks'),'original');
    await page.fill('#seedInput','2.3');await page.locator('#seedError').waitFor();
    assert.equal(await page.getAttribute('#openWorld','href'),null);
    await tap('#randomSeed');assert.match(await page.inputValue('#seedInput'),/^\d+$/);
    await page.fill('#seedInput','12345');
    await page.selectOption('#riverBanks','gentle');
    await shot('world-picker');
    if(mobile){
      await page.setViewportSize({width:390,height:844});await shot('world-portrait');
      await page.setViewportSize({width:844,height:390});
    }
    const next=page.waitForEvent('popup');await tap('#openWorld');
    const fresh=await next;await ready(fresh);
    const expected=[12345,true,0,createField(12345,true).height(240,550),0];
    assert.deepEqual(await world(fresh),expected);await fresh.close();
    assert.deepEqual(await world(page),original);
    const name=await download('#downloadWorld','clean.html');
    assert.match(name,/Tides Wilds.*12345.*Gentle/);
    await tap('#worldClose');
    assert.match(await download('#save','saved.html'),/Tides Wilds.*7321/);
    assert.match(readFileSync(path('saved.html'),'utf8'),/waterLevels: \[\[/);
    await load(path('saved.html'));assert.deepEqual(await world(page),original);
    await load(path('clean.html'));assert.deepEqual(await world(page),expected);
    await tap('#menu');await download('#save','saved-gentle.html');
    await load(path('saved-gentle.html'));assert.deepEqual(await world(page),expected);
    await tap('#mapFace');assert.match(await page.innerText('#atlas output'),/12345 · Gentler/);
    await tap('#atlas header button');
    // Travel to the deep channel south of the starting lagoon.
    await tap('#mapFace');
    const box=await page.locator('#atlas canvas').boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2+89*Math.min(box.width,box.height)/2200;
    if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    await tap('#beRex');await page.waitForFunction(()=>game.playerRex?.actor.swimming);
    await page.waitForTimeout(600);await shot('surface');
    const hold=async(id,key,condition)=>{
      if(mobile){
        const cdp=await context.newCDPSession(page),r=await page.locator(id).boundingBox();
        assert(r&&r.x>0&&r.y>0);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:4}]});
        await page.waitForFunction(condition);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await cdp.detach();
      }else{
        await page.keyboard.down(key);await page.waitForFunction(condition);await page.keyboard.up(key);
      }
    };
    await hold('#rexDive','z',()=>game.playerRex.actor.dive>2.6);
    await page.waitForTimeout(500);await shot('dive');
    assert(await page.evaluate(()=>game.weather.underwater));
    await tap('#view');await tap('#view');await page.waitForTimeout(350);await shot('snout');
    assert(await page.evaluate(()=>game.weather.underwater));
    await hold('#rexRise','Space',()=>game.playerRex.actor.dive<.05);
    await page.waitForFunction(()=>!game.weather.underwater);
    await tap('#explore');assert(await page.isVisible('#fly'));
    assert.deepEqual(errors,[]);
    console.log(mode,'new world, seed, original save, gentler banks, T. rex dive and surface passed');
    await context.close();
  }
}finally{await browser.close();}
