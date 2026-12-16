import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const mobile=process.argv.includes('touch');
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
  page.setDefaultTimeout(45000);
  const errors=[];
  page.on('console',m=>{if(['warning','error'].includes(m.type())){console.log(m.text().slice(-800));errors.push(m.text())}});
  page.on('pageerror',err=>{errors.push(String(err));console.log(String(err));});
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('external request')});
  const press=id=>mobile?page.tap(id):page.click(id);
  const name=mobile?'touch-':'';
  const shot=(label,clean=false)=>page.screenshot({path:name+'tides-'+label+'.jpg',type:'jpeg',quality:94,
     style:clean?'body > :not(#world):not(#shade){visibility:hidden!important}':''});
  await page.addInitScript(()=>{
    const set=window.setTimeout;
    window.setTimeout=function(fn,...args){
      if(args[0]===70&&typeof myGame==='function'&&!window.watch){
        window.watch=true;
        const orig=myGame;
        myGame=function(opts){
          const {weather:w,camera:c,terrain:t,hydro:h,rex:r}=opts;
          window.opts=opts;
          window.state=()=>({
            time:w.time,under:w.underwater,x:c.position.x,y:c.position.y,z:c.position.z,
            wet:h.waterAt(c.position.x,c.position.y,c.position.z)?.level,
            pool:h.waterAt(.25,-4.75,35.25)?.depth??0,edits:t.history.length,
            rex:r.skin.position.toArray(),bones:r.skin.skeleton.bones.length,
            jaw:r.skin.skeleton.bones.find(b=>/jaw/i.test(b.name))?.quaternion.toArray(),
            patches:h.patches.length
          });
          return orig(opts);
        };
      }
      return set(fn,...args);
    };
  });
  const state=()=>page.evaluate(()=>state());
  const advance=async dt=>page.waitForFunction(t=>state().time>=t,(await state()).time+dt);
  const go=async file=>{
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
    assert.equal(await page.title(),'Fernfall Tides · Alice’s Wilds');
  };
  const site=async place=>{
    await press('#openAtlas');
    await press('[data-site="'+place+'"]');
    await advance(.38);
  };
  await go('Fernfall-Alices-Wilds.html');
  await shot('home');
  await press('#openAtlas');await shot('atlas');await press('[data-site="reef"]');
  await advance(.68);
  console.log('reef',await state());await shot('reef');await shot('lagoon',true);
  assert((await state()).under);
  if(!mobile){
    await page.keyboard.down('w');await advance(.75);await page.keyboard.up('w');
    assert((await state()).z<12);
    await page.keyboard.down('Space');await advance(1.4);await page.keyboard.up('Space');
  }else{
    const cdp=await page.context().newCDPSession(page);
    const hold=async id=>{
      const box=await page.locator(id).boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
      await advance(1.35);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await hold('#up');assert(!(await state()).under);await hold('#down');assert((await state()).under);
    await hold('#up');
  }
  await advance(.45);console.log('surface',await state());await shot('surface');
  assert(!(await state()).under&&Math.abs((await state()).y-.33)<.18);
  await page.keyboard.down('c');await advance(.77);await page.keyboard.up('c');
  await advance(.35);assert((await state()).under);
  await shot('deep',true);
  await press('#sculpt');await press('#dig');
  const view=page.viewportSize();
  if(mobile)await page.touchscreen.tap(view.width*.5,view.height*.78);
  else await page.mouse.click(view.width*.5,view.height*.78);
  assert.equal((await state()).edits,1);await press('#undo');await press('#done');
  assert.equal((await state()).edits,0);
  await site('rex');await shot('rex');
  const a=await state();
  await press('#sound');await press('#roar');await advance(.58);const b=await state();
  await shot('roar',true);
  console.log('Rex',b);
  assert.equal(b.bones,20);assert.notDeepEqual(a.rex,b.rex);
  assert(b.jaw&&a.jaw&&b.jaw.some((x,i)=>Math.abs(a.jaw[i]-x)>.01));
  await press('#sound');
  await site('water');
  await press('#basin');await advance(.42);
  await shot('basin');assert.equal((await state()).pool,0);
  await press(mobile?'#tunnel':'#channel');
  await advance(4);await shot('channel');
  await page.waitForFunction(()=>state().pool>.23);
  await press('#dam');await advance(3);await shot('dam');
  await press('#menu');const trapped=await state();
  const saved=name+'tides-saved.html';
  const event=page.waitForEvent('download');await press('#save');await (await event).saveAs(saved);
  await go(saved);const restored=await state();
  console.log('Trapped water, saved and restored',trapped.pool,restored.pool,restored.edits);
  assert.equal(restored.edits,trapped.edits);
  assert(await page.evaluate(()=>island.waterLevels.length>0&&island.waterLevels[0][5].length>0));
  assert(Math.abs(restored.pool-trapped.pool)<.12&&restored.pool>.1);
  await site('water');await press('#undoWater');assert.equal((await state()).edits,trapped.edits-1);
  await advance(1);await press('#closeWater');
  assert.deepEqual(errors,[]);
  console.log('Tides browser checks passed',mobile?'touch':'desktop');
}finally{await browser.close()}
