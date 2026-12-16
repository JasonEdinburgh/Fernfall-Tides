// Run with node ground-cover-test.mjs. Only atlas painting is stubbed.
// The terrain sampler, sculpting, flow solver and instance buffers are real.
import assert from 'node:assert/strict';
import * as T from 'three';
import {createField} from './src/field.js';
import {createFlora} from './src/flora.js';
import {createHydro} from './src/hydro.js';
import {profile} from './src/quality.js';

const brush=new Proxy({}, {get:()=>()=>brush});
globalThis.document={createElement:()=>({getContext:()=>brush})};

function nearest(mesh,x,z){
  const a=mesh.instanceMatrix.array;
  let best=Infinity,index=-1;
  for(let i=0;i<mesh.count;i++){
    const d=(a[i*16+12]-x)**2+(a[i*16+14]-z)**2;
    if(d<best){best=d;index=i;}
  }
  assert(best<1,'Expected a close grass clump');
  return Array.from(a.slice(index*16,(index+1)*16));
}

for(const mobile of [false,true]){
  const seed=7321,terrain=createField(seed),hydro=createHydro(terrain);
  const camera=new T.PerspectiveCamera(),detail=profile(mobile);
  const flora=createFlora(new T.Scene(),terrain,{seed,hydro,mobile,detail});
  const mesh=name=>flora.group.getObjectByName(name);
  const grassAt=(x,z)=>nearest(mesh('Meadow blades'),x,z);
  const detailAt=(x,z)=>nearest(mesh('Fine meadow blades'),x,z);
  camera.position.set(0,8,43);
  flora.update(0,camera);
  assert(mesh('thicket').count>0);
  const count=mesh('Meadow blades').count;
  const before=grassAt(0,42);
  const [x,y,z]=before.slice(12),radius=1.9;
  assert.deepEqual(detailAt(x,z),before,'Both blade layers share the same roots');
  const dig=()=>{
    assert(terrain.edit(x,y,z,radius,false));
    hydro.refresh(x,y,z,radius,false);
    flora.refresh(x,z,radius);
  };
  const undo=()=>{
    assert(terrain.undo());
    hydro.refresh(x,y,z,radius,true);
    flora.refresh(x,z,radius);
  };
  dig();
  flora.update(1,camera);
  assert(grassAt(x,z)[13]<y-.3,'Roots must follow the cut');
  assert.deepEqual(detailAt(x,z),grassAt(x,z),'Fine grass must follow the cut too');
  undo();
  flora.update(2,camera);
  assert.deepEqual(grassAt(x,z),before,'Undo should restore the original pose');

  camera.position.set(-906,6,367);
  flora.update(3,camera);
  assert(mesh('wildflower').count>0);
  camera.position.set(0,8,43);
  flora.update(4,camera);
  assert.deepEqual(grassAt(x,z),before,'Travel must regenerate the same clump');
  flora.setDetail({...detail,treeDensity:0});
  flora.update(4.5,camera);
  assert.deepEqual(grassAt(x,z),before,'Tree density must leave grass in place');

  assert(hydro.pour(x,z,1.3)>0);
  flora.update(5,camera);
  assert(hydro.waterAt(x,y+.22,z)?.level>y+.22);
  assert(grassAt(x,z)[5]<.01,'A deep pour must suppress the blades');
  assert(detailAt(x,z)[5]<.01,'A deep pour must suppress the fine blades');
  for(let i=0;i<45;i++)hydro.advance(.097);
  flora.update(9.5,camera);
  assert.deepEqual(grassAt(x,z),before,'Grass should return after drainage');

  // Edits can also change the shape of an existing flow patch.
  dig();
  assert(hydro.pour(x,z,1.3)>0);
  flora.update(10,camera);
  assert(grassAt(x,z)[5]<.01);
  undo();
  for(let i=0;i<70;i++)hydro.advance(.097);
  flora.update(17,camera);
  assert.deepEqual(grassAt(x,z),before,'Undo and drainage must restore the clump');
  assert.deepEqual(detailAt(x,z),before,'Drainage must restore the fine blades');

  // A 24 m chase camera should still leave a dense strip in front of Rex.
  camera.position.set(-896,20,407);
  flora.focusRex(new T.Vector3(-896,20,383));
  const range=blades=>flora.setDetail({...detail,blades});
  range(55);
  flora.update(18,camera);
  const long=mesh('Meadow blades'),fine=mesh('Fine meadow blades');
  assert(long.geometry.index.count<fine.geometry.index.count,'Distance blades must cost fewer triangles');
  const shader={...T.ShaderLib.lambert,uniforms:{}};
  long.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.fadeRanges.value.w,55,'Use the requested fade distance on the GPU');
  assert.deepEqual(shader.uniforms.grassAnchor.value.toArray(),[-896,383]);
  const close=grassAt(-896,374),ahead=grassAt(-896,344);
  assert.deepEqual(detailAt(-896,374),close,'Keep detailed blades ahead of Rex');
  assert.throws(()=>grassAt(-836,323),/Expected a close grass clump/);
  const loaded=long.count,nearby=fine.count;
  range(100);
  flora.update(19,camera);
  assert.equal(shader.uniforms.fadeRanges.value.w,100,'Update the shader when the control changes');
  assert(mesh('Meadow blades').count>loaded);
  assert.equal(mesh('Fine meadow blades').count,nearby);
  grassAt(-836,323); // 85 m from Rex
  assert.deepEqual(grassAt(-896,344),ahead,'Extending the range must preserve existing clumps');
  range(0);
  flora.update(20,camera);
  assert.equal(mesh('Meadow blades').count,0);
  assert.equal(mesh('Fine meadow blades').count,0);
  assert(mesh('wildflower').count>0,'Disabling blades must leave flowers');
  range(55);
  flora.update(21,camera);
  assert.deepEqual(detailAt(-896,374),close,'Restoring the range recovers the same clumps');
  flora.focusRex(null);
  flora.update(22,camera);
  assert.deepEqual(shader.uniforms.grassAnchor.value.toArray(),[-896,407],'Free flight follows the camera');
  console.log(mobile?'touch':'desktop',count,'blade clusters at home. Ground cover checks passed.');
}
