import * as T from 'three';

// Draw between column centres. Half-width outer strips meet the surrounding
// ocean exactly. A column can contribute a cave pool and an outdoor surface.
// Tile limits are quad indices, half open. Both sides of an internal seam
// read the same column centres, including the last row of the previous tile.
export function createFlowMesh(flow,i0=0,j0=0,i1=flow.nx+1,j1=flow.nz+1){
  const {minX,minZ,nx,nz,step}=flow;
  const quads=(i1-i0)*(j1-j0);
  const geometry=new T.BufferGeometry();
  const columns=new Array(4),cursor=new Int32Array(4),levels=new Float64Array(4);
  const xx=new Float64Array(4),zz=new Float64Array(4);
  let capacity=0,position,flux,count;
  function reserve(size){
    const xyz=new Float32Array(size*12),velocity=new Float32Array(size*12);
    if(capacity){
      xyz.set(position.array);velocity.set(flux.array);
      geometry.dispose();
    }
    position=new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);
    flux=new T.BufferAttribute(velocity,3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position',position);
    geometry.setAttribute('flux',flux);
    const indices=size*4>65535?new Uint32Array(size*6):new Uint16Array(size*6);
    for(let i=0,v=0;i<indices.length;i+=6,v+=4){
      indices[i]=v;indices[i+1]=v+2;indices[i+2]=v+1;
      indices[i+3]=v+1;indices[i+4]=v+2;indices[i+5]=v+3;
    }
    geometry.setIndex(new T.BufferAttribute(indices,1));
    capacity=size;
  }
  // Most of a large levelled plot can be completely dry.
  reserve(Math.min(64,quads));

  // Only free surfaces are visible. A flooded passage has no air/water
  // boundary to draw, even when the solver stores additional pressure.
  function seek(k,index){
    const c=columns[k];
    for(;index>=0;index--){
      const s=c[index],y=s.floor+s.depth;
      if(s.depth>=.003&&y<s.ceiling-.0001){
        cursor[k]=index;levels[k]=y;return;
      }
    }
    cursor[k]=-1;levels[k]=-Infinity;
  }
  function bank(k,ref){
    const c=columns[k];
    for(let i=c.length-1;i>=0;i--){
      const s=c[i];
      if(ref>=s.floor&&ref<s.ceiling){
        // Let a front slope into the bed, but avoid a tall water curtain
        // when the next dry column is a deep pit.
        return Math.max(ref-step,Math.min(ref,s.floor+s.depth-.025));
      }
    }
    // Solid shore. Continue the level until the terrain clips the surface.
    return ref;
  }
  function room(){
    if(count===capacity)reserve(capacity<quads?Math.min(quads,capacity*2):capacity*2);
  }
  function vertex(k,y,s){
    const x=xx[k],z=zz[k],p=count*4+k;
    // At the outer edge, only join the opening which meets the ocean.
    // A second pool on a deck above it retains its own elevation.
    if(flow.sea!==null&&(x===0||x===nx||z===0||z===nz)&&
       s&&s.floor<flow.sea&&s.ceiling>=flow.sea)y=flow.sea;
    position.setXYZ(p,minX+x*step,y,minZ+z*step);
    flux.setXYZ(p,s?.vx||0,s?.vz||0,s?.depth||0);
  }
  function openWater(c){return c.length===1&&c[0].depth>=.003&&c[0].ceiling===Infinity;}
  function patch(){
    // No layer matching or bank interpolation inside an open pool.
    if(openWater(columns[0])&&openWater(columns[1])&&openWater(columns[2])&&openWater(columns[3])){
      room();
      for(let k=0;k<4;k++){
        const s=columns[k][0];
        vertex(k,s.floor+s.depth,s);
      }
      count++;return;
    }
    for(let k=0;k<4;k++)seek(k,columns[k].length-1);
    for(;;){
      const top=Math.max(levels[0],levels[1],levels[2],levels[3]);
      if(top===-Infinity)return;
      room();
      let sum=0,n=0,mask=0;
      for(let k=0;k<4;k++){
        if(cursor[k]<0||columns[k][cursor[k]].ceiling<=top)continue;
        mask|=1<<k;sum+=levels[k];n++;
      }
      const ref=sum/n;
      for(let k=0;k<4;k++){
        if(mask&(1<<k)){
          vertex(k,levels[k],columns[k][cursor[k]]);
          seek(k,cursor[k]-1);
        }else vertex(k,bank(k,ref));
      }
      count++;
    }
  }
  function publish(attribute){
    attribute.clearUpdateRanges();
    if(!count)return;
    attribute.addUpdateRange(0,count*12);
    attribute.needsUpdate=true;
  }
  function changed(since){
    const l=Math.max(0,i0-1),r=Math.min(i1,nx),end=Math.min(j1,nz);
    for(let j=Math.max(0,j0-1);j<end;j++){
      for(let k=j*nx+l;k<j*nx+r;k++){
        if(flow.changed[k]>since)return true;
      }
    }
    return false;
  }
  function dry(c){return c.length===1&&c[0].depth<.003;}
  function update(since){
    if(flow.changed&&since!==undefined&&!changed(since))return;
    count=0;
    const cells=flow.cells;
    for(let j=j0;j<j1;j++){
      const a=Math.max(0,j-1)*nx,b=Math.min(j,nz-1)*nx;
      zz[0]=zz[1]=Math.max(0,j-.5);
      zz[2]=zz[3]=Math.min(nz,j+.5);
      for(let i=i0;i<i1;i++){
        const l=Math.max(0,i-1),r=Math.min(i,nx-1);
        if(dry(cells[a+l])&&dry(cells[a+r])&&dry(cells[b+l])&&dry(cells[b+r]))continue;
        xx[0]=xx[2]=Math.max(0,i-.5);
        xx[1]=xx[3]=Math.min(nx,i+.5);
        columns[0]=cells[a+l];columns[1]=cells[a+r];
        columns[2]=cells[b+l];columns[3]=cells[b+r];
        patch();
      }
    }
    geometry.setDrawRange(0,count*6);
    publish(position);publish(flux);
  }
  update();
  return {geometry,update};
}
