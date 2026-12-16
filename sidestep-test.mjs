import assert from 'node:assert/strict';
import * as T from 'three';
import {createPlayer} from './src/sidestep/player.js';
import {draft} from './src/sidestep/ground.js';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';
import {areaEntry,roundEntry} from './src/earthworks.js';

// Only the footprint decal uses a canvas. No rendering is needed for the
// numerical checks on the actual field, water, bones, controller and camera.
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  return {getContext:()=>({beginPath(){},ellipse(){},fill(){}})};
}};

for(const mobile of [false,true]){
  const terrain=createField(7321),hydro=createHydro(terrain);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,mobile?.61:1.8,.087,6700);
  const player=createPlayer({scene,camera,terrain,hydro,mobile});
  const p=player.actor,walk={forward:1},run={forward:1,fast:true};
  const tick=(n,input={})=>{
    for(let i=0;i<n;i++){
      player.update(1/60,input);
      assert(camera.matrixWorld.elements.every(Number.isFinite));
      assert(player.skin.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)));
    }
  };
  assert(!player.active);
  assert(player.enter(0,43,0));
  assert(player.active);
  assert(player.roar()&&!player.roar());
  const jaw=player.skin.skeleton.bones.find(b=>b.name==='Jaw');
  tick(30);assert(jaw.rotation.z<-.3);
  const heading=p.a;
  player.update(1/360,{side:1});tick(68);
  assert(p.x>.65&&p.x<.83&&Math.abs(p.a-heading)<.001);
  assert(player.reset());
  tick(480,walk);
  assert(p.z<24&&p.depth>.9&&!p.swimming&&player.pace==='Wading');
  tick(120,{forward:-1});
  assert(p.z>26&&!p.depth,'Can back out of the water');

  // Follow the same path through the original 2.2 m channel and up
  // the other bank. The old ankle-depth barrier stopped at z = 455.8.
  assert(player.enter(-789,450,Math.PI));
  tick(240,walk);
  assert(Math.abs(p.depth-2.2)<.01&&!p.swimming&&p.speed>1&&p.speed<2.5);
  // The climb out of the channel costs a fraction of a stride.
  tick(255,walk);
  assert(p.z>468&&p.depth===0&&!p.fall);

  // Keep the dry deck and its open passage independent.
  assert(player.enter(17,-30,0));
  assert(p.y>20&&p.waterY===null);
  assert(player.enter(17,-10,0));
  tick(510,walk);
  assert(Math.abs(p.z+30)<.2&&p.swimming&&p.y<0&&p.waterY===0);
  tick(240,walk);assert(p.z<-40&&p.swimming);

  assert(player.enter(0,43,0));
  tick(300,run);tick(90);
  assert(p.swimming&&Math.abs(p.y+draft)<.01&&p.speed<.01);
  assert(player.state.legs.every(s=>!s.planted));
  tick(60,{dive:true});tick(60);
  assert(p.dive>1.3&&camera.position.y<0,'Dive under the lagoon');
  player.cycle();player.cycle();tick(60);
  assert(camera.position.y<0,'Submerged first-person camera');
  tick(60,{rise:true});tick(60);
  assert(p.dive<.01&&camera.position.y>0);
  tick(840,{forward:-1});
  assert(p.z>26&&!p.swimming&&p.waterY===null);

  // Spawn afloat over a deep bed, turn, dive, maintain depth, then
  // surface and go ashore without ever standing on the deep seabed.
  assert(player.enter(0,130,0));
  assert(p.depth>7&&p.swimming&&Math.abs(p.y+draft)<.01);
  const initial=p.a;
  tick(30,{turn:1});assert(p.a>initial+.3);
  assert(player.reset());
  tick(60,{dive:true});tick(60);
  const held=p.dive;
  tick(60,walk);
  assert(held>3&&Math.abs(p.dive-held)<.02&&p.z<129);
  tick(120,{rise:true});assert(Math.abs(p.y+draft)<.01);
  tick(1080,walk);
  assert(!p.swimming&&p.waterY===null&&p.z<85);

  for(let mode=1;mode<=4;mode++){
    player.cycle();assert.equal(player.viewMode,mode%4);
    player.look(-90,12);player.zoom(1.05);tick(12);
    player.recenter();
  }
  player.inspect();tick(2);assert(player.inspecting);
  player.inspect();player.slow();
  const time=player.state.time;
  tick(60);assert(Math.abs(player.state.time-time-.5)<.01);
  player.slow();
  const coat=player.skin.geometry.attributes.color.array;
  const amber=coat.slice();
  player.paint(168);assert(coat.some((v,i)=>v!==amber[i]));
  player.paint(0);assert.deepEqual(coat,amber);

  assert(player.enter(-917,381,Math.PI));
  // Compare fixed places on the same hill. A slower climb changes the
  // distance reached in 15 seconds, so a stopwatch cannot locate the crest.
  function runTo(z){
    for(let i=0;p.z<z&&i<600;i++)tick(1,run);
    assert(p.z>=z&&!p.air&&!p.fall,'Meadow charge blocked before '+z);
    return player.speed;
  }
  const approach=runTo(452),climbing=runTo(517),downhill=runTo(590);
  assert(approach>18.8&&climbing>6&&climbing<approach*.75&&downhill>18.95);
  console.log('Meadow speeds (m/s)',{approach,climbing,downhill});
  runTo(622);
  // Brake on the meadow before the slope drops away.
  player.reset();tick(300,run);
  const end=p.z;
  tick(90,{forward:-1});
  assert(p.z>end&&p.speed<7,'Hard braking');

  assert(player.enter(58,-20,-Math.PI));player.cycle();
  const top=p.y;
  let phases=new Set(),roll=0;
  for(let i=0;i<380;i++){
    tick(1,phases.has('Falling')?{}:walk);
    phases.add(player.pace);roll=Math.max(roll,Math.abs(p.fall?.roll??0));
  }
  for(const name of ['Falling','Tumbling','Rising'])assert(phases.has(name));
  assert.equal(player.pace,'At rest');
  assert(roll>1&&top-p.y>9&&player.state.legs.every(s=>s.planted));

  const at=(x,z)=>({x,z,y:terrain.height(x,z)});
  function stamp(entry){
    terrain.edit(...entry);hydro.refresh(...entry);player.invalidate();
  }
  function undo(){
    const e=terrain.undo();hydro.refresh(e.x,e.y,e.z,e.radius,!e.add,e.shape);player.invalidate();
  }
  // Cross both banks of a hill and a dip on foot with the default brush.
  for(const kind of ['raise','lower']){
    const x=-917,z=401,base=terrain.height(x,z);
    for(let i=0;i<3;i++)stamp(roundEntry(kind,at(x,z),12,1));
    assert(player.enter(x,381,Math.PI));
    tick(480,walk);
    assert(!p.fall&&Math.abs(p.z-z)<2);
    assert(Math.abs(p.y-base-(kind==='raise'?3:-3))<.02);
    tick(420,walk);
    assert(!p.fall&&p.z>z+12,'T. rex could not cross the tapered bank');
    undo();undo();undo();
  }
  assert(player.enter(0,43,0));
  stamp(areaEntry('wall',at(-5,34),at(5,34),9,2));
  tick(240,walk);assert(p.z>39,'Stopped by the wall');
  undo();tick(120,walk);assert(p.z<36,'Undo releases the path');
  stamp(areaEntry('level',at(-5,32),at(5,50),0,0));player.reset();
  const flat=p.y;
  stamp(areaEntry('raise',at(-4,36),at(4,39),.66,0));
  tick(180,walk);
  assert(Math.abs(p.y-flat-.66)<.02,'Stepped onto a sculpted terrace');
  undo();undo();player.reset();
  hydro.pour(0,35,3);tick(180,walk);
  assert(p.waterY>8&&p.swimming&&p.y>6,'Floats in poured water above sea level');
  for(let i=0;i<180;i++){hydro.advance(1/60);tick(1);}
  assert(!p.swimming&&Math.abs(p.y-terrain.height(p.x,p.z))<.02,'Regains footing as water drains');

  // Running over a high ledge still tumbles. In deep water the animal
  // rights itself at the surface before reaching the bottom.
  stamp(areaEntry('level',{x:-8,z:110,y:10},{x:8,z:120},0,0));
  assert(player.enter(0,114,Math.PI));
  tick(180,walk);assert(p.air&&p.fall);
  tick(120,walk);
  assert(p.swimming&&!p.fall&&!p.air&&Math.abs(p.y+draft)<.1&&p.depth>7);
  player.leave();
  assert(!player.active&&!player.skin.visible);
  assert.equal(camera.fov,mobile?79:64);
  console.log('Sidestep passed',mobile?'touch geometry':'desktop geometry');
}
