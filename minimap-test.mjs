// Use the offline game's controls, including atlas travel and camera changes.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const out=process.env.FERNFALL_SHOTS||mkdtempSync(join(tmpdir(),'fernfall-map-'));
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  for(const mobile of [false,true]){
    const viewport=mobile?{width:844,height:390}:{width:1366,height:768};
    const p=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile});
    const errors=[],mode=mobile?'touch':'desktop';
    p.on('pageerror',err=>errors.push(err.message));
    p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push(req.url());});
    const press=id=>mobile?p.tap(id):p.click(id);
    const scale=async()=>parseFloat(await p.innerText('#mapScale'));
    const heading=()=>p.locator('#mapArrow').evaluate(el=>el.style.transform);
    const check=async label=>{
      await p.locator('#minimap').waitFor({state:'visible'});
      const covered=await p.evaluate(()=>['mapIn','mapOut','mapFace'].filter(id=>{
        const el=document.getElementById(id),r=el.getBoundingClientRect();
        return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||
          !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }));
      assert.deepEqual(covered,[],mode+' '+label+' map controls obstructed');
      await p.screenshot({path:join(out,'map-'+mode+'-'+label+'.jpg'),quality:90});
    };
    // Sample the map only, excluding the moving arrow and controls.
    const picture=()=>p.locator('#minimap canvas').evaluate(canvas=>{
      const tile=document.createElement('canvas');
      tile.width=tile.height=24;
      const g=tile.getContext('2d');
      g.drawImage(canvas,0,0,24,24);
      return [...new Uint32Array(g.getImageData(0,0,24,24).data.buffer)];
    });
    await p.goto(pathToFileURL(resolve('Fernfall-Alices-Wilds.html')).href);
    await p.locator('#loading').waitFor({state:'hidden',timeout:60000});
    await check('home');
    const start=await scale();
    assert(new Set(await picture()).size>30,'Expected a painted map');
    assert(start>0);
    await press('#mapIn');assert.equal(await scale(),start/2);
    await press('#mapOut');assert.equal(await scale(),start);
    if(mobile){
      await p.setViewportSize({width:390,height:844});await check('portrait');
      await press('#mapOut');assert.equal(await scale(),start*2);
      await press('#mapIn');assert.equal(await scale(),start);
      await p.setViewportSize(viewport);
    }else{
      await p.keyboard.press('Equal');assert.equal(await scale(),start/2);
      await p.keyboard.press('Minus');assert.equal(await scale(),start);
    }
    for(const id of ['#mapOut','#mapIn']){
      for(let i=0;i<16&&await p.isEnabled(id);i++)await press(id);
      assert(await p.isDisabled(id),'Missing zoom limit on '+id);
    }
    await press('#mapOut');
    await check('zoom');
    const zoom=await scale(),home=await picture();
    await press('#mapFace');
    assert(await p.isVisible('#atlas'),'A single tap should open the atlas without choosing a destination');
    assert.match(await p.innerText('#atlas output'),/Seed 7321/);
    await press('#atlas nav button:nth-child(2)');
    await p.locator('#atlas').waitFor({state:'hidden'});
    await check('travel');
    assert.equal(await scale(),zoom);
    const away=await picture();
    assert(new Set(away).size>30&&away.some((v,i)=>v!==home[i]),'Map did not follow atlas travel');
    await press('#openAtlas');await press('#atlas nav button:first-child');
    await press('#beRex');await p.locator('#view').waitFor({state:'visible'});
    await check('rex');
    const angle=await heading();
    await press('#view');await check('side');
    assert.equal(await heading(),angle,'Camera change rotated the dinosaur marker');
    await p.keyboard.down('d');
    await p.waitForFunction(a=>document.getElementById('mapArrow').style.transform!==a,angle);
    await p.keyboard.up('d');
    const map=p.locator('#minimap canvas'),before=await map.boundingBox();
    await p.keyboard.down('w');
    await p.waitForFunction(({x,y})=>{
      const rect=document.querySelector('#minimap canvas').getBoundingClientRect();
      return Math.hypot(rect.x-x,rect.y-y)>.4;
    },before);
    await p.keyboard.up('w');
    await press('#menu');await press('#showMap');await press('#resume');
    assert(await p.isHidden('#minimap'));
    await press('#menu');await press('#showMap');await press('#runFlight');
    await p.locator('#trial').waitFor({state:'visible'});
    assert(await p.isHidden('#minimap'));
    await press('#stopFlight');await press('#resume');
    await check('restored');assert.equal(await scale(),zoom);
    assert.deepEqual(errors,[]);
    await p.close();
    console.log(mode,'corner map, zoom, atlas travel, dinosaur heading and visibility passed');
  }
}finally{await browser.close();}
