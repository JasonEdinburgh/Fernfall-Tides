// Verify the actual rendered instance lists in both device profiles.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {graphicsControls} from './src/graphics.js';
import {profile} from './src/quality.js';

// Trigger the automatic fallback without relying on a slow GPU.
function checkFallback(mobile){
  const elements=new Map();
  globalThis.document={getElementById(id){
    if(!elements.has(id))elements.set(id,{setAttribute(){}});
    return elements.get(id);
  }};
  try{
    let applied;
    const controls=graphicsControls(mobile,{domElement:{},getContext:()=>({getExtension:()=>null})},
      settings=>applied=settings);
    const slider=elements.get('treeDensity');
    slider.value=33;slider.onchange();controls.reduce();
    assert.deepEqual(applied,{...profile(mobile,'eco'),treeDensity:33});
  }finally{delete globalThis.document;}
}

const url=pathToFileURL(resolve(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try{
  for(const mobile of [false,true]){
    checkFallback(mobile);
    const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},
      hasTouch:mobile,isMobile:mobile});
    const errors=[];
    page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
    page.on('pageerror',err=>errors.push(String(err)));
    await page.addInitScript(()=>{
      const timer=window.setTimeout;
      window.setTimeout=function(fn,...args){
        if(args[0]===70&&typeof myGame==='function'&&!window.captured){
          window.captured=true;
          const start=myGame;
          myGame=opts=>{window.opts=opts;return start(opts);};
        }
        return timer(fn,...args);
      };
      const trees=new Set(['palm','cycad','canopy','pine','spruce','blossom','acacia','mangrove']);
      let previous;
      window.sampleForest=level=>{
        const sets={detailed:new Set(),crowns:new Set(),groves:new Set(),other:new Set()};
        const plants=opts.scene.getObjectByName('World vegetation');
        for(const m of plants.children){
          const species=m.name.replace(/ crown$/,'');
          const entries=!trees.has(species)?sets.other:m.name===species?sets.detailed:sets.crowns;
          const matrix=m.instanceMatrix.array;
          for(let i=0;i<m.count*16;i+=16)
            entries.add([species,matrix[i+12],matrix[i+14],matrix[i],matrix[i+2]].join(','));
        }
        opts.scene.traverse(m=>{
          if(m.name!=='Forest canopy')return;
          const {instanceCount,attributes:{anchor,dimensions}}=m.geometry;
          for(let i=0;i<instanceCount;i++)
            sets.groves.add([anchor.getX(i),anchor.getZ(i),dimensions.getX(i)].join(','));
        });
        for(const id of sets.detailed)if(!sets.crowns.has(id))throw Error('Missing matching crown '+id);
        const counts={};
        for(const [key,current] of Object.entries(sets)){
          counts[key]=current.size;
          if(!previous)continue;
          const old=previous.sets[key];
          if(key==='other'&&old.size!==current.size)throw Error('Ground cover count changed');
          const [small,large]=level<previous.level?[current,old]:[old,current];
          for(const id of small)if(!large.has(id))throw Error(key+' moved '+id);
        }
        previous={level,sets};
        return counts;
      };
    });
    await page.goto(url);
    await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
    if(mobile)await page.tap('#menu');else await page.click('#menu');
    const slider=page.locator('#treeDensity');
    assert.equal(await slider.inputValue(),'100');
    const adjust=async value=>{
      await slider.evaluate((input,n)=>{
        input.value=n;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('change'));
      },value);
      assert.equal(await page.innerText('#treeDensityValue'),value+'%');
      assert.equal(await slider.getAttribute('aria-valuetext'),value+'%');
    };
    const sample=level=>page.evaluate(n=>sampleForest(n),level);
    await page.selectOption('#quality','eco');
    const full=await sample(100);
    const byLevel={100:full};
    for(const level of [75,50,25,0,25,50,75,100]){
      await adjust(level);
      assert.equal(await page.inputValue('#quality'),'eco');
      const stats=await sample(level);
      if(byLevel[level])assert.deepEqual(stats,byLevel[level]);
      byLevel[level]=stats;
    }
    for(const key of ['detailed','crowns','groves']){
      assert.equal(byLevel[0][key],0);
      for(const level of [25,50,75,100])assert(byLevel[level][key]>byLevel[level-25][key]);
    }
    assert(full.other>0);
    await adjust(33);
    for(const mode of ['fine','auto']){
      await page.selectOption('#quality',mode);
      assert.equal(await slider.inputValue(),'33');
    }
    assert.deepEqual(errors,[]);
    console.log(mobile?'touch':'desktop',byLevel);
    await page.close();
  }
}finally{await browser.close();}
