// Run with node woodland-test.mjs. No browser, GPU or HTML build needed.
import assert from 'node:assert/strict';
import * as T from 'three';
import {createField} from './src/field.js';
import {createFlora} from './src/flora.js';
import {canopyLayer} from './src/canopy.js';
import {profile} from './src/quality.js';
import {flowerGlade} from './src/woodland.js';
import {forestVolume} from './src/forest-volume.js';

// Skip only the texture painting. Build the actual species meshes, instance
// matrices, canopy geometry and density lists used by the game.
const paint=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
globalThis.document={createElement(){return {getContext:()=>paint};}};
const key=(x,z)=>x+','+z;

// Two deliberately overlapping crowns. They must occupy fewer cells together
// than separately. Keep every low-density surface cell when the second grows.
{
  const tree=(x,z)=>z===0?{x:x?9:7,z:4,h:3,name:'canopy',size:1.4,rank:x?21:76,tintSeed:1}:undefined;
  const single=forestVolume((x,z)=>x===8?tree(x,z):undefined,0,0,16);
  const both=forestVolume(tree,0,0,16);
  const {trees,merged,interior,occupied,surface,trunks}=both.stats;
  assert.equal(trees,2);
  assert(merged>0&&interior>0&&trunks>0);
  assert.equal(occupied,surface+interior);
  assert.equal(both.counts[21],0);
  assert.equal(both.counts[22],single.stats.surface);
  assert.equal(both.counts[100],surface);
  const cells=volume=>Array.from({length:single.stats.surface},(_,i)=>
    volume.dimensions.slice(4*i,4*i+4).join(',')).sort();
  assert.deepEqual(cells(both),cells(single));
  console.log('Overlapping forest volume',both.stats);
}

function survey(layer,x,z){
  // Nine 128 m patches, aligned to the stand grid. A flat supporting
  // triangle suffices because the comparison is in the horizontal plane.
  const tiles=new T.Group();
  const left=8*Math.round(x/8)-192,top=8*Math.round(z/8)-192;
  for(let tx=left;tx<left+384;tx+=128)for(let tz=top;tz<top+384;tz+=128){
    const g=new T.BufferGeometry(),positions=[],targets=[];
    for(let j=0;j<=16;j++)for(let i=0;i<=16;i++){
      positions.push(tx+8*i,1,tz+8*j);
      targets.push(0,.125,1);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('target',new T.Float32BufferAttribute(targets,3));
    g.computeBoundingSphere();
    const mesh=new T.Mesh(g);
    tiles.add(mesh);
    layer.populate(mesh,tx,tz,8);
  }
  return tiles;
}

function check(seed,mobile,x,z,run=false){
  const detail=profile(mobile,'eco'),field={...createField(seed),seed};
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  camera.position.set(x,15,z);
  const flora=createFlora(scene,field,{seed,mobile,detail});
  flora.update(0,camera);
  const viewer={value:new T.Vector2()},layer=canopyLayer(field,viewer,detail);
  const tiles=survey(layer,x,z);
  const probe=tiles.getObjectByName('Forest canopy'),uniforms=probe.material.uniforms;
  assert.equal(uniforms.projectionScale.value,1);
  viewer.scale=.62;
  assert.equal(uniforms.projectionScale.value,.62);
  assert.equal(uniforms.extent.value.z,detail.horizon);
  const {pin}=probe.geometry.attributes,{target}=probe.parent.geometry.attributes;
  for(const constraint of [0,1]){
    for(let i=0;i<target.count;i++)target.setZ(i,constraint);
    probe.parent.userData.syncRoots();
    assert(pin.array.every(v=>v===constraint*255),'All cells follow root edits and undo');
  }
  let full;
  for(const level of [100,5,0,50,100]){
    const next={...detail,treeDensity:level};
    layer.setDetail(next);flora.setDetail(next);flora.update(.1,camera);
    const roots=new Set(),matched=new Set(),volumeCells=new Set();
    let left=Infinity,right=Infinity;
    for(const mesh of flora.group.children){
      if(!mesh.name.endsWith(' crown'))continue;
      const a=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count*16;i+=16){
        const px=a[i+12],pz=a[i+14];
        if(flowerGlade(seed,px,pz)===1){
          const dx=px+896,dz=pz-383,c=Math.cos(.68),s=Math.sin(.68);
          const d=dx*s-dz*c,side=dx*c+dz*s;
          // Only the two deliberately planted shoulder-height saplings may
          // enter the clearing. No mature or distant trees in this glade.
          assert(Math.abs(d-12)<.001&&Math.abs(side-1.40)<.001&&mesh.name==='canopy crown'||
            Math.abs(d-26)<.001&&Math.abs(side+1.34)<.001&&mesh.name==='blossom crown',
            'Unexpected tree in meadow core');
          assert(a[i+5]<.32,'Tall tree in meadow core');
        }
        roots.add(key(px,pz));
        if(run&&level===100&&!full){
          // Report trunk centers along the 60 m Wilds run. Overhanging
          // branches and terrain can still interrupt the line of sight.
          const dx=px-x,dz=pz-z,c=Math.cos(.68),s=Math.sin(.68);
          const along=dx*s-dz*c,across=dx*c+dz*s;
          if(along>=0&&along<=60){
            if(across<0)left=Math.min(left,-across);
            else right=Math.min(right,across);
          }
        }
      }
    }
    tiles.traverse(mesh=>{
      if(mesh.name!=='Forest canopy')return;
      const {anchor:a,dimensions:d}=mesh.geometry.attributes;
      assert.equal(a.count,mesh.geometry.userData.voxels.surface);
      for(let i=0;i<mesh.geometry.instanceCount;i++){
        const px=a.getX(i),pz=a.getZ(i),id=key(px,pz);
        assert.notEqual(flowerGlade(seed,px,pz),1,'Distant tree in the meadow core');
        assert(roots.has(id),'Canopy has no matching individual crown at '+id);
        const cell=[id,d.getX(i),d.getY(i),d.getZ(i)].join(',');
        assert(!volumeCells.has(cell),'Duplicate voxel at '+cell);
        volumeCells.add(cell);
        matched.add(id);
      }
    });
    if(level===0)assert.equal(roots.size+matched.size,0);
    else assert(matched.size>0,'Expected at least one visible stand');
    if(!full){
      full={roots,matched};
      console.log({seed,mobile,x,z,anchors:matched.size,roots:roots.size});
      if(run)console.log('First 60 m of Wilds run, trunk centers in metres',
        {left,right,centeredWidth:2*Math.min(left,right)});
    }else if(level===100)assert.deepEqual({roots,matched},full,'Restoring density moved trees');
    else for(const id of matched)assert(full.matched.has(id),'Density moved anchor at '+id);
  }
}

check(7321,false,-896,383,true);
check(7321,true,-896,383,true);
check(7321,true,280,70);
check(12345,false,800,550);
console.log('Woodland anchor and clearing checks passed.');
