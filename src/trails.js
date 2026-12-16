import {Vector3} from 'three';
import {createRig,stance,seconds} from './rig.js';
import {herdMember,startle} from './herd.js';

const {PI,sin,cos,min,max,ceil,floor,abs,hypot}=Math;
const wrap=(n,len)=>((n%len)+len)%len;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
// In each half-stride there's a brief interval when all four pads are down.
const rest=.035;
const footprint=[[0,0],[.44,0],[-.32,0],[0,.32],[0,-.32]];

export function createWalker(terrain,route,mobile,material,index=0,hydro){
  const {x:cx,z:cz,rx,rz,start,dir,scale,palette}=route;
  const rig=createRig(palette,mobile,material,terrain.height);
  const {feet,skin}=rig;
  const member=herdMember(skin,scale,index);
  skin.scale.setScalar(scale);
  skin.visible=false;
  const radius=max(rx,rz);
  // Whole strides per lap keep the footprints in the same places after a turn.
  // Shorter steps on tight bends keep the outer pair of feet within reach.
  const strides=ceil(PI*(rx+rz)/(scale*(radius<8?2.16:2.72)));
  const rate=1/(seconds*Math.sqrt(scale)*(radius<8?.81:.95));
  let phase=rest, speed=1, dirty=true, viable=true;
  const contacts=feet.map(()=>[]);
  const steps=feet.map(()=>({pad:new Vector3()}));
  const clear=[];
  const point={};
  function path(t){
    const a=start+dir*t*(2*PI/strides);
    const dx=dir*rx*cos(a),dz=-dir*rz*sin(a),len=hypot(dx,dz);
    point.x=cx+rx*sin(a);point.z=cz+rz*cos(a);
    point.c=dx/len;point.s=-dz/len;
    return point;
  }

  // Check for a floor under a bridge, leaving headroom for the animal.
  function floorAt(x,z){
    const h=terrain.sample(x,z).h;
    if(!terrain.hasEdits(x,z))return h;
    const top=h+4.5*scale;
    const y=terrain.ground(x,z,top);
    if(abs(y-h)>.8*scale||terrain.density(x,y+scale*1.7,z)>0||
        terrain.density(x,y+scale*3.25,z)>0)return NaN;
    return y;
  }
  function contact(foot,k){
    const p=path(k+foot.offset+stance*.5);
    const x=p.x+(p.c*foot.x+p.s*foot.z)*scale;
    const z=p.z+(p.c*foot.z-p.s*foot.x)*scale;
    let low=Infinity,high=-Infinity,centre;
    for(const [u,v] of footprint){
      const y=floorAt(x+(p.c*u+p.s*v)*scale,z+(p.c*v-p.s*u)*scale);
      if(centre===undefined)centre=y;
      low=min(low,y);high=max(high,y);
    }
    const ok=(hydro||low>-.15)&&high-low<.59*scale;
    return {x,z,y:mix(centre,high,.4),ok};
  }
  function pad(i,k){return contacts[i][wrap(k,strides)];}
  function safe(n){return clear[wrap(n,strides*2)];}
  function checkSection(n){
    // Check the whole interval between consecutive resting poses, including
    // both ends of each swing and the ground under the belly in between.
    const from=n*.5+rest;
    for(let i=0;i<4;i++){
      const k=floor(from-feet[i].offset);
      const a=pad(i,k),b=pad(i,floor(from+.5-feet[i].offset));
      if(!a.ok||!b.ok)return false;
      if(a!==b){
        const y=floorAt((a.x+b.x)*.5,(a.z+b.z)*.5);
        if(!Number.isFinite(y)||y>(a.y+b.y)*.5+.36*scale)return false;
      }
    }
    for(let j=0;j<3;j++){
      const p=path(from+j*.25);
      if(!Number.isFinite(floorAt(p.x,p.z)))return false;
    }
    return true;
  }
  function submerged(n){
    if(!hydro)return false;
    for(let i=0;i<feet.length;i++){
      const target=pad(i,floor((n+1)*.5+rest-feet[i].offset));
      const water=hydro.waterAt(target.x,target.y+.14,target.z);
      if(water&&water.level-target.y>.45*scale)return true;
    }
    return false;
  }
  function survey(){
    for(let i=0;i<4;i++){
      for(let k=0;k<strides;k++)contacts[i][k]=contact(feet[i],k);
    }
    for(let n=0;n<2*strides;n++)clear[n]=checkSection(n);
    dirty=false;
    viable=clear.some(Boolean);
    if(!viable)return;
    const n=floor((phase-rest)*2+1e-8);
    if(safe(n)||phase===n*.5+rest&&safe(n-1))return;
    // The player can remove the very ledge the animal is standing on.
    // Recover at the closest supported resting pose, never on a cave roof above.
    for(let j=0;j<2*strides;j++){
      if(safe(n-1-j)){phase=(n-j)*.5+rest;break;}
      if(safe(n+1+j)){phase=(n+1+j)*.5+rest;break;}
    }
    speed=0;
  }
  function refresh(x,z,r){
    if(hypot(x-cx,z-cz)<=radius+4*scale+r+1)dirty=true;
  }

  function update(time,viewer,dt,threat,herd=[]){
    if(hypot(viewer.x-cx,viewer.z-cz)>radius+360){skin.visible=false;return;}
    if(dirty)survey();
    skin.visible=viable;
    if(!viable)return;
    const here=path(phase);
    member.x=here.x;member.z=here.z;
    if(threat&&dt)member.y=terrain.height(member.x,member.z);
    startle(member,dt,threat,herd);
    const n=floor((phase-rest)*2+1e-8);
    let remaining=Infinity;
    for(let j=0;j<3;j++){
      if(!safe(n+j)||submerged(n+j)){
        const end=(n+j)*.5+rest;
        remaining=max(0,(end+1e-8<phase?end+.5:end)-phase);break;
      }
    }
    const target=min(1,Math.sqrt(4*remaining))*(1+member.panic*3.1);
    speed+=min(1,dt*4)*(target-speed);
    const before=phase;
    phase+=min(remaining,speed*rate*dt);
    const p=path(phase);
    let base=0;
    for(let i=0;i<4;i++){
      const foot=feet[i],step=steps[i];
      const k=floor(phase-foot.offset);
      step.phase=phase-foot.offset-k;
      if(floor(before-foot.offset)<k){
        const hit=pad(i,k);
        member.hoof++;member.hoofX=hit.x;member.hoofY=hit.y;member.hoofZ=hit.z;
      }
      step.planted=step.phase<stance;
      const a=pad(i,k), b=step.planted?a:pad(i,k+1);
      const u=step.planted?0:(step.phase-stance)/(1-stance);
      const w=ease(u),lift=sin(PI*u)**2;
      const dx=(mix(a.x,b.x,w)-p.x)/scale,dz=(mix(a.z,b.z,w)-p.z)/scale;
      step.support=mix(a.y,b.y,w);
      step.pad.set(p.c*dx-p.s*dz,step.support/scale+.38*lift,
        p.s*dx+p.c*dz+foot.side*.085*lift);
      base+=step.support*.25;
    }
    skin.position.set(p.x,base,p.z);
    skin.rotation.y=Math.atan2(p.s,p.c);
    for(const step of steps){
      step.support=(step.support-base)/scale;
      step.pad.y-=base/scale;
    }
    member.x=p.x;member.y=base;member.z=p.z;member.a=-skin.rotation.y;
    if(dt)member.speed=(phase-before)*PI*(rx+rz)/(strides*dt);
    rig.pose(phase,steps,time+index*2.7,min(speed,1),dt,0,member.panic);
  }
  return {skin,update,refresh,rig,steps,strides,member,get phase(){return phase;}};
}
