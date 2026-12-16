// The game drives the hips. The gait can shorten a stance or take a
// recovery step, but never changes the actor's position or momentum.
import {clamp,ease} from './ground.js';
import {sideAccel} from './arena.js';
const {sin,cos,abs,atan,atan2,max,min,hypot,PI,exp}=Math;
const mix=(x,y,t)=>x+(y-x)*t;
const delta=(a,b)=>atan2(sin(b-a),cos(b-a));
const lerpAngle=(a,b,t)=>a+t*delta(a,b);
const side=i=>i?1:-1;
function point(p,x,z){
  const c=cos(p.a),s=sin(p.a);
  return {x:p.x+x*c-z*s,z:p.z+x*s+z*c,a:p.a};
}
function local(root,p){
  const x=p.x-root.x,z=p.z-root.z,c=cos(root.a),s=sin(root.a);
  return {x:x*c+z*s,z:z*c-x*s};
}

// Bounds of the heel, outer digits and longest claw in the sole frame.
const sole=[[-.214,0],[-.16,-.144],[-.16,.144],[0,-.213],[0,.213],[0,0],
  [.25,-.255],[.25,.255],[.25,0],[.5,-.31],[.5,.31],[.49,0],
  [.631,.307],[.631,-.307],[.77,-.064],[.77,.064]];
function overlaps(p,o){
  const l=local(p,o);
  return (l.x-clamp(-.22,.795,l.x))**2+(l.z-clamp(-.335,.335,l.z))**2<(o.r+.03)**2;
}
function surface(world,p,obs){
  const c=cos(p.a),s=sin(p.a);
  const h=(x,z)=>world.floorAt(p.x+x*c-z*s,p.z+x*s+z*c);
  const y=h(0,0),slope=(h(.68,0)-h(-.16,0))/.84,bank=(h(.2,.26)-h(.2,-.26))/.52;
  let low=0,high=0,penalty=0;
  for(const [x,z] of sole){
    const error=h(x,z)-y-slope*x-bank*z;
    low=min(low,error);high=max(high,error);
  }
  for(const o of obs)if(overlaps(p,o))penalty+=o.small?.7:2;
  if(world.voidAt?.(p,c,s,y))penalty+=8;
  // Fit a plane to the terrain. At a sharp lip search for a whole
  // footprint on either tread instead of balancing on the riser.
  const residual=high-low;
  if(residual>.034)penalty+=1+residual;
  // Keep a little horizontal braking room for the heel and claws. A
  // geometrically valid footprint right on a lip would leave no time
  // for the pad to descend on the lower tread.
  for(const [x,z] of [[-.40,0],[.965,0],[.44,-.47],[.44,.47],[.76,-.38],[.76,.38]]){
    if(h(x,z)-y-slope*x-bank*z>.095){penalty+=.52;break;}
  }
  return {...p,y:y+high,pitch:atan(slope),roll:-atan(bank/hypot(1,slope)),
          arc:0,planted:true,penalty};
}
function foothold(world,aim,obs,valid=null){
  let best=surface(world,aim,obs);
  if(!best.penalty)return best;
  let cost=best.penalty;
  for(let d=.12;d<.8 && d<cost;d+=.12){
    for(const [x,z] of [[d,0],[-d,0],[0,d],[0,-d]]){
      const p=surface(world,{x:aim.x+x,z:aim.z+z,a:aim.a},obs);
      if(d+p.penalty<cost && (!valid||valid(p))){best=p;cost=d+p.penalty;}
    }
  }
  if(best.penalty>=8 && world.retreat){
    const safe=world.retreat(aim);
    if(safe&&(!valid||valid(safe)))best=surface(world,safe,obs);
  }
  return best;
}
function swing(from,to,sign,t,lift,run){
  const dh=to.y-from.y;
  // Follow the general slope along the stride. Only a discrete riser
  // needs an early lift or delayed descent.
  const ramp=ease(.07,.38,max(abs(from.roll),abs(to.roll),abs(from.pitch),abs(to.pitch)));
  const riser=clamp(-.66,.66,dh)*(1-ramp);
  const offset=.143*ease(.08,.38,abs(riser))*(1-.82*run*ease(3,6,hypot(to.x-from.x,to.z-from.z)));
  const u=ease(dh>0?offset:0,dh<0?1-offset:1,t),arc=sin(PI*t)**2;
  const p=point({x:mix(from.x,to.x,u),z:mix(from.z,to.z,u),a:lerpAngle(from.a,to.a,u)},0,sign*.08*arc);
  p.y=from.y+(dh-riser)*u+riser*(dh>0?ease(0,.35,t):ease(.65,1,t))+lift*arc;
  // Push off the long toes. Fold the foot under the shin, then extend it
  // again before impact. Swing height alone would look like a faster walk.
  const tuck=arc*run*(1-ease(.38,.84,t));
  p.pitch=mix(from.pitch,to.pitch,u)-.121*arc*sin(2*PI*t)-.61*tuck;
  p.x-=cos(p.a)*.23*tuck;p.z-=sin(p.a)*.23*tuck;
  p.roll=mix(from.roll,to.roll,u);
  p.arc=arc;p.planted=false;
  return p;
}
function trajectory(s,i){
  const p=swing(s.from,s.to,side(i),s.u,s.lift,s.run);
  if(s.correction){
    const c=s.correction,f=1-ease(c.u,1,s.u);
    p.x+=c.x*f;p.y+=c.y*f;p.z+=c.z*f;
    p.a+=c.a*f;p.pitch+=c.pitch*f;p.roll+=c.roll*f;
  }
  return p;
}
function clearance(world,p,obs){
  const c=cos(p.a),s=sin(p.a),slope=Math.tan(p.pitch),bank=-Math.tan(p.roll)/cos(p.pitch);
  let height=-Infinity;
  for(const [x,z] of sole){
    const h=world.floorAt(p.x+x*c-z*s,p.z+x*s+z*c);
    height=max(height,h-x*slope-z*bank);
  }
  for(const o of obs)if(o.small&&overlaps(p,o))height=max(height,o.y+o.h+.035);
  return height;
}

// Bound the pelvis height by the same thigh + shin reach as rig.js.
// The raised hock rolls with the ball of the foot as it passes the hip.
// Leave space for the small breathing and head movements added by the rig.
function hipLimit(root,p,sign,base,sway,yaw,roll){
  const l=local(root,p),d=p.a-root.a;
  const bx=-.15*sin(p.pitch)*cos(p.roll),bz=.15*sin(p.roll);
  const x=l.x+bx*cos(d)-bz*sin(d)-sign*.61*cos(roll)*sin(yaw);
  const z=l.z+bx*sin(d)+bz*cos(d)-sway-sign*.61*cos(roll)*cos(yaw);
  const angle=.58+.42*(x-.09)+.26*p.arc;
  const ax=x-.9874*sin(angle),az=z+sign*.072;
  const available=Math.sqrt(max(0,3.06**2-ax*ax-az*az));
  return p.y-base+.15*cos(p.pitch)*cos(p.roll)+.9874*cos(angle)
    +available+sign*.61*sin(roll)-3.126;
}

export function gait(world,touch=()=>{}){
  let feet,swings,next,beat,time,base,airborne,settle,turn,sway,bob,yaw,roll,lean,moving;
  // A lead foot looking beyond the cliff cannot pull the pelvis down into
  // the ravine. Only the actor decides when ground support is lost.
  let reference,sideLead,sideBlend,afloat,stroke;
  const ground={
    retreat(p){
      const dx=reference.x-p.x,dz=reference.z-p.z,n=hypot(dx,dz)||1;
      for(let d=.8;d<min(2.6,n+.68);d+=.12){
        const q={x:p.x+d*dx/n,z:p.z+d*dz/n,a:p.a};
        if(!this.voidAt(q,cos(p.a),sin(p.a),this.floorAt(q.x,q.z)))return q;
      }
    },
    voidAt(p,c,s,y){
      if(Math.abs(y-world.floorAt(p.x,p.z))>.68)return true;
      return world.floorAt(p.x+.44*c,p.z+.44*s)<y-.87||
             world.floorAt(p.x-.12*c,p.z-.12*s)<y-.87;
    },
    floorAt(x,z){
    const h=world.floorAt(x,z);
    if(abs(h-reference.y)<=.78)return h;
    // At sprint speed a gradual hill may also rise more than one step
    // along the prediction. Keep that continuous slope, reject a cliff.
    const n=Math.ceil(hypot(x-reference.x,z-reference.z)/.33);
    let prev=reference.y;
    for(let i=1;i<=n;i++){
      const sample=world.floorAt(mix(reference.x,x,i/n),mix(reference.z,z,i/n));
      if(abs(sample-prev)>.78)return reference.y;
      prev=sample;
    }
    return h;
  }};
  const nearby=p=>world.obstacles.filter(o=>(o.x-p.x)**2+(o.z-p.z)**2<(o.r+2.25)**2);
  function plant(actor){
    reference=actor;
    const obs=nearby(actor);
    feet=[-1,1].map(s=>foothold(ground,point(actor,.085+.34*s,s*.46),obs));
    swings=[null,null];next=1;beat=1;airborne=false;settle=0;
    turn=sway=bob=lean=yaw=roll=moving=0;
    sideLead=sideBlend=0;
    base=actor.y;
  }
  function reset(actor){
    time=stroke=0;afloat=false;
    plant(actor);
  }
  // Both feet release as the body floats. During the power stroke the
  // toes point down and sweep backwards. On recovery they fold closer
  // to the belly. A resting animal still makes small alternating kicks.
  function tick(dt,actor){
    if(!feet)reset(actor);
    const swim=actor.air||actor.fall?0:actor.swimming?1:actor.swim||0;
    if(afloat&&swim<1)plant(actor);
    afloat=swim===1;
    const dry=afloat?null:walk(dt,actor);
    if(!swim)return dry;
    if(afloat)time+=dt;
    const {x,z,a,speed,omega,vy}=actor,root={x,z,a};
    const drive=ease(.03,4.4,speed+abs(vy)*.8+abs(omega)*.6);
    stroke+=dt*(.40+.55*drive);
    const beat=stroke*2*PI;
    const legs=[-1,1].map((sign,i)=>{
      const kick=sign*sin(beat),reach=sign*cos(beat);
      const p=point(root,-.46+reach*(.25+.68*drive),sign*(.59+.08*kick));
      p.y=actor.y+.87-(.12+.23*drive)*kick;
      p.pitch=-.61-.43*kick;p.roll=.13*sign*reach;
      p.arc=.64-.28*kick;p.planted=false;
      if(dry){
        const q=dry.legs[i];
        for(const key of ['x','y','z','pitch','roll','arc'])p[key]=mix(q[key],p[key],swim);
        p.a=lerpAngle(q.a,p.a,swim);
      }
      // Avoid scraping a rising bank with the tips of the claws.
      const claw=world.floorAt(p.x+.76*cos(p.a),p.z+.76*sin(p.a))-.76*sin(p.pitch);
      p.y=max(p.y,min(actor.y+1.6,max(claw,world.floorAt(p.x,p.z))+.045));
      return p;
    });
    const blend=(key,value)=>dry?mix(dry[key],value,swim):value;
    const surface=1-ease(.05,1.3,actor.dive);
    const wave=sin(beat),power=.42+.58*drive;
    return {root,legs,paths:[],time,swim,phase:stroke,base:blend('base',actor.y),
      moving:blend('moving',power),run:blend('run',0),turn:blend('turn',omega*.19),
      sway:blend('sway',.08*power*wave),bob:blend('bob',.054*sin(2.23*time)+.033*drive*sin(2*beat)),
      yaw:blend('yaw',.062*power*cos(beat)),roll:blend('roll',.062*power*wave),
      lean:blend('lean',.073*surface+.17*clamp(-1,1,vy*.44)+.012*sin(2*beat))};
  }
  function walk(dt,actor){
    reference=actor;
    const {x,z,a,vx=0,vz=0,omega=0,air=false}=actor,root={x,z,a};
    const speed=hypot(vx,vz),forward=vx*cos(a)+vz*sin(a),across=vz*cos(a)-vx*sin(a);
    const run=ease(3.2,8.2,speed),charge=ease(8.5,19,speed),strafe=ease(.4,3.2,abs(across));
    const stepping=actor.side&&!air;
    const travel=speed>.14 || abs(omega)>.15;
    // Pick the outward foot before the very first push. If one foot is
    // already up, finish the transfer before starting the next one.
    if(!stepping)sideLead=0;
    else if(!swings.some(Boolean) && !sideLead){
      sideLead=actor.side;
      const lead=sideLead>0?1:0;
      const spread=sideLead*local(root,feet[lead]).z;
      next=spread<.74?lead:1-lead;
      beat=1;
    }
    sideBlend=mix(sideBlend,stepping?1:0,1-exp(-dt*12));
    // At full tilt lengthen the stride instead of doubling the cadence.
    // The overlap between the two swings leaves time to coast in the air
    // while no single planted leg has to span more than ~2.3 m.
    const pace=mix(1.76/(speed+1.3)+.038,.269-.031*charge,run);
    const period=stepping?.334:clamp(.17+.054*charge,.49,min(pace,.86/(abs(across)+.16),.65/(abs(omega)+.1)));
    const duration=stepping?.82:.835+.36*run+.306*charge+(.11-.02*run)*strafe;
    const stance=period*(2-duration);
    const width=stepping?.608:.46+.245*strafe-.045*run;
    time+=dt;

    // Predict the centre of the next stance. Split the prediction into
    // movement before touchdown and a limited reach ahead of the pelvis.
    function target(i,remaining){
      const lead=.48*stance;
      // Integrate the current turning arc through the planned landing.
      // A straight-line prediction misses by over a metre at full lean.
      const bend=omega*remaining*.5*run;
      const ahead=remaining*(abs(bend)<.001?1:sin(bend)/bend);
      const ox=(cos(bend)*vx-sin(bend)*vz)*ahead;
      const oz=(sin(bend)*vx+cos(bend)*vz)*ahead;
      const body={x:x+ox,z:z+oz,a:a+omega*(remaining+lead)};
      const bearing=body.a-2*bend;
      const front=cos(bearing)*vx+sin(bearing)*vz;
      let lateral=cos(bearing)*vz-sin(bearing)*vx;
      if(stepping){
        // Predict how far the hips can actually travel during push-off,
        // braking and reversals. The support foot remains in world space.
        const change=actor.sideGoal-across;
        const t=min(remaining,abs(change)/sideAccel);
        const dv=Math.sign(change)*sideAccel*t;
        const d=dv*(remaining-.5*t);
        body.x-=sin(a)*d;body.z+=cos(a)*d;
        lateral+=dv;
      }
      // Plant nearer the hips on a descent. Reaching as far as on the
      // flat would make the downhill toe pull the whole body down.
      const c=cos(body.a),s=sin(body.a);
      const grade=run?ground.floorAt(body.x+c,body.z+s)-ground.floorAt(body.x-c,body.z-s):0;
      const downhill=run*(.41*ease(-.34,-.94,grade)+.44*ease(-1.1,-2.35,grade));
      return point(body,.085+clamp(-.81,.94+.26*run,front*lead)-downhill,
                   side(i)*width+clamp(-.44,.44,lateral*lead));
    }
    function aim(i,s,remaining){
      const old=s.to?trajectory(s,i):null;
      const goal=s.bracing?point(root,.76,side(i)*width):target(i,remaining);
      const obs=nearby(goal);
      s.aim=goal;
      const other=swings[1-i]?.to||feet[1-i],separation=local(goal,other);
      // Keep landing choices inside the animal's stance, including
      // any terrain-driven replacement for a footprint on a riser.
      const gap=-side(i)*separation.z;
      const offset=stepping?clamp(.72,1.94,gap)-gap:
        abs(separation.x)<.84?clamp(0,.61,.715+side(i)*separation.z):0;
      const clear=stepping?p=>{
        const distance=-side(i)*local(p,other).z;
        return distance>=.7&&distance<=1.96;
      }:null;
      s.to=foothold(ground,point(goal,0,side(i)*offset),obs,clear);
      s.obs=obs.concat(nearby(s.from).filter(o=>!obs.includes(o)));
      const distance=hypot(s.to.x-s.from.x,s.to.z-s.from.z);
      s.run=run;s.lift=min(.27,.105+.072*distance)+.455*run+.11*charge;
      for(let k=1;k<16;k++){
        const t=k/16,p=swing(s.from,s.to,side(i),t,0,s.run);
        const need=clearance(ground,p,s.obs)-p.y;
        if(need>.015)s.lift=max(s.lift,min(.68,(need+.028)/p.arc));
      }
      if(old){
        // A collision can change the predicted landing during a stride.
        // Preserve the foot's current pose and ease the correction away.
        const p=swing(s.from,s.to,side(i),s.u,s.lift,s.run);
        s.correction={u:s.u,x:old.x-p.x,y:old.y-p.y,z:old.z-p.z,
          a:delta(p.a,old.a),pitch:old.pitch-p.pitch,roll:old.roll-p.roll};
      }
    }
    function start(i,settling=false){
      const s={from:feet[i],u:0,settling,seconds:settling?.29:period*duration};
      aim(i,s,settling?0:duration*period);
      if(settling&&hypot(s.to.x-s.from.x,s.to.z-s.from.z)<.19&&abs(delta(s.from.a,s.to.a))<.2)return;
      swings[i]=s;
      next=1-i;beat=0;
    }

    if(actor.fall){
      // Release BOTH feet promptly. Never project a falling foot onto a
      // new surface or keep a toe locked to the high shelf. We blend back
      // to a matched pair of local contacts only as the trunk rights itself.
      const f=actor.fall,settling=f.getUp>.01;
      const k=1-exp(-dt*15);
      for(let i=0;i<2;i++){
        const old=feet[i],p=point(root,.085+side(i)*.16,side(i)*.48);
        const flat=settling?foothold(ground,p,nearby(p)):null;
        const toY=flat?flat.y:actor.y+.34;
        feet[i]={x:mix(old.x+vx*dt,flat?.x??p.x,k),z:mix(old.z+vz*dt,flat?.z??p.z,k),
          y:mix(actor.y+clamp(-.44,1,old.y-base),toY,k),
          pitch:mix(old.pitch,flat?.pitch??-.15,k),roll:mix(old.roll,flat?.roll??0,k),
          a:lerpAngle(old.a,a,k),arc:1-f.getUp,planted:false};
        swings[i]=null;
      }
      base=actor.y;airborne=false;settle=0;beat=1;
      moving=turn=sway=bob=yaw=roll=lean=0;
      return {root,legs:feet.slice(),paths:[],base,time,turn,phase:0,run:0,moving,sway,bob,yaw,roll,lean};
    }
    if(!air&&!feet.some(p=>p.planted)&&!swings.some(Boolean)&&!airborne){
      for(let i=0;i<2;i++){
        const p=point(root,.085+side(i)*.16,side(i)*.48);
        feet[i]=foothold(ground,p,nearby(p));
      }
    }
    if(air){
      const gap=actor.y-world.floorAt(x,z);
      const land=ease(-2,-5,actor.vy??0)*(1-ease(.08,3.8,gap));
      const f=1-exp(-13*dt);
      for(let i=0;i<2;i++){
        const prev=feet[i],p=point(root,.085+side(i)*.27,side(i)*.48);
        const y=mix(prev.y-base,.46+.11*side(i),f)+actor.y;
        const leg=feet[i]={x:mix(prev.x+vx*dt,p.x,f),z:mix(prev.z+vz*dt,p.z,f),a:lerpAngle(prev.a,a,f),
          y,pitch:mix(prev.pitch,-.2,f),roll:0,arc:1,planted:false};
        if(land>0){
          const target=point(root,.085,side(i)*width);
          // Read the landing slope slightly ahead so the toes have time
          // to rotate before the body reaches a steep opposite bank.
          const lead=min(.085,gap/max(1,-actor.vy));
          const probe={...target,x:target.x+vx*lead,z:target.z+vz*lead};
          const groundPose=surface(world,probe,[]);
          leg.x=mix(leg.x,target.x,land);
          leg.z=mix(leg.z,target.z,land);
          // A foot passing a sharp crest can see the opposite bank in
          // one tick. Keep the landing pose relative to the falling hips.
          const targetY=actor.y+clamp(-.38,.48,groundPose.y-world.floorAt(x+vx*lead,z+vz*lead));
          leg.y=mix(leg.y,targetY,land);
          leg.pitch=mix(leg.pitch,clamp(-1,1,groundPose.pitch),land);
          leg.roll=mix(leg.roll,clamp(-.65,.65,groundPose.roll),land);
          leg.arc=1-land;
        }
        swings[i]=null;
      }
      base=actor.y;airborne=true;
    }else{
      if(airborne){
        airborne=false;beat=1;
        for(let i=0;i<2;i++){
          const p=point(root,.085,side(i)*width);
          feet[i]=foothold(ground,p,nearby(p));
        }
      }
      beat+=dt/period;
      if(travel){
        if(!stepping && !settle && !swings.some(Boolean) && abs(across)>.35)next=across>0?1:0;
        settle=2;
        const hold=local(root,feet[next]);
        const trailing=hold.x*forward<=0 || run<.7;
        const stretched=(trailing && abs(hold.x)>1.28+.154*run) || side(next)*hold.z<-.45 || side(next)*hold.z>1.59;
        // A trailing leg on a steep climb can reach its limit before
        // the next beat. Push off early instead of yanking the hips back.
        const uphill=run>.5 && hold.x<0 && feet[next].y<actor.y-.85;
        const ledge=hold.x<-.12&&(feet[next].y-base>.80||feet[next].y-base<-.95);
        if(!swings[next] && (!stepping||!swings[1-next]) && (beat>=1||stretched||uphill||ledge))start(next);
      }else if(settle && !swings.some(Boolean)){
        settle--;
        const i=next;
        start(i,true);
        if(!swings[i])next=1-i;
      }
      for(let i=0;i<2;i++){
        const s=swings[i];
        if(!s)continue;
        if(!s.settling&&!s.bracing)s.seconds=min(s.seconds,period*duration);
        const seconds=s.seconds;
        s.u=min(1,s.u+dt/seconds);
        const remaining=(1-s.u)*seconds;
        const goal=target(i,remaining);
        const error=hypot(goal.x-s.aim.x,goal.z-s.aim.z);
        const redirect=s.u<.93 && error>.78 && s.run>.32;
        const adjust=stepping?s.u<.74&&error>.11:s.u<.66 && (error>.23||abs(delta(s.aim.a,goal.a))>.16);
        if(!s.bracing && redirect && speed<2 && local(root,feet[i]).x>.38){
          // A head-on impact can cancel a whole stride in one tick. Leave
          // time to brace forward instead of snapping the toe back under us.
          s.bracing=true;
          s.seconds=max(s.seconds,.105/(1-s.u));
          aim(i,s,0);
        }else if(!s.bracing && (adjust||redirect)){
          aim(i,s,remaining);
        }
        if(s.u>=1){
          const p=feet[i]=s.to;
          swings[i]=null;
          if(!(actor.swim>.2))touch({x:p.x,z:p.z,a:p.a,contact:p,side:side(i),force:s.settling?.36:.68+.32*run,surface:world.material(p.x,p.z)});
        }else{
          const p=trajectory(s,i);
          feet[i]=p;
        }
      }
      // When steering reverses mid-stride, the new path may carry one
      // shin through the other. Bow the free leg outward, splitting the
      // correction by swing progress when both pads are in the air.
      if(swings[0]||swings[1]){
        const l=local(root,feet[0]),r=local(root,feet[1]);
        const space=max(0,.655+l.z-r.z)*(1-ease(.42,1.15,abs(l.x-r.x)));
        const left=feet[0].arc,right=feet[1].arc;
        for(let i=0;i<2;i++)if(swings[i]){
          const p=feet[i],offset=side(i)*space*(i?right:left)/max(.001,left+right);
          p.x-=sin(a)*offset;p.z+=cos(a)*offset;
          // On a long stride up a convex slope the chord between the
          // treads can clear the sand by metres. Keep the raised foot
          // below the belly, while still clearing the actual tread.
          const ceiling=min(actor.y,base)+1.16+.2*ease(.55,1,swings[i].u);
          let floor=clearance(ground,p,swings[i].obs);
          // Pull the trailing pad forward off a steep shelf rather
          // than hauling its ankle above the pelvis on the descent.
          const along=local(root,p).x;
          if(floor>ceiling&&along<-.15){
            const step=min(-along-.15,(floor-ceiling)*.99);
            p.x+=cos(a)*step;p.z+=sin(a)*step;
            floor=clearance(ground,p,swings[i].obs);
          }
          p.y=max(min(p.y,ceiling),floor);
        }
      }
      // Share the height change between both legs across each step. This
      // decouples the hips from the discontinuity at the edge of a tread.
      let level=0;
      for(let i=0;i<2;i++){
        const s=swings[i];
        level+=.5*(s?mix(s.from.y,s.to.y,ease(.08,.94,s.u)):feet[i].y);
      }
      // Compensate for smoothing lag when a fast stride spans metres of
      // slope. Compare heights on opposite sides to avoid chasing noise.
      let lead=0;
      if(run){
        const ahead=ground.floorAt(x+vx*.065,z+vz*.065);
        const behind=ground.floorAt(x-vx*.065,z-vz*.065);
        lead=run*clamp(-.57,.57,(ahead-behind)*.32);
      }
      base=mix(base,mix(level,actor.y,.48*run+.22*charge)+lead,1-exp(-dt*(16+5*charge)));
    }
    const u=min(1,beat),phase=((1-next)+u)*.5;
    const wave=sin(phase*2*PI),f=1-exp(-dt*18);
    moving=mix(moving,!air&&(travel||swings.some(Boolean))?1:0,1-exp(-dt*10));
    turn=mix(turn,clamp(-.55,.55,omega*period),1-exp(-dt*7));
    // A lateral shuffle shifts the chest over the support leg, then
    // settles into the new stance. Keep the muzzle pointing ahead.
    sway=mix(sway,(.149+.052*sideBlend-.08*run)*wave*moving+.025*across,f);
    // Sink into the weight-bearing part of the stride and rise just as
    // both feet leave the sand. Lead the target to account for damping.
    const spring=-.048-.145*ease(-.08,-.26,actor.slope??0)+(.137+.029*charge)*cos((u-.5*(duration-1)+.123)*2*PI);
    bob=mix(bob,moving*mix(.075*wave**2,spring,run)-.132*sideBlend,f);
    yaw=mix(yaw,(.065+.028*run-.045*sideBlend)*cos(phase*2*PI)*moving,f);
    roll=mix(roll,-.03*wave*moving+(.008+.025*sideBlend)*across+.062*turn,f);
    lean=mix(lean,clamp(-.195,.075,-.018*forward+.007*charge*forward),1-exp(-dt*9));
    const bank=actor.bank??0,look=actor.look??0;
    for(let i=0;i<2;i++){
      const limit=hipLimit(root,feet[i],side(i),base,sway+.46*bank,yaw-.15*look,roll+bank);
      // Use spare clearance under a swinging pad before lowering the
      // hips, handing the height back to the terrain before touchdown.
      if(swings[i] && limit<bob && run){
        const lift=(bob-limit)*run*(1-ease(.84,1,swings[i].u));
        feet[i].y+=lift;
        bob=min(bob,max(-.52,limit+lift));
      }else bob=min(bob,max(-.52,limit));
    }
    const paths=swings.map((s,i)=>s?{
      to:s.to,at:u=>trajectory({...s,u:mix(s.u,1,u)},i)
    }:null);
    return {root,legs:feet.slice(),paths,base,time,turn,phase,run,moving,sway,bob,yaw,roll,lean};
  }
  return {tick,reset};
}
