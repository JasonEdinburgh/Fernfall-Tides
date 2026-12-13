import {Euler,Quaternion,Vector3} from 'three';
import {rig,stance} from './rig.js';
import {moveLids} from './animal.js';
import {playRoar,voice} from './sound.js';

const {sin,cos,atan2,atan,PI,max,min,abs,hypot,floor}=Math;
const cx=27,cz=35.8,rx=6.8,rz=5.1;
const strides=16,seconds=2.26,rest=(stance-.5)*.5;
const loop=n=>(n%(2*strides)+2*strides)%(2*strides);
const smooth=u=>u*u*u*(10+u*(6*u-15));
const lerp=(a,b,t)=>a+(b-a)*t;
const across=new Vector3(0,0,1);

// One loop is an exact number of strides. Each landing belongs to a half
// stride, alternating left and right, and stays in world space while planted.
function path(t,p){
  const a=.205-t*2*PI/strides;
  p.x=cx+rx*sin(a);p.z=cz+rz*cos(a);
  p.yaw=atan2(-rz*sin(a),-rx*cos(a));
  return p;
}

function survey(terrain){
  function ground(x,z){
    const y=terrain.sample(x,z).h;
    if(!terrain.hasEdits(x,z))return y;
    const h=terrain.ground(x,z,y+4.8);
    if(abs(h-y)>.62||terrain.density(x,h+1.6,z)>0||terrain.density(x,h+3.1,z)>0)return NaN;
    return h;
  }
  function contact(n){
    const p=path(n*.5+stance/2,{});
    const c=cos(p.yaw),s=sin(p.yaw),lateral=n%2?.398:-.398;
    const x=p.x+c*.09+s*lateral,z=p.z-s*.09+c*lateral;
    const sample=(u,w)=>ground(x+u*c+w*s,z-u*s+w*c);
    const y=sample(0,0),toe=sample(.64,0),heel=sample(-.18,0);
    const left=sample(.19,-.25),right=sample(.19,.25);
    const high=max(y,toe,heel,left,right),low=min(y,toe,heel,left,right);
    const pitch=atan((toe-heel)/.82),roll=atan((left-right)/.5);
    const flat=abs(lerp(heel,toe,.18/.82)-y)<.12;
    const ok=high-low<.42&&flat&&Number.isFinite(ground(p.x,p.z));
    const orientation=new Quaternion().setFromEuler(new Euler(roll,p.yaw,pitch,'YXZ'));
    return {x,y:y+.007,z,pitch,ok,orientation};
  }
  const points=Array.from({length:2*strides},(_,i)=>contact(i));
  for(let n=0;n<points.length;n++){
    const a=points[n],b=points[loop(n+1)],d=points[loop(n-1)];
    const mx=(b.x+d.x)*.5,mz=(b.z+d.z)*.5,my=ground(mx,mz);
    // The leg that starts behind the body will swing past this pad.
    a.crossing={x:mx,y:my,z:mz};
    a.clear=a.ok&&b.ok&&d.ok&&abs(b.y-a.y)<.8&&abs(my-(d.y+b.y)*.5)<.29;
  }
  return points;
}

export function createRex(scene,terrain,{mobile=false,hydro,onRoar}={}){
  const {skin,feet,pose}=rig(mobile);
  skin.name='Lagoon T. rex';
  skin.visible=false;
  scene.add(skin);
  const steps=feet.map(()=>({pad:new Vector3(),orientation:new Quaternion()}));
  const root={},inverse=new Quaternion(),tilt=new Quaternion();
  let points,phase=rest,speed=1,dirty=true,viable=true,callAge=10,blink=0;
  let clock=0;
  const at=n=>points[loop(n)];
  const current=()=>floor((phase-rest)*2+1e-8);

  function reground(x,z,radius){
    if(hypot(x-cx,z-cz)<=rx+radius+2.6)dirty=true;
  }
  function replan(){
    points=survey(terrain);
    dirty=false;
    viable=points.some(p=>p.clear);
    if(!viable)return;
    const n=current();
    if(at(n).clear||abs(phase-n*.5-rest)<1e-8&&at(n-1).clear)return;
    // The ground can disappear beneath a planted foot. In that case recover
    // at a double-support pose near the edit, ready to continue after undo.
    for(let i=1;i<=strides;i++){
      if(at(n-i).clear){phase=(n-i+1)*.5+rest;break;}
      if(at(n+i).clear){phase=(n+i)*.5+rest;break;}
    }
    speed=0;
  }
  function deep({x,y,z}){
    // Probe the same vertical interval as the foot, avoiding water below
    // solid bridges. Water can change even when no brush stroke is pending.
    const water=hydro?.waterAt(x,y+.13,z);
    return water?water.level-y>.53:!hydro&&y<-.53;
  }
  function advance(dt){
    const n=current();
    let remaining=Infinity;
    for(let j=0;j<3;j++){
      const p=at(n+j);
      if(!p.clear||deep(at(n+j+1))||deep(p.crossing)||deep(p)){
        // If a surge arrives during a swing, finish the step on solid
        // ground. We only stop with both legs bearing weight.
        const end=(n+j)*.5+rest;
        remaining=max(0,(end+1e-8<phase?end+.5:end)-phase);
        break;
      }
    }
    speed+=(min(1,Math.sqrt(max(0,remaining*3.2)))-speed)*min(1,4.7*dt);
    phase+=min(remaining,dt*speed/seconds);
  }

  function update(time,camera,dt=0){
    if(hypot(camera.position.x-cx,camera.position.z-cz)>360){skin.visible=false;return;}
    if(dirty)replan();
    skin.visible=viable;
    if(!viable)return;
    clock+=dt;callAge+=dt;
    advance(dt);
    path(phase,root);
    // Transfer the weight between successive midstances smoothly.
    const k=2*phase-stance,n=floor(k),u=smooth(k-n);
    const base=lerp(at(n).y,at(n+1).y,u);
    const slope=lerp(at(n).pitch,at(n+1).pitch,u);
    skin.position.set(root.x,base,root.z);
    skin.rotation.y=root.yaw;
    inverse.copy(skin.quaternion).invert();
    for(let i=0;i<feet.length;i++){
      const beat=floor(phase-feet[i].offset)+feet[i].offset;
      const progress=phase-beat,s=steps[i];
      s.planted=progress<stance;
      const a=at(2*beat),b=s.planted?a:at(2*beat+2);
      const swing=max(0,(progress-stance)/(1-stance));
      const w=smooth(swing);
      s.arc=sin(PI*swing)**2;
      s.pad.set(lerp(a.x,b.x,w),lerp(a.y,b.y,w)+.38*s.arc,lerp(a.z,b.z,w));
      s.pad.sub(skin.position).applyQuaternion(inverse);
      s.pad.z+=feet[i].side*.08*s.arc;
      s.orientation.copy(a.orientation).slerp(b.orientation,w).premultiply(inverse);
      if(!s.planted)s.orientation.multiply(tilt.setFromAxisAngle(across,-.19*s.arc*sin(2*PI*swing)));
    }
    const age=clock%8.75;
    const d=min(abs(age-1.6),abs(age-4.85),abs(age-7.12),abs(age-7.45));
    const blinkNow=d<.13?.5+.5*cos(PI*d/.13):0;
    if(blinkNow!==blink){moveLids(skin.geometry,blinkNow);blink=blinkNow;}
    pose(phase,steps,clock,speed,slope,.083,callAge<2.2?voice(callAge):0);
  }

  function roar(){
    if(callAge<2.14)return false;
    callAge=0;
    onRoar?.(playRoar);
    return true;
  }
  return {skin,update,reground,roar};
}
