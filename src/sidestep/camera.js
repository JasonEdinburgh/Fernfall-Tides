import * as T from 'three';
import {clamp,ease} from './ground.js';

const {PI,abs,sin,cos,min,max,exp,atan2}=Math;
const damp=(a,b,rate,dt)=>a+(b-a)*(1-exp(-rate*dt));
const wrap=a=>atan2(sin(a),cos(a));
const behind=PI/2, chasePitch=.315;

// The camera always tests the path from the animal to the eye. Looking at
// something ahead of the snout must never place a collision probe there.
function boom(world,terrain,actor){
  let lift=0,reach=0;
  const heights=new Float64Array(192);
  return function place(eye,pivot,angle,pitch,length,submerged,dt,snap){
    const dx=-sin(angle),dz=cos(angle),span=length*cos(pitch);
    const count=clamp(4,heights.length-1,Math.ceil(span/.43));
    const step=span/count,slope=Math.tan(pitch);
    // Find where the desired arm first runs into a steep bank. As we dive,
    // start pulling in before the waterline crosses the shallow shelf.
    const softPitch=min(1.48,pitch+.51*(1-submerged));
    const grade=Math.tan(softPitch);
    let goal=length;
    const dropping=actor.air && actor.vy<0;
    for(let i=1;i<=count;i++){
      const d=i*step;
      const x=pivot.x+d*dx,z=pivot.z+d*dz;
      // The walking floor can switch to the tunnel under a bridge while
      // the eye is still above its roof. Follow the outer surface on a drop.
      const h=heights[i]=(dropping&&terrain.hasEdits(x,z)?terrain.height(x,z):world.floorAt(x,z))-pivot.y;
      const clearance=d*grade-h-.68;
      if(clearance<1.6){
        const room=d/cos(softPitch)+max(0,clearance)*length/1.6;
        goal=min(goal,max(6,room-.3));
      }
    }
    // When turning across a ridge the first point of contact may change
    // abruptly. Retract smoothly, lifting the eye just enough to stay clear
    // while it moves inward. Restore normal distance more gently.
    const change=damp(reach,goal,goal<reach?7:4,dt)-reach;
    const rate=(10+.57*length)*dt;
    reach=snap?goal:min(length,reach+clamp(-rate,rate,change));
    const extent=reach*cos(pitch);
    let desired=pitch,hard=pitch;
    for(let i=1;i<=count;i++){
      const d=i*step;
      if(d>extent+step)break;
      const h=heights[i];
      if(h+1.25>d*slope){
        const weight=1-ease(extent-.9,extent+step,d);
        desired=max(desired,pitch+weight*(atan2(h+1.18,d)-pitch));
        hard=max(hard,min(atan2(h+.38,d),Math.acos(min(1,(d-step)/reach))));
      }
    }
    const extra=max(0,min(1.48-pitch,desired-pitch));
    lift=snap?extra:damp(lift,extra,extra>lift?10:4.5,dt);
    lift=clamp(max(0,hard-pitch),max(0,1.48-pitch),lift);
    const elevation=pitch+lift,cs=cos(elevation),sn=sin(elevation);
    // On sculpted ground a tunnel roof can be above the walking surface.
    // Stop at the near side of a solid obstruction rather than its top.
    for(let i=1;i<=count;i++){
      const d=min(i*step,reach*cs),x=pivot.x+d*dx,z=pivot.z+d*dz;
      if(terrain.hasEdits(x,z)&&terrain.density(x,pivot.y+d*sn/cs,z)>-.13){
        reach=max(.65,(d-step)/cs);break;
      }
      if(d>=reach*cs)break;
    }
    eye.set(pivot.x+dx*reach*cs,pivot.y+sn*reach,pivot.z+dz*reach*cs);
    return reach;
  };
}

export function rexCamera(camera,world,terrain,actor,animal){
  const pivot=new T.Vector3(),aim=new T.Vector3(),dir=new T.Vector3();
  const place=boom(world,terrain,actor);
  let bearing,az,tilt,wantAz,wantTilt,mode,inspect,zoom,headYaw,headPitch;
  let distance,lead,slope,sideLag,fallTurn,fallOffset,fallRef,held,manual,release,wasHead;
  function centre(){
    if(inspect){wantAz=actor.side?behind-.23:.12;wantTilt=.37;}
    else if(mode===0){wantAz=behind;wantTilt=chasePitch;}
    else if(mode===1){wantAz=.12;wantTilt=.132;}
    else {wantAz=behind;wantTilt=1.13;}
    headYaw=headPitch=0;manual=false;
  }
  function select(index,footwork=false){
    mode=index;inspect=footwork;zoom=1;centre();
  }
  function reset(){
    select(0);az=wantAz;tilt=wantTilt;bearing=actor.a;
    distance=release=slope=sideLag=fallTurn=fallOffset=0;lead=2.35;
    held=wasHead=false;fallRef=null;
  }
  function hold(value){
    held=value;
    if(manual)release=.48;
  }
  function look(dx,dy){
    if(mode===2&&!inspect){
      headYaw=clamp(-1.51,1.51,headYaw+dx*.006);
      headPitch=clamp(-.65,.88,headPitch+dy*.004);
    }else{
      manual=true;release=.48;
      wantAz+=dx*.007;wantTilt=clamp(-.039,1.48,wantTilt+dy*.005);
    }
  }
  function update(dt,state,lag){
    const f=actor.fall,fallWeight=f?ease(0,.37,f.age)*(1-f.getUp):0;
    const chase=mode===0&&!inspect,head=mode===2&&!inspect&&!f;
    const snap=!distance||wasHead!==head;
    if(snap){az=wantAz;tilt=wantTilt;fallOffset=0;}
    if(manual&&!held&&chase){
      release-=dt;
      if(release<=0&&!f&&(actor.speed>.45||abs(actor.omega)>.24))centre();
    }
    const speed=ease(8,19,actor.speed);
    const desiredFov=head?78+speed*3:inspect?42:43+3.6*state.run+(chase?2.8*speed:0);
    camera.fov=snap?desiredFov:damp(camera.fov,desiredFov,5.5,dt);
    camera.near=head?.032:.085;camera.updateProjectionMatrix();
    wasHead=head;
    if(head){
      const m=animal.head.matrixWorld;
      camera.position.set(.84,.683,0).applyMatrix4(m);
      dir.set(1,0,0).transformDirection(m);
      const angle=atan2(dir.z,dir.x)+headYaw,pitch=-.238+headPitch+.68*dir.y;
      aim.set(cos(angle)*cos(pitch),sin(pitch),sin(angle)*cos(pitch)).add(camera.position);
    }else{
      // Physics ticks at 120 Hz. Consume the fractional step for the camera
      // only so a high refresh display doesn't repeat a pose every few frames.
      const a=actor.a+actor.omega*lag,x=actor.x+actor.vx*lag,z=actor.z+actor.vz*lag;
      bearing=snap?a:bearing+wrap(a+(chase?.055*actor.omega:0)-bearing)*(1-exp(-9*dt));
      const rate=manual?14:4.75;
      const turn=manual?6.5:2.55;
      az+=clamp(-turn*dt,turn*dt,wrap(wantAz-az)*(1-exp(-rate*dt)));
      tilt+=clamp(-turn*dt,turn*dt,damp(tilt,wantTilt,rate,dt)-tilt);
      // Let the tumble play in frame. Arc towards the side of the cliff
      // gently, then settle behind the animal when it gets to its feet.
      if(f&&fallRef!==f){
        fallRef=f;
        const edge=atan2(f.nz,f.nx)-bearing-az;
        const left=wrap(edge-.36),right=wrap(edge-PI+.36);
        fallTurn=abs(left)<abs(right)?left:right;
      }
      // Keep travelling with a fast launch. Swinging across the flight path
      // at speed can place the eye inside the opposite wall of a ravine.
      const avoid=f&&!manual&&!inspect&&mode!==3?fallTurn*(1-f.getUp)*(1-ease(3,10,f.speed)):0;
      const arcRate=f?1.9*ease(0,.22,f.age):1.9;
      fallOffset+=clamp(-arcRate*dt,arcRate*dt,(avoid-fallOffset)*(1-exp(-5*dt)));
      const angle=bearing+az+fallOffset;
      const side=abs(cos(az)),back=max(0,sin(az));
      const swim=state.swim||0,submerged=swim*ease(.08,1.28,actor.dive||0);
      const lateral=actor.side&&chase&&!f?cos(a)*actor.vz-sin(a)*actor.vx:0;
      sideLag=damp(sideLag,lateral*.38,4,dt);
      const targetY=state.base+(inspect?1.59:2.37+.62*swim);
      const y=targetY+(animal.body.matrixWorld.elements[13]-targetY)*fallWeight;
      const u=x+sin(a)*sideLag,w=z-cos(a)*sideLag;
      if(snap)pivot.set(u,y,w);
      else {
        // A collision can correct the body by metres in one tick. Track
        // normal velocity freely but do not copy that correction in a frame.
        const step=dt*max(9,actor.speed+4);
        const gain=min(1-exp(-18*dt),step/max(.001,Math.hypot(u-pivot.x,w-pivot.z)));
        pivot.x+=gain*(u-pivot.x);pivot.z+=gain*(w-pivot.z);
        pivot.y=damp(pivot.y,y,f?11:8,dt);
      }
      const portrait=max(1,(inspect?.91:1.46)/camera.aspect);
      const framing=1+(portrait-1)*(.32+.68*ease(.05,.94,side));
      const radius=inspect?9.35+fallWeight*3:mode===3?21.8-7.8*submerged:12.15+.75*speed+2*fallWeight;
      const goal=radius*framing/zoom;
      distance=snap?goal:damp(distance,goal,6.2,dt);
      slope=damp(slope,chase&&!manual&&!f?actor.slope:0,5,dt);
      let pitch=clamp(-.039,1.48,tilt-.25*slope);
      const low=atan2((mode===3&&!inspect?.76:.31)*(actor.dive||0),distance);
      pitch+=submerged*(min(pitch,low)-pitch);
      const visible=place(camera.position,pivot,angle,pitch,distance,submerged,dt,snap);
      const lookAhead=inspect?.29:mode===3?0:(2.35+1.34*speed)*back-.76*side;
      lead=damp(lead,lookAhead*(1-fallWeight),5.4,dt);
      const ahead=lead*min(1,visible/10);
      aim.set(pivot.x+cos(bearing)*ahead,pivot.y+slope*.37,pivot.z+sin(bearing)*ahead);
    }
    camera.lookAt(aim);camera.updateMatrixWorld();
  }
  return {reset,select,look,hold,update,
    zoom(ratio){zoom=clamp(.48,2.4,zoom*ratio);},
    recenter(){zoom=1;centre();}
  };
}
