// A shape is one replayable entry, with the original five brush fields
// followed by its plan. The top is sampled once, before changing the ground.
const {abs,max,min,hypot}=Math;
export function areaEntry(kind,a,b,height,width){
  const ax=a.x,az=a.z,bx=b.x,bz=b.z;
  const x=(ax+bx)/2,z=(az+bz)/2;
  const shape={kind,ax,az,bx,bz,height:kind==='level'?0:height,width:kind==='wall'||kind==='rim'?width:0};
  const {rx,rz}=compileArea(shape);
  const target=kind==='lower'?a.y-shape.height:a.y+shape.height;
  return [x,target,z,hypot(rx,rz),kind!=='level'&&kind!=='lower',shape];
}
// Keep an axis-aligned work box around even a very long, thin wall.
// These derived values are computed once when indexing the edit.
export function compileArea({kind,ax,az,bx,bz,width}){
  const dx=bx-ax,dz=bz-az,len=hypot(dx,dz);
  const c=len?dx/len:1,s=len?dz/len:0,hw=width*.5;
  const hx=abs(dx)*.5,hz=abs(dz)*.5;
  const skirt=kind==='level'?1.65:(kind==='raise'||kind==='lower')?1.1:.7;
  const pad=skirt+(kind==='wall'?hw*(abs(c)+abs(s)):hw)+(hw?.8:0);
  return {kind,x:(ax+bx)/2,z:(az+bz)/2,rx:hx+pad,rz:hz+pad,hx,hz,len,c,s,hw,skirt};
}
// Full strength within the selected footprint. A narrow skirt grades the
// outer edge into adjacent terrain without rounding the flat top.
export function distanceToPlan(p,x,z){
  const u=x-p.x,v=z-p.z;
  if(abs(u)>p.rx||abs(v)>p.rz)return Infinity;
  let d;
  if(p.kind==='wall'){
    d=max(abs(u*p.c+v*p.s)-p.len*.5,abs(v*p.c-u*p.s))-p.hw;
  }else{
    d=max(abs(u)-p.hx,abs(v)-p.hz);
    if(p.kind==='rim')d=abs(d)-p.hw;
  }
  return d;
}
export function coverage(p,x,z){
  const d=distanceToPlan(p,x,z);
  if(d<=0)return 1;
  if(d>=p.skirt)return 0;
  const f=1-d/p.skirt;
  return f*f*(3-2*f);
}

export function dimensions(e){
  const p=e[5];
  const dx=abs(p.ax-p.bx),dz=abs(p.az-p.bz);
  const metres=n=>n.toFixed(1)+' m';
  return p.kind==='wall'?metres(hypot(dx,dz))+' long':metres(dx)+' × '+metres(dz);
}
