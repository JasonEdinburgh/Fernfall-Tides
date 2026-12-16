import * as T from 'three';
import {tailContact} from './tail.js';
import {tyrannosaur, scales} from '../rex/animal.js';

const {PI, sin, cos, sqrt, min, max, abs, floor} = Math;
const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const clamp = x => min(1,max(0,x));
const ease = (lo,hi,x) => {
  const u = clamp((x-lo)/(hi-lo));
  return u*u*(3-2*u);
};
const limbs=[{label:'Left',side:-1},{label:'Right',side:1}];
const turn = (rest,from,to) => new T.Quaternion().setFromUnitVectors(
  rest.clone().normalize(),to.clone().sub(from).normalize());

function solveLeg(f,s,body){
  const hip=s.hip=f.upper.position.clone().applyQuaternion(body.quaternion).add(body.position);
  // The hock is above the ground. Roll it forward over the anchored toes
  // through stance, and flex it to tuck the lower leg during recovery.
  const x=s.ball.x-hip.x,z=s.ball.z-hip.z-f.c.z;
  // Keep the recovering foot clear of the belly. A forward reach needs
  // more drop than a toe swinging through beneath the hip.
  const drop=max(hip.y-s.ball.y,s.planted?max(1.32,1.22+.53*x):1.6+.18*max(0,x));
  s.ball.y=hip.y-drop;
  const lengthXY=Math.hypot(f.c.x,f.c.y);
  // The hock can roll while the toes stay planted. Intersect its circle
  // with the thigh/shin reach before solving the knee. Leave a bend at
  // both ends so the leg cannot lock straight or fold back onto itself.
  const span=Math.hypot(x,drop),straight=Math.atan2(x,drop);
  const angleFor=d=>Math.acos(max(-1,min(1,(span*span+lengthXY*lengthXY+z*z-d*d)/
    max(.0001,2*span*lengthXY))));
  const bend=angleFor(3.065),fold=angleFor(1.14);
  const desired=max(-.24,min(1.42,.58+.42*(x-.09)+.26*s.arc));
  const angle=max(straight-bend,min(straight+bend,max(desired,straight+fold)));
  const ankle=s.ankle=s.ball.clone().add(v(-lengthXY*sin(angle),lengthXY*cos(angle),-f.c.z));
  // A ledge can leave even a fully unrolled foot out of reach. Draw it
  // back inside the reachable shell, including the toe segment.
  const axis=ankle.clone().sub(hip);
  axis.y=min(-.52,axis.y);
  const d=max(1.14,min(3.065,axis.length()));
  axis.normalize();
  const aligned=hip.clone().addScaledVector(axis,d);
  s.ball.add(aligned.clone().sub(ankle));
  ankle.copy(aligned);
  // Hinge about the lateral axis. A projected forward pole changes
  // sign when a trailing ankle rises past the hip on a steep descent.
  const outward=.115*f.side;
  const pole=v(-axis.y,axis.x+outward*axis.z,-axis.y*outward).normalize();
  const along=(f.la*f.la-f.lb*f.lb+d*d)/(2*d);
  const knee=s.knee=hip.clone().addScaledVector(axis,along)
    .addScaledVector(pole,sqrt(max(0,f.la*f.la-along*along)));
  const qa=turn(f.a,hip,knee), qb=turn(f.b,knee,ankle), qc=turn(f.c,ankle,s.ball);
  const sole=s.orientation;
  f.upper.quaternion.copy(body.quaternion).invert().multiply(qa);
  f.lower.quaternion.copy(qa).invert().multiply(qb);
  f.meta.quaternion.copy(qb).invert().multiply(qc);
  f.sole.quaternion.copy(qc).invert().multiply(sole);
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

export function rig(world,mobile=false){
  const pivot=v(0,3.18,0);
  const feet=limbs.map(desc=>{
    const {side}=desc;
    const hip=v(0,3.18,side*.61), knee=v(.79,1.98,side*.60);
    const ankle=v(-.55,.97,side*.47), ball=v(0,.15,side*.398);
    const a=knee.clone().sub(hip),b=ankle.clone().sub(knee),c=ball.clone().sub(ankle);
    return {...desc,hip,knee,ankle,ball,a,b,c,la:a.length(),lb:b.length(),lc:c.length()};
  });
  const g=tyrannosaur(feet,mobile),grain=scales();
  const mat=new T.MeshStandardMaterial({roughness:.79,vertexColors:true,
    map:grain,bumpMap:grain,bumpScale:.023});
  const skin=new T.SkinnedMesh(g,mat);
  skin.frustumCulled=false; skin.castShadow=true; skin.receiveShadow=true;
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

  const tailSolve=world?tailContact(world,skin,body,tail):null;
  let previousTime=-1,previousState;
  // A collision, take-off or a cliff can change the support height within
  // one tick. Move the entire leg toward the new solution together. Most
  // steps follow the solver exactly, including their world-space lock.
  const chains=feet.map(f=>[f.upper,f.lower,f.meta,f.sole].map(b=>({
    bone:b,last:new T.Quaternion()
  })));
  function recover(state,steps){
    const dt=state.time-previousTime;
    for(let i=0;i<2;i++){
      const joints=chains[i];
      // At high refresh rates there can be two draws of the same tick.
      // Never consume an extra recovery step on the second draw.
      let fraction=state===previousState?0:1;
      if(dt>0&&previousTime>=0){
        const limit=min(.88,dt*46);
        for(const {bone,last} of joints){
          const angle=2*Math.acos(min(1,abs(last.dot(bone.quaternion))));
          if(angle>limit)fraction=min(fraction,limit/angle);
        }
      }
      for(const {bone,last} of joints){
        if(fraction<1)bone.quaternion.slerp(last,1-fraction);
        last.copy(bone.quaternion);
      }
      steps[i].recovering=fraction<1;
    }
  }
  const localTurn=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
  function flop(f,base){
    const relax=ease(0,.29,f.age)*(1-f.getUp),rise=f.getUp;
    const turn=new T.Quaternion().setFromEuler(new T.Euler(f.roll,0,f.pitch,'ZXY'));
    const bank=abs(sin(f.roll)),settle=ease(0,.18,f.age)*(1-rise);
    body.quaternion.slerp(turn,settle);
    // Lift before unrolling. Hold the folded knees close until the pelvis
    // is high enough for the toes to slip underneath.
    const height=f.height-base;
    body.position.y+=(height-body.position.y)*ease(0,.11,f.age)*(1-ease(0,.83,rise));
    body.position.x*=1-relax;body.position.z*=1-relax;
    const kick=f.hit<0?0:Math.exp(-5.3*f.hit)*sin(f.hit*19)*f.impact;
    for(let i=0;i<2;i++){
      const leg=feet[i],q=f.limbs[i].q,side=leg.side;
      const low=f.hand===side;
      const tuck=.16+.18*bank+.21*sin(PI*rise)+.31*ease(0,.25,f.age)*(1-ease(.39,.73,f.age));
      const thigh=tuck+q+(low?-.11:.14);
      const shin=-tuck*.77+q*.53;
      const ankle=.13+q*.44;
      const weight=ease(0,.29,f.age)*(1-ease(.42,1,rise));
      leg.upper.quaternion.slerp(localTurn(low?.082*f.hand:.053*side,.055*side,thigh),weight);
      leg.lower.quaternion.slerp(localTurn(0,0,shin-thigh),weight);
      leg.meta.quaternion.slerp(localTurn(0,0,ankle-shin),weight);
      leg.sole.quaternion.slerp(localTurn(.055*side,0,-ankle-.33+.42*q),weight);
    }
    neck.quaternion.slerp(localTurn(-.12*f.hand,-.13*f.hand,.155-.055*kick),relax);
    head.quaternion.slerp(localTurn(-.12*f.hand,.16*f.hand,-.14+.165*kick),relax);
    jaw.rotation.z-=relax*(.125+.09*kick);
    for(let i=0;i<tail.length;i++){
      const wave=sin(5*f.age-.45*i);
      tail[i].quaternion.slerp(localTurn(0,.034*wave,.034*wave-.011*f.lag),relax);
    }
  }
  // Match the rounded contact hull to the actual lumpy skin while lying
  // on the sand. Only a sampling of the mesh is needed during this stage.
  const padSamples=[],jawSamples=[],sample=v(),bind=g.attributes.position;
  for(let i=0;i<bind.count;i+=13){
    const x=bind.getX(i);
    if(x>2.42)jawSamples.push(i);
    else if(x>-.99&&x<1.6)padSamples.push(i);
  }
  function clearance(ids){
    let gap=Infinity;
    for(const i of ids){
      skin.getVertexPosition(i,sample).applyMatrix4(skin.matrixWorld);
      gap=min(gap,sample.y-world.floorAt(sample.x,sample.z));
    }
    return gap;
  }
  function settle(f){
    if(f.hit<0||f.getUp>.86)return;
    const blend=ease(.01,.14,f.hit)*(1-ease(.06,.68,f.getUp));
    if(!blend)return;
    const under=clearance(padSamples),jawGap=clearance(jawSamples);
    const lower=max(-.17,min(.26,jawGap-.014,under+.005))*blend;
    body.position.y-=lower;
    // The pinned side of the jaw can relax after an impact, even on a
    // sloping beach. Rotate at the base of the neck in the upright frame.
    const nod=-min(.39,max(-.19,(jawGap-lower-.054)/2.28))*blend;
    const q=body.quaternion.clone().invert().multiply(localTurn(0,0,nod)).multiply(body.quaternion);
    neck.quaternion.premultiply(q);
    skin.updateMatrixWorld(true);
  }
  function pose(state,actor,roar=0){
    const {root,legs,base,time,run,moving}=state;
    const c=cos(root.a),s=sin(root.a);
    // Keep every toe (including its heading and bank) locked in WORLD space.
    // The local IK solver receives the inverse of the moving root transform.
    skin.position.set(root.x,base,root.z);
    skin.rotation.y=-root.a;
    const steps=legs.map(p=>{
      const dx=p.x-root.x,dz=p.z-root.z;
      const pad=v(dx*c+dz*s,p.y-base,dz*c-dx*s);
      const orientation=rotation(p.roll,root.a-p.a,p.pitch);
      const ball=v(0,.15,0).applyQuaternion(orientation).add(pad);
      return {ball,pad,orientation,arc:p.arc||0,planted:p.planted};
    });
    const breath=sin(time*2.37);
    const brace=sin(PI*actor.brace/.39)*actor.impact;
    // Keep turns and kicks from moving the support foot. Body lean goes
    // through the hip solve; the planted ankle is still a world-space target.
    const roll=state.roll+actor.bank;
    const yaw=state.yaw+.013*sin(time*1.6)-actor.look*.15;
    const swim=state.swim||0,surface=swim*(1-ease(.05,1.3,actor.dive||0));
    const pitch=state.lean+.047*roar+.009*breath+
        (1-swim)*(actor.slope*.48-.064*actor.drive-.12*brace+.075*actor.brake-.09*actor.land);
    const crouch=.14*actor.brake+.245*actor.land+.17*brace+.12*abs(actor.bank);
    body.position.set(.007*breath,3.126+state.bob+.013*breath-crouch,state.sway+actor.bank*.46);
    body.rotation.set(roll,yaw,pitch,'YXZ');
    steps.forEach((s,i)=>solveLeg(feet[i],s,body));
    for(let i=0;i<tail.length;i++){
      const ripple=2.21*time-.53*i, wave=state.phase*2*PI-.57*i;
      tail[i].rotation.set(0,
        .023*sin(ripple)+.012*cos(time*.91-.6*i)+.179*state.turn
        +(.021+.057*swim)*moving*sin(wave)-(i?0:.54*yaw),
        .006*cos(ripple+.2)+.005*sin(time*.95-.55*i)+run*.008*cos(2*wave)
        -(i?0:.63*pitch+.075*actor.air),'YXZ');
    }
    neck.rotation.set(-.31*roll,-.56*yaw+.045*sin(1.63*time)-.47*actor.look,
      .19*roar+.016*breath+.053*run-.062*brace+.17*surface,'YXZ');
    head.rotation.set(-.55*roll,-.35*yaw+.052*sin(1.63*time-.53)-.47*actor.look,
      .11*roar+.016*sin(1.75*time)-(.68-.36*swim)*pitch-.029*run-.16*surface,'YXZ');
    jaw.rotation.z=-.48*roar-.034-.022*sin(1.79*time+.38)-run*(.07+.035*sin(6.7*time));
    if(actor.fall)flop(actor.fall,base);
    recover(state,steps);
    skin.updateMatrixWorld(true);
    if(world&&actor.fall)settle(actor.fall);
    // Let the footwork display and the grass use the actual pad during
    // recovery. Release the contact while the leg cannot bear weight.
    // Replace the frame's copy, leaving the gait's intended landing alone.
    if(state!==previousState&&!actor.fall)for(let i=0;i<2;i++){
      const step=steps[i];
      const target=v(0,.15,0).applyQuaternion(step.orientation).add(step.pad);
      if(step.recovering||target.distanceTo(step.ball)>.0001){
        const {x,y,z}=v(0,-.15,0).applyMatrix4(feet[i].sole.matrixWorld);
        state.legs[i]={...state.legs[i],x,y,z,planted:false};
      }
    }
    tailSolve?.(previousTime<0||time<=previousTime?0:time-previousTime);
    previousTime=time;previousState=state;
    return steps;
  }
  return {skin,feet,body,head,pose};
}
function rotation(roll,yaw,pitch){
  return new T.Quaternion().setFromEuler(new T.Euler(roll,yaw,pitch,'YZX'));
}
