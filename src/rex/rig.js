import * as T from 'three';
import {tyrannosaur, scales} from './animal.js';

const {PI, sin, cos, sqrt, min, max, floor} = Math;
export const stance=.655;
const tau = 2*PI;
const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const clamp = x => min(1,max(0,x));
const ease = (lo,hi,x) => {
  const u = clamp((x-lo)/(hi-lo));
  return u*u*(3-2*u);
};

// A step supplies a foot position and orientation relative to the moving mesh.
// Flex the raised ankle over the toes. A reach bound lowers the pelvis when
// the ground drops away, before either leg can stretch.
function prepareLeg(f,s,body) {
  f.hipLocal.copy(f.upper.position).applyQuaternion(body.quaternion).add(body.position);
  f.ballLocal.set(0,.15,0).applyQuaternion(s.orientation).add(s.pad);
  const a=.58+.42*(f.ballLocal.x-f.hipLocal.x-.09)+.26*s.arc;
  f.hock.set(-f.lengthXY*sin(a),f.lengthXY*cos(a),-f.c.z).add(f.ballLocal);
  const dx=f.hipLocal.x-f.hock.x,dz=f.hipLocal.z-f.hock.z;
  return f.hipLocal.y-f.hock.y-sqrt(max(0,(f.la+f.lb-.04)**2-dx*dx-dz*dz));
}

function solveLeg(f,s,body,lower) {
  const {hipLocal:hip,ballLocal:ball,hock,axis,pole,kneeLocal:knee,qa,qb,qc}=f;
  hip.y-=lower;
  // The other two segments form a triangle. Project a forward, slightly
  // outward vector onto its bend plane to choose the knee solution.
  axis.subVectors(hock,hip);
  const d=axis.length();
  axis.normalize();
  pole.set(1,0,.115*f.side);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const along=(f.la*f.la-f.lb*f.lb+d*d)/(2*d);
  knee.copy(hip).addScaledVector(axis,along).addScaledVector(pole,sqrt(max(0,f.la*f.la-along*along)));
  qa.setFromUnitVectors(f.axisA,axis.subVectors(knee,hip).normalize());
  qb.setFromUnitVectors(f.axisB,axis.subVectors(hock,knee).normalize());
  qc.setFromUnitVectors(f.axisC,axis.subVectors(ball,hock).normalize());
  f.upper.quaternion.copy(body.quaternion).invert().multiply(qa);
  f.lower.quaternion.copy(qa).invert().multiply(qb);
  f.meta.quaternion.copy(qb).invert().multiply(qc);
  f.sole.quaternion.copy(qc).invert().multiply(s.orientation);
}

function bindSurface(g,feet,body,tail,neck,head,jaw){
  const p=g.getAttribute('position'),data=g.userData;
  const ids=[],weights=[];
  function bind(a,b=a,w=0){
    ids.push(a.index,b.index,0,0);
    weights.push(1-w,w,0,0);
  }
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i);
    const f=feet.find(f=>i>=f.start && i<f.end);
    if(f){
      if(i>=f.toeStart)bind(f.sole);
      else if(y>=2.46)bind(f.upper,body,ease(2.56,3.75,y));
      else if(y>=1.43)bind(f.lower,f.upper,ease(1.65,2.38,y));
      else if(y>=.54)bind(f.meta,f.lower,ease(.68,1.31,y));
      else bind(f.sole,f.meta,ease(.16,.47,y));
    }else if(i>=data.jawStart && i<data.jawEnd)bind(jaw);
    else if(i>=data.headStart && i<data.headEnd)bind(head);
    else if(i>=data.tailStart && i<data.tailEnd){
      if(x<-.645){
        const q=min(tail.length,(-x-.645)/.83), k=floor(q);
        bind(k?tail[k-1]:body, tail[min(k,tail.length-1)], q-k);
      }else if(x>1.96)bind(neck,head,ease(1.96,2.51,x));
      else bind(body,neck,ease(1.21,1.96,x));
    }else bind(body);
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
}

export function rig(mobile=false){
  const pivot=v(0,3.18,0);
  const feet=[{label:'Left',side:-1,offset:0},{label:'Right',side:1,offset:.5}].map(desc=>{
    const {side}=desc;
    const hip=v(0,3.18,side*.61), knee=v(.79,1.98,side*.60);
    const ankle=v(-.55,.97,side*.47), ball=v(0,.15,side*.398);
    const a=knee.clone().sub(hip),b=ankle.clone().sub(knee),c=ball.clone().sub(ankle);
    return {...desc,hip,knee,ankle,ball,a,b,c,la:a.length(),lb:b.length(),lc:c.length(),
      hipLocal:v(),ballLocal:v(),hock:v(),axis:v(),pole:v(),kneeLocal:v(),
      lengthXY:Math.hypot(c.x,c.y),axisA:a.clone().normalize(),axisB:b.clone().normalize(),axisC:c.clone().normalize(),
      qa:new T.Quaternion(),qb:new T.Quaternion(),qc:new T.Quaternion()};
  });
  const g=tyrannosaur(feet,mobile),grain=scales();
  const mat=new T.MeshStandardMaterial({roughness:.79,vertexColors:true,
    map:grain,bumpMap:grain,bumpScale:.023});
  const skin=new T.SkinnedMesh(g,mat);
  skin.boundingSphere=new T.Sphere(v(-1,2.4,0),8.6);
  skin.castShadow=skin.receiveShadow=true;
  const bones=[];
  function bone(parent,name,offset){
    const b=new T.Bone();
    b.name=name; b.index=bones.length; b.position.copy(offset);
    parent.add(b); bones.push(b);
    return b;
  }
  const body=bone(skin,'Trunk',pivot);
  for(const f of feet){
    f.upper=bone(body,f.label+' thigh',f.hip.clone().sub(pivot));
    f.lower=bone(f.upper,f.label+' shin',f.a);
    f.meta=bone(f.lower,f.label+' metatarsal',f.b);
    f.sole=bone(f.meta,f.label+' toes',f.c);
  }
  const tail=[];
  for(let i=0;i<8;i++){
    tail.push(bone(i?tail[i-1]:body,'Tail '+(i+1),i?v(-.83,-.145,0):v(-1.06,-.04,0)));
  }
  const neck=bone(body,'Neck',v(1.65,-.13,0));
  const head=bone(neck,'Head',v(.71,.77,0));
  const jaw=bone(head,'Jaw',v(.34,-.28,0));
  bindSurface(g,feet,body,tail,neck,head,jaw);
  skin.bind(new T.Skeleton(bones));


  function pose(phase,steps,time,motion,slope,turn,roar){
    const phi=phase*tau, cycle=(phase-stance/2)*tau;
    const roll=.032*motion*cos(cycle-.2), yaw=-.069*motion*cos(phi+.16);
    const pitch=.015*motion*cos(2*cycle-.8)+.051*roar+.29*slope;
    body.position.set(0,3.124+.054*motion*cos(2*cycle)+.009*sin(2*time),-.154*motion*cos(cycle));
    body.rotation.set(roll,yaw,pitch,'YXZ');
    const lower=max(0,prepareLeg(feet[0],steps[0],body),prepareLeg(feet[1],steps[1],body));
    body.position.y-=lower;
    for(let i=0;i<feet.length;i++)solveLeg(feet[i],steps[i],body,lower);

    // Curl the tail into the path just travelled and propagate a delayed
    // wave through it. Keep the head moving gently during a pause.
    for(let i=0;i<tail.length;i++){
      const wave=phi-.46*i;
      tail[i].rotation.set(0,turn+.031*motion*sin(wave)+.011*cos(time-.4*i)-(i?0:.53*yaw),
        .007*motion*cos(2*wave+.2)+.008*sin(.95*time-.5*i)-(i?0:.72*pitch),'YXZ');
    }
    const look=.06*sin(.91*time)+.07*sin(.43*time+.7);
    neck.rotation.set(-.35*roll,-.56*yaw+.025*sin(2*phi-.3)*motion+look,.19*roar+.023*sin(2*phi-.45)*motion,'YXZ');
    head.rotation.set(-.57*roll,-.35*yaw+look+.045*sin(1.47*time),.11*roar+.019*sin(2*phi+.38)*motion-.55*pitch,'YXZ');
    jaw.rotation.z=-.48*roar-.022-.014*sin(1.7*time+.38);
    skin.updateMatrixWorld(true);
  }
  return {skin,feet,body,pose};
}
