import * as T from 'three';
import {sauropod} from './animal.js';

const {sin,cos,sqrt,PI,abs,min,max}=Math;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const rotation=()=>new T.Quaternion();
const tau=2*PI;
export const stride=3.04, stance=.72, seconds=2.55, ankleY=.56;
const hipX=stride*.575, hipY=3.27;
const ease=(a,b,x)=>{
  const t=min(1,max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
export const limbs=[
  {label:'Left hind',front:false,side:-1,offset:0},
  {label:'Left fore',front:true,side:-1,offset:.35},
  {label:'Right hind',front:false,side:1,offset:.5},
  {label:'Right fore',front:true,side:1,offset:.85}
];

function bone(parent,name,origin,bones){
  const b=new T.Bone();b.name=name;b.position.copy(origin);parent.add(b);
  b.index=bones.length;bones.push(b);return b;
}
function bindLegs(geometry,feet,tail,neck){
  const p=geometry.getAttribute('position'),indices=[],weights=[];
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),f=feet.find(f=>i>=f.start&&i<f.end);
    if(!f){
      const w=ease(2.9,6.1,-p.getX(i)),n=ease(4.0,6.35,y)*ease(1.7,3.0,p.getX(i));
      indices.push(0,tail.index,neck.index,0);weights.push(1-w-n,w,n,0);continue;
    }
    const b=ease(2.84,3.98,y), l=ease(1.43,2.52,y),k=ease(.34,.97,y);
    indices.push(0,f.upper.index,f.lower.index,f.sole.index);
    weights.push(b,l-b,k-l,1-k);
    // Keep the body-only breathing pose out of the legs.
    for(const a of geometry.morphAttributes.position)a.setXYZ(i,p.getX(i),y,p.getZ(i));
  }
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  // Recompute normals of the independent sweeps after removing the breath.
  const n=geometry.getAttribute('normal');
  for(const a of geometry.morphAttributes.normal){
    for(const f of feet)for(let i=f.start;i<f.end;i++)a.setXYZ(i,n.getX(i),n.getY(i),n.getZ(i));
  }
}

// Keep the mesh origin on the path. Only the skeleton moves relative to it.
// Each target is the centre of a pad in mesh space, with any swing lift
// already added. Its support height follows the terrain under the stride.
export function createRig(palette,mobile,material,ground){
  const feet=limbs.map(desc=>{
    const {front,side}=desc,x=hipX*(front?1:-1),z=side*(front?.86:.97);
    const hip=v(x,hipY,z*.92),knee=v(x+(front?-.425:.46),2.01,z),ankle=v(x,ankleY,z);
    const a=knee.clone().sub(hip),b=ankle.clone().sub(knee);
    return {...desc,x,z,hip,a,b,la:a.length(),lb:b.length(),ankleY,
      axisA:a.clone().normalize(),axisB:b.clone().normalize(),
      shoulder:v(),knee,ankle,reachError:0,planted:false,heading:0};
  });
  const geometry=sauropod(feet,palette,mobile);
  const skin=new T.SkinnedMesh(geometry,material);
  // A fixed local sphere covers the tail sweep, neck and full stride. It
  // lets Three skip off-camera herds without reading back animated vertices.
  skin.boundingSphere=new T.Sphere(v(0,3,0),14);
  skin.castShadow=skin.receiveShadow=true;
  const bones=[],pivot=v(0,hipY,0),body=bone(skin,'Trunk',pivot,bones);
  for(const f of feet){
    f.upper=bone(body,f.label+' upper',f.hip.clone().sub(pivot),bones);
    f.lower=bone(f.upper,f.label+' lower',f.a,bones);
    f.sole=bone(f.lower,f.label+' pad',f.b,bones);
  }
  const tail=bone(body,'Tail base',v(-3,-.25,0),bones);
  const neck=bone(body,'Neck base',v(2.35,.91,0),bones);
  bindLegs(geometry,feet,tail,neck);
  skin.bind(new T.Skeleton(bones));

  const spin=new T.Euler(0,0,0,'YXZ'),up=v(0,1,0);
  const d=v(),pole=v(),axis=v(),qa=rotation(),qb=rotation(),twist=rotation();
  let pitch=0,roll=0,sway=0,height=hipY,origin,previousPhase;
  const measured={reachError:0};
  const underside=[v(-6.56,1.35,.49),v(-8.63,1.02,1.41),v(-10.52,1.46,2.1)];
  let heading=0,lastProbe=-Infinity,lift=0,clearance=0;

  // Let the tail follow the previous heading through a turn. Sample the
  // underside of its resting curve to lift it clear of rising ground.
  function steerTail(first,dt,time,angle,swing){
    const yaw=skin.rotation.y;
    if(first)heading=yaw;
    const turn=Math.atan2(sin(heading-yaw),cos(heading-yaw))*Math.exp(-dt*.23);
    heading=yaw+turn;
    tail.rotation.set(0,min(.63,max(-.82,turn-.18)),angle,'YXZ');
    if(ground&&(first||time-lastProbe>=.085||time<lastProbe)){
      lastProbe=time;clearance=0;
      for(const sample of underside){
        const m=swing*ease(3,10,-sample.x);
        d.set(sample.x+.3*m,sample.y+.45*m-hipY,sample.z+1.8*m);
        d.sub(tail.position).applyQuaternion(tail.quaternion).add(tail.position);
        d.applyQuaternion(body.quaternion).add(body.position);
        d.multiply(skin.scale).applyQuaternion(skin.quaternion).add(skin.position);
        const rise=(ground(d.x,d.z)-d.y)/skin.scale.y+.48;
        clearance=max(clearance,min(.76,rise/(-sample.x-3)));
      }
    }
    lift+=(clearance-lift)*(first?1:1-Math.exp(-(lift<clearance?10:4)*dt));
    tail.rotation.z-=lift;
  }

  function solve(f,step,first){
    // Intersect two spheres, centred on shoulder and ankle. The pole picks
    // the forward hind knee or the rear-facing elbow on the resulting circle.
    d.copy(f.ankle).sub(f.shoulder);
    const asked=d.length(),length=min(f.la+f.lb-.0001,max(abs(f.la-f.lb)+.0001,asked));
    f.reachError=abs(asked-length);
    if(asked>1e-8)d.multiplyScalar(1/asked);else d.set(0,-1,0);
    if(f.reachError)f.ankle.copy(f.shoulder).addScaledVector(d,length);
    pole.set(f.front?-1:1,0,f.side*.12);
    pole.addScaledVector(d,-pole.dot(d)).normalize();
    const along=(f.la*f.la-f.lb*f.lb+length*length)/(2*length);
    f.knee.copy(f.shoulder).addScaledVector(d,along).addScaledVector(pole,sqrt(max(0,f.la*f.la-along*along)));
    qa.setFromUnitVectors(f.axisA,axis.copy(f.knee).sub(f.shoulder).normalize());
    qb.setFromUnitVectors(f.axisB,axis.copy(f.ankle).sub(f.knee).normalize());
    f.upper.quaternion.copy(body.quaternion).invert().multiply(qa);
    f.lower.quaternion.copy(qa).invert().multiply(qb);
    // The leg bends above a level pad. Cancel the root's turn while the
    // foot bears weight, then rotate the toes forward as it lifts.
    if(first||(step.planted&&(!f.planted||step.phase<f.previous)))f.heading=skin.rotation.y;
    const turn=f.heading-skin.rotation.y;
    const hold=step.planted?1:1-ease(stance,1,step.phase);
    twist.setFromAxisAngle(up,Math.atan2(sin(turn),cos(turn))*hold);
    f.sole.quaternion.copy(qb).invert().multiply(twist);
    f.previous=step.phase;f.planted=step.planted;
  }

  function pose(phase,steps,time,motion=1,delta=1/60,browse=0,alarm=0){
    const first=origin===undefined||abs(phase-previousPhase)>1;
    const dt=max(0,delta),blend=first?1:1-Math.exp(-11*dt);
    const phi=phase*tau;
    const [lh,lf,rh,rf]=steps;
    const back=lh.support+rh.support,front=lf.support+rf.support;
    const base=(front+back)*.25;
    const slope=Math.atan2(front-back,4*hipX);
    const lean=.19*(lh.support+lf.support-rh.support-rf.support);
    pitch+=blend*(min(.38,max(-.38,slope))-pitch);
    roll+=blend*(min(.31,max(-.31,lean))-roll);
    let shift=0;
    for(let i=0;i<4;i++)shift+=feet[i].side*.092*cos(tau*(steps[i].phase-.36));
    sway+=blend*(motion*shift-sway);
    body.quaternion.setFromEuler(spin.set(roll+.014*motion*sin(phi-.3),
      .024*motion*cos(phi-.1),pitch+.009*motion*sin(2*phi),'YXZ'));

    // Reserve room for nearly a metre of horizontal stride at ground level.
    // Otherwise the body would rise with a swinging foot and drop sharply at
    // touchdown. The exact current reach always takes priority after an edit.
    let cap=Infinity,resting=Infinity;
    for(let i=0;i<4;i++){
      const f=feet[i];
      f.ankle.copy(steps[i].pad);f.ankle.y+=ankleY;
      f.shoulder.copy(f.upper.position).applyQuaternion(body.quaternion);
      const dx=f.shoulder.x-f.ankle.x,dz=f.shoulder.z+sway-f.ankle.z;
      const reach=f.la+f.lb-.018;
      const span=dx*dx+dz*dz;
      cap=min(cap,f.ankle.y+sqrt(max(0,reach*reach-span))-f.shoulder.y);
      const limit=steps[i].support+ankleY+sqrt(max(0,reach*reach-max(.90,span)))-f.shoulder.y;
      const h=max(0,1-abs(resting-limit)/.085);
      resting=min(resting,limit)-h*h*.085*.25;
    }
    // Compensate for motion of the root vertically. Release a low stance
    // gradually but always honour a lower reach bound on the current frame.
    const y0=skin.position.y/skin.scale.y;
    const target=min(cap,resting-.06,hipY+base-.112+.036*motion*cos(2*phi+1.12));
    if(first)height=target;
    else{
      height+=origin-y0;
      height=min(cap,height+(target-height)*(1-Math.exp(-(target<height?15:7)*dt)));
    }
    origin=y0;previousPhase=phase;
    body.position.set(0,height,sway);
    measured.reachError=0;
    for(let i=0;i<4;i++){
      const f=feet[i];f.shoulder.add(body.position);
      solve(f,steps[i],first);
      measured.reachError=max(measured.reachError,f.reachError);
    }
    // The stride clock can stop. Breathing and small exploratory movements
    // continue on the game's own clock and freeze when it is paused.
    neck.rotation.z=-.42*pitch+.012*motion*sin(2*phi-.55)
      -browse*(1.36+.055*sin(2.4*time))+alarm*(.11+.045*sin(2*phi));
    const morph=skin.morphTargetInfluences;
    morph[0]=.36+.285*sin(.71*time)+.065*motion*sin(2*phi-1.6);
    morph[1]=.38*motion*sin(phi-.65)+.39*sin(.78*time);
    morph[2]=.44+.4*sin(1.46*time);
    steerTail(first,dt,time,-.072-.65*pitch+.008*motion*sin(2*phi-1),morph[1]);
    skin.updateMatrixWorld(true);
    return measured;
  }
  return {skin,feet,body,pose,ankleY};
}
