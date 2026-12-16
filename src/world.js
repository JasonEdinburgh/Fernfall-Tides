import * as T from 'three';
import {createFlowMesh} from './flow-mesh.js';
import {landUniforms,landWeather} from './canopy.js';

const noise=`
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;


function waterUniforms(scene,wx){
  return {
    ...landUniforms(wx),
    rain:{get value(){return wx?.rain??0;}},
    fogTint:{get value(){return scene.fog.color;}},
    fogThickness:{get value(){return scene.fog.density;}}
  };
}
const waterLight=`
  ${landWeather}
  uniform vec3 wxSun,wxLight,fogTint;
  uniform float wxWarm,wxFlash,fogThickness;
  vec3 illumination(vec2 p,float storm){
    // The same moving cloud shadows pass over a beach and its shallows.
    vec3 noon=mix(vec3(1.),wxLight,.25+.43*wxWarm)*(1.-.37*wxWarm);
    vec3 sky=mix(vec3(.026,.054,.105),noon,wxDay);
    sky*=1.-wxCover*vec3(.59,.54,.48);
    return sky*landLight(p,storm)+wxFlash*vec3(.57,.74,1.);
  }
  vec3 throughAir(vec3 color,float d){
    float f=fogThickness*d;
    return mix(fogTint,color,exp(-f*f));
  }`;

// Reflect only geometry above sea level. The mirror camera's near plane is
// the ocean itself, so underwater parts of the island don't block the view.
export function ocean(scene,terrain,renderer,mobile,detail,wx,hydro){
  // A toroidal bathymetry cache. Only entering strips and actual edits
  // are sampled; world coordinates stay fixed as the player travels.
  const res=mobile?144:224, stride=1, data=new Uint8Array(res*res);
  const floorTex=new T.DataTexture(data,res,res,T.RedFormat);
  floorTex.minFilter=floorTex.magFilter=T.LinearFilter;
  floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;
  let left=Infinity,top=Infinity;
  function region(x0,z0,x1,z1){
    const c={};
    for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
      const x=(i+.5)*stride,z=(j+.5)*stride;
      const y=terrain.hasEdits(x,z)?terrain.ground(x,z,1):terrain.sample(x,z,c).h;
      const index=((j%res+res)%res)*res+((i%res+res)%res);
      data[index]=T.MathUtils.clamp(Math.round((y+9)*25),0,255);
    }
    floorTex.needsUpdate=true;
  }
  function refresh(x,z,radius){
    const r=radius+3;
    region(Math.max(left,Math.floor(x-r)),Math.max(top,Math.floor(z-r)),Math.min(left+res,Math.ceil(x+r)),Math.min(top+res,Math.ceil(z+r)));
  }
  function scroll(x,z){
    const i=Math.round(x/stride)-res/2,j=Math.round(z/stride)-res/2;
    if(i===left&&j===top)return;
    if(Math.abs(i-left)>=res||Math.abs(j-top)>=res)region(i,j,i+res,j+res);
    else{
      if(i!==left)region(i>left?left+res:i,j,i>left?i+res:left,j+res);
      if(j!==top)region(i,j>top?top+res:j,i+res,j>top?j+res:top);
    }
    left=i;top=j;
  }
  const mirror=new T.PerspectiveCamera(), rt=new T.WebGLRenderTarget(640,384);
  const matrix=new T.Matrix4(), eye=new T.Vector3(), ahead=new T.Vector3();
  const u={...waterUniforms(scene,wx),horizon:{value:detail.horizon},waveTime:{value:0},depthMap:{value:floorTex},reflection:{value:rt.texture},refMatrix:{value:matrix},reflecting:{value:false}};
  // Give the opaque bank priority when its depth ties with water. Use a
  // constant depth-buffer offset only. A slope bias would open a gap at
  // grazing angles, and moving the vertices would change the waterline.
  const waterDepth={depthWrite:false,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:2};
  const mesh=new T.Mesh(new T.PlaneGeometry(8500,8500).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:u,transparent:true,...waterDepth,
    vertexShader:`varying vec3 wp;
      #ifdef FLOW_PATCH
      attribute vec3 flux;
      varying vec4 vFlow;
      #endif
      void main(){
      #ifdef FLOW_PATCH
      vFlow=vec4(flux.xy,length(flux.xy),flux.z);
      #endif
      wp=position+modelMatrix[3].xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      #ifdef FLOW_PATCH
        varying vec4 vFlow;
      #endif
      uniform float horizon,waveTime,rain;uniform sampler2D depthMap,reflection;
      uniform mat4 refMatrix;uniform bool reflecting;varying vec3 wp;
      ${noise}
      ${waterLight}
      // Keep each drop inside its own cell. A new centre is chosen only
      // after the previous ring has faded, so no search of neighbours is needed.
      vec3 rainRings(vec2 p,float t,float pixel){
        if(rain<.001 || pixel>.062)return vec3(0.);
        vec2 cell=floor(p*1.6);
        float life=t*1.56+hash(cell);
        vec2 seed=cell+floor(life)*vec2(3.43,5.19);
        vec2 centre=.28+.44*vec2(hash(seed+.83),hash(seed+2.6));
        vec2 d=fract(p*1.6)-centre;
        float age=fract(life),r=length(d),a=r-.235*age;
        float width=.012+.63*pixel;
        float strength=rain*(1.-smoothstep(.013,.062,pixel))*
                       smoothstep(0.,.09,age)*(1.-smoothstep(.46,1.,age));
        float ridge=1.-smoothstep(0.,width,abs(a));
        float trough=1.-smoothstep(0.,width,abs(a+.034));
        return vec3(d/max(r,.001)*(ridge-.6*trough),ridge)*strength;
      }
      // As a ripple falls below a pixel, ease that band towards its mean.
      // Keep the larger swells so the sea still has shape from above.
      float ripples(vec2 p,float t,vec3 bands){
        vec3 wave=vec3(n(p*vec2(.85,2.4)+vec2(.3*t,.72*t)),
                       n(p*vec2(3.1,5.2)-vec2(.41*t,.84*t)),
                       n(p*vec2(7.7,12.2)+t));
        return .5+dot(wave-.5,bands);
      }
      void main(){
        vec2 p=wp.xz; float t=waveTime;
        vec2 drift=vec2(0.);
        float speed=0.;
        float coverage=1.;
        #ifdef FLOW_PATCH
          speed=min(3.,vFlow.z);
          drift=vFlow.xy/max(1.,speed);
          // A draining film fades into the bank instead of leaving a
          // solid reflection over nearly dry, coplanar ground.
          coverage=smoothstep(.003,.03,vFlow.w);
        #endif
        vec3 eye=cameraPosition-wp;
        float dist=length(eye); eye/=dist;
        float depth=9.+wp.y-texture2D(depthMap,p/${res}.).r*10.2;
        float range=length(p-cameraPosition.xz);
        float offshore=smoothstep(${res*.33},${res*.48},range);
        #ifndef FLOW_PATCH
          // Foam and reflections used to stay opaque right down to zero
          // water depth. Fade their combined opacity over the last few cm,
          // widening the transition by up to one pixel on receding banks.
          // Blend out before the wrapped bottom texture runs out of range.
          float edge=.08+min(.14,fwidth(depth));
          if(eye.y>=0.)coverage=mix(smoothstep(.0,edge,depth),1.,offshore);
        #endif
        depth=mix(depth,5.7,offshore);
        #ifdef FLOW_PATCH
          // Outside sea level the coastal depth texture saturates. Use
          // the actual depth to keep shallow mountain pools translucent.
          depth=mix(depth,vFlow.w,smoothstep(.04,.5,abs(wp.y)));
        #endif
        float pixel=max(length(dFdx(p)),length(dFdy(p)));
        vec3 bands=vec3(.67,.24,.09)*(1.-smoothstep(vec3(.23),vec3(1.7),pixel*vec3(2.4,5.2,12.2)));
        float fine=1.-smoothstep(.06,.48,pixel);
        // Two alternating phases keep the advected ripples continuous.
        float phase=fract(t*.58), phase2=fract(t*.58+.5);
        float blend=abs(phase*2.-1.);
        vec2 pa=p-drift*(phase-.5)*1.6,pb=p-drift*(phase2-.5)*1.6;
        float wave=ripples(p,t,bands);
        #ifdef FLOW_PATCH
          wave=mix(ripples(pa,t,bands),ripples(pb,t,bands),blend);
        #endif
        float storm=stormAt(p);
        vec3 light=illumination(p,storm);
        vec3 drops=rainRings(p,t,pixel);
        vec2 slope=vec2(ripples(pa+vec2(.06,0),t,bands)-wave,ripples(pa+vec2(0,.06),t,bands)-wave);
        #ifdef FLOW_PATCH
          slope=mix(slope,vec2(ripples(pb+vec2(.06,0),t,bands)-wave,ripples(pb+vec2(0,.06),t,bands)-wave),blend);
          slope*=1.+speed*.6;
        #endif
        slope=slope*(1.+.62*storm)+drops.xy*.092;
        vec3 normal=normalize(vec3(slope.x*1.45,1.,slope.y*1.15));
        // Looking up, the world is visible through a rippled window.
        // At grazing angles the underside reflects the colour of the lagoon.
        if(eye.y<0.){
          float incidence=clamp(dot(-eye,normal),0.,1.);
          float windowLight=smoothstep(.57,.74,incidence);
          float flicker=smoothstep(.68,.95,wave+.1*length(slope));
          vec3 ceiling=mix(vec3(.016,.16,.22),vec3(.11,.61,.66),wave)*light;
          ceiling+=vec3(.32,.54,.56)*flicker*wxDay;
          gl_FragColor=vec4(ceiling,coverage*mix(1.,.24,windowLight));
          #include <colorspace_fragment>
          return;
        }
        float breakup=n(p*.29+wave*.4)*.64+.36*n(p*.11);
        breakup=mix(.63*n(p*.052+vec2(.032*t,.01*t))+.37*n(p*.017),breakup,.3+.7*fine);
        vec3 deep=mix(vec3(.003,.155,.31),vec3(.003,.45,.48),breakup);
        vec3 sea=mix(vec3(.035,.77,.625),deep,smoothstep(0.,6.,depth+breakup*2.-.54));
        sea*=.78+.4*wave+.19*breakup;
        sea=mix(sea,vec3(.075,.2,.26),.65*storm)*light;
        vec3 refl=mix(vec3(.35,.68,.82)*light,fogTint,.42);
        if(reflecting){
          vec4 q=refMatrix*vec4(wp,1.);
          vec2 uv=q.xy/q.w*.5+.5+slope*(.13+.2*eye.y);
          float fade=smoothstep(.0,.08,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
          if(q.w>.0)refl=mix(refl,texture2D(reflection,clamp(uv,.001,.999)).rgb,fade);
        }
        float fres=.105+.44*pow(1.-clamp(dot(eye,normal),0.,1.),3.);
        vec3 result=mix(sea,refl,fres);
        vec3 sun=wxSun;
        float sunDot=clamp(dot(reflect(-eye,normal),sun),0.,1.);
        vec3 halfway=eye+sun;
        float glints=smoothstep(.78,.92,wave+.08*breakup)*smoothstep(.32,.91,dot(normal,halfway)/max(.001,length(halfway)));
        // Broaden the reflection as the wind roughens the surface. Keep
        // a soft, moving band of light when individual ripples fall below a pixel.
        float sparkle=pow(sunDot,mix(270.,98.,storm))*3.*fine+glints*.75*fine;
        float streak=pow(sunDot,42.)*(.14+.38*wxWarm)*(.46+breakup);
        vec3 beam=wxLight*wxDay*(1.-.95*storm)*(1.-.38*wxCloud);
        result+=beam*(sparkle+streak)+light*drops.z*.22;
        float ring=depth+.14*sin(t*1.7+breakup*8.)+.22*(wave-.5);
        float foam=(1.-smoothstep(.04,.27,abs(ring-.12))) * smoothstep(.33,.64,wave+breakup*.19);
        foam+=.38*(1.-smoothstep(.0,.09,abs(ring-.62)))*smoothstep(.32,.68,wave);
        #ifdef FLOW_PATCH
          float streaks=mix(n(pa*3.2+wave*.52),n(pb*3.2+wave*.52),blend);
          foam=max(foam,smoothstep(.45,2.7,speed)*smoothstep(.55,.88,streaks+wave*.17)*.72);
        #endif
        float caustic=pow(1.-abs(n(p*1.8+wave*.65+t*.14)*2.-1.),16.);
        result+=beam*caustic*fine*vec3(.24,.32,.28)*(1.-smoothstep(.25,2.7,depth));
        result=mix(result,vec3(.88,1.,.95)*light,foam);
        result=mix(throughAir(result,dist),fogTint,smoothstep(.61*horizon,.94*horizon,dist));
        gl_FragColor=vec4(result,coverage*clamp(.24+.68*smoothstep(-.2,2.8,depth)+foam+fres,.25,1.));
        #include <colorspace_fragment>
      }`
  }));
  mesh.name='Tide'; mesh.renderOrder=2; scene.add(mesh);
  mesh.material.side=T.DoubleSide;mesh.material.forceSinglePass=true;
  const localMaterial=new T.ShaderMaterial({
    vertexShader:mesh.material.vertexShader,fragmentShader:mesh.material.fragmentShader,
    transparent:true,...waterDepth,side:T.DoubleSide,defines:{FLOW_PATCH:1},uniforms:u
  });
  localMaterial.forceSinglePass=true;
  const flowing=new T.Group();scene.add(flowing);
  const patches=new Map();
  let oceanX=Infinity,oceanZ=Infinity;
  // Cut holes in the static sea where local water takes over. Split it
  // into horizontal strips only when the simulation bounds change or the
  // player moves far enough to need a fresh horizon. No per-pixel search.
  function coastline(cx,cz){
    oceanX=Math.round(cx);oceanZ=Math.round(cz);
    const x0=oceanX-4600,x1=oceanX+4600,z0=oceanZ-4600,z1=oceanZ+4600;
    const boxes=[],cuts=new Set([z0,z1]);
    // A single 9.2 km quad spans both sides of the eye. Clipping it shifts
    // interpolated depth enough to swap the winner on shallow, distant
    // banks. Keep smaller triangles on a stationary grid in one draw.
    const next=x=>(Math.floor(x/128)+1)*128;
    for(let z=next(z0);z<z1;z=next(z))cuts.add(z);
    for(const f of patches.keys()){
      const l=Math.max(x0,f.minX),r=Math.min(x1,f.minX+f.step*f.nx);
      const b=Math.max(z0,f.minZ),e=Math.min(z1,f.minZ+f.step*f.nz);
      if(r<=l||e<=b)continue;
      boxes.push({l,r,b,e});cuts.add(b);cuts.add(e);
    }
    const strips=[...cuts].sort((a,b)=>a-b),points=[];
    boxes.sort((a,b)=>a.l-b.l);
    for(let i=1;i<strips.length;i++){
      const b=strips[i-1],e=strips[i];
      let l=x0;
      const fill=r=>{
        for(let x=l;x<r;x=next(x)){
          const end=Math.min(r,next(x));
          points.push(x,0,b,x,0,e,end,0,b, end,0,b,x,0,e,end,0,e);
        }
      };
      for(const box of boxes)if(box.b<e&&box.e>b){fill(box.l);l=Math.max(l,box.r);}
      fill(x1);
    }
    mesh.geometry.dispose();mesh.geometry=new T.BufferGeometry();
    mesh.geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  }
  function tilesFor(f){
    const tiles=[],size=64;
    for(let j=0;j<f.nz;j+=size)for(let i=0;i<f.nx;i+=size){
      const endX=i+size>=f.nx?f.nx+1:i+size,endZ=j+size>=f.nz?f.nz+1:j+size;
      const x0=f.minX+Math.max(0,i-.5)*f.step,x1=f.minX+Math.min(f.nx,endX-.5)*f.step;
      const z0=f.minZ+Math.max(0,j-.5)*f.step,z1=f.minZ+Math.min(f.nz,endZ-.5)*f.step;
      tiles.push({i,j,endX,endZ,x:(x0+x1)/2,z:(z0+z1)/2,rx:(x1-x0)/2,rz:(z1-z0)/2});
    }
    return tiles;
  }
  // Project the four view rays onto XZ. A horizontal wedge rules out
  // whole tiles without assuming any height for a fresh pour or a cave.
  // When looking almost straight up or down, keep all directions.
  function viewWedge(cam){
    cam.updateMatrixWorld();
    const m=cam.matrixWorld.elements,p=cam.projectionMatrix.elements;
    const fx=-m[8],fz=-m[10];
    let lo=Infinity,hi=-Infinity;
    for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){
      const a=(i+p[8])/p[0],b=(j+p[9])/p[5];
      const x=fx+a*m[0]+b*m[4],z=fz+a*m[2]+b*m[6];
      const forward=x*fx+z*fz;
      if(forward<.00001)return null;
      const slope=(x*fz-z*fx)/forward;
      lo=Math.min(lo,slope);hi=Math.max(hi,slope);
    }
    return [[fz-lo*fx,-fx-lo*fz],[hi*fx-fz,hi*fz+fx]];
  }
  function sync(cam,order){
    const {x,z}=cam.position,active=hydro.patches;
    const wedge=active.length?viewWedge(cam):null;
    function distant(f){
      const dx=Math.max(0,f.minX-x,x-f.minX-f.nx*f.step);
      const dz=Math.max(0,f.minZ-z,z-f.minZ-f.nz*f.step);
      return dx*dx+dz*dz>=u.horizon.value**2;
    }
    let rebuild=Math.max(Math.abs(oceanX-x),Math.abs(oceanZ-z))>360;
    // The sea fills in again beyond the horizon. Never leave a cutout
    // after evicting its local water, including when draw distance changes.
    for(const [f,tiles] of patches)if(!active.includes(f)||distant(f)){
      for(const t of tiles)if(t.surface){
        flowing.remove(t.surface);t.mesh.geometry.dispose();
      }
      patches.delete(f);rebuild=true;
    }
    for(const f of active){
      if(distant(f))continue;
      if(!patches.has(f)){patches.set(f,tilesFor(f));rebuild=true;}
      for(const t of patches.get(f)){
        if(wedge&&wedge.some(([a,b])=>
          a*(t.x-x)+b*(t.z-z)+Math.abs(a)*t.rx+Math.abs(b)*t.rz<-.001)){
          if(t.surface)t.surface.visible=false;
          continue;
        }
        if(!t.surface){
          t.mesh=createFlowMesh(f,t.i,t.j,t.endX,t.endZ);
          t.surface=new T.Mesh(t.mesh.geometry,localMaterial);
          t.surface.name='Flowing water';t.surface.frustumCulled=false;
          flowing.add(t.surface);
        }else if(t.revision!==f.revision)t.mesh.update(t.revision);
        t.revision=f.revision;t.surface.renderOrder=order;
        t.surface.visible=t.mesh.geometry.drawRange.count>0;
      }
    }
    if(rebuild)coastline(x,z);
  }
  const plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4();
  let tick=0;
  function update(time,cam,quality){
    // When looking up, composite foliage and falling water before the
    // underside. Otherwise their transparent passes appear as floating trees.
    const order=wx.underwater?15:2;
    mesh.renderOrder=order;flowing.renderOrder=wx.underwater?15:0;
    sync(cam,order);
    scroll(cam.position.x,cam.position.z);u.waveTime.value=time;
    u.reflecting.value=quality!=='eco'&&cam.position.y>.38;
    if(!u.reflecting.value||tick++%3!==0&&Math.hypot(eye.x-cam.position.x,eye.z-cam.position.z)<6)return;
    eye.copy(cam.position); eye.y*=-1;
    cam.getWorldDirection(ahead); ahead.y*=-1;
    mirror.position.copy(eye); mirror.up.set(0,1,0).applyQuaternion(cam.quaternion); mirror.up.y*=-1;
    mirror.lookAt(ahead.add(eye)); mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(cam.projectionMatrix);
    const m=mirror.projectionMatrix.elements;
    plane.normal.set(0,1,0);plane.constant=0;plane.applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    clip.multiplyScalar(2/clip.dot(q));
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
    matrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    mesh.visible=flowing.visible=false;
    renderer.setRenderTarget(rt);renderer.render(scene,mirror);renderer.setRenderTarget(null);
    mesh.visible=flowing.visible=true;
  }
  return {refresh,update,setDetail(q){u.horizon.value=q.horizon;tick=0;}};
}

export function waterfall(scene,terrain,wx){
  const sheet=new T.PlaneGeometry(1,1,34,48), p=sheet.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=.5-p.getY(i);
    p.setXYZ(i,-19+u*(4.5+v*v*1.15),18.18-18.42*v*v,-27.1+5.6*v+.17*Math.sin(u*19)*v);
  }
  const clock={value:0},uniforms={...waterUniforms(scene,wx),time:clock};
  const vertexShader=`
    varying vec2 v;varying vec3 wp;
    void main(){
      v=uv;wp=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const lighting=`
    ${waterLight}
    varying vec3 wp;
    vec3 lit(vec3 color){
      vec3 light=illumination(wp.xz,stormAt(wp.xz));
      return throughAir(color*light,distance(cameraPosition,wp));
    }`;
  const sheetMesh=new T.Mesh(sheet,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader,
    fragmentShader:`varying vec2 v;uniform float time;
    ${noise}
    ${lighting}
    void main(){
      vec2 uv=vec2(v.x,v.y+time*.62);
      float a=n(uv*vec2(31.,3.)), b=n(uv*vec2(109.,16.)), c=n(uv*vec2(10.,.6));
      float ribbon=a*.44+b*.25+c*.42;
      float edge=smoothstep(.0,.13,min(v.x,1.-v.x)+a*.07);
      vec3 color=mix(vec3(.135,.41,.51),vec3(.94,1.,1.),smoothstep(.25,.91,ribbon));
      gl_FragColor=vec4(lit(color),edge*smoothstep(.18,.56,ribbon)*smoothstep(.04,.44,n(vec2(v.x*6.,.2))+.21));
      #include <colorspace_fragment>
    }`
  }));
  sheetMesh.renderOrder=3;scene.add(sheetMesh);
  // A spring feeds the lip of the falls. The water narrows into the woods.
  const stream=new T.PlaneGeometry(1,1,16,30), vtx=stream.attributes.position;
  for(let i=0;i<vtx.count;i++){
    const u=vtx.getX(i),v=vtx.getY(i)+.5;
    const width=4.47-.95*v+.52*Math.sin(5.2*v);
    vtx.setXYZ(i,-19+u*width+.65*Math.sin(4.5*v),18.18+.28*v-.55*Math.pow(v,10),-27.08-6.1*v);
  }
  const creek=new T.Mesh(stream,new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,vertexShader,
    fragmentShader:`varying vec2 v;uniform float time;
    ${noise}
    ${lighting}
    void main(){
      float a=n(vec2(v.x*17.,v.y*31.+time*4.3));
      float b=n(vec2(v.x*73.,v.y*53.+time*6.));
      vec3 color=mix(vec3(.03,.32,.38),vec3(.35,.76,.75),a);
      color=mix(color,vec3(1.),smoothstep(.72,.99,.6*a+.4*b)+.26*(1.-smoothstep(.02,.31,v.y)));
      gl_FragColor=vec4(lit(color),smoothstep(.0,.065,min(v.x,1.-v.x))*.93);
      #include <colorspace_fragment>
    }`
  }));scene.add(creek);
  const vertices=[];
  for(let i=0;i<320;i++)vertices.push(Math.random()*2-1,Math.random(),Math.random()*2-1);
  const spray=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3)),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`uniform float time;varying float opacity;varying vec3 wp;
    void main(){float age=fract(position.y+time*.53);
    vec3 loc=vec3(position.x*(2.5+age*2.),.25+age*(2.+1.8*position.z),position.z*1.2+age*2.);
    wp=(modelMatrix*vec4(loc,1.)).xyz;
    vec4 p=modelViewMatrix*vec4(loc,1.);gl_Position=projectionMatrix*p;
    gl_PointSize=clamp((590.+580.*age)/-p.z,1.,130.);opacity=(1.-age)*.23;}`,
    fragmentShader:`varying float opacity;
      ${lighting}
      void main(){
        float radial=1.-smoothstep(.0,.49,distance(gl_PointCoord,vec2(.5)));
        gl_FragColor=vec4(lit(vec3(.9,1.,1.)),opacity*radial);
        #include <colorspace_fragment>
      }`
  }));
  spray.position.set(-19,0,-21.6);spray.frustumCulled=false;spray.renderOrder=4;scene.add(spray);
  return t=>{clock.value=t;sheetMesh.visible=creek.visible=spray.visible=Math.abs(terrain.height(-19,-27)-18)<1.6;};
}
