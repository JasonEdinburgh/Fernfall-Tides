import * as T from 'three';
import {cloudFragment,makeCloudNoise} from './weather-study/clouds.ts';
import {landWeather,landUniforms} from './canopy.js';

// The same sampled sky is used in the view and the water. Refreshing a
// hemisphere in the background keeps its cost independent of screen size.
const atmosphere=`
const float PI=3.14159265359;
uniform int uSteps;
`+landWeather+`
float valueNoise2(vec2 v){return cloudNoise(v);}
float hgPhase(float mu,float g){
  return (1.-g*g)/(4.*PI*pow(max(.002,1.+g*g-2.*g*mu),1.5));
}`;

function makeDeck(renderer,mobile,wx){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const target=new T.WebGLRenderTarget(1024,256,{depthBuffer:false});
  target.texture.wrapS=T.RepeatWrapping;
  const noise=new T.Data3DTexture(makeCloudNoise(64),64,64,64);
  noise.format=T.RGBAFormat;
  noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping;
  noise.minFilter=noise.magFilter=T.LinearFilter;noise.needsUpdate=true;
  const bytes=new Uint8Array(64*64);let seed=4358;
  for(let i=0;i<bytes.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;bytes[i]=seed>>>24;}
  const jitter=new T.DataTexture(bytes,64,64,T.RedFormat);
  jitter.wrapS=jitter.wrapT=T.RepeatWrapping;jitter.needsUpdate=true;
  const pos=new T.Vector3(),v=(value)=>({value});
  const u={...landUniforms(wx),uCloudNoise:v(noise),uNativeNoise:v(noise),uHasNativeNoise:v(false),
    uBlueNoise:v(jitter),uCamPos:v(pos),uSunDir:v(wx.sun),uMoonDir:v(wx.moon),uSunCol:v(wx.sunColor),
    uMoonCol:v(new T.Color(.36,.57,1)),uSkyCol:v(new T.Color(.45,.7,1)),uStormDarkness:v(0),
    uCloudBase:v(350),uCloudTop:v(1180),uCloudDensity:v(1),uCloudAnisotropy:v(.61),
    uCloudMultiScatter:v(1),uCloudPowderExp:v(1),uCloudWindShear:v(58),uWindDirXZ:v(wx.windDir),
    uStsWeightsLow:v(new T.Vector3(.5,.3,.2)),uStsWeightsHigh:v(new T.Vector3(.29,.45,.26)),
    uNoiseScale:v(new T.Vector3(1580,437,137)),uLightningPos:v(wx.bolt),uLightningFlash:v(0),
    uLightningCol:v(new T.Color(.71,.81,1)),uViewPass:v(false),uSteps:v(40),uCloudCoverage:v(.44),uWindOffset:v(wx.offset)};
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    glslVersion:T.GLSL3,uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:'out vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:cloudFragment(atmosphere).replace('#version 300 es','')
  }));
  quad.frustumCulled=false;scene.add(quad);
  let refresh=-1,hour=-1,rate=15;
  return {texture:target.texture,quality(q){
    const small=!q.effects;
    const w=small?mobile?448:640:mobile?704:q.horizon>=3650?1280:1024;
    target.setSize(w,w/4);
    u.uSteps.value=small?23:mobile?29:38;rate=small?9:16;refresh=-1;
  },update(p){
    if(wx.time<refresh&&Math.abs(hour-wx.hour)<.018&&pos.distanceToSquared(p)<36&&Math.abs(u.uLightningFlash.value-wx.flash)<.08)return;
    const prev=renderer.getRenderTarget(),shadow=renderer.shadowMap.needsUpdate;
    refresh=wx.time+1/rate;hour=wx.hour;pos.copy(p);
    u.uStormDarkness.value=.83*wx.cover;u.uCloudCoverage.value=wx.cloud;
    u.uCloudDensity.value=wx.density*1.63;u.uCloudAnisotropy.value=wx.phase*.82;
    u.uLightningFlash.value=wx.flash;
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(prev);
    renderer.shadowMap.needsUpdate=shadow;
  }};
}

const skyShader=`
varying vec3 dir;
uniform sampler2D clouds;
uniform bool showClouds;
uniform vec3 sun,moon,tint,haze;
uniform float day,warm,overcast;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
void main(){
  vec3 d=normalize(dir);
  float h=max(d.y,0.);
  float az=dot(d.xz,d.xz)>.00001?atan(d.x,-d.z):0.;
  float altitude=asin(clamp(h,0.,1.));
  vec2 uv=vec2(az/6.2831853+.5,altitude*.63661977);
  float viewSun=max(dot(sun,d),0.),viewMoon=max(dot(moon,d),0.);
  float sunUp=smoothstep(-.064,.022,sun.y);
  vec3 zenith=mix(vec3(.002,.005,.023),mix(vec3(.027,.194,.51),vec3(.039,.075,.22),warm),day);
  vec3 mid=mix(vec3(.006,.021,.063),mix(vec3(.135,.475,.91),vec3(.46,.22,.33),warm),day);
  vec3 color=mix(haze,mid,smoothstep(.0,.32,h));
  color=mix(color,zenith,smoothstep(.25,.96,h));
  color+=vec3(.92,.26,.085)*warm*exp(-abs(h-.079)*7.)*(.06+.9*pow(viewSun,3.));
  color+=tint*(.27*pow(viewSun,6.)+1.3*pow(viewSun,115.)+4.2*pow(viewSun,1100.)+11.*smoothstep(.99984,.99994,viewSun))*sunUp;
  vec2 st=uv*vec2(816.,204.);
  float keep=hash(floor(st)),r=length(fract(st)-.5);
  float stars=smoothstep(.959,1.,keep)*(1.-smoothstep(.015,.092+.11*keep,r))*smoothstep(.07,.55,h);
  color+=(1.-day)*(vec3(.58,.8,1.)*(stars+.11*pow(viewMoon,102.)+
              .8*pow(viewMoon,3000.)+2.1*smoothstep(.99965,.99974,viewMoon)));
  color=mix(color,haze,overcast*.64);
  if(showClouds){
    vec4 volume=texture2D(clouds,uv);
    color=mix(color,color*(1.-volume.a)+volume.rgb*volume.rgb/.32,smoothstep(.009,.10,h));
  }
  color=mix(haze,color,smoothstep(-.042,.035,d.y));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

export function daylight(scene,renderer,mobile,detail,wx){
  scene.fog=new T.FogExp2(0xa8ddea,2.15/detail.horizon);
  scene.background=scene.fog.color;
  const sun=new T.DirectionalLight(0xffedc5,3.9);
  sun.shadow.mapSize.setScalar(mobile?1024:3072);
  Object.assign(sun.shadow.camera,{left:-80,right:80,top:80,bottom:-80,near:1,far:540});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.068;sun.shadow.bias=-.0002;
  const ambient=new T.HemisphereLight(0xd3efff,0xb6a184,1.35);
  const fill=new T.DirectionalLight(0xcfe8ff,.51);
  scene.add(sun,sun.target,ambient,fill);
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const deck=makeDeck(renderer,mobile,wx);
  const u={clouds:{value:deck.texture},showClouds:{value:true},sun:{value:wx.sun},moon:{value:wx.moon},
    tint:{value:wx.sunColor},haze:{value:scene.fog.color},day:{value:1},warm:{value:0},overcast:{value:0}};
  const sky=new T.Mesh(new T.SphereGeometry(5100,44,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:u,
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:skyShader
  }));
  sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
  let frame=0,horizon=detail.horizon;
  const towards=new T.Vector3(),old=new T.Vector3(),temp=new T.Color();
  function setDetail(q){
    horizon=q.horizon;
    sun.castShadow=renderer.shadowMap.enabled=q.shadows;
    renderer.shadowMap.needsUpdate=q.shadows;
    u.showClouds.value=q.clouds;
    if(q.clouds)deck.quality(q);
  }
  setDetail(detail);
  return {sky,sun,setDetail,update(time,camera){
    const {day,warm,cover,flash}=wx, p=camera.position;
    u.day.value=day;u.warm.value=warm;u.overcast.value=cover;
    const glow=flash*Math.exp(-wx.bolt.distanceTo(p)/890);
    const haze=scene.fog.color.setRGB(.023,.046,.097).lerp(temp.setRGB(.51,.76,.875),day);
    haze.lerp(temp.setRGB(.98,.44,.225),warm*.82);
    haze.lerp(temp.setRGB(.045+.21*day,.067+.24*day,.103+.26*day),cover*.96);
    haze.add(temp.setRGB(.32,.43,.55).multiplyScalar(glow));
    scene.fog.density=2.15/horizon+.0024*wx.rain;
    sky.position.copy(p);
    if(u.showClouds.value)deck.update(p);
    const sunset=T.MathUtils.smoothstep(wx.sun.y,-.014,.1);
    ambient.color.setRGB(.22,.388,.79).lerp(temp.setRGB(.64,.841,1),day);
    ambient.color.lerp(temp.setRGB(.73,.65,.78),warm*.65);
    ambient.groundColor.setRGB(.125,.18,.3).lerp(temp.setRGB(.57,.434,.27),day);
    ambient.intensity=(.245+1.32*day)*(1.-.185*cover)+glow*2.15;
    fill.position.set(-wx.sun.x,.55,-wx.sun.z);
    fill.color.setRGB(.22,.44,.89).lerp(temp.setRGB(.54,.79,1),day);
    fill.intensity=.063+.36*day*(1.-cover*.74)+glow*.53;
    const target=sun.target.position;
    if(!frame||Math.hypot(target.x-p.x,target.z-p.z)>34){
      target.set(Math.round(p.x/20)*20,Math.max(8,Math.min(132,p.y-10)),Math.round((p.z-12)/20)*20);
      renderer.shadowMap.needsUpdate=true;
    }
    const solar=wx.sun.y>0;
    towards.copy(solar?wx.sun:wx.moon);
    towards.y=Math.max(.045,towards.y);towards.normalize();
    sun.color.setRGB(.3,.53,1.);if(solar)sun.color.copy(wx.sunColor);
    sun.intensity=(solar?(3.2+1.12*wx.sun.y)*sunset:.48*(1.-day))*(1.-.935*cover);
    sun.position.copy(target).addScaledVector(towards,264);
    if(frame++%(mobile?8:3)===0||old.distanceToSquared(towards)>.000006){
      renderer.shadowMap.needsUpdate=true;old.copy(towards);
    }
  }};
}
