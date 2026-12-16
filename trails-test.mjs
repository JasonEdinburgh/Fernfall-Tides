// After npm run build, run node trails-test.mjs and node trails-test.mjs touch.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const mobile=process.argv.includes('touch');
const url=pathToFileURL(resolve('Fernfall-Alices-Wilds.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  const errors=[];
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1366,height:768},
    hasTouch:mobile,isMobile:mobile});
  page.setDefaultTimeout(30000);
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())});
  page.on('pageerror',err=>errors.push(String(err)));
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('external request')});
  const press=id=>mobile?page.tap(id):page.click(id);
  // The compact landscape panel covers its launcher. Tap the view to dismiss.
  const dismiss=()=>mobile?page.touchscreen.tap(615,211):press('#skyClock');
  const shot=label=>page.screenshot({path:(mobile?'trails-touch-':'trails-')+label+'.jpg',
    type:'jpeg',quality:94,style:'body > :not(#world):not(#shade){visibility:hidden!important}'});

  // Observe the real skin and its joints from the game's extension hook.
  // The recorded time is simulation time so slow machines get a full stride.
  await page.addInitScript(()=>{
    const set=window.setTimeout;
    window.setTimeout=function(fn,...args){
      if(args[0]===70&&typeof myGame==='function'&&!window.watchTrails){
        const orig=myGame;
        window.watchTrails={first:{},rain:{},last:{},frames:0,failures:[]};
        myGame=function(opts){
          const run=orig(opts),state=window.watchTrails;
          const {scene,camera,THREE:T,weather,terrain}=opts;
          const read=()=>{
            const poses={};
            for(let i=1;i<=3;i++){
              const animal=scene.getObjectByName('Lagoon sauropod '+i);
              if(!animal?.isSkinnedMesh||!animal.visible)continue;
              const bones=animal.skeleton.bones;
              const pos=animal.getWorldPosition(new T.Vector3());
              const onScreen=bones.some(b=>b.getWorldPosition(new T.Vector3()).project(camera)
                .toArray().every(n=>Math.abs(n)<1));
              const joints=bones.map(b=>b.quaternion.toArray());
              if(![...pos.toArray(),...joints.flat(),...animal.skeleton.boneMatrices].every(Number.isFinite))
                state.failures.push('Invalid skeleton '+i);
              poses[i]={x:pos.x,y:pos.y,z:pos.z,onScreen,joints};
            }
            return poses;
          };
          window.meadowView=()=>{
            const walkers=[1,2].map(n=>scene.getObjectByName('Meadow sauropod '+n));
            const x=-898,z=367+13*Math.sqrt(.75);
            const uv=new T.Vector3(x,terrain.height(x,z),z).project(camera);
            return {positions:walkers.filter(a=>a.visible).map(a=>a.position.toArray()),
              target:[(1+uv.x)*innerWidth/2,(1-uv.y)*innerHeight/2],edits:terrain.history};
          };
          window.readTrails=()=>({poses:read(),time:weather.time,hour:weather.hour,rain:weather.rain,
            frames:state.frames,edits:terrain.history.length});
          function measure(records,id,pose){
            const r=records[id]??={origin:pose,distance:0,visibleDistance:0,changed:0};
            const dist=Math.hypot(pose.x-r.origin.x,pose.z-r.origin.z);
            r.distance=Math.max(r.distance,dist);
            if(pose.onScreen)r.visibleDistance=Math.max(r.visibleDistance,dist);
            // Count moving joints using the absolute quaternion dot product
            // to avoid reporting a change when only the sign flipped.
            const changed=pose.joints.filter((q,j)=>{
              const dot=q.reduce((sum,n,k)=>sum+n*r.origin.joints[j][k],0);
              return Math.abs(dot)<.99995;
            }).length;
            r.changed=Math.max(r.changed,changed);
          }
          return (time,dt)=>{
            run?.(time,dt);
            const poses=read();
            for(const [id,p] of Object.entries(poses)){
              if(time<=6)measure(state.first,id,p);
              if(weather.rain>.6)measure(state.rain,id,p);
              const prev=state.last[id];
              if(prev&&Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)>.1+dt*5)
                state.failures.push('Discontinuous position for animal '+id+' at '+time);
            }
            state.last=poses;state.frames++;
          };
        };
      }
      return set(fn,...args);
    };
  });
  await page.goto(url);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  assert.equal(page.url(),url);
  assert.equal(await page.title(),'Fernfall Tides · Alice’s Wilds');
  assert(await page.locator('#world').isVisible());
  const state=()=>page.evaluate(()=>readTrails());
  const advance=async seconds=>{
    const from=(await state()).time;
    await page.waitForFunction(t=>readTrails().time>=t,from+seconds);
  };
  assert(Object.keys((await state()).poses).length,'No rigged lagoon animals');
  await advance(.6);await shot('lagoon');
  await press('#skyClock');await press('[data-hour="17.8"]');await dismiss();
  await advance(.85);
  assert.equal((await state()).hour,17.8);
  await shot('sunset');
  await press('#skyClock');await press('[data-hour="12"]');
  await press('[data-weather="here"]');await dismiss();
  await page.waitForFunction(()=>readTrails().rain>.6);
  await advance(1.15);await shot('rain');
  await advance(1.8);
  await page.waitForFunction(()=>readTrails().time>=6);
  const motion=await page.evaluate(()=>{
    const summary=record=>Object.values(record).map(({distance,visibleDistance,changed})=>({
      distance,visibleDistance,changed}));
    return {start:summary(watchTrails.first),rain:summary(watchTrails.rain)};
  });
  console.log(mobile?'touch':'desktop',motion);
  assert(motion.start.some(p=>p.visibleDistance>.25&&p.changed>=4),'No visible walk in first six seconds');
  assert(motion.rain.some(p=>p.distance>.1&&p.changed>=4),'No walk during rain');
  await press('#menu');await page.locator('#settings').waitFor({state:'visible'});
  const paused=await state();
  await page.waitForTimeout(600);
  assert.deepEqual(await state(),paused,'Weather or skeleton advanced while paused');
  await press('#resume');await advance(.25);
  assert((await state()).frames>paused.frames);
  await press('#skyClock');await press('[data-weather="clear"]');await dismiss();
  await page.waitForFunction(()=>readTrails().rain<.01);
  await press('#sculpt');await press('#build');
  // A low ledge by the player's feet, away from the lagoon herd.
  if(mobile)await page.touchscreen.tap(427,300);
  else await page.mouse.click(683,700);
  assert.equal((await state()).edits,1);
  await press('#undo');assert.equal((await state()).edits,0);
  await press('#done');await advance(.25);
  assert.deepEqual(Object.keys((await state()).poses),Object.keys(paused.poses));
  assert.deepEqual(await page.evaluate(()=>watchTrails.failures.slice(0,5)),[]);
  // Use the real brush button and raycast to break a route by the meadow.
  if(!mobile){
    await press('#openAtlas');
    await page.getByRole('button',{name:/Flower meadow/}).click();
    await advance(.35);
    const meadow=()=>page.evaluate(()=>meadowView());
    const {target,positions}=await meadow();
    assert.equal(positions.length,2);
    await shot('meadow');
    await press('#sculpt');await press('#dig');await page.mouse.click(...target);
    const {edits}=await meadow();assert.equal(edits.length,1);
    assert(Math.abs(edits[0].x+898)<.6);
    await advance(9);
    const halted=(await meadow()).positions;
    await advance(.65);
    assert.deepEqual((await meadow()).positions[0],halted[0]);
    assert.notDeepEqual((await meadow()).positions[1],halted[1]);
    await shot('cut');
    await press('#undo');await advance(1);
    assert.notDeepEqual((await meadow()).positions[0],halted[0]);
    await press('#done');
    await press('#openAtlas');await page.getByRole('button',{name:/Home lagoon/}).click();
    await advance(.3);
    assert.equal(Object.keys((await state()).poses).length,3);
    console.log('Meadow brush, stopped walker, undo, return home passed.');
  }
  assert.deepEqual(errors,[]);
  console.log('Walking, weather, pause, edit and undo passed.');
}finally{await browser.close();}
