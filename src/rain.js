import * as T from 'three';

// Draw a whole layer in one call. Positions hold a stable seed for each
// ribbon, uv describes a point along and across that ribbon.
function ribbons(count,seed){
  const pos=[],uv=[],index=[];
  for(let i=0;i<count;i++){
    const p=seed(i),k=i*4;
    for(let j=0;j<4;j++)pos.push(...p);
    uv.push(-1,0,1,0,1,1,-1,1);
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  return g;
}

function randomSequence(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

// Each curtain has its own footprint underneath the moving cloud. Soft
// edges overlap. A slant lets wind carry the rain down from upwind.
const curtainVertex=`
  uniform vec4 storm;
  uniform vec2 wind;
  uniform float seconds;
  varying vec2 coord;
  varying float opacity,phase;
  void main(){
    vec2 foot=storm.xy+position.xz*storm.z;
    vec2 toEye=cameraPosition.xz-foot;
    vec2 side=vec2(-toEye.y,toEye.x)/max(.001,length(toEye));
    float width=storm.z*(.077+.105*position.y);
    phase=position.y*53.;
    vec2 drift=-wind*uv.y*5.2+side*(4.*sin(phase+uv.y*3.+seconds*.25));
    vec2 p=foot+drift+side*uv.x*width;
    vec3 world=vec3(p.x,uv.y*421.-7.,p.y);
    float amount=1.-smoothstep(.35,1.,length(position.xz));
    float rain=smoothstep(.16,.88,storm.w*amount);
    opacity=rain*smoothstep(18.,125.,length(toEye));
    opacity*=1.-smoothstep(2200.,4200.,length(toEye));
    coord=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;
const curtainFragment=`
  uniform float daylight,seconds,flash,strength;
  varying vec2 coord;
  varying float opacity,phase;
  void main(){
    float x=coord.x,y=coord.y;
    float t=y+seconds*.045;
    float band=x+.04*sin(t*5.+phase);
    float fibres=.73+.15*sin(band*9.+phase)+.08*sin(band*21.+t*9.)+.04*sin(band*50.+phase);
    float edge=max(0.,1.-x*x);
    float alpha=opacity*strength*edge*edge*fibres;
    alpha*=smoothstep(.015,.13,y)*(1.-smoothstep(.76,1.,y))*(.54+.46*y);
    vec3 col=mix(vec3(.026,.046,.086),vec3(.195,.288,.384),daylight);
    col+=vec3(.31,.38,.55)*flash;
    gl_FragColor=vec4(col,alpha);
    #include <colorspace_fragment>
  }`;

// Wrap a lattice around the player in world coordinates. Fall and lateral
// displacement are integrated separately so a gust never teleports a drop.
const dropVertex=`
  uniform vec3 eye,travel;
  uniform vec2 wind;
  uniform float rain;
  varying vec2 coord;
  varying float opacity;
  void main(){
    vec3 delta=(fract(position+(travel-eye)/32.)-.5)*32.;
    float d=length(delta);
    float seed=fract(position.x*39.+position.y*23.);
    vec3 velocity=vec3(wind.x*.46,-19.-5.*seed,wind.y*.46);
    vec3 world=eye+delta+velocity*(uv.y-.5)*(.012+.013*seed);
    vec4 p=viewMatrix*vec4(world,1.);
    vec3 slope=mat3(viewMatrix)*velocity;
    vec2 dir=slope.xy*p.z-p.xy*slope.z;
    p.xy+=vec2(-dir.y,dir.x)/max(.001,length(dir))*uv.x*(.004+d*.0014);
    coord=uv;
    opacity=smoothstep(.85,2.4,d)*(1.-smoothstep(8.,16.,d));
    opacity*=smoothstep(seed,seed+.16,rain*1.16)*smoothstep(0.,.3,world.y);
    gl_Position=projectionMatrix*p;
  }`;
const dropFragment=`
  uniform float daylight,flash;
  varying vec2 coord;
  varying float opacity;
  void main(){
    float line=(1.-abs(coord.x))*(1.-abs(coord.y*2.-1.));
    vec3 col=mix(vec3(.22,.31,.48),vec3(.68,.81,.94),daylight)+vec3(flash*.5);
    gl_FragColor=vec4(col,.55*opacity*line);
    #include <colorspace_fragment>
  }`;

// Midpoint displacement gives each bolt a new path while keeping both
// endpoints fixed, even if the camera turns during a second flash.
function lightningShape(strike,impact,wind){
  const random=randomSequence(strike*2783+735);
  const a=[],b=[],uv=[],weight=[],index=[];
  const top=impact.clone().add(new T.Vector3((random()-.5)*100-4*wind.x,0,(random()-.5)*100-4*wind.y));
  top.y=Math.max(397,impact.y+65);
  function fork(from,to,depth,width){
    if(depth){
      const m=from.clone().lerp(to,.5);
      const jitter=from.distanceTo(to)*.24;
      m.x+=(random()-.5)*jitter;m.z+=(random()-.5)*jitter;
      m.y+=(random()-.5)*jitter*.35;
      fork(from,m,depth-1,width);
      if(width===1&&depth>=3&&depth<=5&&random()<.58){
        const tip=m.clone();
        tip.x+=(random()-.5)*154;tip.z+=(random()-.5)*154;
        tip.y=Math.max(impact.y+1,m.y-22-random()*65);
        fork(m,tip,4,.28+random()*.29);
      }
      fork(m,to,depth-1,width);
      return;
    }
    const k=weight.length;
    for(let i=0;i<4;i++){a.push(from.x,from.y,from.z);b.push(to.x,to.y,to.z);weight.push(width);}
    uv.push(-1,0,1,0,1,1,-1,1);index.push(k,k+1,k+2,k,k+2,k+3);
  }
  fork(top,impact,7,1);
  const g=new T.BufferGeometry();
  for(const [name,arr,size] of [['position',a,3],['endPoint',b,3],['uv',uv,2],['weight',weight,1]])
    g.setAttribute(name,new T.Float32BufferAttribute(arr,size));
  g.setIndex(index);
  return g;
}

const lightningVertex=`
  attribute vec3 endPoint;
  attribute float weight;
  varying float level,side;
  void main(){
    vec3 start=(viewMatrix*vec4(position,1.)).xyz;
    vec3 end=(viewMatrix*vec4(endPoint,1.)).xyz;
    vec3 p=mix(start,end,uv.y);
    vec2 line=start.xy*end.z-end.xy*start.z;
    vec2 normal=vec2(-line.y,line.x)/max(.001,length(line));
    p.xy+=normal*uv.x*(.65+.011*abs(p.z))*weight;
    gl_Position=projectionMatrix*vec4(p,1.);
    level=weight*(1.-smoothstep(2200.,4000.,length(p)));
    level*=1.-smoothstep(324.,395.,mix(position.y,endPoint.y,uv.y));
    side=uv.x;
  }`;
const lightningFragment=`
  uniform float flash;
  varying float level,side;
  void main(){
    float r=abs(side);
    vec3 light=vec3(.5,.71,1.)*.45*exp(-r*4.)+vec3(1.)*(1.-smoothstep(.012,.19,r));
    gl_FragColor=vec4(light,flash*level);
    #include <colorspace_fragment>
  }`;

export function createRain(scene,terrain,mobile){
  const count=mobile?62:106,random=randomSequence(5927);
  const shared={
    storm:{value:new T.Vector4()},seconds:{value:0},daylight:{value:1},flash:{value:0},
    eye:{value:new T.Vector3()},travel:{value:new T.Vector3()},wind:{value:new T.Vector2()},
    rain:{value:0},strength:{value:13/count}
  };
  function layer(name,g,vertexShader,fragmentShader,order){
    const mat=new T.ShaderMaterial({uniforms:shared,vertexShader,fragmentShader,
      transparent:true,depthWrite:false,side:T.DoubleSide});
    mat.forceSinglePass=true;
    const m=new T.Mesh(g,mat);
    m.name=name;m.renderOrder=order;m.frustumCulled=false;m.visible=false;scene.add(m);
    return m;
  }
  const sheets=ribbons(count,i=>{
    const a=2.399963*i,r=.88*Math.sqrt((i+.5)/count);
    return [Math.sin(a)*r,random(),Math.cos(a)*r];
  });
  const curtain=layer('Rain over the valley',sheets,curtainVertex,curtainFragment,5);
  const drops=layer('Local rain',ribbons(mobile?900:2600,()=>[random(),random(),random()]),dropVertex,dropFragment,7);
  const bolt=layer('Lightning',new T.BufferGeometry(),lightningVertex,lightningFragment,6);
  bolt.material.blending=T.AdditiveBlending;
  let strike=null,previous;
  return (wx,camera)=>{
    const dt=Math.min(.1,Math.max(0,wx.time-(previous??wx.time)));previous=wx.time;
    const pos=camera.position;
    shared.eye.value.copy(pos);
    shared.storm.value.copy(wx.storm);
    shared.daylight.value=wx.day;shared.seconds.value=wx.time;shared.flash.value=wx.flash;
    const wind=shared.wind.value.copy(wx.windDir).multiplyScalar(wx.wind);
    const travel=shared.travel.value;
    travel.set((travel.x+wind.x*.46*dt)%32,(travel.y-21*dt)%32,(travel.z+wind.y*.46*dt)%32);
    const inside=wx.rain>.001&&terrain.height(pos.x,pos.z)>pos.y;
    shared.rain.value=inside||wx.underwater?0:wx.rain;
    curtain.visible=wx.storm.w>.16&&Math.hypot(pos.x-wx.storm.x,pos.z-wx.storm.y)<wx.storm.z+4200;
    drops.visible=shared.rain.value>.001;
    bolt.visible=wx.flash>.005;
    if(bolt.visible&&strike!==wx.strike){
      strike=wx.strike;bolt.geometry.dispose();
      bolt.geometry=lightningShape(strike,wx.bolt,wind);
    }
  };
}
