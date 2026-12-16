// Exercise a real offline game and its saved copy. The game hook exposes
// positions for checks, while all actions use the on-screen controls.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const touch=process.argv.includes('touch');
const out=process.env.FERNFALL_SHOTS||mkdtempSync(join(tmpdir(),'fernfall-'));
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1400,height:840},
    hasTouch:touch,isMobile:touch,acceptDownloads:true});
  const errors=[];
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url());});
  await page.addInitScript(()=>{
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
  const click=id=>touch?page.tap(id):page.click(id);
  const shot=name=>page.screenshot({path:join(out,(touch?'touch-':'desk-')+name+'.jpg'),quality:90});
  const load=async file=>{
    const url=pathToFileURL(resolve(file)).href;
    await page.goto(url);
    await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
    assert.equal(page.url(),url);assert.equal(await page.title(),'Fernfall Tides · Alice’s Wilds');
    assert(await page.isVisible('#beRex'));
  };
  const wait=async t=>page.waitForFunction(t=>game.weather.time>=t,(await page.evaluate(()=>game.weather.time))+t);
  const count=()=>page.evaluate(()=>game.terrain.history.length);
  const actor=()=>page.evaluate(()=>{const r=game.playerRex,a=r.actor;
    return {active:r.active,x:a.x,z:a.z,y:a.y,view:r.viewMode,pace:r.pace,speed:r.speed};
  });
  await load('Fernfall-Alices-Wilds.html');
  await shot('home');
  await click('#beRex');await wait(.55);
  const home=await actor();assert(home.active);await shot('start');
  await click('#sound');await click('#call');
  await wait(.42);await shot('roar');
  await click('#view');await wait(.8);assert.equal((await actor()).view,1);
  await shot('side');
  if(touch){
    const cdp=await page.context().newCDPSession(page);
    const dispatch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const centre=async(id,i)=>{const a=await page.locator(id).boundingBox();return {x:a.x+a.width/2,y:a.y+a.height/2,id:i};};
    const stick=await centre('#stick',1),run=await centre('#run',2);
    await dispatch('touchStart',stick,run);
    await dispatch('touchMove',{...stick,y:stick.y-31},run);
    await wait(.8);await dispatch('touchEnd');
    assert((await actor()).speed>2);
    await click('#strafe');assert.equal(await page.getAttribute('#strafe','aria-pressed'),'true');
    await page.setViewportSize({width:390,height:844});await wait(.4);await shot('portrait');
    await page.setViewportSize({width:844,height:390});
  }else{
    await page.keyboard.press('q');await wait(.72);
    assert((await actor()).x<home.x-.25);
    await page.keyboard.press('Control+ArrowRight');await wait(.72);
    assert(Math.abs((await actor()).x-home.x)<.22);
    await page.keyboard.press('c');await wait(.35);
    assert.equal((await actor()).view,2);
    assert.equal(await page.evaluate(()=>game.camera.near),.032);
    await shot('snout');
    await page.keyboard.press('f');await wait(.25);await shot('feet');
    assert(await page.evaluate(()=>game.playerRex.inspecting));
    await page.keyboard.press('f');await page.keyboard.press('l');
    assert(await page.evaluate(()=>game.playerRex.slowed));
    await page.keyboard.press('x');await wait(.35);
    await click('#skyClock');await click('[data-hour="0"]');await click('[data-weather="here"]');
    await click('#skyClock');await wait(2);await shot('storm');
    assert(await page.evaluate(()=>game.weather.hour===0&&game.weather.rain>.01));
    await click('#skyClock');await click('[data-hour="12"]');await click('[data-weather="clear"]');await click('#skyClock');
  }
  await click('#menu');await shot('settings');await click('#tumble');
  await wait(.8);await shot('cliff');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>!!game.playerRex.actor.fall,null,{timeout:16000});
  await page.keyboard.up('w');await wait(.61);await shot('fall');
  await page.waitForFunction(()=>!game.playerRex.actor.fall,null,{timeout:16000});
  console.log('Recovered',await actor());
  await click('#menu');await click('#sprint');
  await page.keyboard.down('Shift');await page.keyboard.down('w');
  await page.waitForFunction(()=>game.playerRex.speed>18.95,null,{timeout:20000});
  await shot('charge');await page.keyboard.up('w');await page.keyboard.up('Shift');
  console.log('Charge',await actor());
  await click('#menu');await click('#restart');await click('#rexSculpt');await wait(.35);
  assert(!(await actor()).active);
  const {width:w,height:h}=page.viewportSize();
  const a=[Math.round(w*.41),Math.round(h*.46)],b=[Math.round(w*.59),Math.round(h*.69)];
  const tap=(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  for(const tool of ['wall','rim','level','raise','lower']){
    await click('#'+tool);
    if(tool==='level')await click('#rectangle');
    if(touch){await tap(...a);await tap(...b);}
    else{
      await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:5});
      if(tool==='wall')await shot('drawing');
      await page.mouse.up();
    }
    await wait(.24);assert.equal(await count(),1,tool);
    assert.equal(await page.evaluate(()=>game.terrain.history.at(-1).shape.kind),tool);
    await shot(tool);
    if(tool!=='lower'){await click('#undo');assert.equal(await count(),0);}
  }
  await click('#pour');
  const radius=page.locator('#radius');
  await radius.evaluate(el=>{el.value='3';el.dispatchEvent(new Event('input'));});
  const middle=await page.evaluate(()=>{
    const {x,z}=game.terrain.history[0];
    const v=new game.THREE.Vector3(x,game.terrain.height(x,z),z).project(game.camera);
    return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2];
  });
  await tap(...middle);await wait(.21);await shot('pour');
  const wet=()=>page.evaluate(()=>{
    const {x,z}=game.terrain.history[0];return game.hydro.waterAt(x,game.terrain.height(x,z)+.3,z)?.depth||0;
  });
  await wait(.7);assert(await wet()>.01,'expected standing water');
  await shot('pool');await click('#done');await click('#menu');
  const download=page.waitForEvent('download');await click('#save');
  const file=join(out,(touch?'touch':'desk')+'-world.html');await (await download).saveAs(file);
  await load(file);assert.equal(await count(),1);assert(await wet()>.01);
  console.log('Reopened shaped pool',await wet());
  await click('#menu');await click('#last');await click('#sculpt');await click('#undo');
  assert.equal(await count(),0);await click('#done');
  await click('#beRex');assert((await actor()).active);await click('#explore');
  assert(!(await actor()).active);assert(await page.isVisible('#fly'));
  assert.deepEqual(errors,[]);
  console.log('PASS',touch?'touch':'desktop',out);
}finally{await browser.close();}
