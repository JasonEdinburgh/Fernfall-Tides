import {Vector3} from 'three';
import {createRig,stance} from './rig.js';

const {abs,atan2,cos,exp,floor,hypot,max,min,PI,sin}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const clip=(x,r)=>max(-r,min(r,x));
const angle=a=>atan2(sin(a),cos(a));

export function herdMember(skin,scale,index){
  return {skin,scale,index,x:0,y:0,z:0,a:0,speed:0,panic:0,hoof:0,
    hoofX:0,hoofY:0,hoofZ:0,alarm:0,sourceX:0,sourceZ:0};
}

// A charge warns the animals further down the lane. A roar reaches around
// the player. Neighbours pick up the alarm even if they missed the charge.
export function startle(m,dt,threat,herd){
  if(!dt)return;
  m.alarm=max(0,m.alarm-dt);
  if(threat){
    const dx=m.x-threat.x,dz=m.z-threat.z,range=hypot(dx,dz,m.y-threat.y);
    const closing=(dx*threat.vx+dz*threat.vz)/max(.1,range);
    if(range<(threat.roar?54:13+max(0,closing)*1.6+threat.speed*.35)){
      m.alarm=2.4+.29*(m.index%4);
      // Flee the projected line of travel. This lets a family part on
      // either side instead of racing directly in front of the player.
      const bearing=threat.speed>1?atan2(threat.vz,threat.vx):threat.a;
      const c=cos(bearing),s=sin(bearing);
      const lead=.77*max(0,dx*c+dz*s);
      m.sourceX=threat.x+lead*c;m.sourceZ=threat.z+lead*s;
    }else if(!m.alarm){
      for(const other of herd){
        if(other.alarm>1.8&&other.panic>.62&&hypot(m.x-other.x,m.z-other.z)<13){
          m.alarm=1.8;
          m.sourceX=other.sourceX;m.sourceZ=other.sourceZ;
          break;
        }
      }
    }
  }
  m.panic+=((m.alarm?1:0)-m.panic)*(1-exp(-(m.alarm?7:2.1)*dt));
  if(!m.alarm&&m.panic<.005)m.panic=0;
}

// Between two all-feet-down poses we can plan the next pair of landings.
// The other two pads stay fixed in world space while the trunk turns.
const rest=.035;
export function createGrazer(terrain,route,mobile,material,index,hydro){
  const {x:homeX,z:homeZ,a,scale,palette}=route;
  const rig=createRig(palette,mobile,material,terrain.height);
  const {skin,feet}=rig;
  skin.visible=false;
  skin.scale.setScalar(scale);
  const m=herdMember(skin,scale,index);
  Object.assign(m,{x:homeX,y:terrain.height(homeX,homeZ),z:homeZ,a});
  const stride=2.68*scale,hop=stride*.5;
  let phase=rest,progress=0,plan=null,dirty=true,browse=1,returning=false;
  const steps=feet.map(()=>({pad:new Vector3()}));
  function safeFloor(x,z,y){
    const h=terrain.height(x,z);
    if(abs(h-y)>1.05*scale)return NaN;
    const water=hydro?.waterAt(x,h+.1,z);
    if(water?water.level-h>.43*scale:!hydro&&h<-.15)return NaN;
    return h;
  }
  function landing(i,x,z,heading,advance,y){
    const f=feet[i],u=f.x*scale+advance,v=f.z*scale;
    const c=cos(heading),s=sin(heading);
    x+=c*u-s*v;z+=s*u+c*v;
    const h=safeFloor(x,z,y);
    if(!Number.isFinite(h))return null;
    const r=scale*.36;
    if(abs(terrain.height(x+r*c,z+r*s)-h)>.3*scale||
       abs(terrain.height(x-r*c,z-r*s)-h)>.3*scale)return null;
    return {x,y:h,z};
  }
  function refresh(x,z,r){
    if(hypot(m.x-x,m.z-z)<r+6*scale)dirty=true;
  }
  function replant(){
    m.y=terrain.height(m.x,m.z);
    plan=null;progress=0;m.speed=0;
    for(let i=0;i<4;i++){
      const local=(phase-feet[i].offset+1)%1;
      const start=landing(i,m.x,m.z,m.a,(stance*.5-local)*stride,m.y);
      if(!start)return false;
      steps[i].from=steps[i].to=start;
    }
    dirty=false;
    return true;
  }
  function heading(herd){
    let dx=m.alarm?m.x-m.sourceX:homeX-m.x;
    let dz=m.alarm?m.z-m.sourceZ:homeZ-m.z;
    const len=max(.01,hypot(dx,dz));
    dx/=len;dz/=len;
    for(const n of herd){
      if(n===m||!n.skin.visible)continue;
      const x=m.x-n.x,z=m.z-n.z,d=max(.01,hypot(x,z));
      const space=4.5*(scale+n.scale);
      if(d<space){
        const push=2*(1-d/space)/d;
        dx+=push*x;dz+=push*z;
      }else if(m.alarm&&n.alarm&&d<14){
        dx+=.25*cos(n.a);dz+=.25*sin(n.a);
      }
    }
    return atan2(dz,dx);
  }
  function advance(turn){
    const mid=m.a+.5*turn,c=cos(mid),s=sin(mid);
    const x=m.x+c*hop,z=m.z+s*hop,y=safeFloor(x,z,m.y);
    if(!Number.isFinite(y)||abs(y-m.y)>.54*scale)return null;
    for(let i=0;i<4;i++){
      const step=steps[i],local=(phase-feet[i].offset+1)%1;
      // The next touchdown in this half-stride will bear the animal's
      // weight until well into the following one. Aim for mid-stance.
      if(local<.5){step.to=step.from;continue;}
      const lead=(.5-local+stance*.5)*stride;
      step.to=landing(i,x,z,m.a+turn,lead,y);
      if(!step.to||abs(step.to.y-step.from.y)>.95*scale)return null;
    }
    return {x:m.x,z:m.z,a:m.a,turn,dx:c*hop,dz:s*hop};
  }
  function planStep(herd){
    const wanted=angle(heading(herd)-m.a);
    const turn=clip(wanted,.18);
    // At a bank or a fresh excavation, try turning along the lip first.
    for(const t of [turn,.22,-.22,0]){
      const next=advance(t);
      if(next)return next;
    }
    for(const step of steps)step.to=step.from;
    return null;
  }
  function move(dt,herd){
    const home=hypot(homeX-m.x,homeZ-m.z);
    if(home<3) returning=false;
    if(home>6&&!m.panic)returning=true;
    const run=(3.45+3*scale)*m.panic;
    const target=max(run,returning&&!m.alarm?1:0);
    m.speed+=(target-m.speed)*(1-exp(-5*dt));
    let distance=dt*max(plan ? .8 : 0,m.speed);
    while(distance>0){
      if(!plan){
        if(target<.15){m.speed=0;break;}
        plan=planStep(herd);
        if(!plan){m.speed=0;break;}
      }
      const travel=min(distance,(1-progress)*hop);
      distance-=travel;
      progress+=travel/hop;
      m.x=plan.x+progress*plan.dx;m.z=plan.z+progress*plan.dz;
      m.a=plan.a+progress*plan.turn;
      if(progress>=1-1e-8){
        for(const step of steps)step.from=step.to;
        phase+=.5;progress=0;plan=null;
      }
    }
  }
  function update(time,viewer,dt,threat,herd){
    if(hypot(m.x-viewer.x,m.z-viewer.z)>195){skin.visible=false;return;}
    if(dirty&&!replant()){skin.visible=false;return;}
    skin.visible=true;
    startle(m,dt,threat,herd);
    if(dt)move(dt,herd);
    const clock=phase+.5*progress,c=cos(m.a),s=sin(m.a);
    let base=0;
    for(let i=0;i<4;i++){
      const step=steps[i],{from,to}=step;
      const local=clock-feet[i].offset;
      step.phase=local-floor(local);
      if(step.planted===false&&step.phase<stance){
        m.hoof++;m.hoofX=to.x;m.hoofY=to.y;m.hoofZ=to.z;
      }
      step.planted=step.phase<stance;
      const u=step.planted?0:(step.phase-stance)/(1-stance);
      const w=step.phase<.5?1:u*u*(3-2*u);
      const dx=mix(from.x,to.x,w)-m.x,dz=mix(from.z,to.z,w)-m.z;
      step.support=mix(from.y,to.y,w);
      step.pad.set((c*dx+s*dz)/scale,(.38+.14*m.panic)*sin(PI*u)**2,(c*dz-s*dx)/scale);
      base+=.25*step.support;
    }
    for(const step of steps){
      step.support=(step.support-base)/scale;
      step.pad.y+=step.support;
    }
    m.y=base;
    skin.position.set(m.x,base,m.z);
    skin.rotation.y=-m.a;
    const t=time+index*2.7;
    const dip=m.speed>.2||m.alarm?0:min(1,max(.2,1.1+.85*sin(.68*t)));
    browse+=(dip-browse)*(1-exp(-(m.alarm?8:1.6)*dt));
    rig.pose(clock,steps,t,min(1,m.speed),dt,browse,m.panic);
  }
  return {skin,update,refresh,member:m,rig,steps};
}
