// Run from the source folder. Pass another build's HTML to compare versions.
// Inject real strokes into a fresh in-memory world, then use the same preset,
// camera, route and controls for each run. No saved game is changed.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {areaEntry} from './src/earthworks.js';
import {createField} from './src/field.js';

const url=pathToFileURL(resolve(process.argv[2]||'Fernfall-Alices-Wilds.html')).href;
const field=createField(7321);
const a={x:67,y:field.ground(67,10),z:10},b={x:261,z:206};
const cases=[
  ['Untouched',[]],
  ['Diagonal wall',[areaEntry('wall',a,b,2,6)]],
  ['Flatten',[areaEntry('level',a,b,0,0)]],
  ['Flood',[areaEntry('lower',a,b,5,0)]]
];
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  const results=[];
  for(const [name,edits] of cases){
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(strokes=>{
      const timer=window.setTimeout;
      window.setTimeout=function(fn,...args){
        if(args[0]===70&&typeof myGame==='function'&&!window.captured){
          window.captured=true;
          island.edits=strokes;
          const previous=myGame;
          myGame=o=>{window.game=o;return previous(o);};
        }
        return timer(fn,...args);
      };
    },edits);
    await page.goto(url);
    await page.locator('#loading').waitFor({state:'hidden',timeout:90000});
    await page.click('#menu');
    await page.selectOption('#quality','eco');
    if(!results.length)console.log(url,await page.innerText('#device'),'Performance');
    await page.click('#rexSettings summary');
    await page.click('#sprint');
    await page.waitForTimeout(1400);
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    const data=await page.evaluate(async()=>{
      const {hydro,playerRex}=game;
      const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
      const elapsed=[];
      const z=playerRex.actor.z;
      let water=0,rex=0;
      const advance=hydro.advance,update=playerRex.update;
      const start=await frame();
      let last=start;
      hydro.advance=function(...args){
        const t=performance.now(),changed=advance.apply(this,args);
        water+=performance.now()-t;
        return changed;
      };
      playerRex.update=function(...args){
        const t=performance.now(),result=update.apply(this,args);
        rex+=performance.now()-t;
        return result;
      };
      do{
        const now=await frame();
        elapsed.push(now-last);last=now;
      }while(last-start<3000);
      elapsed.sort((a,b)=>a-b);
      const n=elapsed.length;
      return {cells:hydro.patches.reduce((n,p)=>n+p.nx*p.nz,0),
        fps:+(1000*n/(last-start)).toFixed(1),p95ms:+elapsed[Math.floor(n*.95)].toFixed(1),
        waterMs:+(water/n).toFixed(2),rexMs:+(rex/n).toFixed(2),metres:Math.round(playerRex.actor.z-z)};
    });
    assert(data.metres>0,'The T. rex did not start running');
    assert.equal(data.cells>0,edits.length>0);
    assert.deepEqual(errors,[]);
    results.push({name,...data});
    await page.close();
  }
  console.table(results);
}finally{await browser.close();}
