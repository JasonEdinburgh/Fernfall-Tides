import * as T from 'three';

// Volume tiles emit triangles together by half-metre column. Tight boxes
// around small consecutive runs let a pointer ray skip nearly all of a tall
// sculpture. Positions and indices are immutable for each tile's lifetime.
const runs=new WeakMap(),stride=64*3;
const localRay=new T.Ray(),inverse=new T.Matrix4(),point=new T.Vector3();
function build(g){
  const blocks=[],p=g.attributes.position.array,indices=g.index.array;
  for(let start=0;start<indices.length;start+=stride){
    const end=Math.min(start+stride,indices.length),box=new T.Box3();
    for(let i=start;i<end;i++)box.expandByPoint(point.fromArray(p,indices[i]*3));
    blocks.push(box.expandByScalar(.00001));
  }
  runs.set(g,blocks);return blocks;
}

export function castSolid(raycaster,hits){
  const g=this.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(this.matrixWorld).invert());
  if(!localRay.intersectsBox(g.boundingBox))return;
  const blocks=runs.get(g)??build(g);
  const {start,count}=g.drawRange,end=Math.min(g.index.count,start+count);
  // Keep the existing Three raycast for actual intersections, including
  // face, side, near and far handling. Always restore the full draw range.
  try{
    for(let k=0;k<blocks.length;k++){
      if(!localRay.intersectsBox(blocks[k]))continue;
      const lo=Math.max(k*stride,start),hi=Math.min((k+1)*stride,end);
      if(hi<=lo)continue;
      g.setDrawRange(lo,hi-lo);
      T.Mesh.prototype.raycast.call(this,raycaster,hits);
    }
  }finally{g.setDrawRange(start,count)}
}

// The brush marker and the next click often share precisely the same ray.
// Discard the cached point if the view, cursor or streamed terrain changes.
export function makePicker(terrain,camera,reach){
  const ray=new T.Raycaster(),ndc=new T.Vector2(),last=new T.Ray();
  const sea=new T.Plane(new T.Vector3(0,1,0),0),cached=new T.Vector3();
  let generation=-1,hasHit=false;
  ray.far=reach;
  return (p,target,allowSea=false)=>{
    ndc.set(2*p.x/innerWidth-1,1-2*p.y/innerHeight);
    ray.setFromCamera(ndc,camera);
    if(generation!==terrain.revision||!last.equals(ray.ray)){
      generation=terrain.revision;last.copy(ray.ray);
      const hit=ray.intersectObjects(terrain.group.children,false)[0];
      hasHit=!!hit;if(hit)cached.copy(hit.point);
    }
    if(hasHit){target.copy(cached);return true;}
    return !!(allowSea&&ray.ray.intersectPlane(sea,target)&&target.distanceTo(camera.position)<=reach);
  };
}
