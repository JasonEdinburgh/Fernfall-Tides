import * as T from 'three';

const {sin,cos,min,max,random,exp,PI}=Math;
const leaves=[0x55bc65,0xa6da43,0xe0e85a,0x6ab63b,0x30974f,0xffc64a];
const chips=[0xc17b3d,0xf5bf75,0x874820,0xdf9b4a];
const impacts={
  bush:   {leaf:19,wood:0, dust:3,radius:.43,push:2.3},
  trunk:  {leaf:13,wood:17,dust:5,radius:.43,push:2.3},
  landing:{leaf:28,wood:6, dust:8,radius:1.12,push:.4},
  grass:  {leaf:4, wood:0, dust:0,radius:.36,push:-1.9},
  herd:   {leaf:0, wood:0, dust:2,radius:.11,push:-1.35}
};

// A bent midrib and two differently lit halves read even as the leaf spins edge-on.
function leafShape(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-.52, -.29,.08,-.13, -.2,.12,.19, .05,.04,.57,
    .22,.09,.13, .26,.05,-.2, 0,-.075,0
  ],3));
  g.setAttribute('color',new T.Float32BufferAttribute([
    .7,.6,.35, .63,.77,.5, .76,.9,.72, 1.4,1.35,1.2,
    1.1,1.1,1, 1,.94,.87, 1.28,1.11,.88
  ],3));
  g.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6]);
  return g;
}

function dustMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float density;
      varying vec2 offset;
      varying vec4 tint;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*length(instanceMatrix[0].xyz)*vec2(1.34,.83);
        offset=position.xy;
        tint=vec4(instanceColor,density*smoothstep(1.,3.,-center.z));
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec2 offset;
      varying vec4 tint;
      void main(){
        float fade=1.-smoothstep(.0,1.,dot(offset,offset));
        gl_FragColor=vec4(tint.rgb,tint.a*fade*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

export function createCrashFX(scene,terrain,hydro,mobile){
  const stats={bursts:0,fragments:0,dust:0};
  const pose=new T.Object3D(),tint=new T.Color(),plantTint=new T.Color();
  // Recycle oldest particles first. Each geometry costs at most one draw call.
  function pool(name,count,geometry,material){
    const mesh=new T.InstancedMesh(geometry,material,count);
    mesh.name=name;mesh.visible=false;mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,tint);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    const slots=Array.from({length:count},()=>({life:0,color:new T.Color()}));
    let cursor=0;
    return {mesh,slots,next:()=>slots[cursor++%count]};
  }
  const leaf=pool('Torn leaves',mobile?76:168,leafShape(),
    new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  const wood=pool('Wood splinters',mobile?30:64,new T.TetrahedronGeometry(.55),new T.MeshLambertMaterial());
  const dust=pool('Footfall dust',mobile?40:88,new T.PlaneGeometry(2,2),dustMaterial());
  const alpha=new T.InstancedBufferAttribute(new Float32Array(dust.slots.length),1).setUsage(T.DynamicDrawUsage);
  dust.mesh.geometry.setAttribute('density',alpha);
  const pools=[leaf,wood,dust];

  function submerged(x,y,z){
    const water=hydro?.waterAt(x,y,z);
    return water && (water===true||water.level>y);
  }

  function burst({kind,x,y,z,dx=0,dz=0,size=1,color}){
    const impact=impacts[kind];
    if(!impact||submerged(x,y+.06,z))return;
    stats.bursts++;
    const grass=kind==='grass',herd=kind==='herd',trunk=kind==='trunk';
    const scale=max(.55,min(1.6,size)),force=Math.sqrt(scale);
    if(color!=null)plantTint.set(color);
    for(const pool of pools){
      const puff=pool===dust,woody=pool===wood;
      let count=puff?impact.dust:woody?impact.wood:impact.leaf;
      if(mobile&&count>2)count=Math.ceil(.66*count);
      const spread=puff ? .4 : grass?1.1:2.4;
      const length=puff ? (herd ? .46 : .81) : woody ? .37 : grass ? .22 : .34;
      const life=puff ? (herd ? .58 : .93) : grass?1.02:woody?1.4:2.14;
      for(let i=0;i<count;i++){
        const p=pool.next(),angle=2*PI*(i+random())/count;
        const u=cos(angle),v=sin(angle),r=impact.radius*random()*scale;
        const outward=spread*(.55+random())*force;
        const push=impact.push*(.5+random())*force;
        p.x=x+u*r;p.z=z+v*r;
        p.y=y+(puff ? .11 : grass ? .19 : trunk ? .74+random()*1.14 : .26+random()*.72)*scale;
        p.vx=u*outward+dx*push;p.vz=v*outward+dz*push;
        p.vy=(puff ? .52+random()*.42 : grass?1.6+random()*1.7:2.4+random()*4)*force;
        p.angle=angle;p.spin=(random()<.5?-1:1)*(6+random()*8);
        p.size=length*(.63+random()*.87)*scale;
        p.width=woody ? .27 : grass ? .45 : 1;
        p.life=p.span=life*(.82+.34*random());
        p.floor=y;p.rest=false;p.travel=1;
        const palette=woody?chips:leaves;
        p.color.setHex(puff?0xe9c792:palette[Math.floor(random()*palette.length)]);
        if(!woody&&!puff&&color!=null&&i%3===0)p.color.lerp(plantTint,.68);
      }
    }
  }

  function update(dt,camera,wx={}){
    const wind=(wx.wind??0)*.09,windX=(wx.windDir?.x??0)*wind,windZ=(wx.windDir?.y??0)*wind;
    const light=.085+.96*(wx.day??1)*(1-.38*(wx.cover??0))+.5*(wx.flash??0);
    const dry=max(0,1-.93*(wx.rain??0));
    for(const pool of pools){
      const puff=pool===dust,woody=pool===wood,mesh=pool.mesh;
      const drag=exp(-dt*(puff?2.45:woody ? .7 : 1.75));
      let n=0;
      for(const p of pool.slots){
        if(p.life<=0||(p.life-=dt)<=0)continue;
        const age=p.span-p.life;
        if(!p.rest){
          p.vx=p.vx*drag+(woody?0:windX*(1-drag));
          p.vz=p.vz*drag+(woody?0:windZ*(1-drag));
          if(!puff)p.vy=max(woody?-15:-2.95,p.vy-dt*(woody?15:10.3));
          const sway=pool===leaf?sin(age*9+p.angle)*.66:0;
          const vx=p.vx+sway,vz=p.vz-sway;
          p.x+=vx*dt;p.z+=vz*dt;p.y+=p.vy*dt;
          // Sample the edited surface as fragments move, including below overhangs.
          p.travel+=dt*(Math.abs(vx)+Math.abs(vz)+Math.abs(p.vy));
          if(p.travel>.34||p.y<=p.floor+.04){
            p.travel=0;
            p.floor=terrain.ground?terrain.ground(p.x,p.z,p.y+.26):terrain.height(p.x,p.z);
            if(p.floor>p.y+.24||submerged(p.x,p.y,p.z)){p.life=0;continue;}
          }
          if(p.y<=p.floor+.035){
            if(puff){p.life=0;continue;}
            p.y=p.floor+.035;p.rest=true;p.life=min(.47,p.life);
          }
        }
        if(wx.underwater)continue;
        pose.position.set(p.x,p.y,p.z);
        if(camera&&pose.position.distanceToSquared(camera.position)<1.25)continue;
        if(puff){
          const t=age/p.span;
          alpha.setX(n,.48*dry*(1-t)*(1-t));
          pose.scale.setScalar(p.size*(.38+1.55*t));
          pose.rotation.set(0,0,0);
        }else{
          const r=p.size*min(1,p.life/.34);
          pose.scale.set(r*p.width,woody?r*.22:r,r);
          const roll=p.rest?0:age*p.spin;
          pose.rotation.set(roll,p.angle+.47*roll,.72*sin(roll),'YXZ');
        }
        pose.updateMatrix();
        mesh.setMatrixAt(n,pose.matrix);
        mesh.setColorAt(n++,tint.copy(p.color).multiplyScalar(woody?1:light));
      }
      mesh.visible=n>0;mesh.count=n;
      if(n){
        mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
        if(puff)alpha.needsUpdate=true;
      }
    }
    stats.fragments=leaf.mesh.count+wood.mesh.count;stats.dust=dust.mesh.count;
  }

  function clear(){
    for(const pool of pools){
      pool.mesh.visible=false;pool.mesh.count=0;
      for(const p of pool.slots)p.life=0;
    }
    stats.fragments=stats.dust=stats.bursts=0;
  }
  return {burst,update,clear,stats};
}
