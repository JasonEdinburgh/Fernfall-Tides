import assert from 'node:assert/strict';
import * as T from 'three';
import {createVoxelLight} from './src/voxel-light.js';
import {createField} from './src/field.js';

for(const mobile of [false,true]){
  const light=createVoxelLight(mobile);
  const u=light.uniforms, volume=u.ffLightGrid.value.image, S=u.ffLightStep.value;
  const pos=new T.Vector3(0,2,0), group={children:[]};
  const field={column:()=>({h:0,complex:false})};
  function cell(dx,dy,dz){
    const {width:n,depth:h,data}=volume;
    const i=4*((dy+h/2)*n*n+(dz+n/2)*n+dx+n/2);
    return data.slice(i,i+4);
  }
  light.setEnabled(false);
  assert.equal(light.update(pos,field,group),false);
  assert.equal(u.ffLightRange.value,0);
  light.setEnabled(true);
  assert.equal(light.update(pos,field,group),true);
  assert.equal(light.stats.cells,volume.data.length/4);
  assert.equal(cell(0,0,0)[3],0,'open sky above ground');
  assert.ok(cell(0,-1,0)[0]>cell(0,-1,0)[2],'ground reflects warm sand');
  const sun=u.ffLightTint.value.x;
  assert.equal(light.update(pos,field,group,{day:0}),false);
  assert.ok(u.ffLightTint.value.x<sun*.15);
  const tree=new T.Matrix4().makeTranslation(S/2,0,S/2);
  group.children.push({name:'canopy crown',count:1,instanceMatrix:{array:tree.elements}});
  light.invalidate();
  light.update(pos,field,group);
  assert.equal(light.stats.trees,1);
  assert.ok(light.stats.canopyCells>0);
  assert.ok(cell(0,0,0)[3]>110,'soft shade under the crown');
  assert.equal(cell(10,0,0)[3],0,'an open area remains sunlit');
  const leaf=cell(0,Math.floor(9.5/S),0);
  assert.ok(leaf[1]>leaf[0] && leaf[1]>leaf[2],'leaf light is green');
  assert.equal(light.update(pos.set(1,2,-1),field,group),false);
  assert.equal(light.update(pos.set(-360,15,1040),field,group),true);
  assert.equal(light.stats.trees,0);
  const real=createField(334);
  const y=real.ground(S/2,S/2);
  pos.set(0,y+1,0);
  light.update(pos,real,group);
  const before=volume.data.slice();
  real.edit(S/2,y,S/2,8,true);
  light.invalidate();light.update(pos,real,group);
  assert.ok(!before.every((v,i)=>volume.data[i]===v),'terrain edit changes lighting');
  real.undo();light.invalidate();light.update(pos,real,group);
  assert.ok(before.every((v,i)=>volume.data[i]===v),'undo restores original light field');
  const times=[];
  for(let i=0;i<15;i++){
    const start=performance.now();
    light.update(pos.set((i+1)*S*4,y+1,0),real,group);
    times.push(performance.now()-start);
  }
  const cached=volume.data.slice();
  light.invalidate();light.update(pos,real,group);
  assert.ok(cached.every((v,i)=>volume.data[i]===v),'streamed lighting agrees with a full refresh');
  light.update(pos.set(-S*4,y+1,-S*4),real,group);
  const negative=volume.data.slice();
  light.invalidate();light.update(pos,real,group);
  assert.ok(negative.every((v,i)=>volume.data[i]===v),'negative grid coordinates wrap correctly');
  console.log(mobile?'mobile':'desktop',light.stats.cells,'voxels, median',times.sort((a,b)=>a-b)[7].toFixed(2),'ms per grid rebuild');
  light.dispose();
}
