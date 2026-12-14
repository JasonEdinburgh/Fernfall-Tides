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
        gl_FragColor=vec4(mix(vec3(.91,.635,.32),tint,.42),mist*fade*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
export function effects(scene,world,audio){
  const {footstep,impact}=soundEffects(audio);
  const prints=trail(scene),pose=new T.Object3D();
  let slideTime=0;
  // Bounded pools keep the number of particle draw calls at two, even
  // when landing, sliding and hitting an obstacle happen on the same frame.
  function pool(name,capacity,shape,mat){
    const mesh=new T.InstancedMesh(shape,mat,capacity);
    mesh.setColorAt(0,new T.Color());
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.name=name;mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    const slots=Array.from({length:capacity},()=>({life:0,c:new T.Color()}));
    let cursor=0;
    function add(x,y,z,vx,vy,vz,r,life,tint){
      const p=slots[cursor++%capacity];
      Object.assign(p,{x,y,z,vx,vy,vz,r,life,span:life,angle:tau*random()});
      p.c.setHex(tint).multiplyScalar(.82+.27*random());
    }
    return {mesh,slots,add};
  }
  const dust=pool('Dust',72,new T.PlaneGeometry(2,2),cloudMaterial());
  const alpha=new T.InstancedBufferAttribute(new Float32Array(dust.slots.length),1);
  alpha.setUsage(T.DynamicDrawUsage);
  dust.mesh.geometry.setAttribute('density',alpha);
  const chips=pool('Grit',96,new T.TetrahedronGeometry(1),new T.MeshLambertMaterial());
  const batches=[dust,chips];

  function scatter(x,z,vx,vz,k,surface,slide=false,pace=0){
    const y=world.floorAt(x,z),pal=tones[surface]||tones.sand;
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
  function event({type,x,z,vx=0,vz=0,strength}){
    const k=power(strength);
    impact(type,k);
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

  function update(dt){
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
      }
    }
  }
  function clear(){
    slideTime=0;prints.clear();
    for(const batch of batches){
      batch.mesh.count=0;
      for(const p of batch.slots)p.life=0;
    }
  }
  return {step,event,update,clear};
}
