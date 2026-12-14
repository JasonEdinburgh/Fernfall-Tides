import * as T from 'three';
import {trail} from './markers.js';
import {soundEffects} from './sound.js';

const {PI,random,sin,cos,min,max,exp,hypot}=Math;
const tau=2*PI;
const power=f=>max(.1,min(1,f??1));
const tones={
  grass:[0xb2a568,0x95ab53,0x576a2e],
  sand:[0xefd39a,0xd4aa6d,0x9c6e43],
  rock:[0xc4b197,0x96826b,0x6a594b],
  water:[0xdafafa,0xb7f3f5,0x8ddedf]
};

// Face the camera and fade each puff to zero at its edge.
function cloudMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float density;
      varying vec3 tint;
      varying float mist;
      varying vec2 offset;
      void main(){
        vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy*length(instanceMatrix[0].xyz)*vec2(1.48,1.05);
        offset=position.xy;
        tint=instanceColor;
        mist=density;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float mist;
      varying vec2 offset;
      void main(){
        float fade=1.-smoothstep(.0,1.,dot(offset,offset));
        vec3 color=tint.b>tint.r?tint:mix(vec3(.91,.635,.32),tint,.42);
        gl_FragColor=vec4(color,mist*fade*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
export function effects(scene,world,audio){
  const {footstep,impact}=soundEffects(audio);
  const prints=trail(scene),pose=new T.Object3D();
  let slideTime=0,wakeTime=0;
  // Bounded pools batch each effect into a single draw call.
  function pool(name,capacity,shape,mat){
    const mesh=new T.InstancedMesh(shape,mat,capacity);
    mesh.setColorAt(0,new T.Color());
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.name=name;mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    const slots=Array.from({length:capacity},()=>({life:0,c:new T.Color()}));
    let cursor=0;
    function add(x,y,z,vx,vy,vz,r,life,tint,angle=tau*random()){
      const p=slots[cursor++%capacity];
      Object.assign(p,{x,y,z,vx,vy,vz,r,life,span:life,angle});
      p.c.setHex(tint).multiplyScalar(.82+.27*random());
    }
    return {mesh,slots,add};
  }
  const dust=pool('Dust',72,new T.PlaneGeometry(2,2),cloudMaterial());
  const alpha=new T.InstancedBufferAttribute(new Float32Array(dust.slots.length),1);
  alpha.setUsage(T.DynamicDrawUsage);
  dust.mesh.geometry.setAttribute('density',alpha);
  const chips=pool('Grit',96,new T.TetrahedronGeometry(1),new T.MeshLambertMaterial());
  // A pair of broken, expanding crests spreads out from the shoulders.
  // Draw only the upper face to keep foam out of underwater views.
  const wake=pool('Bow wave',48,new T.PlaneGeometry(2,2).rotateX(-PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float density;
      varying float strength;
      varying vec2 offset;
      void main(){
        strength=density;
        offset=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float strength;
      varying vec2 offset;
      void main(){
        float ripple=sin(offset.x*28.)*sin(offset.y*34.);
        float d=length(offset)+.033*ripple;
        float foam=(1.-smoothstep(.0,.21,abs(d-.74)))*(.74+.26*ripple);
        gl_FragColor=vec4(.74,.97,1.,strength*foam);
        #include <colorspace_fragment>
      }`
  }));
  const strength=new T.InstancedBufferAttribute(new Float32Array(wake.slots.length),1);
  strength.setUsage(T.DynamicDrawUsage);
  wake.mesh.geometry.setAttribute('density',strength);
  wake.mesh.renderOrder=3;
  const batches=[dust,chips,wake];

  function paddle(dt,a){
    wakeTime-=dt;
    if(wakeTime>0||a.waterY===null||a.air||a.dive>1||a.depth<1.6||a.speed<.18)return;
    wakeTime=.075;
    const c=cos(a.a),s=sin(a.a),speed=min(1,a.speed/4),k=(1-a.dive)*speed;
    for(const side of [-1,1]){
      const x=a.x+1.32*c-.68*s*side,z=a.z+1.32*s+.68*c*side;
      const dx=-s*side,dz=c*side;
      wake.add(x,a.waterY,z,dx*1.14,0,dz*1.14,.36+.67*k,1.42,0xffffff,a.a-.54*side);
      if(k>.3)chips.add(x,a.waterY+.025,z,dx*1.5,.7+1.3*k*random(),dz*1.5,.035,.28,tones.water[0]);
    }
  }

  function scatter(x,z,vx,vz,k,surface,slide=false,pace=0){
    const wet=surface==='water';
    const y=(wet?world.waterAt(x,z)?.level:null)??world.floorAt(x,z),pal=tones[surface]||tones.sand;
    if(wet)wake.add(x,y,z,0,0,0,.49+.62*k,1,0xffffff);
    const loose=pace*(surface==='sand'?1:surface==='grass'?.52:.18);
    const count=Math.ceil(k*(slide?3:surface==='rock'?4:7))+Math.round(3*loose);
    for(let i=0;i<count;i++){
      const a=tau*(i+random())/count,dx=cos(a),dz=sin(a);
      const r=.09+.22*random(),speed=(.63+random()*1.14)*k;
      const px=x+r*dx,pz=z+r*dz;
      const sx=speed*dx-.20*vx,sz=speed*dz-.20*vz;
      dust.add(px,y+.064,pz,sx,(.26+.47*random())*(1-.18*loose),sz,
        (.14+.19*random())*(.52+.63*k+.29*loose),.28+.47*random(),pal[0]);
      chips.add(px,y+.07,pz,1.41*sx,1.06+2.2*random()*k,1.41*sz,
        .017+.032*random(),.23+.46*random(),pal[1+Number(random()<.5)]);
    }
  }
  function step(e){
    const k=power(e.force),surface=e.surface??world.material(e.x,e.z);
    const pace=max(0,min(1,((e.speed??0)-2.5)/16.5));
    footstep(surface,k,pace,e.side);
    const p=e.contact||{x:e.x,y:world.floorAt(e.x,e.z),z:e.z,a:e.a||0};
    if(surface!=='water')prints.add({surface,contact:p});
    // At speed the toes throw a low fan of grit back along the track.
    const a=p.a??e.a??0,push=k*(1+4.8*pace);
    scatter(p.x+.21*cos(a),p.z+.21*sin(a),cos(a)*push,sin(a)*push,k,surface,false,pace);
  }
  function event({type,x,y,z,vx=0,vz=0,strength}){
    const k=power(strength);
    impact(type,k);
    if(type==='splash'){
      wake.add(x,y,z,0,0,0,2.4,1.6,0xffffff);
      for(let i=0;i<42;i++){
        const a=tau*i/42,u=cos(a),v=sin(a),speed=1.8+2.7*k*random();
        chips.add(x+.94*u,y+.1,z+.94*v,u*speed,2+5*k*random(),v*speed,
          .036+.049*random(),.52+.47*random(),tones.water[i%3]);
        dust.add(x+u,y+.1,z+v,u,1.8*k,v,.22+.29*random(),.34+.42*random(),tones.water[0]);
      }
    }
    if(type==='slide'){
      if(slideTime>0)return;
      slideTime=.065;
    }
    if(type==='land'||type==='slide'||type==='crash'){
      const side=type==='land';
      const len=hypot(vx,vz)||1;
      const dx=side ? .42*vz/len : 0,dz=side ? -.42*vx/len : 0;
      const surface=world.material(x,z);
      scatter(x+dx,z+dz,vx,vz,k,surface,type==='slide');
      if(side){
        scatter(x-dx,z-dz,vx,vz,k,surface);
        for(let i=0;i<30;i++){
          const a=i/30*tau,s=.9+random()*1.7;
          const cx=x+.83*cos(a),cz=z+.83*sin(a);
          dust.add(cx,world.floorAt(cx,cz)+.11,cos(a)*s,s*.47,sin(a)*s,
            .26+.32*random(),.55+.41*random(),tones[surface][0]);
        }
      }
    }
  }

  function update(dt,actor){
    paddle(dt,actor);
    prints.update(dt);slideTime-=dt;
    const drag=exp(-2.1*dt);
    for(const batch of batches){
      const {mesh,slots}=batch;
      let n=0;
      for(const p of slots){
        if(p.life<=0||(p.life-=dt)<=0)continue;
        const t=1-p.life/p.span;
        p.x+=dt*p.vx;p.y+=dt*p.vy;p.z+=dt*p.vz;
        if(batch===dust){
          const r=p.r*(.43+1.23*t),v=1-t;
          pose.rotation.set(0,p.angle,0);
          pose.scale.set(r,.78*r,r);
          alpha.setX(n,.35*v*v);
          p.vx*=drag;p.vz*=drag;
        }else if(batch===wake){
          const water=world.waterAt(p.x,p.z,p.y-.07);
          if(!water||Math.abs(water.level-p.y)>.45){p.life=0;continue}
          p.y=water.level+.024;
          const r=p.r*(.5+1.67*t);
          pose.rotation.set(0,-p.angle,0);
          pose.scale.set(r,1,(p.vx||p.vz) ? .46*r : r);
          strength.setX(n,.48*(1-t)**2);
        }else{
          p.vy-=11.4*dt;
          if(p.y<world.floorAt(p.x,p.z)){p.life=0;continue}
          const r=p.r*min(1,(1-t)*3);
          pose.rotation.set(t*9,p.angle+t*12,t*6);
          pose.scale.set(r,.78*r,1.33*r);
        }
        pose.position.set(p.x,p.y,p.z);pose.updateMatrix();
        mesh.setMatrixAt(n,pose.matrix);mesh.setColorAt(n,p.c);n++;
      }
      mesh.count=n;
      if(n){
        mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
        if(batch===dust)alpha.needsUpdate=true;
        if(batch===wake)strength.needsUpdate=true;
      }
    }
  }
  function clear(){
    slideTime=wakeTime=0;prints.clear();
    for(const batch of batches){
      batch.mesh.count=0;
      for(const p of batch.slots)p.life=0;
    }
  }
  return {step,event,update,clear};
}
