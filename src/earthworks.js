// A shape is one replayable entry, with the original five brush fields
// followed by its plan. The top is sampled once, before changing the ground.
const {abs,max,min,hypot}=Math;
export const coreFraction=.63;
export function roundEntry(kind,{x,y,z},radius,step){
  const delta=kind==='raise'?step:kind==='lower'?-step:0;
  const shape={kind,round:true,ax:x,az:z,radius};
  return [x,y+delta,z,radius,kind==='raise',shape];
}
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
export function compileArea({kind,ax,az,bx,bz,width,round,radius}){
  if(round){
    const core=coreFraction*radius;
    return {kind,round,x:ax,z:az,rx:radius,rz:radius,core,skirt:radius-core};
  }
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
  if(p.round)return Math.sqrt(u*u+v*v)-p.core;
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
  const metres=n=>n.toFixed(1)+' m';
  if(p.round)return metres(p.radius)+' radius';
  const dx=abs(p.ax-p.bx),dz=abs(p.az-p.bz);
  return p.kind==='wall'?metres(hypot(dx,dz))+' long':metres(dx)+' × '+metres(dz);
}

// Blur the pre-stroke terrain once, before the edit goes in the index.
// The half-metre lattice matches the visible ground. Symmetric weights
// leave a uniform slope intact and soften crests and hollows equally.
export function smoothTarget({x,z,radius},height){
  const half=Math.ceil(radius*2),n=2*half+1;
  const reach=min(8,max(2,Math.round(radius*.65))),width=n+2*reach;
  const row=new Float64Array(width),rows=new Float64Array(n*width);
  const heights=new Float64Array(n*n);
  // Two one-dimensional tent filters instead of a square of samples at
  // every point. Take the neighbouring terrain beyond the edge into account.
  function average(data,k,stride){
    let total=data[k]*(reach+1);
    for(let i=1;i<=reach;i++)total+=(data[k-i*stride]+data[k+i*stride])*(reach+1-i);
    return total/((reach+1)*(reach+1));
  }
  for(let j=0;j<width;j++){
    const pz=z+(j-half-reach)*.5;
    for(let i=0;i<width;i++)row[i]=height(x+(i-half-reach)*.5,pz);
    for(let i=0;i<n;i++)rows[j*n+i]=average(row,i+reach,1);
  }
  for(let k=0;k<heights.length;k++)heights[k]=average(rows,k+reach*n,n);
  return (px,pz)=>{
    const u=(px-x)*2+half,v=(pz-z)*2+half;
    const i=min(n-2,Math.floor(u)),j=min(n-2,Math.floor(v)),a=u-i,b=v-j,k=j*n+i;
    return (heights[k]*(1-a)+heights[k+1]*a)*(1-b)+
           (heights[k+n]*(1-a)+heights[k+n+1]*a)*b;
  };
}
