// node herd-test.mjs — exercise the actual skins, footfalls and meadow field.
import assert from 'node:assert/strict';
import {Scene,MeshStandardMaterial,Vector3} from 'three';
import {createField} from './src/field.js';
import {createFauna,grazers} from './src/fauna.js';
import {createGrazer} from './src/herd.js';

for(const mobile of [false,true]){
  const field=createField(7321,mobile);
  const fauna=createFauna(new Scene(),field,{mobile});
  const family=fauna.herd.slice(-4);
  const rex={x:-896,z:383,a:-.89,y:19,vx:0,vz:0,speed:0,roar:false};
  const camera={position:rex},dt=mobile?1/30:1/60;
  const c=Math.cos(rex.a),s=Math.sin(rex.a);
  const side=m=>c*(m.z-383)-s*(m.x+896);
  let time=0;
  function tick(threat=rex){
    time+=dt;
    fauna.update(time,camera,dt,threat);
    for(const m of family){
      assert(m.skin.visible);
      assert(Math.abs(m.y-field.height(m.x,m.z))<.8);
      assert(m.skin.skeleton.bones.every(b=>b.quaternion.toArray().every(Number.isFinite)));
    }
  }
  for(let i=0;i<2/dt;i++)tick();
  assert(family.every(m=>!m.speed&&!m.panic&&!m.hoof),'grazers bolt at rest');
  for(let i=0;i<3/dt;i++){
    rex.speed+=dt*5;rex.vx=c*rex.speed;rex.vz=s*rex.speed;
    rex.x+=dt*rex.vx;rex.z+=dt*rex.vz;rex.y=field.height(rex.x,rex.z);
    tick();
  }
  for(const [i,m] of family.entries()){
    assert(m.panic>.9&&m.speed>4&&m.hoof>5,'missed the charge');
    assert(Math.abs(m.hoofY-field.height(m.hoofX,m.hoofZ))<1e-6);
    assert(Math.sign(side(grazers[i]))*side(m)>Math.abs(side(grazers[i]))+2,'failed to split');
  }
  assert(fauna.herd.slice(3,5).some(m=>m.panic>.5),'meadow walkers missed the charge');
  const paused=family.map(m=>[m.x,m.z,m.panic,m.hoof]);
  fauna.update(time,camera,0,rex);
  assert.deepEqual(family.map(m=>[m.x,m.z,m.panic,m.hoof]),paused);
  for(let i=0;i<55/dt;i++)tick(null);
  assert(family.every(m=>!m.panic&&m.speed<.1),'failed to settle');
  Object.assign(rex,{x:-16,z:17,y:3,vx:0,vz:0,speed:0,roar:true});
  fauna.update(time,camera,dt,rex);
  assert(fauna.herd.slice(0,3).every(m=>m.panic>0),'lagoon walkers missed roar');
  console.log(mobile?'touch':'desktop','charge, grounded feet, split, pause, recovery and lagoon passed');
}

const field=createField(7321);
const route=grazers[0],material=new MeshStandardMaterial();
const runner=createGrazer(field,route,true,material,0);
const rex={x:-896,z:383,a:-.89,y:19,vx:0,vz:0,speed:0,roar:true};
let pads=[],slip=0;
for(let frame=0;frame<60*6;frame++){
  runner.update(frame/60,rex,1/60,rex,[]);
  rex.roar=false;
  for(const [i,f] of runner.rig.feet.entries()){
    const pad=new Vector3(0,-runner.rig.ankleY,0).applyMatrix4(f.sole.matrixWorld);
    if(f.planted&&pads[i])slip=Math.max(slip,pad.distanceTo(pads[i]));
    pads[i]=f.planted?pad:null;
    assert(f.reachError<1e-6);
  }
}
assert(slip<1e-6&&runner.member.hoof>15,'a single roar should start a grounded run');
for(const cliff of [false,true]){
  const terrain={height:x=>cliff&&x>5?9:0};
  const hydro={waterAt:x=>!cliff&&x>5?{level:3}:null};
  const walker=createGrazer(terrain,{...route,x:0,z:0,a:0},true,material,0,hydro);
  const threat={...rex,x:-3,z:0,y:0,a:0};
  for(let frame=0;frame<180;frame++){
    walker.update(frame/30,threat,1/30,threat,[]);
    assert(walker.member.x<5&&walker.member.hoofX<5);
  }
  assert(walker.member.hoof>0);
}
console.log('Roar, cliff and water avoidance passed. Maximum pad slip',slip,'m');
