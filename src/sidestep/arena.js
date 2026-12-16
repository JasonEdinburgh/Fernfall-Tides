// Movement is driven at 120 Hz, in metres and seconds. We carry the velocity
// vector separately from the heading. The feet follow, even as the body brakes.
import {falling} from './tumble.js';
import {clamp,draft,ease} from './ground.js';
const {cos,sin,hypot,min,max,abs,PI,exp}=Math;
export const sprint=19;
// Relative to the Rex Tumble controller. Drive and braking forces act on
// this effective mass. Sprint power builds over the first few footfalls.
export const mass=1.48;
// Signed sideways speed is measured along the animal's own right axis.
// A tap lasts until the leading foot has landed and the other is following.
export const sideSpeed=1.64,sideAccel=6.4;
const walkSpeed=2.52,stepTime=.45;
const toward=(v,g,d)=>v+clamp(-d,d,g-v);
export function arena(world,emit=()=>{}){
  const a={},actors=[a],floor=world.floorAt;
  const obstacles=world.obstacles.filter(o=>o.h>.65);
  let diveTarget=0,grade=0;
  function reset([x,z,angle]){
    Object.assign(a,{x,z,a:angle,y:floor(x,z),vx:0,vz:0,omega:0,vy:0,air:false,
      side:0,sideGoal:0,sideTime:0,sideHeld:0,effort:0,fall:null,brace:0,bank:0,look:0,brake:0,blocked:'',speed:0,drive:0,slope:0,impact:0,land:0});
    diveTarget=grade=0;
    const water=world.waterAt(x,z,a.y),bottom=a.y;
    if(water)a.y=max(bottom,water.level-draft);
    immersion(water,bottom);
  }
  function event(type,strength){
    emit({type,strength,x:a.x,y:a.y,z:a.z,vx:a.vx,vz:a.vz});
  }
  const tumble=falling(world,a,event,mass);
  function immersion(water,bottom){
    a.waterY=water?.level??null;
    a.depth=water?max(0,water.level-bottom):0;
    a.swimming=a.depth>draft&&!a.air&&a.y<water.level;
    a.swim=water?ease(2.3,draft,water.level-a.y):0;
    a.dive=a.swimming?max(0,water.level-draft-a.y):0;
    if(!a.swimming)diveTarget=0;
  }
  function splash(water){
    const strength=clamp(.24,1,-a.vy/12);
    emit({type:'splash',strength,x:a.x,y:water.level,z:a.z,vx:a.vx,vz:a.vz});
    a.air=false;a.vy=max(-4,a.vy*.35);a.vx*=.55;a.vz*=.55;
  }
  // Hold a depth relative to the moving surface. A slope can lift a
  // swimmer onto the bank, and a rising pool can lift a stationary animal.
  function float(dt,input,water,bottom){
    const rest=water.level-draft;
    // Paddling legs fold up against the belly. Their virtual foot plane
    // can sink slightly below the bed while the actual toes stay above it.
    const low=bottom-.65*ease(0,.5,rest-bottom),high=water.ceiling-5.25;
    const change=(input.dive?3.4:0)-(input.rise?4.1:0);
    diveTarget=clamp(max(0,rest-high),rest-low,diveTarget+change*dt);
    const target=rest-diveTarget;
    a.vy+=(1-exp(-dt*12))*(clamp(-5,5,(target-a.y)*8)-a.vy);
    a.y=clamp(low,high,a.y+a.vy*dt);
    if(a.y===low||a.y===high)a.vy=0;
  }
  function deflect(nx,nz,kind){
    const into=-(a.vx*nx+a.vz*nz);
    if(into<=0)return;
    if(into>4.25 && a.brace<=0 && !a.air){
      a.brace=.39;a.impact=min(1,into/10.5);event('crash',a.impact);
    }
    a.blocked=kind;
    a.vx+=nx*into;a.vz+=nz*into;
  }
  // Protect the trunk and the thick tail root from a near-vertical
  // face at the bottom. Reject only a sharp local rise, so a walkable
  // hill or the stairs can never act like a wall at a distance.
  function wallClearance(){
    const bottom=floor(a.x,a.z);
    const y=a.swimming?max(bottom,a.y):bottom;
    const probe=(dx,dz,maxReach)=>{
      const x=a.x+dx*maxReach,z=a.z+dz*maxReach;
      if(floor(x,z)<y+2.55)return;
      let hi=maxReach,lo=0;
      for(let j=0;j<7;j++){
        const d=(lo+hi)*.5;
        if(floor(a.x+d*dx,a.z+d*dz)>y+2.42)hi=d;else lo=d;
      }
      const u=a.x+hi*dx,v=a.z+hi*dz;
      const gx=floor(u-.29,v)-floor(u+.29,v);
      const gz=floor(u,v-.29)-floor(u,v+.29);
      const len=hypot(gx,gz);
      if(len<1.6)return;
      const nx=gx/len,nz=gz/len;
      const delta=-(maxReach-lo)*(nx*dx+nz*dz);
      if(delta<=0)return;
      a.x+=delta*nx;a.z+=delta*nz;
      deflect(nx,nz,'slope');
    };
    for(let i=0;i<16;i++)probe(cos(i*PI/8),sin(i*PI/8),2.75);
    const gaze=a.a+.62*a.look;
    for(const delta of [-.215,-.11,0,.11,.215])probe(cos(gaze+delta),sin(gaze+delta),4.59);
  }
  function move(dt,input){
    const prevX=a.x,prevZ=a.z,prevY=a.y;
    const grounded=!a.air&&!a.swimming;
    a.x+=a.vx*dt;a.z+=a.vz*dt;
    // The leg envelope meets boulders. A second circle covers the shoulders
    // around tall obstacles. Pebbles and vegetation never stop a stride.
    for(const o of obstacles){
      if(abs(o.x-a.x)>o.r+3 || abs(o.z-a.z)>o.r+3 || o.y+o.h<a.y+.36)continue;
      for(let k=0;k<=(o.y+o.h>a.y+2.35?1:0);k++){
        const ahead=k?1.69:.16,reach=k?.86:1.04;
        const x=a.x+cos(a.a)*ahead-o.x,z=a.z+sin(a.a)*ahead-o.z;
        const d=hypot(x,z)||.00001,push=reach+.91*o.r-d;
        if(push<=0)continue;
        a.x+=x*push/d;a.z+=z*push/d;
        deflect(x/d,z/d,o.type);
      }
    }
    if(!a.air)wallClearance();
    // Probe at stride scale. This distinguishes a stair from a cliff even if
    // the height difference during a single simulation tick is only 10 cm.
    const dx=a.x-prevX,dz=a.z-prevZ,travel=hypot(dx,dz);
    let y=floor(a.x,a.z);
    const probe=travel>1e-6?floor(a.x+.58*dx/travel,a.z+.58*dz/travel):y;
    const support=a.swimming?max(a.y,floor(prevX,prevZ)):a.y;
    const blocked=!a.air&&(probe>support+1.12||y>support+.79);
    if(blocked){
      const sample=(dx,dz)=>floor(a.x+dx,a.z+dz);
      let nx=sample(.38,0)-sample(-.38,0),nz=sample(0,.38)-sample(0,-.38);
      if(abs(nx)+abs(nz)<.0001){nx=dx;nz=dz}
      const n=hypot(nx,nz)||1;
      a.x=prevX;a.z=prevZ;y=floor(a.x,a.z);
      deflect(-nx/n,-nz/n,'slope');
    }
    const water=world.waterAt(a.x,a.z,max(y,a.y));
    const afloat=water&&water.level-y>draft;
    // Swimmers are supported by the water over a drop in the riverbed.
    // Keep the original tumble when charging off a cliff above a river.
    if(!a.air&&afloat&&a.y<water.level){
      float(dt,input,water,y);
    }else if(!a.air&&!a.swimming&&!blocked&&travel>.000001&&tumble.loseSupport(dx,dz,a.y)){
      grade=0;return;
    }else if(!a.air&&!blocked&&(travel>.00001||a.swimming)&&(y<a.y-.85||probe<a.y-1.22&&y<a.y-.013)){
      a.air=true;a.vy=0;
    }else if(!a.air){a.y=y;a.vy=0;}
    if(a.air){
      a.vy-=13.8*dt;a.y+=a.vy*dt;
      if(afloat&&a.y<=water.level-draft){
        splash(water);
      }else if(a.y<=y){
        const power=clamp(0,1,-a.vy/12);
        a.air=false;a.y=y;a.vy=0;
        if(power>.15){
          event('land',power);a.land=power;a.vx*=1-.32*power;a.vz*=1-.32*power;
        }
      }
    }
    immersion(water,y);
    // Measure the rise actually climbed, even while backing up or traversing
    // a hillside. Average by distance so a step or a single rough triangle
    // cannot consume all the animal's momentum.
    if(!grounded||a.air||a.swimming||blocked||travel<.00001)grade=0;
    else grade+=(clamp(-1,1,(a.y-prevY)/travel)-grade)*(1-exp(-travel/1.65));
  }
  function cancelSide(){
    a.side=a.sideGoal=a.sideTime=a.sideHeld=0;
  }
  function tick(dt,input={}){
    if(a.fall&&!a.fall.splash){
      cancelSide();a.effort=0;
      tumble.tick(dt);
      const bottom=floor(a.x,a.z),water=world.waterAt(a.x,a.z,max(bottom,a.y));
      if(a.fall&&water&&water.level-bottom>draft&&a.y<=water.level-draft){
        splash(water);
        a.fall.splash=true;
      }
      immersion(water,bottom);
      return a;
    }
    const {forward=0,turn=0,fast=false,side=0}=input;
    const c=cos(a.a),s=sin(a.a),speed=hypot(a.vx,a.vz),run=ease(2,10.5,speed),charge=ease(9.5,sprint,speed);
    const along=c*a.vx+s*a.vz;
    a.brace=max(0,a.brace-dt);a.blocked='';a.land=max(0,a.land-dt*2.35);
    const wet=a.air?0:ease(.12,draft,a.depth);
    const yaw=turn*(2.18-1.075*run-.119*charge)*(1-.3*wet);
    a.omega=toward(a.omega,a.air?0:yaw,dt*(a.air?1.8:9.4-5.15*run-.93*charge));
    a.a+=a.omega*dt;
    // Never convert a fast coast into a sideways dodge. If the key stays
    // down, start stepping when the existing braking curve reaches a walk.
    const allowed=!a.air&&!a.brace&&!turn&&!(fast&&forward>0)&&speed<=walkSpeed+.02;
    const request=allowed?clamp(-1,1,side):0;
    if(!allowed)a.sideTime=0;
    if(request && request!==a.sideHeld)a.sideTime=stepTime;
    a.sideHeld=request;
    const step=request||(a.sideTime>0?a.side:0);
    a.sideTime=max(0,a.sideTime-dt);
    if(step)a.side=step;
    a.sideGoal=step*sideSpeed;
    // Share the walk's speed budget on diagonals.
    const forwardLimit=step?Math.sqrt(walkSpeed**2-a.sideGoal**2):walkSpeed;
    const target=a.brace>0?0:forward*(forward<0?min(2.16,forwardLimit):
      fast?sprint-14*wet:forwardLimit*(1-.2*wet+.35*a.swim));
    // Keep effort and braking tied to the controls. Climbing under power
    // should look like pushing uphill, even while the animal loses speed.
    const rise=max(0,grade-.018)*(1-wet);
    const load=rise/(.48+rise);
    const loss=load*(.23+.77*ease(walkSpeed,12,target));
    const goal=target*(1-loss);
    a.sideGoal*=1-.23*load;
    const braking=along>target+.35&&along>2.7;
    // The hips bank inward under lateral load. The gaze leads the shoulders.
    const k=1-exp(-dt*(8-1.3*run));
    a.bank+=k*(clamp(-.26,.26,a.omega*speed*(.022-.008*charge))-a.bank);
    a.look+=(1-exp(-12*dt))*(turn*(.51-.22*run)-a.look);
    a.brake+=k*((braking?run:0)-a.brake);
    a.effort+=dt*((target>sprint*.8?1:0)-a.effort)*(target>along?1.9:4.7);
    a.drive+=k*(clamp(-1,1,(target-along)*.35)-a.drive);
    if(!a.air){
      const u=cos(a.a),v=sin(a.a);
      const pushing=target>2.6 && along>=0;
      const force=pushing?(4.32+2.49*a.effort-.98*charge):
        forward<0&&along>0?14.8:braking?10.2:along>target?10.6:8.45;
      // Carry speed into short rises, shed it on sustained climbs and use
      // normal acceleration to regain it over the crest.
      const uphill=pushing&&along>goal&&along<=target;
      const acceleration=uphill?min(6.6,.65+12*rise):force/mass*(pushing?1-.66*loss:1);
      const f=toward(a.vx*u+a.vz*v,goal,dt*(acceleration+wet*max(0,along-target)*3));
      // A wide arc still needs lateral grip at 19 m/s. Leave a small
      // amount of sideways drift on the very tightest turns.
      const across=-a.vx*v+a.vz*u;
      const lateral=a.side&&allowed?toward(across,a.sideGoal,dt*sideAccel):
        toward(across,0,dt*(13.9+3.75*charge));
      if(!allowed||(!step&&!lateral))a.side=0;
      const limit=min(1,sprint/max(.001,hypot(f,lateral)));
      a.vx=(f*u-lateral*v)*limit;
      a.vz=(f*v+lateral*u)*limit;
      if(braking&&speed>5.35 && forward<0)event('slide',run);
    }
    move(dt,input);
    if(a.fall?.splash){
      // Roll upright in the water without landing on the bottom.
      const f=a.fall;
      f.age+=dt;f.height=a.y+3.12;f.getUp=min(1,f.getUp+dt*1.8);
      if(f.getUp===1)a.fall=null;
    }
    if(a.blocked||a.air)cancelSide();
    a.speed=hypot(a.vx,a.vz);
    const slope=clamp(-.26,.26,(floor(a.x+c*1.22,a.z+s*1.22)-floor(a.x-c*1.22,a.z-s*1.22))/2.44);
    a.slope+=k*((a.air?-.22:slope*(1-a.swim))-a.slope);
    return a;
  }
  return {actors,reset,tick,cancelSide};
}
