import {scales,animalBuilder} from './animal.js';
import {createWalker} from './trails.js';
import {createGrazer} from './herd.js';
import * as THREE from 'three';

// Model coordinates are in metres. Forward is +X, up is +Y.
const { sin, cos, abs, min, max, PI } = Math;
const clip = x => min(1, max(0, x));
function smooth(a, b, x) {
  const t = clip((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const color = c => new THREE.Color(c);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function pterosaur() {
  const {oval,sweep,quad,point,finish}=animalBuilder();
  const bone=color(0x632d21), plum=color(0x48262a), ochre=color(0xd76b2c);
  const jade=color(0x19555b), beak=color(0xffbf55);
  sweep([[-1,-.03,0,0,0],[-.56,-.01,0,.178,.184],[-.22,0,0,.23,.234],
    [.138,.003,0,.252,.219],[.4,.046,0,.164,.152],[.67,.164,0,.114,.109],
    [.91,.23,0,.176,.143],[1.14,.229,0,.106,.091],[1.75,.137,0,0,0]],
    (u,w,s)=>s>6.9 ? beak : plum.clone().lerp(ochre,smooth(.5,-1,u)*.88),12,3);
  sweep([[.24,.592,0,0,0],[.6,.434,0,.083,.05],[.91,.307,0,.109,.089],[1.02,.244,0,0,0]],
    ochre,8,2);
  for(const side of [-1,1]) {
    oval(.951,.273,.139*side,.045,.045,.024,color(0xffdf8f),6,4);
    oval(.956,.277,.157*side,.026,.026,.014,plum,6,4);
    // Chord sections follow the folded elbow, wrist, and elongated fourth digit.
    // [span, leading X, trailing X, height, leading edge thickness]
    const wing=[
      [.11,.213,-.67,0,.107],[.49,.075,-.852,.102,.088],[.98,-.14,-.94,.229,.077],
      [1.32,.11,-.87,.234,.068],[1.67,.418,-.868,.218,.056],[1.89,.52,-.886,.188,.052],
      [2.41,.335,-.924,.13,.043],[2.98,.039,-.97,.047,.034],[3.56,-.362,-1.03,-.078,.027],
      [4.06,-.816,-1.115,-.147,.017],[4.4,-1.208,-1.21,-.117,.002]
    ];
    sweep(wing.map(([s,x,b,y,r])=>[x,y,s*side,r,r]),plum,7,2,v(0,1,0));
    sweep([[-.31,-.02,side*.121,.11,.09],[-.81,-.031,side*.33,.064,.06],
      [-1.17,-.082,.459*side,.019,.016]],bone,6,2);
    const rows=12;
    for(let i=0;i<wing.length;i++) {
      const [span,x,back,y]=wing[i];
      for(let j=0;j<=rows;j++) {
        const q=j/rows;
        const p=v(x+(back-x)*q,y+sin(q*PI)*.097*(x-back)-q*q*.139*min(1,x-back),side*span);
        const c=ochre.clone().lerp(beak,.39*sin(PI*q));
        c.lerp(bone,.93*smooth(.4,.99,cos(i*3+.73*q)));
        c.lerp(jade,.91*smooth(2,3.98,span));
        c.lerp(plum,smooth(.71,.95,q));
        c.lerp(beak,.85*smooth(.15,.03,abs(span+.33*q-2.67)));
        const a=point(p,c);
        if(i>0&&j>0) quad(a-rows-2,a-rows-1,a,a-1);
      }
    }
  }
  return finish([1,-1].map(sign=>(x,y,z)=>{
    const t=abs(z), root=smooth(.19,1,t), tip=smooth(1.7,4.4,t);
    return [x+.163*root, y+sign*root*t*.44-.38*tip,
      z*(1-.094*root-.029*sign*tip)];
  }));
}

// Each route is a closed loop on the landscape. Keep the centreline
// away from trunks and leave space on both sides for sweeping tails.
const jade=[0x417c76,0x1d4147,0xf5c587,0xdf8e3b,0xffdb8b];
const amber=[0xbb7245,0x5e3433,0xffdb9d,0xf3b24e,0xffdf9a];
const sage=[0x808c68,0x304f47,0xf8cb94,0xeda345,0xffe6aa];
export const lagoon=[
  {x:-16.9,z:18,rx:6.5,rz:5.3,start:.03,dir:1,scale:1.08,palette:jade},
  {x:-3.6,z:31,rx:4.15,rz:3.5,start:PI+.2,dir:-1,scale:.57,palette:amber},
  {x:33.5,z:11,rx:3.8,rz:3.8,start:0,dir:-1,scale:.74,palette:sage}
];
export const meadow=[
  {x:-906,z:367,rx:16,rz:13,start:-.12,dir:1,scale:.95,palette:sage},
  {x:-906,z:367,rx:16,rz:13,start:PI-.22,dir:1,scale:.95,palette:jade}
];
// Two families browse either side of the open run, out of the trail loop.
export const grazers=[
  {x:-887.4,z:356.5,a:-1.64,scale:.76,palette:amber},
  {x:-885.2,z:364.8,a:-1.39,scale:.46,palette:sage},
  {x:-873.9,z:370,a:-.08,scale:.72,palette:jade},
  {x:-875.7,z:362,a:-.37,scale:.49,palette:amber}
];

export function createFauna(scene, terrain, {seed=7321,mobile=false,hydro,keepPlayerVisible}={}) {
  const grain=scales();
  const skin=new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.84, map:grain, bumpMap:grain, bumpScale:.026
  });
  keepPlayerVisible?.(skin);
  const sail=new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.81, side:THREE.DoubleSide
  });
  const walkers=[], flyers=[];
  function addWalkers(site,routes,make=createWalker){
    routes.forEach((route,i)=>{
      const animal=make(terrain,route,mobile,skin,i,hydro);
      animal.skin.name=site+' sauropod '+(i+1);
      scene.add(animal.skin);
      walkers.push(animal);
    });
  }
  // On other seeds the east ridge can extend onto the shore path.
  // Use the broader southern beach, independent of any player edits.
  const shore=seed===7321?lagoon:[lagoon[0],lagoon[1],{...lagoon[2],x:26,z:25}];
  addWalkers('Lagoon',shore);
  if(seed===7321){
    addWalkers('Meadow',meadow);
    addWalkers('Grazing',grazers,createGrazer);
  }
  const herd=walkers.map(w=>w.member);
  function reground(x,z,radius){
    for(const walker of walkers)walker.refresh(x,z,radius);
  }
  const wing=pterosaur();
  for(let i=0;i<6;i++) {
    const m=new THREE.Mesh(wing,sail);
    m.name='Glider '+(i+1);
    m.scale.setScalar([.93,.7,.76,.64,.76,.6][i]);
    m.castShadow=true;
    scene.add(m);
    flyers.push(m);
  }
  function update(time,camera,dt=0,threat=null) {
    for(const walker of walkers)walker.update(time,camera.position,dt,threat,herd);
    flyers.forEach((m,i)=>{
      const near=i<3;
      const t=time+(seed%23)*.05;
      const a=near ? 1.236+i*.405+t*.196 : 3.6+i*.29-t*.147;
      const r=[17,12,16,19,21,18][i];
      const x=3+r*cos(a), z=.84*r*sin(a);
      const h=[20.8,18.3,21.5,24,27,22][i]+2.7*sin(a*2+i)+.63*sin(t*.71+i*6);
      const f=sin(t*(3.28+.19*i)+i)*smooth(-.66,.44,cos(t*.73+i));
      m.position.set(x,h+f*.115,z);
      m.rotation.order='YXZ';
      m.rotation.y=-Math.atan2(.84*cos(a),-sin(a))+(near?0:PI);
      m.rotation.x=(near?-.24:.24)+.135*sin(a*3);
      m.rotation.z=.045*cos(a*2.3)+f*.055;
      m.morphTargetInfluences[0]=max(0,f);
      m.morphTargetInfluences[1]=max(0,-f);
    });
  }
  return {update,reground,herd};
}
