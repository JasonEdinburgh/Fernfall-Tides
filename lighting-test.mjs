// Check which passes actually render, including combinations of the four switches.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {profile} from './src/quality.js';

const mobile=process.argv.includes('touch');
const url=pathToFileURL(resolve(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try{
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},
    hasTouch:mobile,isMobile:mobile});
  const errors=[];
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  page.on('pageerror',err=>errors.push(String(err)));
  await page.addInitScript(()=>{
    const timer=window.setTimeout;
    window.setTimeout=function(fn,...args){
      if(args[0]===70&&typeof myGame==='function'&&!window.instrumented){
        window.instrumented=true;
        const start=myGame;
        myGame=opts=>{
          const {scene}=opts,previous=scene.onBeforeRender;
          scene.onBeforeRender=function(renderer,...args){
            scene.onBeforeRender=previous;
            const sky=scene.children.find(m=>m.material?.uniforms?.showClouds);
            const ocean=scene.getObjectByName('Tide');
            const sun=scene.children.find(m=>m.isDirectionalLight&&m.castShadow);
            const setTarget=renderer.setRenderTarget;
            window.passes=new Set();
            renderer.setRenderTarget=function(target,...rest){
              if(target){
                if(target.texture===sky.material.uniforms.clouds.value)passes.add('clouds');
                if(target.texture===ocean.material.uniforms.reflection.value)passes.add('reflections');
                if(target===sun.shadow.map)passes.add('shadows');
                if(target.depthTexture)passes.add('effects');
              }
              return setTarget.call(this,target,...rest);
            };
            previous.call(this,renderer,...args);
          };
          return start(opts);
        };
      }
      return timer(fn,...args);
    };
  });
  await page.goto(url);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  const press=id=>mobile?page.tap(id):page.click(id);
  await press('#menu');
  const flags=['effects','clouds','shadows','reflections'];
  async function check(expected,change){
    // Applying a change draws one full preview while the simulation is paused.
    await page.evaluate(()=>passes.clear());
    await change();
    const actual=await page.evaluate(keys=>({
      enabled:keys.filter(key=>document.getElementById(key).checked),
      passes:[...passes].sort()
    }),flags);
    const enabled=flags.filter(key=>expected[key]);
    assert.deepEqual(actual.enabled,enabled);
    assert.deepEqual(actual.passes,enabled.sort());
  }
  await check(profile(mobile,'eco'),()=>page.selectOption('#quality','eco'));
  const current=profile(mobile,'fine');
  await check(current,()=>page.selectOption('#quality','fine'));
  for(const key of [...flags,...flags]){
    current[key]=!current[key];
    await check(current,()=>press('#'+key));
    assert.equal(await page.inputValue('#quality'),'custom');
  }
  await check(profile(mobile),()=>page.selectOption('#quality','auto'));
  assert.deepEqual(errors,[]);
  console.log('Lighting switches and preset restoration passed',mobile?'touch':'desktop');
}finally{await browser.close();}
