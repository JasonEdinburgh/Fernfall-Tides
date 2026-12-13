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
export function animalBuilder() {
  const xyz = [], rgb = [], index = [], uv = [];
  function point(p, c) {
    const id = xyz.length / 3;
    xyz.push(p.x, p.y, p.z);
    rgb.push(c.r, c.g, c.b);
    // Oblique projection for a seamless fine grain across adjoining parts.
    uv.push(.56*p.x+.12*p.y+.27*p.z, .55*p.y+.37*p.z-.09*p.x);
    return id;
  }
  function quad(a, b, c, d) {
    index.push(a,b,d,b,c,d);
  }
  function sweep(keys, tint, sides=12, steps=3, normalAxis=v(0,0,1)) {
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
      const up = v().crossVectors(normalAxis,dir).normalize();
      const across = v().crossVectors(dir,up);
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
  // GPU pose blending animates the geometry including the shadow pass. Bake
  // normals for each pose too so that the sun rolls over the moving wings.
  function finish(poses,legs=[]) {
    for(const f of legs)for(let i=f.start;i<f.end;i++){
      if(xyz[i*3+1]<.021)xyz[i*3+1]=0;
    }
    const g = new THREE.BufferGeometry();
    const attr = a => new THREE.Float32BufferAttribute(a,3);
    g.setIndex(index);
    g.setAttribute('color',attr(rgb));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    const pos = attr(xyz);
    g.morphAttributes.position = [];
    g.morphAttributes.normal = [];
    for(const pose of poses) {
      const p=pos.clone();
      for(let i=0;i<pos.count;i++) {
        p.setXYZ(i, ...pose(pos.getX(i),pos.getY(i),pos.getZ(i)));
      }
      g.setAttribute('position',p);
      g.computeVertexNormals();
      g.morphAttributes.position.push(p);
      g.morphAttributes.normal.push(g.getAttribute('normal'));
      g.deleteAttribute('normal');
    }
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

export function sauropod(feet, palette, mobile) {
  const {oval,sweep,finish,count}=animalBuilder();
  const [base,dark,belly,ochre,highlight]=palette.map(color);
  const crease=color(0x302620), horn=color(0x897157);
  function hide(u,w,s,p) {
    const a=2.7*s+.27*sin(6.7*s)+.58*u+.23*sin(13*u+2*s);
    const bars=sin(a)*.58+sin(2*a)*.19+.57;
    const mark=.04*sin(8*a+u*5)+.07*sin(8*u-1.6*s);
    const c=base.clone().lerp(belly, .96*smooth(-.32,-.78,u+mark));
    c.lerp(dark,smooth(.7,.92,u+.6*bars+mark)*.88);
    c.lerp(ochre,.8*smooth(.16,.02,abs(u-.36-.13*cos(a)+mark*.5)));
    c.lerp(highlight, smooth(.94,1,sin(a*1.8)) * smooth(.18,0,abs(u+.04+mark)));
    c.lerp(ochre,.53*smooth(.85,1,u));
    return c.multiplyScalar(.96+.045*cos(s*35+sin(13*u))+.038*sin(12*p.x+7*p.z+8*p.y));
  }
  // One uninterrupted profile from the curled tail through the rib cage and
  // neck to the muzzle. Increasing section spacing controls the local taper.
  sweep([
    [-10.65,1.56,2.1,0,0],[-10,1.34,2,.075,.066],[-9.05,1.17,1.6,.12,.1],
    [-7.8,1.24,1.03,.185,.16],[-6.45,1.68,.46,.274,.25],[-5,2.4,.11,.44,.36],
    [-3.88,2.95,0,.686,.59],[-2.81,3.2,0,1.06,.98],[-1.79,3.24,0,1.46,1.4],
    [-.72,3.22,0,1.64,1.57],[.28,3.26,0,1.65,1.55],[1.27,3.48,0,1.46,1.36],
    [1.95,3.84,0,1.21,1.08],[2.46,4.38,.025,.855,.78],[2.81,5.15,.048,.654,.61],
    [3.05,6.03,.06,.566,.52],[3.22,6.91,.083,.46,.432],[3.45,7.77,.11,.386,.36],
    [3.74,8.39,.19,.345,.33],[4.12,8.75,.24,.319,.31],[4.52,8.87,.26,.327,.302],
    [4.87,8.88,.26,.439,.365],[5.16,8.81,.26,.379,.322],[5.5,8.72,.26,.303,.288],
    [5.77,8.67,.26,.27,.25],[5.91,8.685,.26,.178,.189],[5.955,8.68,.26,.02,.026]
  ],hide,mobile?26:36,mobile?5:7);
  // Nuchal plates, graduated in size from shoulder to skull.
  for(const [x,y,size] of [[-2.9,4.12,.13],[-2.5,4.38,.17],[-2.05,4.59,.18],
    [-1.6,4.72,.18],[-1.14,4.82,.19],[-.65,4.84,.18],[-.16,4.87,.18],
    [.31,4.89,.18],[.78,4.91,.18],[1.23,4.91,.18],[1.66,4.94,.18],
    [2.03,5.12,.17],[2.24,5.49,.158],[2.39,5.92,.142],[2.54,6.36,.129],
    [2.68,6.78,.11],[2.8,7.19,.1],[2.93,7.59,.09],[3.044,7.97,.085]]) {
    const z=.03*max(0,y-4);
    const d=smooth(1.75,2.45,x);
    sweep([[x+.05*d,y-.05,z,size,size*.46],[x-size,y+size*(1-d*.8),z,.7*size,.33*size],
      [x-1.72*size,y+size*(1.68-d),z,0,0]],ochre,7,2);
  }
  // Match each leg sweep to its own upper, lower and pad bones. This
  // avoids binding belly or shoulder vertices to the wrong nearby leg.
  for(const foot of feet){
    const {x,z,side,front}=foot;
    foot.start=count();
    const r=front?.46:.535, k=front?-.425:.46;
    const leg=(u,w,s,p)=>base.clone().lerp(belly,.25*clip(-u))
      .lerp(dark,.44*clip(1.3-p.y)+.27*smooth(3,3.8,p.y))
      .multiplyScalar(.96+.035*sin(25*p.y+w));
    sweep([
      [x*.91,4.14,z*.69,.05,.05],[x*.95,3.84,z*.79,r*1.29,r*1.05],
      [x,3.27,z*.92,r*1.44,r*1.19],[x+k*.44,2.64,z,r*1.24,r*1.09],
      [x+k,2.01,z,r*1.08,r*.97],[x+k*.57,1.52,z,r*.95,r*.91],
      [x+k*.18,.94,z,r*.84,r*.84],[x,.56,z,r*.93,r*.93],
      [x+.03,.29,z,r*1.09,r],[x+.068,.127,z,r*1.18,r*1.07],
      [x+.075,.036,z,r*1.14,r*1.05],[x+.075,0,z,r*.92,r*.925]
    ],leg,mobile?16:22,mobile?3:4);
    // The bottom of the pad is planar. Nails stop above the contact surface.
    for(let i=-1;i<=1;i++) {
      const a=.57*i;
      oval(x+.08+r*1.04*cos(a),.156,z+sin(a)*r,.128,.145,.119,horn,mobile?10:14,mobile?6:9);
    }
    foot.end=count();
  }
  for(const side of [-1,1]) {
    const z=.26;
    oval(4.99,8.93,z+side*.338,.197,.159,.059,dark);
    oval(5.012,8.93,z+side*.383,.114,.104,.047,color(0xeeb15a));
    oval(5.027,8.93,z+side*.414,.071,.085,.033,color(0x170f0b));
    oval(5.048,8.963,z+side*.446,.022,.023,.01,color(0xfff8d7));
    oval(4.976,9.047,z+side*.32,.194,.048,.09,ochre);
    oval(5.719,8.793,z+side*.22,.078,.049,.03,crease);
    sweep([[5.12,8.674,z+side*.31,.011,.011],[5.32,8.642,z+side*.299,.023,.028],
      [5.58,8.612,z+side*.284,.024,.021],[5.781,8.601,z+side*.251,.018,.021],
      [5.908,8.621,z+side*.17,.01,.014]],crease,7,3);
  }
  return finish([
    // Slow turn and forward dip. Rigid head, flexible lower neck.
    (x,y,z)=>{
      const n=smooth(4.1,8.45,y);
      return [x+n*.45, y-n*(.36+.2*(x-3)), z+n*.78];
    },
    (x,y,z)=>{
      const t=smooth(-3,-10,x);
      return [x+t*.3, y+t*.45, z+t*1.8];
    },
    (x,y,z)=>{
      const breath=smooth(1.2,2.68,y)*smooth(-4,0,x)*smooth(3.2,1.05,x);
      return [x,y+.065*breath,z*(1+.054*breath)];
    }
  ],feet);
}
