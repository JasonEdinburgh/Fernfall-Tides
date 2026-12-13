import {makeHead} from './head.js';
import * as THREE from 'three';

// Model coordinates are in metres. Forward is +X, up is +Y.
const { sin, cos, abs, min, max, PI } = Math;
const tau = PI * 2;
const clip = x => min(1, max(0, x));
function smooth(a, b, x) {
  const t = clip((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const color = c => new THREE.Color(c);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// A section contains [x,y,z,verticalRadius,sideRadius]. Each sweep interpolates
// the radii as well as the centreline. The whole animal shares one indexed mesh.
function animalBuilder(mobile) {
  const xyz = [], rgb = [], index = [], uv = [];
  function point(p, c) {
    const id = xyz.length / 3;
    xyz.push(p.x, p.y, p.z);
    rgb.push(c.r, c.g, c.b);
    // Oblique projection for a seamless fine grain across adjoining parts.
    uv.push(.83*p.x+.12*p.y+.43*p.z, .85*p.y+.45*p.z-.14*p.x);
    return id;
  }
  function quad(a, b, c, d) {
    index.push(a,b,d,b,c,d);
  }
  function sweep(keys, tint, sides=12, steps=3, normalAxis=v(0,0,1),level=false) {
    // Reduce tessellation on touch screens without changing silhouettes.
    if(mobile){
      sides=max(6,Math.round(sides*.69));
      steps=max(1,Math.round(steps*.56));
    }
    const total = steps * (keys.length - 1);
    const last = keys.length - 1;
    function section(s) {
      s = max(0, min(s, last));
      const i = min(last-1, Math.floor(s));
      const t = s-i, t2=t*t, t3=t2*t;
      const a=keys[max(i-1,0)], b=keys[i], c=keys[i+1], d=keys[min(i+2,last)];
      return b.map((val,k) => .5*((-t3+2*t2-t)*a[k]+(3*t3-5*t2+2)*val+
        (-3*t3+4*t2+t)*c[k]+(t3-t2)*d[k]));
    }
    let start = xyz.length / 3;
    for(let i=0; i<=total; i++) {
      const s=i/steps, [x,y,z,ry,rz] = section(s);
      const dir = v().fromArray(section(s+.001)).sub(v().fromArray(section(s-.001))).normalize();
      const up = level?v(1,0,0):v().crossVectors(normalAxis,dir).normalize();
      const across = level?v(0,0,1):v().crossVectors(dir,up);
      for(let j=0; j<sides; j++) {
        const u=cos(tau*j/sides), w=sin(tau*j/sides);
        const p = v(x,y,z).addScaledVector(up, max(.0001,ry)*u)
          .addScaledVector(across,max(.0001,rz)*w);
        const c = typeof tint==='function' ? tint(u,w,s,p) : tint;
        const id = point(p,c);
        const next = start+(j+1)%sides;
        if(i>0) quad(id-sides,next-sides,next,id);
      }
      start += sides;
    }
    const end = start-sides, begin=end-total*sides;
    for(let i=2;i<sides;i++) {
      index.push(begin,begin+i,begin+i-1,end,end+i-1,end+i);
    }
  }
  function oval(x,y,z,rx,ry,rz,c,sides=10,rings=6) {
    const keys=[];
    for(let i=0;i<=rings;i++) {
      const a=i*PI/rings;
      keys.push([x-rx*cos(a), y, z, ry*sin(a), rz*sin(a)]);
    }
    sweep(keys,c,sides,1);
  }
  function finish(legs=[]) {
    for(const f of legs)for(let i=f.start;i<f.end;i++){
      if(xyz[i*3+1]<.021)xyz[i*3+1]=0;
    }
    const g = new THREE.BufferGeometry();
    const attr = a => new THREE.Float32BufferAttribute(a,3);
    g.setIndex(index);
    g.setAttribute('color',attr(rgb));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    const pos = attr(xyz);
    g.setAttribute('position',pos);
    g.computeVertexNormals();
    return g;
  }
  return {point,quad,sweep,oval,finish, count:()=>xyz.length/3};
}

// Small, repeatable Voronoi scale cells. Dark seams between raised centres.
export function scales() {
  const N=256, data=new Uint8Array(N*N*4);
  let state=137;
  const rand=() => ((state=Math.imul(state,16807)>>>0)/4294967296);
  const jitter=Array.from({length:1024},()=>[rand()*.82,rand()*.82,rand()]);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++) {
    const u=x/8, w=y/8;
    let nearest=10, next=10, tint=0;
    for(let i=~~u-1;i<=~~u+1;i++) for(let j=~~w-1;j<=~~w+1;j++) {
      const [a,b,c]=jitter[(i&31)+32*(j&31)];
      const d=(i+a-u)**2+(j+b-w)**2;
      if(d<nearest) { next=nearest; nearest=d; tint=c; }
      else if(d<next) next=d;
    }
    const l=183+42*smooth(0,.17,next-nearest)+22*tint+8*rand();
    const k=4*(x+y*N);
    data[k]=data[k+1]=data[k+2]=l;
    data[k+3]=255;
  }
  const map=new THREE.DataTexture(data,N,N);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// One continuous radius profile, from the tail tip to the neck.
// The cross sections also give the decorative scutes a surface to sit on.
const profile=[
  [-7.12,1.98,-.38,0,0],[-6.94,1.96,-.39,.047,.046],[-6.38,1.94,-.36,.097,.083],
  [-5.71,2.01,-.25,.148,.135],[-5.05,2.17,-.11,.202,.169],
  [-4.26,2.42,-.01,.26,.226],[-3.40,2.70,0,.345,.317],[-2.62,2.91,0,.444,.408],
  [-1.97,3.045,0,.55,.497],[-1.42,3.109,0,.648,.585],
  [-.82,3.10,0,.755,.71],[-.31,3.061,0,.862,.80],
  [.22,2.993,0,.965,.871],[.82,2.94,0,.975,.874],[1.27,2.98,0,.897,.808],
  [1.71,3.115,0,.742,.675],[1.98,3.36,0,.632,.612],
  [2.16,3.62,0,.585,.569],[2.43,3.772,0,.551,.538],
  [2.72,3.83,0,.453,.487],[2.95,3.845,0,.06,.12]
];
const rust=color(0xc56332), sun=color(0xe59047), umber=color(0x562e30),
      coal=color(0x34232a), brass=color(0xf5b255),sand=color(0xffe0aa),
      throat=color(0xeead70), foot=color(0x764239), heel=color(0x4b2d2b),
      tip=color(0x38252a), pearl=color(0xffda8c);
function brindle(u,w,s,p){
  const {x,y,z}=p;
  const flank=sin(9*y+1.4*x)*.028+.036*sin(2*x-3*z)+.011*cos(24*x+3*y);
  const a=10.4*x+.39*x*x*(-.56)+1.2*sin(2.86*x)+.38*sin(x*3+y*5)+flank*3;
  const tiger=cos(a-.93*u+.29*sin(7*u+2*x));
  const stop=.146+.21*sin(x*4.8+.35)+.052*cos(x*10+2*z);
  const h=u+flank;
  const c=rust.clone().lerp(sun,.47+.38*sin(2*x+2.6*y-.58*z));
  c.lerp(throat,.88*smooth(-.26,-.53,h)).lerp(sand,.90*smooth(-.45,-.66,h));
  c.lerp(brass,.72*smooth(.28,.65,tiger)*smooth(stop-.14,stop+.1,h));
  c.lerp(umber,smooth(.74,.97,tiger+.14*u)*smooth(stop-.035,stop+.19,h));
  c.lerp(umber,.65*smooth(.87,.982,h+.038*sin(12*x)));
  const speck=cos(17.5*x+sin(7*y)+1.3*h)*cos(10*h+sin(4.5*x));
  c.lerp(umber,.75*smooth(.7,.93,speck)*smooth(-.53,-.42,h)*smooth(.26,-.145,h));
  return c.multiplyScalar(.952+.046*sin(y*13-z*3+12*x)+.02*sin(y*27-x*18));
}
// Each eyelid sweeps around the outside of the eyeball. Keeping these
// patches in the head's skin means that they also follow a raised head.
function addLids(builder){
  const {count,point,quad}=builder, lids=[];
  for(const side of [-1,1])for(const upper of [-1,1]){
    for(let i=0;i<=7;i++){
      const row=count();
      for(let j=0;j<=28;j++){
        const id=point(v(),(i===7?umber:rust).clone().lerp(sun,upper===1?.13:.49));
        const angle=(j-14)*PI/28;
        lids.push({id,side,upper,u:cos(angle),a:sin(angle),amount:i/7});
        if(i&&j){
          const q=row+j;
          if(side*upper>0)quad(q-30,q-29,q,q-1);
          else quad(q-29,q-30,q-1,q);
        }
      }
    }
  }
  return lids;
}
export function moveLids(g,blink){
  const pos=g.getAttribute('position'),normal=g.getAttribute('normal');
  for(const {id,side,upper,u,a,amount} of g.userData.lids){
    const phi=upper*(1.79-amount*(.84+blink*.965));
    const b=u*sin(phi),c=u*cos(phi);
    const x=a*.198+.01,depth=.009+c*.156;
    pos.setXYZ(id,3.057+.8660254*x+.5*depth,4.046+.175*b,side*(.464-.5*x+.8660254*depth));
    normal.setXYZ(id,.8660254*a+.5*c,b,side*(.8660254*c-.5*a));
  }
  // Update just the eyelids. A blink should not upload the entire mesh.
  const lids=g.userData.lids;
  const start=lids[0].id*3, end=lids[lids.length-1].id*3+3;
  for(const a of [pos,normal]){
    a.clearUpdateRanges();
    a.addUpdateRange(start,end-start);
    a.needsUpdate=true;
  }
}
export function tyrannosaur(feet,mobile){
  const builder=animalBuilder(mobile);
  const {sweep,oval,finish,count}=builder;
  const tailStart=count();
  sweep(profile,brindle,52,9);
  // Raised dorsal scales, alternating hues. Small relief breaks the silhouette.
  let id=0;
  for(let i=3;i<17;i++){
    const [x,y,z,r]=profile[i], [nx,ny,nz,nr]=profile[i+1];
    const n=Math.max(2,Math.round((nx-x)*6.5));
    for(let k=0;k<n;k++){
      const u=k/n, a=x+u*(nx-x), b=y+r+u*(ny+nr-y-r);
      const h=(.058+.016*cos(id*1.7))*smooth(-6,-.9,a)*smooth(2.28,1.47,a);
      if(h>.006)oval(a,b-.026,z+u*(nz-z),h*1.41,h,h*.73,id++%4===0?sun:umber,10,5);
    }
  }
  for(const side of [-1,1]){
    for(let i=4;i<=14;i++){
      const [x,y,z,ry,rz]=profile[i];
      for(let j=0;j<3;j++){
        const a=.43+.11*sin(12.4*x)+.16*j;
        const r=(.022+.013*cos(4.73*x+j*1.21))*smooth(-6,-2,x);
        const l=x+.1*j;
        const n=profile[i+1],h=(l-x)/(n[0]-x);
        const b=y+h*(n[1]-y)+(ry+h*(n[3]-ry))*a;
        const width=(rz+h*(n[4]-rz))*Math.sqrt(1-a*a);
        oval(l,b,z+h*(n[2]-z)+side*width,r*1.46,r,r*.79,j===1?pearl:brass,8,5);
      }
    }
  }
  const tailEnd=count();
  // Small forearms carried against the chest. The palms face each other.
  for(const side of [-1,1]){
    const a=side;
    const arm=(u,w,s,p)=>rust.clone().lerp(sun,.5+.25*w).lerp(foot,.65*smooth(2.64,2.25,p.y));
    sweep([
      [1.53,3.29,a*.51,.02,.02],[1.58,2.99,a*.658,.204,.186],
      [1.535,2.79,a*.766,.186,.155],[1.40,2.57,a*.818,.144,.123],
      [1.39,2.468,a*.817,.119,.125],[1.48,2.438,a*.814,.109,.108],
      [1.685,2.384,a*.796,.101,.092],[1.84,2.341,a*.756,.074,.076],
      [1.95,2.253,a*.741,.086,.073],[2.024,2.23,a*.74,.049,.044]
    ],arm,20,5);
    for(const j of [0,1]){
      const x=2.02-j*.075,y=2.26-j*.105,z=a*(.708+.076*j);
      sweep([[x-.12,y+.065,z,.056,.055],[x,y,z,.052,.044],[x+.059,y-.056,z-a*.017,.039,.037]],foot,13,4);
      sweep([[x+.041,y-.025,z-a*.013,.043,.039],[x+.086,y-.083,z-a*.016,.032,.029],
        [x+.088,y-.14,z-a*.03,.016,.018],[x+.055,y-.198,z-a*.044,.001,.001]],tip,14,4);
    }
  }
  const headStart=count();
  const jaw=makeHead(builder);
  const lids=addLids(builder);
  const headEnd=count();
  for(const f of feet){
    f.start=count();
    const {side,hip:h,knee:k,ankle:a,ball:b}=f;
    const leg=(u,w,s,p)=>{
      const {x,y}=p;
      const tint=rust.clone().lerp(sun,.35+.21*u+.14*sin(y*5+5*x));
      const bars=cos(y*15-2.6*x+sin(5*x+3*y));
      tint.lerp(umber,.9*smooth(.86,.95,bars)*smooth(.33,-.36,u)*smooth(1.63,2.6,y));
      tint.lerp(throat,.51*smooth(.6,.95,u)*smooth(2.61,1.4,y));
      tint.lerp(foot,smooth(1.64,.63,y));
      tint.lerp(heel,.64*smooth(.78,.97,cos(y*52+.6*u))*smooth(1.15,.85,y));
      return tint.multiplyScalar(.96+.039*cos(6*s+.4*sin(17*x)));
    };
    // Sections through the thigh, calf, raised heel and long foot.
    sweep([
      [h.x-.17,3.836,h.z*.74,.02,.02],
      [h.x-.14,3.63,h.z*.912,.425,.281],
      [h.x-.035,h.y+.159,h.z,.673,.397],
      [h.x+.062,h.y-.14,h.z*1.039,.739,.427],
      [h.x+.254,2.67,h.z*1.081,.673,.405],
      [k.x-.251,2.332,k.z*1.079,.54,.339],
      [k.x-.109,k.y+.114,k.z*1.04,.454,.31],
      [k.x-.119,k.y-.052,k.z,.459,.293],
      [k.x-.36,k.y-.229,k.z*.965,.534,.29],
      [a.x+.53,a.y+.558,a.z*1.118,.514,.264],
      [a.x+.184,a.y+.308,a.z*1.04,.37,.201],
      [a.x+.008,a.y+.123,a.z,.245,.164],
      [a.x-.007,a.y-.036,a.z,.204,.155],
      [a.x+.123,a.y-.225,a.z*.955,.171,.132],
      [b.x-.235,b.y+.382,b.z*1.067,.151,.116],
      [b.x-.081,b.y+.183,b.z,.167,.134],
      [b.x-.017,b.y+.067,b.z,.165,.141],
      [b.x+.024,b.y-.029,b.z,.107,.099]
    ],leg,34,5,undefined,true);
    f.toeStart=count();
    const toe=(u,w,s,p)=>heel.clone().lerp(foot,smooth(-.75,.41,u))
      .lerp(sun,.42*smooth(.25,.97,u)*(.73+.19*cos(s*5)));
    const x=b.x,z=b.z;
    oval(x+.026,.135,z,.221,.142,.199,toe,24,16);
    for(const j of [-1,0,1]){
      const len=j===0?.767:.597;
      const lateral=j*.26;
      const coord=(d,h,r,rw)=>[x+d*len,h,z+(lateral*(.1+.94*d)),r,rw];
      sweep([
        coord(-.095,.133,.05,.058),coord(.123,.127,.118,.121),
        coord(.346,.105,.116,.099),coord(.474,.096,.095,.086),
        coord(.63,.104,.11,.092),coord(.75,.089,.092,.081),coord(.837,.088,.048,.045)
      ],toe,20,4);
      sweep([coord(.705,.108,.055,.052),coord(.769,.108,.071,.061),
             coord(.86,.104,.059,.046),coord(.946,.072,.032,.021),coord(1,.035,.001,.001)],
        (u,w,s)=>tip.clone().lerp(color(0xad8567),.33*smooth(1.6,4,s)+.12*u),16,4);
    }
    f.end=count();
  }
  const g=finish(feet);
  g.userData={headStart,headEnd,tailStart,tailEnd,...jaw,lids};
  moveLids(g,0);
  return g;
}
