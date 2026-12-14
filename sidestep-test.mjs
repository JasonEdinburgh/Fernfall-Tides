import assert from 'node:assert/strict';
import * as T from 'three';
import {createPlayer} from './src/sidestep/player.js';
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
  assert(p.z>24&&p.z<26&&p.speed<.1,'Stops in the lagoon shallows');
  tick(75,{forward:-1});
  assert(p.z>26,'Can back out of the water');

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
  tick(900,run);
  assert(Math.abs(player.speed-19)<.01&&p.z>622,'Meadow charge');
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
  hydro.pour(0,35,3);tick(240,walk);
  assert(p.z>=37.9&&p.z<38.2,'Detects poured water above sea level');
  player.leave();
  assert(!player.active&&!player.skin.visible);
  assert.equal(camera.fov,mobile?79:64);
  console.log('Sidestep passed',mobile?'touch geometry':'desktop geometry');
}
