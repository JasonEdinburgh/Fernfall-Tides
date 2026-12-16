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
  await page.keyboard.down('w');
  await page.waitForFunction(()=>state().z<6);
  await page.keyboard.up('w');await advance(.62);
  const swimming=await state();
  console.log('Walked into water',swimming);
  assert(swimming.y<.5&&swimming.y>-.6&&swimming.wet===0);
  await page.keyboard.down('s');await page.waitForFunction(()=>state().z>32);await page.keyboard.up('s');
  await advance(.4);console.log('Walked out',await state());assert((await state()).y>3);
  await site('water');await press('#basin');await press('#tunnel');
  // Advance only the water clock while the tunnel fills to swimming depth.
  await page.evaluate(()=>{for(let i=0;i<1900;i++)opts.hydro.advance(.1);});
  await advance(.32);await shot('filled');await press('#poolDepth');
  await advance(.35);await shot('enter');console.log('In the basin',await state());
  assert((await state()).under);
  await page.keyboard.down('w');await page.waitForFunction(()=>state().z<28.9,null,{timeout:8500});
  await page.keyboard.up('w');await advance(.52);
  await shot('tunnel');const dive=await state();console.log('Inside',dive);
  assert(dive.under&&dive.z>25);
  assert(await page.evaluate(()=>{const {x,y,z}=opts.camera.position;return opts.terrain.density(x,y,z)<-.15&&opts.terrain.density(x,.11,z)>0;}));
  await page.keyboard.down('w');await advance(1.45);await page.keyboard.down('Space');
  await advance(1.6);await page.keyboard.up('w');await page.keyboard.up('Space');await advance(.34);
  console.log('Out',await state());await shot('out');
  assert((await state()).z<23.5);
  assert.deepEqual(errors,[]);
  console.log('Walk, swim, walk, channel, submerged tunnel and surface passed.');
}finally{await browser.close()}
