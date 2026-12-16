import * as T from 'three';
import {woodland} from './woodland.js';
import {forestVolume} from './forest-volume.js';

// Read the same weather for every tile and species. The renderer updates wx
// in place, including between material compilation and its next draw.
export function landUniforms(wx){
  return {
    wxStorm:{value:wx?.storm??new T.Vector4(0,0,1,0)},
    wxOffset:{value:wx?.offset??new T.Vector2()},
    wxSun:{value:wx?.sun??new T.Vector3(-.56,1,.51).normalize()},
    wxLight:{value:wx?.sunColor??new T.Color(0xffffff)},
    wxWindDir:{value:wx?.windDir??new T.Vector2(.905,.426)},
    wxSpeed:{get value(){return wx?.wind??4;}},
    wxDay:{get value(){return wx?.day??1;}},
    wxWarm:{get value(){return wx?.warm??0;}},
    wxCloud:{get value(){return wx?.cloud??0;}},
    wxCover:{get value(){return wx?.cover??0;}},
    wxFlash:{get value(){return wx?.flash??0;}}
  };
}

// Evaluate the sky's cloud field on the land in world metres. Do this after
// the leaf cutout so transparent texels skip the noise calculations.
export const landWeather=`
  uniform vec4 wxStorm;
  uniform vec2 wxOffset;
  uniform float wxDay, wxCloud, wxCover;
  float stormAt(vec2 p){
    return wxStorm.w*(1.-smoothstep(.35,1.,distance(p,wxStorm.xy)/max(1.,wxStorm.z)));
  }
  float cloudHash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*.1031);
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float cloudNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cloudHash(i),cloudHash(i+vec2(1.,0.)),f.x),
               mix(cloudHash(i+vec2(0.,1.)),cloudHash(i+vec2(1.)),f.x),f.y);
  }
  vec3 landLight(vec2 p,float storm){
    // Global lights already include the cloud cover over the camera.
    // Restore some sunlight outside the storm when looking out from rain.
    vec3 shade=vec3(.42,.34,.25)*(.55+.45*wxDay);
    vec3 localLight=(1.-storm*shade)/(1.-wxCover*shade);
    if(wxCloud>0. && wxDay>0.){
      vec2 uv=(p-wxOffset)/32000.+vec2(.66,.59);
      float cells=.57*cloudNoise(uv*19.)+.29*cloudNoise(uv*57.)+.14*cloudNoise(uv*112.);
      float cloud=smoothstep(.76,.98,cells+wxCloud*.65);
      localLight*=1.-cloud*wxDay*.22*(1.-storm);
    }
    return localLight;
  }`;

// One depth-correct ellipsoid per exposed cell. Its quad only bounds the
// projection. Pixels outside the volume are discarded, and the rest write
// front-surface depth so neighbouring cells can occlude each other.
const vertexShader=`
  attribute vec4 anchor,dimensions;
  attribute vec3 tint,delta,pin;
  uniform vec2 viewer;
  uniform vec3 extent;
  uniform vec3 wxSun,wxLight;
  uniform float projectionScale,wxDay,wxWarm,wxCover,wxFlash;
  varying vec3 colour,depthInfo,sun;
  varying vec2 crownXZ,uvCell;
  varying float opacity;
  #include <fog_pars_vertex>
  float collapse(vec2 p){
    return smoothstep(77.,96.,length(p-viewer*anchor.w));
  }
  void main(){
    if(dimensions.w==0.){gl_Position=vec4(3.,3.,3.,1.);return;}
    vec2 grid=anchor.xz*anchor.w,a=floor(grid),f=fract(grid);
    vec2 b=a+(f.x>f.y?vec2(1.,0.):vec2(0.,1.));
    float height=anchor.y+dot(delta,min(pin,vec3(collapse(a),collapse(b),collapse(a+1.))));
    float distanceXZ=length(anchor.xz-viewer);
    float fade=smoothstep(extent.x*projectionScale,extent.y*projectionScale,distanceXZ);
    opacity=fade*(1.-smoothstep(extent.z*.85,extent.z,distanceXZ))*smoothstep(-.4,1.4,height);
    vec3 sunTint=mix(vec3(1.),wxLight,.55)*(1.-.3*wxWarm);
    vec3 ambient=mix(vec3(.055,.105,.19),sunTint,wxDay);
    colour=tint*(ambient*(1.-.41*wxCover)+.5*wxFlash);
    sun=mat3(viewMatrix)*wxSun*wxDay*(1.-.7*wxCover);
    bool pine=dimensions.w>400.;
    float radius=(pine?dimensions.w-400.:abs(dimensions.w))*.01;
    vec3 world=vec3(anchor.x,height,anchor.z)+dimensions.xyz*.01;
    crownXZ=world.xz;
    vec4 mvPosition=viewMatrix*vec4(world,1.);
    uvCell=position.xy;
    float vertical=pine?2.16:(dimensions.w<0.?2.08:radius*.89);
    mvPosition.xy+=uvCell*vec2(radius*(pine?1.-.33*uvCell.y:1.),vertical);
    depthInfo=vec3(-mvPosition.z,radius,.5*projectionMatrix[3].z);
    gl_Position=projectionMatrix*mvPosition;
    if(opacity<.002)gl_Position=vec4(3.,3.,3.,1.);
    #include <fog_vertex>
  }`;
const fragmentShader=landWeather+`
  varying vec3 colour,depthInfo,sun;
  varying vec2 crownXZ,uvCell;
  varying float opacity;
  #include <fog_pars_fragment>
  void main(){
    float rr=dot(uvCell,uvCell);
    if(rr>=1.)discard;
    vec3 normal=vec3(uvCell,sqrt(1.-rr));
    float front=max(.01,depthInfo.x-depthInfo.y*normal.z);
    gl_FragDepth=gl_FragCoord.z+depthInfo.z*(1./front-1./depthInfo.x);
    float lit=.79+.23*normal.y+.31*dot(normal,sun);
    float rain=stormAt(crownXZ);
    gl_FragColor=vec4(colour*lit*landLight(crownXZ,rain)*(1.-.14*rain),opacity);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export function canopyLayer(field,viewer,settings,wx,damage){
  const extent={value:new T.Vector3()};
  const projectionScale={get value(){return viewer.scale??1;}};
  const material=new T.ShaderMaterial({
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...landUniforms(wx),viewer,extent,projectionScale},
    vertexShader,fragmentShader,fog:true,transparent:true,depthWrite:true
  });
  const patches=new Map();
  let treeDensity=100;
  function setDetail(q){
    extent.value.set(q.trees*.60,q.trees*.93,q.horizon);
    if(treeDensity!==(q.treeDensity??100)){
      treeDensity=q.treeDensity??100;
      for(const [g,counts] of patches)g.instanceCount=counts[treeDensity];
    }
  }
  setDetail(settings);
  const original=woodland(field,field.seed);
  function treeAt(x,z){
    const tree=original(x,z);
    if(tree&&damage?.find(tree)===undefined)return tree;
  }
  // A tile that was distant on approach can still be cached when its tree
  // falls. Remove just that root's voxels, including density-hidden ones.
  function fellTree(x,z){
    for(const g of patches.keys()){
      const box=g.userData.bounds;
      if(x<box.x||z<box.z||x>=box.endX||z>=box.endZ)continue;
      const {anchor,dimensions}=g.attributes;
      for(let i=0;i<anchor.count;i++){
        if(anchor.getX(i)!==Math.fround(x)||anchor.getZ(i)!==Math.fround(z))continue;
        dimensions.setW(i,0);
        dimensions.needsUpdate=true;
      }
    }
  }
  function populate(mesh,x,z,step){
    const {position,target}=mesh.geometry.attributes;
    const pos=position.array,t=target.array;
    const {anchor,dimensions,tint,counts,stats}=forestVolume(treeAt,x,z,16*step);
    if(!stats.surface)return;
    const delta=new Float32Array(stats.surface*3),pin=new Uint8Array(stats.surface*3);
    const g=new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
    g.setIndex([0,1,2,2,1,3]);
    g.setAttribute('anchor',new T.InstancedBufferAttribute(anchor,4));
    g.setAttribute('dimensions',new T.InstancedBufferAttribute(dimensions,4));
    g.setAttribute('tint',new T.InstancedBufferAttribute(tint,3,true));
    g.setAttribute('delta',new T.InstancedBufferAttribute(delta,3));
    g.setAttribute('pin',new T.InstancedBufferAttribute(pin,3,true));
    g.userData.voxels=stats;
    g.userData.bounds={x,z,endX:x+16*step,endZ:z+16*step};
    // Every cell in a tree follows the terrain triangle under the trunk.
    // Sculpting can pin a vertex to its finest height. Keep the constraints
    // in sync without rerolling placements or rebuilding the volume.
    function bindRoots(initial){
      let dirty=false;
      for(let k=0,p=0;k<anchor.length;k+=4,p+=3){
        const u=(anchor[k]-x)/step,v=(anchor[k+2]-z)/step;
        const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
        const a=(i+j*17)*3,b=a+(fx>fz?3:51),c=a+54;
        if(initial){
          const s=1-Math.max(fx,fz),w=Math.min(fx,fz),r=Math.abs(fx-fz);
          anchor[k+1]=s*pos[a+1]+r*pos[b+1]+w*pos[c+1];anchor[k+3]=1/step;
          delta[p]=s*t[a];delta[p+1]=r*t[b];delta[p+2]=w*t[c];
        }
        const A=Math.round(t[a+2]*255),B=Math.round(t[b+2]*255),C=Math.round(t[c+2]*255);
        if(pin[p]===A&&pin[p+1]===B&&pin[p+2]===C)continue;
        pin[p]=A;pin[p+1]=B;pin[p+2]=C;dirty=true;
      }
      if(dirty)g.attributes.pin.needsUpdate=true;
    }
    bindRoots(true);
    mesh.userData.syncRoots=()=>bindRoots(false);
    patches.set(g,counts);
    g.instanceCount=counts[treeDensity];
    g.boundingSphere=mesh.geometry.boundingSphere.clone();g.boundingSphere.radius+=28;
    const canopy=new T.Mesh(g,material);
    canopy.name='Forest canopy';canopy.renderOrder=1;
    canopy.raycast=()=>{};mesh.add(canopy);
    mesh.geometry.addEventListener('dispose',()=>{patches.delete(g);g.dispose();});
  }
  return {populate,setDetail,fellTree};
}
