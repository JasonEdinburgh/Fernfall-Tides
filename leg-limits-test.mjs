import assert from 'node:assert/strict';
import * as T from 'three';
import {rig} from './src/sidestep/rig.js';
import {walkingGround} from './src/sidestep/ground.js';
import {arena} from './src/sidestep/arena.js';
import {gait} from './src/sidestep/motion.js';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';
import {areaEntry} from './src/earthworks.js';

const terrain=createField(7321),world=walkingGround(terrain,createHydro(terrain));
const body=rig(world),sim=arena(world),actor=sim.actors[0],motion=gait(world);
const run={forward:1,fast:true},walk={forward:1};
const down=new T.Vector3(0,-1,0),deg=180/Math.PI;
// Physics stays at 120 Hz. Exercise the same per-draw recovery limit on
// displays that draw only every second or fourth simulation state.
const hz=Number(process.argv[2]??120);
assert([30,60,120].includes(hz));
const every=120/hz;
console.log('Leg poses at',hz,'Hz');

// Measure actual rendered bone positions on the original seed, including
// the steep drop at full speed roughly eight seconds into Meadow run.
function sequence(name,x,z,yaw,...stages){
  const at=world.startAt(x,z,-Math.PI/2-yaw);
  assert(at);sim.reset(at);motion.reset(actor);
  let frame=0,peakSpeed=0,maxReach=0,maxThigh=0,maxStep=0,plants=0,intended=0;
  const previous=[];
  for(const [seconds,input] of stages)for(let i=0;i<seconds*120;i++){
    world.follow(actor.y);sim.tick(1/120,input);
    const state=motion.tick(1/120,actor);frame++;
    if(frame%every)continue;
    peakSpeed=Math.max(peakSpeed,actor.speed);
    intended+=state.legs.filter(p=>p.planted).length;
    const targets=body.pose(state,actor);
    if(name==='switchbacks'){
      const before=body.feet.map(f=>f.lower.quaternion.clone());
      body.pose(state,actor);
      body.feet.forEach((f,i)=>assert(Math.abs(f.lower.quaternion.dot(before[i]))>.999999,'Repeat frame moved a joint'));
    }
    for(const [j,leg] of body.feet.entries()){
      const joints=[leg.upper,leg.lower,leg.meta,leg.sole];
      const points=joints.map(b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld));
      const [a,b,c]=points.slice(1).map((p,k)=>p.clone().sub(points[k]));
      const where=name+' frame '+frame+' '+leg.label;
      for(const [k,length] of [leg.la,leg.lb,leg.lc].entries()){
        assert(Math.abs(points[k].distanceTo(points[k+1])-length)<1e-6,'Bone length changed '+where);
      }
      if(previous[j])for(const [k,bone] of joints.entries()){
        const cos=Math.abs(bone.quaternion.dot(previous[j][k]));
        maxStep=Math.max(maxStep,2*Math.acos(Math.min(1,cos))*deg);
      }
      previous[j]=joints.map(b=>b.quaternion.clone());
      // Tumbles use a separate loose-limb animation through recovery.
      if(actor.fall)continue;
      maxReach=Math.max(maxReach,points[0].distanceTo(points[2]));
      maxThigh=Math.max(maxThigh,a.angleTo(down)*deg);
      const bend=a.angleTo(b)*deg;
      assert(bend>20&&bend<140,'Knee folded or locked '+where);
      assert(b.angleTo(c)*deg<150,'Hock folded '+where);
      if(state.legs[j].planted){
        const {pad,orientation}=targets[j];
        const ball=new T.Vector3(0,.15,0).applyQuaternion(orientation).add(pad).applyMatrix4(body.skin.matrixWorld);
        assert(points[3].distanceTo(ball)<.001,'Lost toe contact '+where);
        plants++;
      }
    }
  }
  assert(plants>.95*intended&&maxReach<3.066&&maxThigh<90&&maxStep<Math.min(51,every*23),name+' exceeded leg limits');
  if(name==='wilds'||name==='charge')assert.equal(peakSpeed,19);
  console.log(name,plants,'contacts, max thigh',maxThigh.toFixed(1),'deg, largest joint step',maxStep.toFixed(1),'deg');
}
sequence('charge',-917,381,Math.PI,[15,run],[3,{forward:-1}]);
sequence('wilds',-896,383,-.68,[16,run],[3,{forward:-1}]);
sequence('turns',-896,383,-.68,[5,run],[4,{...run,turn:1}],[4,{...run,turn:-1}],[2,{forward:-1}],[2,{turn:1}]);
sequence('shuffle',-896,383,-.68,[.7,{side:-1}],[1,{side:1}],[1,walk],[1,{...walk,side:-1}],[2,{...walk,turn:1}],[2,{...walk,turn:-1}],[2,{}]);
sequence('swim',0,43,0,[5,run],[1.5,{}],[2,{dive:true}],[2,{rise:true}],[14,{forward:-1}]);
sequence('cliff',58,-20,-Math.PI,[2.8,walk],[4,{}]);
sequence('lagoon',0,43,0,[5,{...run,turn:.3}],[3,run],[2,{...run,turn:-1}]);
sequence('bank',0,43,0,[20,{...run,turn:.2}]);
sequence('switchbacks',-896,383,-.68,...Array.from({length:12},(_,i)=>[2,{...run,turn:i%2?1:-.5}]));
for(const yaw of [.5,1,1.5,2,2.5,-.5,-1.5,-2,-2.5,-3]){
  sequence('meadow '+yaw,-896,383,yaw,[13,run],[3,{forward:-1}]);
}
const y=terrain.height(-917,411);
terrain.edit(...areaEntry('wall',{x:-930,y,z:411},{x:-905,y,z:411},9,2));world.invalidate();
sequence('wall',-917,381,Math.PI,[5.8,run],[3,{forward:-1}]);
