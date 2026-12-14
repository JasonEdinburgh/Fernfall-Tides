import * as T from 'three';
import {createField} from './src/field.js';
import {castSolid,makePicker} from './src/picking.js';
import {volumeTile} from './src/volume.js';
const OX=-906,OZ=367;
import assert from 'node:assert/strict';

const f=createField(7321),x=OX+40,z=OZ,y=f.height(x,z);
for(let n=0;n<25;n++)f.edit(x,y+n*3.93,z,4,true);
const group=new T.Group();
let triangles=0;
for(let i=Math.floor((x-8)/8);i<=Math.floor((x+8)/8);i++)
for(let j=Math.floor((z-8)/8);j<=Math.floor((z+8)/8);j++){
  const t=volumeTile(i*8,j*8,f),g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(t.positions,3));
  g.setIndex(t.indices);
  triangles+=t.indices.length/3;
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial());
  group.add(mesh);
}
group.updateMatrixWorld();
const ray=new T.Raycaster();
function cast(hit){
  for(const a of group.children)a.raycast=hit;
  const result=ray.intersectObjects(group.children,false);
  for(const a of group.children)assert.deepEqual(a.geometry.drawRange,{start:0,count:Infinity});
  return result.map(h=>[h.object.id,h.faceIndex,...h.point.toArray(),h.distance]);
}
let hits=0;
for(let i=0;i<80;i++){
  const u=i*.721;
  const start=new T.Vector3(x+65*Math.sin(u),y+1.41*i,z+65*Math.cos(u));
  const toward=new T.Vector3(x+Math.sin(i)*4.7,y+i*1.35,z+Math.cos(i)*3);
  ray.set(start,toward.sub(start).normalize());
  ray.far=i%10===0?37:190;
  const correct=cast(T.Mesh.prototype.raycast);
  hits+=correct.length;
  assert.deepEqual(cast(castSolid),correct);
}
assert(hits>20);
const view=new T.PerspectiveCamera(64,1,.1,900);
view.position.set(x,y+38,z+85);view.updateMatrixWorld();
globalThis.innerWidth=globalThis.innerHeight=1000;
const terrain={group,revision:0},cursor={x:500,y:500},where=new T.Vector3();
const pick=makePicker(terrain,view,190);
let checks=0;
for(const mesh of group.children)mesh.raycast=function(...args){checks++;return castSolid.call(this,...args);};
assert(pick(cursor,where));const expected=where.clone(),first=checks;
for(let i=0;i<50;i++){
  where.set(0,0,0);assert(pick(cursor,where));assert(expected.equals(where));
}
assert.equal(checks,first,'Idle frame re-tested the same geometry');
terrain.revision++;pick(cursor,where);assert.equal(checks,first*2);
view.position.y+=1;view.updateMatrixWorld();pick(cursor,where);assert.equal(checks,first*3);
cursor.x+=5;pick(cursor,where);assert.equal(checks,first*4);
console.log({triangles,rays:80,hits,identical:true,stationaryCache:true});
