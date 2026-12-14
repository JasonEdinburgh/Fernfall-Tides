// A reduced rigid body takes over only at a drop. The trunk can pitch,
// roll, fall and slide. Contacts at its hips, ribs and skull transfer
// linear speed to rotation. Joint animation is handled separately by rig.js.
import {clamp,ease} from './ground.js';
const {cos,sin,abs,exp,hypot,min,max,PI,sign}=Math;
const axes=Array.from({length:12},(_,i)=>[cos(i*PI/6),sin(i*PI/6)]);
const hull=[
 // along the spine, up, lateral offset, radius
 [-1.12,-.04,0,.79],[-.18,.01,0,1.10],[.84,-.03,0,1.01],[1.68,-.06,0,.82],
 [.05,-.27,.64,.65],[.05,-.27,-.64,.65],[2.43,.44,0,.65],[3.22,.64,0,.68],[3.87,.57,0,.47]
];

export function falling(world,a,event,mass=1){
  const floor=world.floorAt;
  // Look for a missing piece of ground around the pelvis, rather than at
  // a sprinting animal's much more distant predicted footprint.
  function loseSupport(dx,dz,prevY){
    let nx=0,nz=0,worst=0;
    const h=floor(a.x,a.z);
    const step=h-prevY;
    for(const [x,z] of axes){
      const loss=prevY-floor(a.x+.58*x,a.z+.58*z);
      if(loss<1.38)continue;
      worst=max(worst,loss);
      nx+=x*loss;nz+=z*loss;
    }
    const n=hypot(nx,nz);
    if(worst<1.38||n<.001)return false;
    nx/=n;nz/=n;
    if(dx*nx+dz*nz<-.00001&&step>-.14)return false;
    const deep=prevY-floor(a.x+1.35*nx,a.z+1.35*nz);
    if(deep<1.5)return false;
    const forward=cos(a.a)*nx+sin(a.a)*nz;
    const side=cos(a.a)*nz-sin(a.a)*nx;
    const hand=sign(side+.22*a.omega)||1;
    const speed=hypot(a.vx,a.vz),outward=a.vx*nx+a.vz*nz;
    const f=a.fall={
      nx,nz,forward,hand,age:0,hit:-1,getUp:0,roll:0,pitch:0,
      height:prevY+3.12,spin:hand*(.82+.37*abs(side)+.055*min(13,speed)),
      lag:0,tip:-.69*forward,drift:.28*a.omega+.18*side,impact:0,
      launchX:a.x,launchZ:a.z,speed,clearance:3.34+2.42*max(0,-forward),
      floor:prevY-deep,limbs:[{q:0,v:-.92},{q:0,v:1.04}]
    };
    // A very slow tip still has to get its centre of mass past the lip.
    // Once clear the original horizontal speed is retained.
    const extra=max(0,1.3-outward);
    a.vx+=nx*extra;a.vz+=nz*extra;a.vy=0;
    a.air=true;a.brace=0;a.land=0;a.blocked='';
    return true;
  }
  function tick(dt){
    const f=a.fall;
    f.age+=dt;
    if(f.hit>=0)f.hit+=dt;
    const x0=a.x,z0=a.z;
    const clear=(a.x-f.launchX)*f.nx+(a.z-f.launchZ)*f.nz;
    if(f.hit<0 && clear<f.clearance){
      // A sloping lip pushes the hips outward, including when backing off.
      const outward=a.vx*f.nx+a.vz*f.nz;
      const push=clamp(0,dt*(7.8+4.4*max(0,-f.forward)),1.23*f.clearance-outward);
      a.vx+=push*f.nx;a.vz+=push*f.nz;
    }
    // Heavier landings scrub off speed over more ground.
    const damp=exp(-dt*(f.hit>=0?4.65/Math.sqrt(mass):.047));
    a.vx*=damp;a.vz*=damp;
    a.x+=a.vx*dt;a.z+=a.vz*dt;
    a.omega=f.drift;f.drift*=exp(-dt*1.6);a.a+=dt*a.omega;
    for(const o of world.obstacles){
      if(o.h<.75||abs(a.x-o.x)>o.r+1.4||abs(a.z-o.z)>o.r+1.4||o.y+o.h<f.height-1.6)continue;
      const d=hypot(a.x-o.x,a.z-o.z)||.001;
      if(d<o.r+1.22){
        const nx=(a.x-o.x)/d,nz=(a.z-o.z)/d;
        a.x+=nx*(o.r+1.22-d);a.z+=nz*(o.r+1.22-d);
        const inward=min(0,nx*a.vx+nz*a.vz);
        a.vx-=nx*inward;a.vz-=nz*inward;
      }
    }
    if(world.tooDeep(a.x,a.z,x0,z0)){
      a.x=x0;a.z=z0;a.vx=a.vz=0;
    }
    a.speed=hypot(a.vx,a.vz);
    for(const key of ['look','drive','bank','slope','brake'])a[key]*=exp(-dt*10);
    const bottom=floor(a.x,a.z);
    if(clear>1.2)f.floor=bottom;
    const level=min(f.floor,bottom);
    // Joint drives are weak in the air. After the first strike the ribs
    // settle onto the downhill side, with a damped rebound.
    const landed=f.hit>=0;
    f.spin+=dt*(landed?(f.hand*PI*.5-f.roll)*33-6.7*f.spin:
      (f.hand*1.56-f.roll)*1.6-.81*f.spin);
    f.tip+=dt*(landed?-12.5*f.pitch-6.1*f.tip:-1.55*f.pitch-.55*f.tip);
    f.lag+=(1-exp(-8*dt))*(f.tip-f.lag);
    f.roll=clamp(-2.51,2.51,f.roll+dt*f.spin);
    f.pitch=clamp(-.8,.8,f.pitch+dt*f.tip);
    a.vy-=13.8*dt;f.height+=a.vy*dt;
    const cp=cos(f.pitch),sp=sin(f.pitch),cr=cos(f.roll),sr=sin(f.roll);
    const ca=cos(a.a),sa=sin(a.a);
    // Sphere contacts, including the leverage of each contact about the hips.
    // At a steep wall the high shelf cannot act as the bottom of the fall.
    let top=-Infinity;
    for(const [x,y,z,r] of hull){
      const by=cr*y-sr*z,bz=sr*y+cr*z;
      const bx=cp*x-sp*by,h=sp*x+cp*by;
      const wx=a.x+ca*bx-sa*bz,wz=a.z+sa*bx+ca*bz;
      const terrain=floor(wx,wz);
      if(terrain>level+2.35)continue;
      const yMin=terrain+r-h;
      top=max(top,yMin);
      if(f.height>yMin+.006)continue;
      const dp=bx,dr=-cp*bz;
      const speed=a.vy+dp*f.tip+dr*f.spin;
      if(speed>=0)continue;
      const impulse=-(f.hit<0?1.15:1.04)*speed/(1+dp*dp/3.5+dr*dr/1.26);
      a.vy+=impulse;
      f.tip=clamp(-3.9,3.9,f.tip+dp*impulse/3.5);
      f.spin=clamp(-4.2,4.2,f.spin+dr*impulse/1.26);
      if(f.hit<0){
        f.hit=0;f.impact=clamp(.24,1,-speed/13);
        event('land',f.impact);
        f.limbs[0].v+=3.8*f.hand*f.impact;
        f.limbs[1].v-=3.8*f.hand*f.impact;
        a.air=false;
        f.spin+=f.hand*(.63+.066*a.speed);
        f.drift+=.12*f.hand;
      }
    }
    f.height=max(top,f.height);
    if(f.hit>=0&&a.speed>.75)event('slide',min(1,a.speed/6));
    // Two underdamped flexion drives. Inertia loads the joints in the
    // air, then they yield on impact and settle while the body rolls.
    for(let i=0;i<2;++i){
      const leg=f.limbs[i],side=i?1:-1;
      const load=(.19*side+.09*f.tip+.074*f.spin)*cos(f.roll);
      leg.v+=dt*(44*(load-leg.q)-4.5*leg.v);
      leg.q=clamp(-.48,.48,leg.q+dt*leg.v);
    }
    f.getUp=ease(.77,1.74,f.hit);
    a.y=f.hit>=0?bottom:max(level,f.height-3.12);
    if(f.getUp===1){
      a.fall=null;a.air=false;a.y=bottom;a.speed=a.vx=a.vy=a.vz=a.omega=0;
    }
    return a;
  }
  return {loseSupport,tick};
}
