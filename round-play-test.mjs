// Run actual tap and click gestures at an oblique angle. Repeating the same
// screen position should build one hill instead of walking up its side.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const out=process.env.FERNFALL_SHOTS||mkdtempSync(join(tmpdir(),'fernfall-round-'));
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1366,height:768},
      hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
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
    const suffix=mobile?'touch':'desktop';
    const shot=name=>page.screenshot({path:join(out,'round-'+suffix+'-'+name+'.jpg'),quality:92});
    const load=async file=>{
      await page.goto(pathToFileURL(resolve(file)).href);
      await page.locator('#loading').waitFor({state:'hidden',timeout:60000});
    };
    const click=id=>mobile?page.tap(id):page.click(id);
    const tap=(x,y)=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    const waitFrame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const at=()=>page.evaluate(()=>game.terrain.history.map(e=>({
      x:e.x,y:e.y,z:e.z,r:e.radius,kind:e.shape?.kind,round:e.shape?.round
    })));
    const footprint=()=>page.evaluate(()=>{
      const {x,z,radius}=game.terrain.history[0];
      return Array.from({length:41},(_,i)=>game.terrain.height(x+(i-20)*radius/16,z));
    });
    const slider=async(id,value)=>page.locator(id).evaluate((el,n)=>{
      el.value=n;el.dispatchEvent(new Event('input'));
    },value);
    await load('Fernfall-Alices-Wilds.html');
    await click('#menu');await click('#rexSettings summary');await click('#sprint');
    await click('#rexSculpt');await click('#raise');
    assert.equal(await page.getAttribute('#round','aria-pressed'),'true');
    assert.equal(await page.inputValue('#brushRadius'),'12');
    assert.equal(await page.inputValue('#brushStep'),'1');
    await slider('#brushRadius',7);await slider('#brushStep',.75);
    if(mobile){
      await page.setViewportSize({width:390,height:844});await waitFrame();
      await shot('portrait');
      for(const id of ['#rectangle','#round','#smooth','#brushStep','#brushRadius','#undo','#done']){
        const box=await page.locator(id).boundingBox();
        assert(box&&box.x>=0&&box.x+box.width<=390&&box.width>20,id);
      }
      await click('#rectangle');await click('#round');
      await page.setViewportSize({width:844,height:390});await waitFrame();
    }
    const {width:w,height:h}=page.viewportSize(),x=Math.round(w*.5),y=Math.round(h*.54);
    const stamp=()=>tap(x,y);
    if(!mobile)await page.mouse.move(x,y);
    await waitFrame();await shot('brush');
    for(let i=0;i<5;i++)await stamp();
    const up=await at();assert.equal(up.length,5);
    up.forEach((s,i)=>{
      assert(s.round&&s.kind==='raise'&&s.r===7);
      assert(s.x===up[0].x&&s.z===up[0].z);
      assert(Math.abs(s.y-up[0].y-i*.75)<1e-6);
    });
    const peak=await footprint();await shot('hill');
    await click('#undo');assert.equal((await at()).length,4);
    const ridge=await footprint();
    assert(Math.abs(ridge[20]-peak[20]+.75)<1e-6);
    await click('#smooth');assert(await page.isHidden('#brushStep'));
    await stamp();await stamp();
    const softened=await footprint();
    assert(softened.some((v,i)=>Math.abs(v-ridge[i])>.01&&Math.abs(i-20)>10),'rim unchanged');
    await shot('smooth');
    await click('#level');await stamp();assert.equal((await at()).at(-1).kind,'level');
    await click('#lower');await slider('#brushStep',1);
    for(let i=0;i<3;i++)await stamp();
    const strokes=await at(),cuts=strokes.slice(-3);
    assert.equal(strokes.length,10);
    for(const [i,s] of cuts.entries()){
      assert(s.round&&s.kind==='lower'&&s.x===cuts[0].x&&s.z===cuts[0].z);
      assert(Math.abs(s.y-cuts[0].y+i)<1e-6);
    }
    await shot('hollow');
    const before=await footprint();
    await click('#done');await click('#menu');
    const getting=page.waitForEvent('download');await click('#save');
    const save=join(out,'round-'+suffix+'.html');await (await getting).saveAs(save);
    await load(save);
    assert.deepEqual(await at(),strokes);
    assert.deepEqual(await footprint(),before);
    await click('#sculpt');
    for(let i=0;i<6;i++)await click('#undo');
    assert.deepEqual(await at(),up.slice(0,4));
    assert(Math.abs((await footprint())[20]-peak[20]+.75)<1e-6);
    await click('#done');await click('#beRex');assert(await page.isVisible('#rexSculpt'));
    assert.deepEqual(errors,[]);
    console.log(suffix,'Round gestures, repeated taps, undo, smoothing and save replay passed');
    await page.close();
  }
}finally{await browser.close();}
