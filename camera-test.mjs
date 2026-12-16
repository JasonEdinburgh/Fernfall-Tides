import assert from 'node:assert/strict';
import * as T from 'three';
import {createPlayer} from './src/sidestep/player.js';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';

// Same controller, ground and camera as the game. Footprint decals do not
// need a real canvas in a numerical replay.
globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  return {getContext:()=>({beginPath(){},ellipse(){},fill(){}})};
}};
const {abs,max,PI}=Math;
const run={forward:1,fast:true};
for(const mobile of [false,true]){
  const terrain=createField(7321),hydro=createHydro(terrain);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,mobile?390/844:1.8,.087,6700);
  const player=createPlayer({scene,camera,terrain,hydro,mobile}),actor=player.actor;
  function drive(title,x,z,yaw,seconds,controls,hz=60,maxTurn=2.35){
    assert(player.enter(x,z,yaw));
    const previous=camera.position.clone(),q=camera.quaternion.clone(),hip=new T.Vector3();
    let rise=0,turn=0,travel=0,fov=camera.fov,change=0,fastFrames=0;
    for(let i=0;i<seconds*hz;i++){
      player.update(1/hz,controls(i/hz));
      const p=camera.position;
      assert(camera.matrixWorld.elements.every(Number.isFinite));
      const d=p.distanceTo(previous);
      rise=max(rise,abs(p.y-previous.y));
      turn=max(turn,q.angleTo(camera.quaternion)*180/PI);
      travel=max(travel,d);change=max(change,abs(camera.fov-fov));
      assert(terrain.density(p.x,p.y,p.z)<0,title+' entered ground at '+i);
      hip.set(actor.x,player.state.base+2.6,actor.z).project(camera);
      assert(abs(hip.x)<.94&&abs(hip.y)<.94&&hip.z<1,title+' out of frame at '+i);
      if(hz===144&&actor.speed>18){
        fastFrames++;assert(d>.06&&d<.20,'Uneven step at high refresh rate');
      }
      fov=camera.fov;q.copy(camera.quaternion);previous.copy(p);
    }
    if(hz===144)assert(fastFrames>200);
    console.log(mobile?'portrait':'landscape',title,'peak rise',rise.toFixed(3),'m, turn',turn.toFixed(2),'degrees');
    assert(change<.8,title+' abrupt FOV change');
    assert(rise<.65&&travel<1.10&&turn<maxTurn,title+' abrupt camera movement');
    return {rise,turn};
  }
  // With the old forward collision origin, the eye jumped 3.88 m in a
  // single frame at 16.55 s, with a 13.3 degree pitch change the frame before.
  const shore=drive('lagoon turn',0,43,0,20,()=>({...run,turn:.2}));
  assert(shore.rise<.25&&shore.turn<1);
  drive('meadow',-896,383,-.68,16,()=>run);
  drive('hills',-917,381,PI,15,()=>run);
  drive('high refresh',-917,381,PI,8,()=>run,144);
  drive('turns',-896,383,-.68,24,t=>({...run,turn:Math.floor(t/2)%2?1:-.5}));
  drive('dive and surface',0,43,0,11,t=>t<5?run:t<7?{dive:true}:t<8?{rise:true}:{});
  drive('arch passage',17,-10,0,14,()=>({forward:1}));
  // Jump off the roof. The eye must clear the top even as the feet
  // switch to using the floor below. Allow the steeper diving angle.
  drive('arch drop',17,-30,0,7,()=>({forward:1}),60,4.2);
  for(const angle of [1,2.5])
    drive('ravine '+angle,-896,383,angle,16,t=>t<13?run:{forward:-1});
  // A parked player can orbit indefinitely. When moving the automatic
  // return must respect a held pointer and preserve the wheel zoom.
  assert(player.enter(-896,383,-.68));
  const tick=(n,input={})=>{for(let i=0;i<n;i++)player.update(1/60,input);};
  const angle=()=>{
    const c=camera.position;
    return abs(Math.atan2(actor.z-c.z,actor.x-c.x)-actor.a);
  };
  player.zoom(1.25);player.look(160,0);tick(150);assert(angle()>1);
  player.holdOrbit(true);tick(90,{forward:1});assert(angle()>1);
  player.holdOrbit(false);tick(140,{forward:1});assert(angle()<.02);
  player.cycle();tick(150,{forward:1});assert(angle()>1);
  player.reset();assert(angle()<.02);
  player.leave();
}
