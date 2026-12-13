import * as T from 'three';

// +X is the snout, +Y is up. A row is [x, lip height, skull height,
// half-width]. The mandible has its own profile below its lip.
const skull = [
  [2.01,3.54,.50,.30], [2.18,3.41,.91,.495], [2.37,3.39,1.05,.56],
  [2.59,3.48,1.01,.615], [2.79,3.584,.927,.607], [2.94,3.602,.848,.54],
  [3.10,3.566,.758,.492], [3.29,3.536,.724,.452], [3.51,3.489,.722,.411],
  [3.75,3.456,.687,.386], [3.94,3.467,.64,.376], [4.15,3.493,.592,.361],
  [4.295,3.514,.527,.318], [4.375,3.53,.44,.228], [4.417,3.538,.337,.139],
  [4.432,3.54,.252,.069], [4.435,3.54,.196,.001]
];
const chin = [
  [2.36,3.51,.05,.22], [2.48,3.56,.30,.368], [2.62,3.57,.419,.484],
  [2.77,3.56,.47,.493], [2.94,3.529,.443,.463], [3.12,3.478,.361,.407],
  [3.33,3.425,.292,.36], [3.58,3.37,.237,.309], [3.79,3.348,.227,.294],
  [4.05,3.363,.247,.292], [4.22,3.396,.243,.254], [4.325,3.412,.183,.178],
  [4.355,3.413,.155,.106], [4.369,3.413,.109,.001]
];
// The lip wraps under into the palate. At the outer edge the vertical
// section meets a flattened underside, so the teeth have a real socket.
const contour = [
  [1,0],[.985,.245],[.944,.465],[.872,.674],[.766,.819],[.634,.925],
  [.48,.978],[.31,1],[.18,.997],[.103,.982],[.055,.964],[.02,.918],
  [0,.859],[.003,.79],[.016,.711],[.041,.576],[.065,.402],[.078,.21],[.081,0]
];
const V = (x,y,z)=>new T.Vector3(x,y,z);
const C = n=>new T.Color(n);
const {sin,cos,min,max,PI,abs}=Math;
const clamp = t=>max(0,min(1,t));
function smooth(a,b,x) {
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}
function sample(rows,x) {
  let k=1;
  while(k<rows.length-1 && x>rows[k][0]) k++;
  const a=rows[max(k-2,0)], b=rows[k-1], c=rows[k], d=rows[min(k+1,rows.length-1)];
  const h=c[0]-b[0], t=clamp((x-b[0])/h);
  return [1,2,3].map(i=>{
    const m=(c[i]-a[i])*h/(c[0]-a[0]), n=(d[i]-b[i])*h/(d[0]-b[0]);
    return b[i]+t*(m+t*((3-2*t)*(c[i]-b[i])+(t-2)*m+(t-1)*n));
  });
}

export function makeHead(builder) {
  const {point,quad,oval,sweep,count}=builder;
  const amber=C(0xc56332), honey=C(0xdf8642), straw=C(0xffdf9f), cream=C(0xffe0aa);
  const walnut=C(0x562e30), espresso=C(0x331d22), umber=C(0x864028);
  const gum=C(0x884243), throat=C(0x421f2a), tooth=C(0xffebc3);
  function face(rows,lower=false) {
    const sign=lower?-1:1;
    const N=2*(contour.length-1);
    let start=count();
    for(let i=0;i<rows.length-1;i++) {
      const n=Math.max(3,Math.ceil((rows[i+1][0]-rows[i][0])/.032));
      for(let j=0;j<n || (i===rows.length-2 && j===n);j++){
        const x=rows[i][0]+j/n*(rows[i+1][0]-rows[i][0]);
        const [lip,h,r]=sample(rows,x);
        const ring=count();
        for(let l=0;l<N;l++){
          const k=min(l,N-l),[v,w]=contour[k];
          const side=(l<N/2?1:-1)*sign;
          // Past the front teeth the palate curves down to meet the lip
          // across the entire muzzle rather than pinching to a point.
          const rim=lower?smooth(4.235,4.319,x):smooth(4.31,4.39,x);
          const y=lip+sign*v*h*(k>12?1-rim:1);
          // A shallow hollow ahead of each orbit and a strong cheekbone.
          const hollow=lower?0:.043*Math.exp(-((x-3.49)**2/.052+(v-.50)**2/.042));
          const jaw=lower?.014*cos(7*x+1.6*v):.026*sin(9*x+2*v);
          const z=side*w*max(.0001,r*(1+jaw)-hollow);
          let colour;
          if(k>12){
            colour=gum.clone().lerp(throat,clamp((k-13)/3))
              .lerp(lower?cream:straw,rim*.85);
          }else if(lower){
            colour=amber.clone().lerp(honey,.48).lerp(cream,smooth(.06,.68,v+.08*sin(9*x)));
            colour.lerp(umber,.56*smooth(.17,.015,v)).lerp(walnut,.35*smooth(2.96,2.50,x));
          }else{
            const stripe=.52+.22*cos(14*x+v*1.7)+.09*sin(25*x+6*v);
            colour=amber.clone().lerp(honey,.62*smooth(2.7,4.52,x));
            const mask=smooth(.20,.05,abs(v-.56-.06*cos(5*x)))*smooth(3.43,2.99,x);
            colour.lerp(walnut,max(mask,.86*smooth(.43,.64,v-.54*stripe)));
            colour.lerp(honey,.63*smooth(.89,1,v));
            colour.lerp(straw,.77*smooth(.27,.042,v-.024*sin(17*x)));
            colour.lerp(umber,.45*smooth(.046,.0,v));
          }
          colour.multiplyScalar(.97+.046*sin(17*x+5*v)+.033*sin(59*x+11*v+sin(11*x)));
          point(V(x,y,z),colour);
        }
        if(ring>start)for(let k=0;k<N;k++){
          const a=ring+k,b=ring+(k+1)%N;
          quad(a-N,b-N,b,a);
        }
      }
    }
    // Close the backs of both volumes where they meet the neck.
    const end=count()-N;
    for(let k=1;k<N-1;k++){
      quad(start,start+k+1,start+k,start);
      quad(end,end+k,end+k+1,end);
    }
  }
  face(skull);
  for(const s of [-1,1]){
    // Forward facing eye, tilted across the narrowing face. Every layer is
    // embedded in its neighbour and turns with the skull in all views.
    const front=.50, side=Math.sqrt(1-front*front);
    function eyePoint(a,b,c) {
      return V(3.057+a*side+c*front,4.046+b,s*(.464-a*front+c*side));
    }
    function eye(a,b,c,rx,ry,rz,tint) {
      const n=20, rings=12;
      for(let i=0;i<=rings;i++){
        const t=PI*i/rings, h=max(.0001,sin(t));
        const start=count();
        for(let j=0;j<n;j++){
          const u=j*2*PI/n;
          const p=eyePoint(a-rx*cos(t),b+ry*h*cos(u),c+s*rz*h*sin(u));
          point(p,typeof tint==='function'?tint(h*cos(u)):tint);
        }
        if(i)for(let j=0;j<n;j++){
          const l=start+j, r=start+(j+1)%n;
          quad(l-n,r-n,r,l);
        }
      }
    }
    eye(0,0,-.004,.196,.168,.069,walnut);
    eye(.002,.003,.026,.148,.137,.071,espresso);
    eye(.006,.004,.046,.126,.118,.066,C(0xe3ab59));
    eye(.011,.005,.058,.116,.111,.063,C(0x103631));
    eye(.015,.006,.071,.104,.099,.063,u=>C(0x129d85).lerp(C(0x9ff7ad),smooth(.41,-.94,u)));
    eye(.023,.011,.094,.069,.083,.049,C(0x11151c));
    eye(.051,.052,.137,.024,.024,.009,C(0xfffdf5));
    eye(.008,-.022,.144,.009,.009,.005,C(0xbde9de));
    // The brow rises just behind the eye, sweeping down onto the nose.
    sweep([
      [2.64,4.24,s*.45,.036,.034],[2.77,4.29,s*.458,.137,.109],
      [2.888,4.326,s*.41,.157,.146],[2.984,4.261,s*.422,.126,.133],
      [3.12,4.213,s*.388,.088,.116],[3.25,4.17,s*.299,.059,.073],
      [3.36,4.126,s*.228,0,0]
    ],(u,w,t)=>walnut.clone().lerp(honey,smooth(-.3,.74,u)*.86).lerp(amber,.19),16,5);
    // Highlighted lower eyelid and tapered ridges behind the cheek.
    const arc=[];
    for(let k=0;k<=10;k++){
      const a=PI*(.02+.092*k),p=eyePoint(-.155*cos(a),-.132*sin(a),.044);
      arc.push([p.x,p.y,p.z,.026*sin(a),.026*sin(a)]);
    }
    sweep(arc,straw.clone().lerp(honey,.48),9,2);
    sweep([[2.52,3.911,s*.527,0,0],[2.676,3.983,s*.545,.092,.057],
      [2.794,3.996,s*.563,.062,.047],[2.928,4.007,s*.491,0,0]],umber,10,3);
    // The raised rim of the nostril is inset into the nasal arch.
    oval(4.128,3.904,s*.298,.117,.077,.050,umber,15,9);
    oval(4.134,3.906,s*.324,.078,.044,.034,espresso,14,9);
    sweep([[3.62,4.029,s*.184,0,0],[3.86,4.027,s*.194,.056,.073],
      [4.04,4.006,s*.195,.055,.091],[4.19,3.974,s*.196,.037,.053],
      [4.29,3.92,s*.16,0,0]],honey,12,4);
    // Pores along the maxilla make the soft outer lip easy to read.
    for(let j=0;j<10;j++){
      const x=3.215+.116*j,[y,h,r]=sample(skull,x),size=.011+.004*cos(j*2.7);
      oval(x,y+h*(.131+.027*sin(j*4.1)),s*(r*(.989+.026*sin(9*x+.262))),size,size*.91,.009,umber,8,4);
    }
  }
  // The soft corner of the mouth extends beneath the cheek.
  oval(2.86,3.539,0,.342,.148,.417,throat,20,10);
  function dentition(lower){
    const rows=lower?chin:skull;
    for(const s of [-1,1]){
      const arc=lower?[[4.245,.114],[4.259,.041]]:[[4.296,.194],[4.331,.117],[4.341,.038]];
      for(let j=0;j<12+arc.length;j++){
        const x=j<12?3.035+.108*j+(lower?-.035:0):arc[j-12][0];
        const [lip,,r]=sample(rows,x);
        const diameter=j<12?(lower?.068:.086)*(.87+.16*sin(.7+j*.52)):(lower?.061:.073);
        const base=diameter*.5, length=(lower?.073:.123)*(.8+.24*sin(j*.7+.4))*(j<2?.7:1);
        const direction=lower?1:-1,z=s*(j<12?r*(lower?.69:.796):arc[j-12][1]);
        // A slightly swept, rounded point and ivory enamel.
        sweep([
          [x,lip-direction*.052,z,base*.86,base*.9],
          [x,lip-direction*.005,z,base,base*.84],
          [x-.006,lip+direction*length*.55,z-s*.004,base*.68,base*.57],
          [x-.019,lip+direction*length*.94,z-s*.013,base*.26,base*.28],
          [x-.022,lip+direction*length,z-s*.017,0,0]
        ],(u,w,t)=>tooth.clone().lerp(C(0xc88d58),.48*smooth(1.7,0,t)),9,2);
      }
    }
  }
  dentition(false);
  const jawStart=count();
  face(chin,true);
  oval(3.588,3.327,0,.65,.105,.242,C(0xbd6161),22,14);
  dentition(true);
  const jawEnd=count();
  return {jawStart,jawEnd};
}
