import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {createFlow} from './src/flow.js';
import {createFlowMesh} from './src/flow-mesh.js';
import {ocean} from './src/world.js';

const floor={column:()=>({h:-1}),hasEdits:()=>false,sample:()=>({h:-1})};
const p=createFlow(floor,{minX:-44,minZ:-34,nx:176,nz:136});
const scene=new Scene(),cam=new PerspectiveCamera(65,1.8,.087,6700);
const wx={underwater:false},water=ocean(scene,floor,{},false,{horizon:500},wx,{patches:[p]});
const draw=()=>water.update(1,cam,'eco');
const overhead=()=>{cam.position.set(0,100,0);cam.lookAt(0,0,0);draw();};
overhead();
const sea=scene.getObjectByName('Tide'),tiles=scene.getObjectByName('Flowing water').parent.children;
assert.equal(tiles.reduce((n,t)=>n+t.geometry.drawRange.count/6,0),(p.nx+1)*(p.nz+1));
const bounds=tiles.map(t=>{
  const pos=t.geometry.attributes.position,end=t.geometry.drawRange.count/6*4-1;
  return {t,x0:pos.getX(0),x1:pos.getX(end),z0:pos.getZ(0),z1:pos.getZ(end)};
});
const screen=new Vector3();
for(const ratio of [.56,1.8]){
  cam.aspect=ratio;cam.updateProjectionMatrix();cam.position.set(2,7,-4);
  for(let turn=0;turn<17;turn++){
    cam.rotation.set(-.1-turn*.08,turn*1.1,(turn%3-1)*.18,'YXZ');
    draw();
    for(let x=-44;x<=44;x+=2)for(let z=-34;z<=34;z+=2){
      screen.set(x,0,z).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
      if(Math.max(Math.abs(screen.x),Math.abs(screen.y),Math.abs(screen.z))>=1)continue;
      assert(bounds.some(b=>b.t.visible&&x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1),
        `Missing visible water at ${x},${z} during turn ${turn}`);
    }
  }
}

// An impulse at the common corner must update all adjoining tiles, but
// should leave the rest of the sea's vertex buffers alone.
const version=t=>t.geometry.attributes.position.version;
const k=63+63*p.nx;
p.cells[k][0].depth+=.5;p.wake();overhead();
const initial=tiles.map(version);
p.tick();draw();
assert.equal(tiles.filter((t,i)=>version(t)!==initial[i]).length,4);
cam.position.set(0,5,160);cam.lookAt(0,5,200);draw();
assert(tiles.every(t=>!t.visible));
const offscreen=tiles.map(version);
for(let i=0;i<5;i++){p.tick();draw();}
assert.deepEqual(tiles.map(version),offscreen);
wx.underwater=true;
overhead();
assert(tiles.every(t=>t.visible&&t.renderOrder===15));
const corner=[];
for(const t of tiles){
  const pos=t.geometry.attributes.position;
  for(let i=0;i<t.geometry.drawRange.count/6*4;i++){
    if(pos.getX(i)===-12.25&&pos.getZ(i)===-2.25)corner.push(pos.getY(i));
  }
}
assert.deepEqual(corner,Array(4).fill(Math.fround(p.cells[k][0].depth-1)));

// Replacing a distant solver with the ocean must repair its cutout.
function seaArea(){
  const p=sea.geometry.attributes.position;
  let area=0;
  for(let i=0;i<p.count;i+=6){
    const w=p.getX(i+5)-p.getX(i),d=p.getZ(i+5)-p.getZ(i);
    assert(w>0&&w<=128&&d>0&&d<=128);
    area+=w*d;
  }
  return area;
}
cam.position.set(0,5,160);cam.lookAt(0,5,0);
water.setDetail({horizon:80});draw();
assert.equal(tiles.length,0);assert.equal(seaArea(),9200**2);
water.setDetail({horizon:500});draw();
assert(tiles.some(t=>t.visible));assert.equal(seaArea(),9200**2-p.nx*p.nz*p.step**2);
console.log('Water coverage, shared tile edges, sparse uploads, camera turns and horizon changes passed');

// An ocean channel runs under an elevated pool right at the grid edge.
const stacked={minX:0,minZ:0,nx:1,nz:1,step:.5,sea:0,
  cells:[[{floor:-1,depth:1,ceiling:2},{floor:3,depth:.5,ceiling:Infinity}]]};
const {geometry}=createFlowMesh(stacked);
const heights=Array.from(geometry.attributes.position.array).filter((_,i)=>i%3===1);
assert.equal(heights.filter(y=>y===3.5).length,16);
assert.equal(heights.filter(y=>y===0).length,16);
const drop={...stacked,nx:2,sea:null,
  cells:[[{floor:6,depth:.5,ceiling:Infinity}],[{floor:0,depth:0,ceiling:Infinity}]]};
const front=createFlowMesh(drop);
for(let i=0;i<front.geometry.drawRange.count/6*4;i++)
  assert(front.geometry.attributes.position.getY(i)>=6,'A dry pit acquired a tall water curtain');
drop.cells[0][0].depth=0;front.update();
assert.equal(front.geometry.drawRange.count,0);
console.log('Elevated pool, sea join, draining bank and fully dry surface passed');
