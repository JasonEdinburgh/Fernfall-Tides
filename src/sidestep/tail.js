import {Vector3,Quaternion} from 'three';
const {cos,sin,PI,min,max,abs,sqrt}=Math;
const v=()=>new Vector3();
const q=()=>new Quaternion();
// Tail centreline and conservative radii, in the bind pose. The last
// third sweeps off the axes of the bones, especially when Rex rolls.
const profile=[
  [1.06,3.10,0,.735],[1.42,3.109,0,.673],[1.97,3.045,0,.586],
  [2.62,2.91,0,.48],[3.4,2.70,0,.381],[4.26,2.42,-.01,.285],
  [5.05,2.17,-.11,.224],[5.71,2.01,-.25,.171],
  [6.38,1.94,-.36,.117],[6.94,1.96,-.39,.073],[7.12,1.98,-.38,.032]
];
function station(i,d){
  const x=min(7.12,1.06+.83*i+d);
  const j=profile.findIndex(p=>x<=p[0]),a=profile[j-1],b=profile[j];
  const k=(x-a[0])/(b[0]-a[0]);
  const mix=n=>a[n]+k*(b[n]-a[n]);
  return {offset:v().set(-d,mix(1)-3.14+.145*i,mix(2)),r:mix(3)};
}
const spokes=Array.from({length:8},(_,i)=>[cos(i*PI/4),sin(i*PI/4)]);
const trials=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6].map(i=>[cos(i*PI/6),sin(i*PI/6)]);

export function tailContact(world,skin,body,tail){
  if(!world)return ()=>{};
  const floor=world.floorAt,rocks=(world.rocks||[]).filter(o=>o.h>.65);
  const records=tail.map((bone,i)=>({
    bone,tether:v(),previous:v(),tracking:false,settled:q(),response:q(),
    samples:(i===7?[.12,.25]:[.275,.55,.83]).map(d=>station(i,d))
  }));
  const defaultQ=q(),wanted=v(),next=v(),source=v(),point=v(),motion=q(),frame=q(),parent=q(),best=q(),natural=q();
  const axis=v().set(-.83,-.145,0).normalize(),aim=v(),up=v(),side=v(),candidate=v(),chosen=v();
  const nearby=[],lastRoot=v(),lastBody=q();
  // Sample the lower hemisphere as well as a ring around its perimeter.
  // A single downward ray cannot see a cliff face beside the tail.
  function blocked({x,y,z},radius,margin=.045){
    const r=radius+margin;
    if(floor(x,z)>y-r)return true;
    for(const [a,b] of spokes){
      if(floor(x+r*a,z+r*b)>y-r*.36)return true;
      if(floor(x+r*.68*a,z+r*.68*b)>y-r*.80)return true;
    }
    for(const o of nearby){
      if(o.y+o.h<y-r)continue;
      const d=max(0,Math.hypot(x-o.x,z-o.z)-r);
      if(d<o.r&&y-r<o.y+o.h*sqrt(1-(d/o.r)**2))return true;
    }
    return false;
  }
  function test(record,dir){
    motion.setFromUnitVectors(aim,dir);
    frame.multiplyQuaternions(motion,natural);
    // Check between pivots too, including the curled tip.
    let penalty=0;
    for(const p of record.samples){
      point.copy(p.offset).applyQuaternion(frame).add(source);
      if(blocked(point,p.r))penalty++;
    }
    return penalty;
  }
  // To bring a raised tail back down the cliff, plan a broad turn along
  // its face. A quarter circle spreads the bend across several vertebrae.
  const rear=v(),tangent=v(),wall=v(),guide=v();
  let free=1,arc=0,radius=0,curl=1;
  function steer(root,dt){
    if(!dt)arc=0;
    rear.copy(tail[0].position).applyQuaternion(parent).setY(0).normalize();
    const h=(dx,dz)=>floor(root.x+dx,root.z+dz);
    const along=d=>h(rear.x*d,rear.z*d);
    let extent=0,previous=along(.8);
    for(let d=1.12;d<7.7;d+=.32){
      const y=along(d);
      if(y-previous>1.16){
        const top=along(d+.65);
        if(top>root.y+.08&&top>h(0,0)+2.5){
          const x=rear.x*(d-.16),z=rear.z*(d-.16);
          wall.set(h(x+.24,z)-h(x-.24,z),0,h(x,z+.24)-h(x,z-.24)).normalize();
          const toward=wall.dot(rear);
          if(toward>.24){
            const cross=wall.x*rear.z-wall.z*rear.x;
            if(arc<.03||curl*cross<-.72)curl=cross<-.08?-1:1;
            const tx=-wall.z*curl,tz=wall.x*curl;
            const mix=arc<.01?1:1-Math.exp(-11*dt);
            tangent.set(tangent.x+(tx-tangent.x)*mix,0,tangent.z+(tz-tangent.z)*mix).normalize();
            radius+=mix*(max(.55,(d-1.42)*toward)-radius);
            extent=min(1,(top-root.y)*.55,max(0,(7.7-d)*.75));
          }
        }
        break;
      }
      previous=y;
    }
    arc+=(extent-arc)*(dt?1-Math.exp(-dt*9):1);
    if(arc<.002)arc=0;
  }
  // A filter alone can drag the tail through a ledge when the body
  // starts moving. Keep its extra travel inside the contact allowance.
  function clearAt(weight){
    parent.copy(lastBody);next.copy(lastRoot);
    for(const rec of records){
      source.copy(rec.bone.position).applyQuaternion(parent).add(next);
      parent.multiply(frame.copy(rec.bone.quaternion).slerp(rec.settled,weight));
      for(const p of rec.samples){
        point.copy(p.offset).applyQuaternion(parent).add(source);
        if(blocked(point,p.r,.009))return false;
      }
      next.copy(source);
    }
    return true;
  }
  function solve(dt){
    if(!dt)free=1;
    // Once clear, let the original sway take over again. Tethering is
    // only useful at contact, where moving one link can fling its tip.
    const retain=free>.55?0:Math.exp(-10*(dt+max(0,free-.07)));
    free+=dt;
    nearby.length=0;
    const root=next.setFromMatrixPosition(body.matrixWorld);
    for(const o of rocks)if(abs(o.x-root.x)<o.r+8&&abs(o.z-root.z)<o.r+8)nearby.push(o);
    parent.setFromRotationMatrix(body.matrixWorld);
    const speed=dt?(lastRoot.distanceTo(root)+3*lastBody.angleTo(parent))/dt:Infinity;
    lastRoot.copy(root);lastBody.copy(parent);
    steer(root,dt);
    let touch=false;defaultQ.copy(parent);
    for(let i=0;i<records.length;i++){
      const rec=records[i];
      const bone=rec.bone;
      source.copy(bone.position).applyQuaternion(parent).add(next);
      defaultQ.multiply(bone.quaternion);
      natural.multiplyQuaternions(parent,bone.quaternion);
      aim.copy(axis).applyQuaternion(natural);
      candidate.copy(aim);
      wanted.copy(axis).applyQuaternion(defaultQ);
      if(touch)candidate.lerp(wanted,.5).normalize();
      const child=records[i+1];
      if(arc>0){
        const u=min(1,(i+.5)*.84/(1.36*radius));
        guide.copy(rear).multiplyScalar(cos(u*PI/2)).addScaledVector(tangent,sin(u*PI/2));
        // Let gravity pull down the free end. The contact solve below
        // keeps the underside from sinking through the ground.
        guide.y=-min(.31,max(0,source.y-floor(source.x,source.z)-rec.samples[0].r)*.4);
        candidate.lerp(guide.normalize(),arc).normalize();
      }
      if(retain&&(rec.tracking||touch||child?.tracking)){
        const last=rec.tether.sub(source).normalize().lerp(rec.previous,.18).normalize();
        candidate.lerp(last,retain).normalize();
        if(child?.tracking)candidate.lerp(child.previous,.125).normalize();
        const dot=candidate.dot(aim);
        if(dot<.64)candidate.addScaledVector(aim,.833*sqrt(max(0,1-dot*dot))-dot).normalize();
      }
      // A turn away from a wall can exchange two equally good solutions.
      // Limit the uncoiling speed, letting real contacts override it below.
      if(dt&&rec.tracking&&candidate.dot(rec.previous)<cos(min(PI,dt*4.4))){
        motion.setFromUnitVectors(rec.previous,candidate);
        frame.identity().rotateTowards(motion,4.4*dt);
        candidate.copy(rec.previous).applyQuaternion(frame);
      }
      const miss=test(rec,candidate);
      best.copy(frame);chosen.copy(candidate);
      if(miss||arc>.02){
        free=0;
      }
      if(miss){
        // Sweep a cone in world space. A low obstacle lets the tail ride
        // over it, a vertical face can send it left or right. Use the
        // previous solution to keep the direction continuous during a roll.
        side.set(candidate.z,0,-candidate.x);
        if(side.lengthSq()<.0001)side.set(1,0,0);
        side.normalize();up.crossVectors(side,candidate).normalize();
        if(up.y<0)up.negate();
        let cost=miss*10;
        const center=next.copy(candidate);
        for(let angle=.003;angle<1.78&&angle<cost+.01;angle+=min(.067,angle*1.6)){
          const c=cos(angle),s=sin(angle);
          for(const [u,w] of trials){
            candidate.copy(center).multiplyScalar(c).addScaledVector(up,s*u).addScaledVector(side,s*w);
            const score=angle*(1+.17*(1-u))+.24*(1-candidate.dot(aim));
            if(score>=cost||candidate.dot(aim)<-.16)continue;
            const score2=score+10*test(rec,candidate);
            if(score2<cost){best.copy(frame);chosen.copy(candidate);cost=score2}
          }
        }
        // The cone search finds a direction, not a landing angle. Resolve
        // the first clear point along that arc so a grazing contact does not
        // alternate between a full angular step and the uncorrected pose.
        if(cost<10){
          for(let j=0;j<9;j++){
            candidate.copy(center).lerp(chosen,.5).normalize();
            if(test(rec,candidate))center.copy(candidate);
            else{chosen.copy(candidate);best.copy(frame)}
          }
        }
      }
      rec.previous.copy(chosen);
      rec.tether.copy(source).addScaledVector(chosen,.84257);
      rec.tracking=chosen.dot(aim)<.9999999999;
      if(rec.tracking){
        bone.quaternion.copy(parent).invert().multiply(best).normalize();
        touch=true;
      }
      next.copy(source);parent.multiply(bone.quaternion);
    }
    // Leave the flight path and unimpeded sway untouched. Near rest,
    // damp small posture changes from alternating contacts at adjacent
    // tail samples. A high angular or linear speed releases the damper.
    const retainPose=touch&&dt?Math.exp(-dt*(12+speed*speed*12)):0;
    for(const rec of records){
      const target=rec.bone.quaternion;
      rec.response.slerp(target,1-retainPose);
      rec.settled.slerp(rec.response,1-retainPose);

    }
    if(retainPose>1e-5){
      let amount=1;
      if(!clearAt(1)){
        let lo=0,hi=1;
        for(let i=0;i<7;i++){
          const mid=(lo+hi)*.5;
          if(clearAt(mid))lo=mid;else hi=mid;
        }
        amount=lo;
      }
      for(const rec of records)rec.bone.quaternion.slerp(rec.settled,amount);
    }
    if(touch)tail[0].updateMatrixWorld(true);
  }
  return solve;
}
