// Run with node terrain-test.mjs after npm ci. No browser or GPU required.
import assert from 'node:assert/strict';
import {Scene, Raycaster, Vector3} from 'three';
import {createField} from './src/field.js';
import {createTerrain} from './src/surface.js';

const terrain=createTerrain(new Scene(),{seed:7321});
const reference=createField(7321);
const close=(a,b,tol,msg)=>assert(Math.abs(a-b)<tol,`${msg}: ${a} vs ${b}`);
for(let i=-40;i<=40;i++) {
  const x=i*157.25,z=i*83.125-37;
  assert.deepEqual(terrain.sample(x,z),reference.sample(x,z));
}

// Evaluate the vertex shader's height blend on the CPU. A finer patch
// touching a coarser one must meet it at corners AND along each edge.
let seams=0,transitions=0;
function travel(x,z) {
  terrain.update({x,z});
  const edges=new Map();
  for(const mesh of terrain.group.children){
    if(mesh.geometry.userData.solid)continue;
    const {position:p,target:t}=mesh.geometry.attributes;
    const step=mesh.userData.step, side=Math.sqrt(p.count);
    for(const [first,inc] of [[0,1],[0,side],[side-1,side],[side*(side-1),1]]){
      let prev;
      for(let j=0,k=first;j<side;j++,k+=inc){
        const X=p.getX(k),Z=p.getZ(k);
        const u=Math.min(1,Math.max(0,(Math.hypot(X-x,Z-z)*t.getY(k)-77)/19));
        const f=Math.min(t.getZ(k),u*u*(3-2*u));
        if(f>0&&f<1&&Math.abs(t.getX(k))>.001)transitions++;
        const h=p.getY(k)+f*t.getX(k);
        function record(a,b,y,mid){
          const key=a+','+b,old=edges.get(key);
          if(old){
            close(y,old.y,.0001,'height seam at '+key);
            if(old.mid!==mid)seams++;
          }else edges.set(key,{y,mid});
        }
        record(X,Z,h,false);
        if(j)record(X-(inc===1?step/2:0),Z-(inc===1?0:step/2),(h+prev)/2,true);
        prev=h;
      }
    }
  }
}

// Put a tunnel on the junction of four 8 m tiles. Check both the density
// field and the actual triangles, including the underside of the roof.
const X=8,Z=40,base=terrain.height(X,Z),Y=base+2;
function tunnel(){
  assert(terrain.density(X,Y,Z)<0);
  close(terrain.ground(X,Z,Y),Y-2,.01,'floor');
  close(terrain.height(X,Z),Y+5,.01,'hilltop');
  for(const dy of [-1,1]){
    const ray=new Raycaster(new Vector3(X+.07,Y,Z+.06),new Vector3(0,dy,0));
    const hit=ray.intersectObjects(terrain.group.children,false)[0];
    assert(hit,'missing tunnel surface');
    close(hit.distance,2,.08,dy>0?'roof':'floor');
  }
}
travel(X,Z);
terrain.edit(X,Y,Z,5,true);
for(let dx=-6;dx<=6;dx+=2)terrain.edit(X+dx,Y,Z,2,false);
tunnel();
travel(-3461.3,4900.8);
travel(-3457.7,4902.1);
travel(5278,-4061);
travel(X,Z);
tunnel();
for(let i=0;i<8;i++)assert(terrain.undo());
assert.equal(terrain.height(X,Z),base);
assert.equal(terrain.undo(),false);
assert(seams>0&&transitions>0);
console.log(`Terrain passed. ${seams} mixed-resolution edge checks, ${transitions} blending samples, seed replay, tunnel, travel and undo.`);
