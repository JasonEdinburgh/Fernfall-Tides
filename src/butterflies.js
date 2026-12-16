import * as T from 'three';

// Each pair shares a hinge along its body. The two lobes have dark veins,
// a bright centre and a ring of ivory flecks along the outer scallops.
function wing(){
  const vertices=[],colors=[];
  const ink=new T.Color(0x102031), ivory=new T.Color(0xfffbdc), white=new T.Color(0xffffff);
  const rim=new T.Color(0x6ba6c1), line=new T.Color(0x35485d);
  function tri(a,b,c,A,B=A,C=A){
    for(const point of [a,b,c])vertices.push(point[0],point[1],0);
    for(const col of [A,B,C])colors.push(col.r,col.g,col.b);
  }
  function lobe(root,outline){
    const sub=(p,f)=>[root[0]+(p[0]-root[0])*f,root[1]+(p[1]-root[1])*f];
    for(let i=1;i<outline.length;i++){
      const a=outline[i-1],b=outline[i],u=sub(a,.72),v=sub(b,.72);
      const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      tri(root,u,sub(m,.80),line,rim,white);
      tri(root,sub(m,.80),v,line,white,rim);
      tri(u,a,m,ink);tri(u,m,sub(m,.80),ink);
      tri(v,sub(m,.80),m,ink);tri(v,m,b,ink);
      if(i>1 && i<outline.length-1){
        const [x,y]=sub(m,.885),r=i%2?.052:.034;
        tri([x-r,y],[x,y+r],[x+r,y],ivory);tri([x-r,y],[x,y-r],[x+r,y],ivory);
      }
    }
  }
  lobe([.01,-.11],[[0,-.38],[.22,-.69],[.41,-.64],[.55,-.77],[.57,-.56],[.76,-.42],[.79,-.23],[.69,.06],[0,.05]]);
  lobe([.01,0],[[0,.29],[.46,.72],[.87,.94],[1.08,.94],[1.05,.60],[.95,.36],[.81,.06],[.56,-.11],[0,-.17]]);
  tri([0,-.49],[.054,.22],[0,.38],ink);
  tri([0,.27],[.027,.25],[.16,.54],ink);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return g;
}

export function createButterflies(scene,terrain,hydro,mobile,seed){
  const flock=[];
  let state=seed^847592;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const colors=[0x57f9ff,0xffbb27,0x70cfff,0xff8a26,0x7affdd];
  function add(x,z,height,size){
    flock.push({x,z,height,size,phase:random()*6.28,speed:1+random()*.6,
      color:new T.Color(colors[flock.length%colors.length]),lift:0,base:null});
  }
  add(-1.5,39.7,1.52,.19);add(2,38.2,1.89,.16);add(-.74,37.4,1.26,.14);
  for(let n=0;n<9;n++)add((random()-.5)*17,32+random()*7,.78+random()*1.28,.10+random()*.08);
  // Follow the winding meadow clearing, leaving room along the centre to see.
  for(let n=0;n<(mobile?56:90);n++){
    const d=(n%14)*5-7+random()*3.5;
    const w=(random()>.5?1:-1)*(1.55+random()*5.5);
    add(-896+.629*d+.778*w,383-.778*d+.629*w,.65+random()*1.32,.12+random()*.105);
  }
  function batch(name,geometry,count,material){
    const m=new T.InstancedMesh(geometry,material,count);
    m.name=name;m.frustumCulled=false;m.count=0;scene.add(m);return m;
  }
  const wings=batch('Meadow butterflies',wing(),2*flock.length,
    new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  // Soft golden points, depth tested so grass and the animal can hide them.
  const lights=batch('Meadow fireflies',new T.PlaneGeometry(2,2),flock.length,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 offset;
      void main(){
        vec4 centre=modelViewMatrix*instanceMatrix[3];
        offset=position.xy;
        centre.xy+=offset*(7.*length(instanceMatrix[0].xyz));
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`
      varying vec2 offset;
      void main(){
        float r=dot(offset,offset);
        float intensity=exp(-92.*r)*1.8+.28*exp(-7.*r);
        gl_FragColor=vec4(vec3(1.,.74,.19)*intensity,1.);
        #include <colorspace_fragment>
      }`
  }));
  lights.renderOrder=5;
  const body=new T.Object3D();
  let previous=0;
  function update(time,camera,hero,wx,testing){
    const dt=Math.max(0,Math.min(time-previous,.10));
    previous=time;
    const eye=camera.position,p=hero??eye,day=wx.day,calm=1-.96*wx.rain;
    wings.count=lights.count=0;
    if(!testing&&!wx.underwater&&calm>.09)for(const f of flock){
      const d2=(f.x-eye.x)**2+(f.z-eye.z)**2;
      if(d2>48*48){f.lift=0;continue;}
      if(f.base===null)f.base=terrain.height(f.x,f.z);
      if(f.base<.5||Math.abs(eye.y-f.base)>35)continue;
      const t=time*f.speed,s=t+f.phase;
      const dx=f.x-p.x,dz=f.z-p.z,dist=Math.hypot(dx,dz);
      const scatter=Math.max(0,1-dist/(hero?8:3.6));
      f.lift+=(scatter-f.lift)*(1-Math.exp(-dt*(scatter>f.lift?7:1.55)));
      const x=f.x+.58*Math.sin(s)+dx*f.lift*.7;
      const z=f.z+.48*Math.cos(.83*s)+dz*f.lift*.7;
      const y=f.base+f.height+.22*Math.sin(2.5*s)+.08*Math.sin(6*s)+(hero?3.9:1.4)*f.lift;
      if(hydro.waterAt(x,y,z))continue;
      body.position.set(x,y,z);
      const scale=calm*Math.min(1,(48-Math.sqrt(d2))/9);
      if(day>.015){
        body.scale.setScalar(f.size*scale*day);
        const flap=.68+.62*Math.sin(22*t+f.phase);
        const yaw=.95*Math.cos(s)+.35*Math.sin(1.63*s);
        for(let side=0;side<2;side++){
          body.rotation.set(-.68+.21*Math.sin(s*3),yaw+(side?Math.PI-flap:flap),.27*Math.sin(s*2),'ZXY');
          body.updateMatrix();
          wings.setMatrixAt(wings.count,body.matrix);wings.setColorAt(wings.count++,f.color);
        }
      }
      if(day<.985){
        body.scale.setScalar(scale*(1-day)*(.032+.021*Math.sin(3*s)));
        body.updateMatrix();
        lights.setMatrixAt(lights.count++,body.matrix);
      }
    }
    for(const m of [wings,lights]){
      m.visible=!!m.count;
      if(m.visible){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    }
  }
  return {update,invalidate(){for(const f of flock)f.base=null;}};
}
