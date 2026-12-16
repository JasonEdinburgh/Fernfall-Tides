import assert from 'node:assert/strict';
import * as T from 'three';
import {createField} from './src/field.js';
import {brokenPlants} from './src/breakage.js';
import {createFlora} from './src/flora.js';
import {profile} from './src/quality.js';
import {canopyLayer} from './src/canopy.js';
import {woodland} from './src/woodland.js';

const paint=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
globalThis.document={createElement(){return {getContext:()=>paint};}};
const seed=7321,ground={...createField(seed),seed};
const camera=new T.PerspectiveCamera();
const dx=Math.sin(.68),dz=-Math.cos(.68);
const x=-896+dx*12-dz*1.40,z=383+dz*12+dx*1.40,y=ground.height(x,z);
camera.position.set(-896,y+6,383);
function check(mobile){
  const scene=new T.Scene(),detail=profile(mobile,'eco'),events=[];
  const flora=createFlora(scene,ground,{seed,mobile,detail,impact:e=>events.push(e)});
  const tree=()=>{
    const m=flora.group.getObjectByName('canopy'),a=m.instanceMatrix.array;
    for(let i=0;i<16*m.count;i+=16)if(Math.hypot(a[i+12]-x,a[i+14]-z)<.5)return a.slice(i,i+16);
    throw Error('Missing tree');
  };
  function step(speed,other={},dt=1/60){
    const actor={x:x-dx*2,y,z:z-dz*2,speed,vx:speed*dx,vz:speed*dz,...other};
    flora.update(0,camera,actor,dt);
  }
  for(const flags of [{air:true},{swimming:true},{fall:true},{y:y+6}])step(19,flags);
  step(19,{},0);step(2);
  assert.deepEqual(flora.damage.snapshot(),[]);
  step(6);
  assert(!events.some(e=>e.kind==='trunk'),'Jog broke tree');
  const before=tree();step(19);
  assert.equal(events.filter(e=>e.kind==='trunk').length,1);
  assert.equal(flora.group.getObjectByName('Snapped wood').count,1);
  step(0,{},.21);
  const mid=tree();
  assert(mid[5]<before[5]&&mid[5]>.14);
  flora.update(0,camera);assert.deepEqual(tree(),mid,'Paused game moved');
  if(mobile){
    for(const treeDensity of [0,100]){
      flora.setDetail({...detail,treeDensity});
      flora.update(0,camera);
    }
    assert(Math.abs(tree()[5])<.11,'Slider restored half-fallen tree');
  }
  for(let i=0;i<80;i++)step(0);
  const down=tree(),recorded=flora.damage.snapshot();
  assert(Math.abs(down[5])<.11&&Math.hypot(down[4],down[6])>.25);
  if(!mobile)assert.equal(events.filter(e=>e.kind==='landing').length,1);
  step(19);assert.deepEqual(flora.damage.snapshot(),recorded,'Repeated hit');
  assert(ground.edit(x,y,z,1.35,true));flora.refresh(x,z,1.35);
  assert(tree()[13]>down[13]+.55&&Math.abs(tree()[5])<.28);
  ground.undo();flora.refresh(x,z,1.35);
  assert.deepEqual(tree(),down,'Undo should only restore the ground');
  console.log(mobile?'touch':'desktop','sweep, pause, replay, brush and undo passed');
}
check(false);check(true);

// The horizon can be cached before an anchor is felled. Check both this
// generation and the next rebuild from a saved root on a known patch.
const damage=brokenPlants(),detail=profile(false,'eco');
const original=woodland(ground,seed);
const layer=canopyLayer(ground,{value:new T.Vector2()},detail,null,damage);
function survey(layer){
  const geometry=new T.BufferGeometry(),points=[],targets=[];
  for(let j=0;j<17;j++)for(let i=0;i<17;i++){
    points.push(-896+i*8,0,256+j*8);targets.push(0,.125,1);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('target',new T.Float32BufferAttribute(targets,3));
  geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry);
  layer.populate(mesh,-896,256,8);
  return mesh.children[0].geometry.attributes;
}
const current=survey(layer);
const px=current.anchor.getX(0),pz=current.anchor.getZ(0);
const tree=original(Math.floor(px/8)*8,Math.floor(pz/8)*8);
const count=a=>{
  let n=0;
  for(let i=0;i<a.anchor.count;i++)
    if(a.anchor.getX(i)===px&&a.anchor.getZ(i)===pz&&a.dimensions.getW(i)!==0)n++;
  return n;
};
assert(count(current)>0);
damage.snap(tree,0);layer.fellTree(tree.x,tree.z);
assert.equal(count(current),0);
const loaded=brokenPlants(JSON.parse(JSON.stringify(damage.snapshot())));
assert.equal(loaded.find(tree),0);
assert.equal(count(survey(canopyLayer(ground,{value:new T.Vector2()},detail,null,loaded))),0);
console.log('Cached and saved distant canopy checks passed');
