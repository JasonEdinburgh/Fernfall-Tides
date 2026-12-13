import * as T from 'three';

// High-quality path. World radiance stays linear until the final display
// transform. Lower-end devices can keep the same effects with an sRGB buffer.
export function makeLens(renderer,camera,mobile){
  const gl=renderer.getContext();
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const storage=hdr?{type:T.HalfFloatType,colorSpace:T.LinearSRGBColorSpace}:{colorSpace:T.SRGBColorSpace};
  let samples=0;
  if(!mobile){
    const support=fmt=>gl.getInternalformatParameter(gl.RENDERBUFFER,fmt,gl.SAMPLES)||[];
    const depth=support(gl.DEPTH_COMPONENT24);
    for(const n of support(hdr?gl.RGBA16F:gl.SRGB8_ALPHA8)){
      if(n<=4&&depth.includes(n))samples=Math.max(samples,n);
    }
  }
  const frame=new T.WebGLRenderTarget(1,1,{...storage,depthTexture:new T.DepthTexture(1,1),samples});
  const scatter=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const readings=hdr?[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})):null;
  const scene=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const size=new T.Vector2(),light=new T.Vector3(),sunColor=new T.Color();
  const u={image:{value:frame.texture},depth:{value:frame.depthTexture},size:{value:size},
    light:{value:light},sunColor:{value:sunColor},near:{value:camera.near},far:{value:camera.far},
    day:{value:1},warm:{value:0},flash:{value:0},air:{value:scatter.texture},
    unproject:{value:camera.projectionMatrixInverse},viewWorld:{value:camera.matrixWorld},
    eyePos:{value:camera.position},sunDir:{value:new T.Vector3()},
    t:{value:0},waterY:{value:0},openLight:{value:1},storm:{value:0},
    previous:{value:null},exposureMap:{value:null},delta:{value:0}};
  const vertexShader=`varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  function pass(body){
    return new T.ShaderMaterial({uniforms:u,vertexShader,depthTest:false,depthWrite:false,
      fragmentShader:`
      varying vec2 coord;
      uniform sampler2D image,depth;
      uniform vec2 size;
      uniform vec3 light,sunColor;
      uniform float near,far,day,warm,flash;
      float dist(vec2 uv){return near*far/(far-texture2D(depth,uv).r*(far-near));}
      float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      float hash(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));}
      `+body});
  }
  // Estimate brightness on the GPU. Only a single pixel of exposure history
  // is carried forward. The sky can brighten a cave mouth without turning
  // the rest of the cave pitch black, and lightning won't close the iris.
  const meter=pass(`
    uniform sampler2D previous;
    uniform float delta;
    void main(){
      float sum=0.;
      for(int y=0;y<8;y++)for(int x=0;x<12;x++){
        vec2 st=(vec2(x,y)+.5)/vec2(12.,8.);
        sum+=log2(clamp(luma(texture2D(image,st).rgb),.012,1.3));
      }
      float desired=clamp(1.+.13*(-2.3-sum/96.),.82,1.38);
      desired=mix(1.,desired,.58+.42*day);
      float old=texture2D(previous,vec2(.5)).r;
      float response=1.-exp(-delta*(desired<old?3.6:1.7));
      float exposure=delta<=0.?desired:mix(old,desired,response*(1.-flash));
      gl_FragColor=vec4(exposure,0.,0.,1.);
    }`);
  // One third resolution. RGB carries the bright parts of the scene and
  // alpha estimates shafts from gaps in the canopy along the sun direction.
  const haze=pass(`
    vec3 bright(vec2 uv){
      vec3 c=max(texture2D(image,uv).rgb,vec3(0.));
      float b=luma(c);
      return min(c,vec3(3.))*smoothstep(.55,1.6,b);
    }
    void main(){
      vec2 px=1.05/size;
      vec3 glow=(bright(coord+px)+bright(coord-px)+
        bright(coord+vec2(px.x,-px.y))+bright(coord+vec2(-px.x,px.y)))*.0625;
      float rays=0.;
      if(light.z>.001){
        vec2 toward=light.xy-coord;
        float radius=length(toward*vec2(size.x/size.y,1.));
        if(radius<.87){
          float offset=hash();
          for(int i=0;i<18;i++){
            float t=(float(i)+offset)/18.;
            vec2 tap=coord+toward*t;
            // Distant geometry, as well as trunks and leaves, masks the sky.
            float sky=step(.9999999,texture2D(depth,tap).r);
            vec3 c=texture2D(image,tap).rgb;
            float margin=min(min(tap.x,tap.y),min(1.-tap.x,1.-tap.y));
            rays+=sky*smoothstep(.15,.83,luma(c))*smoothstep(0.,.03,margin)*(1.-.75*t);
          }
          rays*=light.z*(1.-smoothstep(.23,.87,radius))/11.25;
        }
      }
      gl_FragColor=vec4(glow,rays);
    }`);
  const finish=pass(`
    uniform sampler2D air,exposureMap;
    float closer(float a){return smoothstep(.02,.42,a)*(1.-smoothstep(.88,2.4,a));}
    void main(){
      vec2 uv=coord,px=1./size;
      vec3 base=texture2D(image,uv).rgb;
      float z=dist(uv);
      float ao=0.;
      float phase=hash()*3.14159;
      vec2 dir=vec2(cos(phase),sin(phase));
      if(z<122.){
        for(int i=0;i<8;i++){
          float r=(.18+.82*float(i)/7.)*min(.83,z*.14);
          vec2 offset=dir*px*r*size.y*.61/z;
          float a=(z-dist(uv+offset))/r,b=(z-dist(uv-offset))/r;
          ao+=max(closer(a),closer(b))*smoothstep(-.2,.35,a+b+.18*abs(a-b));
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
      }
      vec3 c=base*(1.-vec3(.62,.54,.42)*ao*.125);
      vec4 scatter=texture2D(air,uv)*.20;
      for(int i=0;i<8;i++){
        dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        vec2 offset=dir*px*(3.+float(i)*1.6);
        scatter+=texture2D(air,uv+offset)*.10;
      }
      c+=scatter.rgb*.42;
      vec2 delta=(uv-light.xy)*vec2(size.x/size.y,1.);
      float radius=length(delta);
      float daylight=.04+.10*warm+.16*exp(-7.*radius);
      float airDepth=.16+.84*smoothstep(1.,40.,z);
      c+=sunColor*scatter.a*daylight*airDepth;
      float exposure=texture2D(exposureMap,vec2(.5)).r;
      c*=exposure>0.?exposure:1.;
      c=mix(vec3(luma(c)),c,1.055);
      c=max(vec3(.00045),c*1.022-.002*day);
      // The response below the knee is linear. Highlights roll off toward
      // white, keeping colour in bright clouds, beach sand and water.
      vec3 high=max(c-.59,vec3(0.));
      c=min(c,vec3(.59))+.41*(1.-exp(-high/.41));
      c*=1.-.16*smoothstep(.36,.78,length(uv-.5));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`);
  // Depth gives a distance through water for each pixel. Upward rays
  // stop absorbing light at the free surface. Anchor the dancing light on
  // the bottom in world space so it stays put when the swimmer turns.
  const dive=pass(`
    uniform mat4 unproject,viewWorld;
    uniform vec3 eyePos,sunDir;
    uniform float t,waterY,openLight,storm;
    float lace(vec2 p,float a){
      vec2 w=p+vec2(.36*sin(p.y*1.65+a)+.21*cos(p.x*1.35-a),
                     .43*cos(p.x*1.48-a*.91)+.26*sin(p.y*1.13+a));
      float v=sin(w.x*3.1+a)*.42+sin(w.y*3.64-a*.62)*.39+
          .27*cos(3.2*(w.x+w.y)-a*.3)+.19*sin(w.x*5.-w.y*2.+a);
      return exp(-16.*abs(v));
    }
    void main(){
      vec2 uv=coord;
      vec3 direction=(unproject*vec4(uv*2.-1.,1.,1.)).xyz;
      vec3 ray=mat3(viewWorld)*direction;
      float z=dist(uv);
      vec3 dir=normalize(ray);
      float depth=max(.01,waterY-eyePos.y);
      float path=z*length(ray);
      float toSky=depth/max(.0001,dir.y);
      float through=min(path,toSky);
      vec3 point=eyePos+dir*min(path,95.);
      float daylight=day*(1.-storm*.63);
      float above=smoothstep(-.8,.78,dir.y);
      vec3 sun=normalize(vec3(sunDir.x,max(.62,sunDir.y),sunDir.z));
      float sunlight=daylight*openLight;
      vec3 col=max(texture2D(image,uv).rgb,vec3(0.));
      vec2 floorUV=point.xz+point.y*sun.xz/sun.y;
      float sparkle=lace(floorUV*1.24,t*.89)*.63+
        lace(floorUV*.89+3.1,-.72*t)*.48;
      sparkle*=1.-smoothstep(8.,25.,path);
      sparkle*=smoothstep(.0,.32,waterY-point.y);
      col=col*vec3(.93,1.14,1.13)+sunlight*vec3(.18,.38,.28)*sparkle;
      // Warm light fades first. Keep plenty of contrast at arm's length.
      vec3 trans=exp(-vec3(.142,.055,.043)*through);
      vec3 water=mix(vec3(.006,.072,.118),vec3(.018,.43,.48),above);
      water*= (.12+.88*daylight)*(.22+.78*openLight)*exp(-depth*.042);
      float align=max(0.,dot(dir,sun));
      vec3 volume=water;
      float shaft=0.;
      for(int i=0;i<5;i++){
        float f=(float(i)+.5)*.2;
        vec3 p=eyePos+dir*(f*min(through,22.));
        vec2 st=p.xz+(waterY-p.y)*sun.xz/sun.y;
        shaft+=max(0.,.28+.47*sin(st.x*2.7+.58*t+1.5*sin(st.y*1.3-.43*t))
            +.24*cos(st.y*2.92-t*.73+sin(st.x*.68)));
      }
      volume+=sunlight*vec3(.09,.24,.21)*(.22+pow(align,4.))*shaft*.2;
      // Outside the refracted sky window, cover distant alpha-tested
      // leaves with light from the moving water surface.
      if(path>toSky&&dir.y>0.){
        vec2 surface=eyePos.xz+dir.xz*toSky;
        float wriggle=sin(surface.x*4.+t+sin(2.4*surface.y))*.38+
           .37*cos(surface.y*4.4-t*1.3+sin(surface.x*2.7))+
           .25*sin(2.3*(surface.x+surface.y)-t);
        float mist=smoothstep(.04,.36,dir.y);
        vec3 under=mix(vec3(.006,.22,.29),vec3(.11,.63,.67),.4+.3*wriggle);
        under+=smoothstep(.6,.95,wriggle)*vec3(.18,.24,.21);
        col=mix(col,under*(.12+.88*daylight)*(.18+.82*openLight),
          (1.-smoothstep(.51,.75,dir.y+.08*wriggle))*mix(.65,1.,mist));
      }
      col=col*trans+volume*(1.-trans);
      col+=sunlight*vec3(.35,.47,.42)*pow(align,30.)*smoothstep(.7,4.,path);
      col*=1.-.33*smoothstep(.22,.74,length(uv-.5));
      col+=vec3((hash()-.5)*.003);
      gl_FragColor=vec4(clamp(col,vec3(.0005),vec3(1.)),1.);
      #include <colorspace_fragment>
    }`);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),finish);
  quad.frustumCulled=false;scene.add(quad);
  function render(material,target){
    quad.material=material;renderer.setRenderTarget(target);renderer.render(scene,screen);
  }
  let readIndex=0,last=0;
  return (world,eco,wx)=>{
    if(eco&&!wx.underwater){last=0;return renderer.render(world,camera);}
    u.near.value=camera.near;u.far.value=camera.far;
    u.day.value=wx.day;u.warm.value=wx.warm;u.flash.value=wx.flash;
    sunColor.copy(wx.sunColor);
    light.copy(wx.sun).transformDirection(camera.matrixWorldInverse);
    if(light.z<-.12){
      const strength=T.MathUtils.smoothstep(-light.z,.12,.43)*wx.day*(1.-.93*wx.cover);
      light.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
      const edge=Math.max(Math.abs(light.x-.5),Math.abs(light.y-.5));
      light.z=strength*(1.-T.MathUtils.smoothstep(edge,.46,.74));
    }else light.set(.5,.5,0);
    renderer.getDrawingBufferSize(size);
    frame.setSize(size.x,size.y);
    scatter.setSize(Math.ceil(size.x/3),Math.ceil(size.y/3));
    renderer.setRenderTarget(frame);renderer.render(world,camera);
    if(wx.underwater){
      u.t.value=wx.time;u.waterY.value=wx.poolTop;u.openLight.value=wx.sheltered?.08:1;
      u.sunDir.value.copy(wx.sun);u.storm.value=wx.cover;last=0;
      render(dive,null);return;
    }
    if(hdr){
      const now=performance.now();
      u.delta.value=last?Math.min(.1,(now-last)*.001):0;last=now;
      u.previous.value=readings[readIndex].texture;
      readIndex^=1;
      render(meter,readings[readIndex]);
      u.exposureMap.value=readings[readIndex].texture;
    }
    render(haze,scatter);render(finish,null);
  };
}
