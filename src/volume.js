// Each cube shares one long diagonal, low XYZ to high XYZ. On a shared face
// this always cuts the same way, even when two tiles are meshed independently.
const W = 19; // 17 samples plus a one-sample halo for the gradients
const layer = W*W;
const corner = [0,1,W,W+1,layer,layer+1,layer+W,layer+W+1];
const dx = [0,1,0,1,0,1,0,1];
const dy = [0,0,0,0,1,1,1,1];
const dz = [0,0,1,1,0,0,1,1];
const around = [1,3,2,6,4,5,1];

// Precompute oriented contours. An edge number packs two ordered corners.
// The midpoint test is sufficient because orientation does not change as
// crossings slide along the edges of a tetrahedron.
function contours(mask) {
  const result=[];
  const edge=(a,b)=>a<b ? 8*a+b : 8*b+a;
  const midpoint=(e,axis)=>axis[e>>3]+axis[e&7];
  for(let i=0;i<6;i++) {
    const solid=[],air=[];
    for(const c of [0,around[i],around[i+1],7])
      (mask&(1<<c)?solid:air).push(c);
    if(!solid.length||!air.length)continue;
    const [s,t]=solid,[u,v]=air;
    const tri=(a,b,c)=>{
      const delta=(e,axis)=>midpoint(e,axis)-midpoint(a,axis);
      const x=delta(b,dx), y=delta(b,dy), z=delta(b,dz);
      const X=delta(c,dx), Y=delta(c,dy), Z=delta(c,dz);
      const sign=(y*Z-z*Y)*(dx[u]-dx[s])+(z*X-x*Z)*(dy[u]-dy[s])+(x*Y-y*X)*(dz[u]-dz[s]);
      if(sign>0)result.push(a,b,c);else result.push(a,c,b);
    };
    if(solid.length===1)tri(edge(s,u),edge(s,v),edge(s,air[2]));
    else if(air.length===1)tri(edge(s,u),edge(t,u),edge(solid[2],u));
    else {
      tri(edge(s,u),edge(s,v),edge(t,v));
      tri(edge(s,u),edge(t,v),edge(t,u));
    }
  }
  return result;
}
const table=Array.from({length:256},(_,mask)=>contours(mask));

export function volumeTile(x0,z0,field) {
  const positions=[],normals=[],indices=[];
  const columns=new Array(layer), simple=new Int32Array(layer).fill(-1);
  const edges=new Map(), gradients=new Map();
  for(let k=0;k<layer;k++)
    columns[k]=field.column(x0+((k%W)-1)*.5,z0+(Math.floor(k/W)-1)*.5);

  function gradient(k,y) {
    const col=columns[k];
    return [
      columns[k-1].value(y)-columns[k+1].value(y),
      col.value(y-.5)-col.value(y+.5),
      columns[k-W].value(y)-columns[k+W].value(y)
    ];
  }
  function gridNormal(k,j) {
    const key=j*layer+k;
    let g=gradients.get(key);
    if(!g){g=gradient(k,j*.5);gradients.set(key,g);}
    return g;
  }
  function vertex(x,y,z,nx,ny,nz) {
    const index=positions.length/3, len=Math.sqrt(nx*nx+ny*ny+nz*nz);
    positions.push(x,y,z);
    if(len>1e-10)normals.push(nx/len,ny/len,nz/len);
    else normals.push(0,1,0);
    return index;
  }
  function surface(k) {
    if(simple[k]!==-1)return simple[k];
    const y=columns[k].h;
    const normal=gradient(k,y);
    return simple[k]=vertex(x0+(k%W-1)*.5,y,z0+(Math.floor(k/W)-1)*.5,...normal);
  }

  const d=new Float64Array(8), crossed=new Int32Array(64);
  let base,j,x,z;
  function crossing(e) {
    if(crossed[e]!==-1)return crossed[e];
    let a=e>>3,b=e&7;
    // At an exact isovalue all incident edges must share the same vertex.
    if(d[a]===0)b=a;else if(d[b]===0)a=b;
    const ka=base+corner[a]%layer,kb=base+corner[b]%layer;
    const ja=j+dy[a],jb=j+dy[b];
    if(ka===kb&&!columns[ka].complex)return crossed[e]=surface(ka);
    const key=(ja*layer+ka)*512+corner[b]-corner[a];
    const known=edges.get(key);
    if(known!==undefined)return crossed[e]=known;
    const t=a===b?0:d[a]/(d[a]-d[b]);
    const A=gridNormal(ka,ja),B=gridNormal(kb,jb);
    const px=x+(dx[a]+(dx[b]-dx[a])*t)*.5;
    const pz=z+(dz[a]+(dz[b]-dz[a])*t)*.5;
    const py=(ja+(jb-ja)*t)*.5;
    const id=vertex(px,py,pz,A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t);
    edges.set(key,id);
    return crossed[e]=id;
  }

  // On a face between a regular quad and a cut voxel, both densities are
  // h - y. The contour is straight, but tetrahedra can put extra vertices
  // along it. Repeat just those cuts on the regular side. This removes
  // T-junctions without subdividing a whole band of unedited ground.
  function cuts(a,b) {
    const h=columns[base+corner[a]].h,H=columns[base+corner[b]].h;
    const end=Math.ceil(Math.max(h,H)*2);
    const ids=[];
    for(j=Math.ceil(Math.min(h,H)*2)-1;j<end;j++){
      d[a]=h-j*.5;
      if(d[a]===0)continue;
      for(let k=b;k<=b+4;k+=4){
        d[k]=H-(j+dy[k])*.5;
        if(d[a]*d[k]<0){
          const e=8*a+k;
          crossed[e]=-1;
          ids.push(crossing(e));
        }
      }
    }
    const axis=dx[a]===dx[b]?2:0;
    return ids.sort((p,q)=>positions[p*3+axis]-positions[q*3+axis]);
  }
  function fill(a,b,c,ab,bc){
    if(!ab?.length&&!bc?.length){indices.push(a,b,c);return;}
    if(!ab?.length){fill(b,c,a,bc,null);return;}
    // First triangle fan runs from c over the subdivided a-b edge.
    // Its last triangle can itself have a subdivided b-c edge.
    for(const k of ab){indices.push(a,k,c);a=k;}
    if(bc?.length)fill(b,c,a,bc,null);
    else indices.push(a,b,c);
  }
  for(let row=0;row<16;row++)for(let col=0;col<16;col++){
    base=(row+1)*W+col+1;
    x=x0+col*.5;z=z0+row*.5;
    const a=columns[base],b=columns[base+1],c=columns[base+W],f=columns[base+W+1];
    if(!(a.complex||b.complex||c.complex||f.complex)){
      const p=surface(base),q=surface(base+1),r=surface(base+W),s=surface(base+W+1);
      const west=columns[base-1].complex||columns[base+W-1].complex;
      const east=columns[base+2].complex||columns[base+W+2].complex;
      const north=columns[base-W].complex||columns[base-W+1].complex;
      const south=columns[base+2*W].complex||columns[base+2*W+1].complex;
      fill(p,r,s,west&&cuts(0,2),south&&cuts(2,3));
      fill(s,q,p,east&&cuts(1,3).reverse(),north&&cuts(0,1).reverse());
      continue;
    }
    j=Math.ceil(2*Math.min(a.lo,b.lo,c.lo,f.lo))-1;
    const end=Math.ceil(2*Math.max(a.hi,b.hi,c.hi,f.hi));
    d[4]=a.value(j*.5);d[5]=b.value(j*.5);d[6]=c.value(j*.5);d[7]=f.value(j*.5);
    for(;j<end;j++){
      const y=(j+1)*.5;
      d[0]=d[4];d[1]=d[5];d[2]=d[6];d[3]=d[7];
      d[4]=a.value(y);d[5]=b.value(y);d[6]=c.value(y);d[7]=f.value(y);
      const mask=(d[0]>0)|((d[1]>0)<<1)|((d[2]>0)<<2)|((d[3]>0)<<3)|
        ((d[4]>0)<<4)|((d[5]>0)<<5)|((d[6]>0)<<6)|((d[7]>0)<<7);
      if(!mask||mask===255)continue;
      const cases=table[mask];
      crossed.fill(-1);
      for(let i=0;i<cases.length;i+=3){
        const p=crossing(cases[i]),q=crossing(cases[i+1]),r=crossing(cases[i+2]);
        if(p!==q&&q!==r&&r!==p)indices.push(p,q,r);
      }
    }
  }
  return {positions,normals,indices};
}
