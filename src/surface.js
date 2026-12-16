import * as THREE from 'three';
import {canopyLayer,landUniforms,landWeather} from './canopy.js';
import {voxelLightGLSL} from './voxel-light.js';
import {grassPhase} from './woodland.js';
import {profile} from './quality.js';
import {createField} from './field.js';
import {volumeTile} from './volume.js';
import {castSolid} from './picking.js';
const {floor,min,max,abs,sqrt,sin}=Math;
const sat=x=>min(1,max(0,x));
const cubic=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
function makeNoise(seed) {
  const grid = new Float32Array(256*256);
  let state = (seed|0) ^ 0x31a983;
  for(let i=0;i<grid.length;i++) {
    state = Math.imul(1664525,state)+1013904223|0;
    grid[i]=state/2147483648;
  }
  return function noise(x,z,mask=255) {
    const ix=floor(x), iz=floor(z), tx=cubic(x-ix), tz=cubic(z-iz);
    const u=ix&mask, v=(ix+1)&mask, a=(iz&mask)<<8, b=((iz+1)&mask)<<8;
    return mix(mix(grid[a+u],grid[a+v],tx), mix(grid[b+u],grid[b+v],tx),tz);
  };
}


// A vertex slides onto the plane of its parent triangles while it is still
// visible. At the swap the intermediate vertices are already redundant.
// target = (height delta, inverse sample spacing, local edit constraint).
const morph=`
  uniform vec2 viewer;
  attribute vec3 target;
  float coarsen(){
    float dist=length(position.xz-viewer)*target.y;
    return min(target.z,smoothstep(77.,96.,dist));
  }
`;
function terrainDepth(viewer){
  const mat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.viewer=viewer;
    shader.vertexShader=morph+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n transformed.y+=target.x*coarsen();');
  };
  return mat;
}
function grainTexture() {
  const noise=makeNoise(31), data=new Uint8Array(256*256*4);
  for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
    const i=4*(y*256+x);
    let f=0, g=0, scale=0.56;
    for(let n=8;n<=256;n*=2) {
      f+=noise(n*x/256,n*y/256,n-1)*scale;
      g+=noise(n*x/256+52,n*y/256+19,n-1)*scale;
      scale*=0.68;
    }
    data[i]=255*sat(.5+.53*f);
    data[i+1]=255*sat(.5+.46*g);
    data[i+2]=255*sat(.5+.32*noise(x,y)+.2*noise(x/2,y/2,127));
    data[i+3]=255;
  }
  const tex=new THREE.DataTexture(data,256,256);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

function groundMaterial(viewer,wx,reach,phase) {
  const mat = new THREE.MeshStandardMaterial({roughness:.93});
  const texture=grainTexture();
  mat.addEventListener('dispose',()=>texture.dispose());
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,landUniforms(wx),wx?.voxelLight?.uniforms);
    shader.uniforms.uGrain={value:texture};
    shader.uniforms.grassReach=reach;
    shader.uniforms.grassPhase={value:phase};
    shader.uniforms.grassClock={get value(){return wx?.time??0;}};
    const attrs = 'varying vec3 vGroundP; varying vec3 vGroundN; varying float vGroundOcclusion; varying vec4 zone; varying vec4 upland;\n';
    shader.uniforms.viewer=viewer;
    shader.vertexShader = attrs + morph + 'attribute float skyFactor; attribute vec4 climateA,climateB,coarseA,coarseB; attribute vec3 parentN;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float collapse=coarsen();
        objectNormal=mix(normal,parentN,collapse);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.y+=target.x*collapse;
        vGroundP=transformed; vGroundN=objectNormal; vGroundOcclusion=skyFactor;
        zone=mix(climateA,coarseA,collapse);upland=mix(climateB,coarseB,collapse);`);
    shader.fragmentShader=attrs + landWeather + (wx?.voxelLight?voxelLightGLSL:'') + `
      uniform sampler2D uGrain;
      uniform float grassReach,grassPhase,grassClock,wxSpeed;
      uniform vec2 wxWindDir;
      vec3 mineral(vec3 p, vec3 w) {
        return texture2D(uGrain,p.zy).rgb*w.x + texture2D(uGrain,p.xz).rgb*w.y + texture2D(uGrain,p.xy).rgb*w.z;
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 terrainN=normalize(vGroundN+vec3(0.,.00001,0.));
      vec3 axis=terrainN*terrainN;
      axis*=axis;
      axis/=axis.x+axis.y+axis.z;
      // Rotate and bend the texture coordinates to break up periodic tiling.
      vec3 P=vGroundP;
      vec3 warp=texture2D(uGrain,(P.xz+P.y*vec2(.21,-.37))*.0057).rgb-.5;
      vec3 broad=mineral((P+warp*7.9)*.031,axis);
      vec3 fineP=P+.86*broad+.34*warp;
      fineP.xz=mat2(.83,-.558,.558,.83)*fineP.xz;
      vec3 grain=mineral(fineP*vec3(.121,.168,.121),axis);
      vec3 detailP=vec3(.8*P.x+.6*P.z,.97*P.y+.243*P.x,.8*P.z-.6*P.x);
      vec3 detail=mineral((detailP+1.67*broad+.39*grain+warp*2.7)*.289,axis);
      float closeGrain=1.-smoothstep(8.,61.,length(cameraPosition-P));
      detail=mix(.28*broad+.25*grain+.235,detail,.37+.63*closeGrain);
      float patchValue=dot(warp,vec3(.64,.36,.25));
      float patina=.42*patchValue+(broad.r-.5)+.57*(grain.g-.5)+.21*(detail.r-.5);
      float peat=terrainN.y+.37*patina;
      float moss=smoothstep(.58,.82,peat);
      float shore=(1.-smoothstep(.74,1.81,vGroundP.y+patina*1.6))*smoothstep(.42,.88,peat);
      float stripes=sin(vGroundP.y*3.1+vGroundP.x*.35+vGroundP.z*.14+broad.g*6.+1.9*grain.g);
      float seam=smoothstep(.68,.92,stripes)*smoothstep(.23,.68,broad.g)*(.36+.64*closeGrain);
      vec3 rock=mix(vec3(.048,.051,.056),vec3(.39,.297,.21),smoothstep(.12,.86,grain.r*.56+broad.g*.44));
      rock*=1.-.33*seam;
      rock*=.64+.65*broad.r+.48*patchValue;
      rock=mix(rock,vec3(.077,.125,.047),smoothstep(.31,.77,peat+grain.g*.2)*(.6+.4*broad.g));
      float lichen=smoothstep(.57,.74,.46*broad.r+.32*grain.g+.22*detail.r);
      rock=mix(rock,vec3(.149,.238,.062),lichen*.86);
      vec3 turf=mix(vec3(.061,.155,.026),vec3(.343,.413,.085),smoothstep(.17,.85,.58*broad.g+.42*grain.r));
      turf*=.78+.48*detail.g;
      float ripple=sin(vGroundP.y*59.+grain.g*6.+1.8*detail.g);
      vec3 sand=vec3(.805,.623,.356)*(.81+.34*grain.r+.025*ripple);
      vec3 earth=mix(mix(rock,turf,moss),sand,shore);
      float dry=zone.x,marsh=zone.y,frost=zone.z,ash=zone.w;
      float wild=upland.x,cool=upland.y,blossom=upland.z,canopy=upland.w;
      float slope=smoothstep(.35,.8,terrainN.y+patina*.26);
      float heatline=smoothstep(.38,.84,dry+.14*patina);
      vec3 prairie=mix(turf,vec3(.39,.43,.105),wild*.57);
      prairie=mix(prairie,vec3(.07,.18,.10)*(.62+grain.r),cool*.54);
      prairie=mix(prairie,vec3(.48,.22,.21),blossom*smoothstep(.26,.86,grain.g)*.62);
      prairie=mix(prairie,vec3(.63,.39,.092)*(.57+.82*detail.r),smoothstep(.06,.61,dry));
      vec3 rust=mix(vec3(.32,.083,.037),vec3(.72,.307,.13),grain.g*.5+.5*broad.g);
      float bed=sin(P.y*1.31+2.6*broad.r+grain.g*.39+P.x*.036+sin(.47*P.y+patchValue)*1.51+2.5*warp.r+sin(P.y*.14-P.z*.043));
      rust*=.78+.115*bed+.18*smoothstep(.45,.66,bed);
      rust=mix(rust,vec3(.86,.43,.21),smoothstep(.73,1.,bed)*.36);
      vec3 clay=mix(rust,vec3(.93,.53,.23)*(.7+detail.r*.32+.23*broad.r),slope);
      vec3 scrub=mix(vec3(.16,.104,.052),vec3(.13,.21,.067),smoothstep(.1,.77,broad.g));
      earth=mix(mix(rock,prairie,moss),sand,shore);
      earth=mix(earth,clay,heatline);
      earth=mix(earth,scrub,marsh);
      earth=mix(earth,vec3(.057,.044,.061)*(.66+grain.g+.27*bed),smoothstep(.08,.75,ash));
      earth*=mix(1.,.61,canopy*slope);
      // Beyond the individual plants keep the same bands of green and
      // gold. The fine texture fades into broad bands from altitude.
      // The wind moves the highlights over stationary roots.
      float pasture=moss*(1.-shore)*(1.-max(ash,max(marsh,dry*.93)))*smoothstep(.77,2.1,P.y);
      float meadowMix=pasture*smoothstep(.12,.89,length(cameraPosition.xz-P.xz)/max(1.,grassReach));
      float tuft=texture2D(uGrain,(P.xz+.42*grain.gr)*vec2(.024,.043)).b;
      if(grassReach>0. && meadowMix>.001){
        float f=.52+.21*sin(.33*P.x+.14*P.z+grassPhase+sin(.51*P.z))
             +.17*cos(.68*P.z-.47*P.x-grassPhase)+.10*sin(1.59*P.x+.41*P.z);
        float drift=dot(P.xz,wxWindDir)*.41+4.8*warp.g-grassClock*1.72;
        float rippleLight=.048*sin(drift+2.35*broad.r)*clamp(wxSpeed*.17,.25,1.9);
        vec3 hue=mix(vec3(.32,.355,.072),vec3(.041,.183,.034),smoothstep(.24,.76,f));
        hue=mix(hue,vec3(.049,.161,.077),cool*.54);
        hue*=.90+.56*(tuft-.5)+.52*(grain.g-.5)+.35*(broad.g-.5)+rippleLight;
        earth=mix(earth,hue*(1.-canopy*.23),.68*meadowMix);
      }
      float cover=smoothstep(.12,.77,frost+.34*patina-.60*(1.-slope));
      earth=mix(earth,mix(vec3(.48,.67,.85),vec3(.87,.95,1.),broad.r),cover);
      float wet=1.-smoothstep(.06,.53,vGroundP.y+.12*(detail.r-.5));
      // Rain beads up on stone and sand. Keep snow and grassy slopes softer.
      float rain=stormAt(P.xz);
      float film=smoothstep(.12,.89,rain)*(.76+.24*slope)*(1.-.86*cover);
      earth*=landLight(P.xz,rain)*(1.-film*.28);
      float relief=(1.-moss)*(.076*grain.r-.014*seam)+.0065*detail.r+.002*detail.b+shore*.003*ripple;
      diffuseColor.rgb=earth*(1.-wet*.34)*vGroundOcclusion*(.73+.39*detail.r+.15*grain.b);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.24+.26*moss*(1.-shore)+.13*detail.g,film);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 tx=dFdx(-vViewPosition), ty=dFdy(-vViewPosition);
      vec3 u=cross(ty,normal), v=cross(normal,tx);
      float area=dot(tx,u);
      normal=normalize(normal-(dFdx(relief)*u+dFdy(relief)*v)*sign(area)/max(abs(area),.0000001));
    `);
    if(wx?.voxelLight)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=applyVoxelLight(outgoingLight,diffuseColor.rgb,vGroundP);
      #include <opaque_fragment>`);
  };
  return mat;
}



// Adjacent patches always use the same diagonal. Odd/odd samples project
// onto that diagonal; even/odd samples project onto a horizontal grid edge.
const N=16,W=N+5,COUNT=(N+1)**2;
const triangles=new Uint16Array(N*N*6);
for(let z=0,k=0;z<N;z++)for(let x=0;x<N;x++){
  const i=z*(N+1)+x;
  triangles.set([i,i+N+1,i+N+2,i,i+N+2,i+1],k);k+=6;
}
const grid=Array.from({length:W*W},()=>({}));
const grad=new Float32Array(W*W*3);
function biomes(c,a,b,i){
  a[i]=c.dry;a[i+1]=c.swamp;a[i+2]=c.snow;a[i+3]=c.ash;
  b[i]=(1-c.forest)*(1-c.home);b[i+1]=sat((.47-c.temp)*4);b[i+2]=c.pink;b[i+3]=c.forest*(1-c.home);
}
function average(data){
  const out=new Float32Array(data);
  for(let z=0,k=0;z<=N;z++)for(let x=0;x<=N;x++,k+=4){
    const shift=((x&1)+(z&1)*(N+1))*4;
    if(shift)for(let l=0;l<4;l++)out[k+l]=.5*(data[k+l-shift]+data[k+l+shift]);
  }
  return out;
}
function geometry(pos,norm,idx,target,parent,a,b,shade){
  let coarseA=a,coarseB=b;
  if(idx===triangles){coarseA=average(a);coarseB=average(b);}
  const g=new THREE.BufferGeometry();
  for(const [key,data,size] of [['position',pos,3],['normal',norm,3],['parentN',parent,3],['target',target,3],['skyFactor',shade,1],['climateA',a,4],['climateB',b,4],['coarseA',coarseA,4],['coarseB',coarseB,4]]){
    g.setAttribute(key,new THREE.BufferAttribute(data,size));
  }
  g.setIndex(idx instanceof Uint16Array?new THREE.BufferAttribute(idx,1):idx);
  g.userData.solid=idx!==triangles;
  g.computeBoundingSphere();
  return g;
}
function solid(x,z,field){
  const {positions,normals,indices}=volumeTile(x,z,field);
  const pos=new Float32Array(positions),norm=new Float32Array(normals),count=pos.length/3;
  const a=new Float32Array(count*4),b=new Float32Array(count*4),shade=new Float32Array(count),c={};
  for(let i=0;i<count;i++){
    field.sample(pos[i*3],pos[i*3+2],c);
    biomes(c,a,b,i*4);
    shade[i]=1-.42*sat(-norm[i*3+1]);
  }
  return geometry(pos,norm,indices,new Float32Array(count*3),norm,a,b,shade);
}
// Exact half-metre cells remain around volumetric features. Expand detail
// around these tiny areas too so neighbouring quads meet without cracks.
function featureDistance(x,z,features,half=0){
  let r=Infinity;
  for(let j=0;j<features.length;j++){
    const f=features[j];
    r=min(r,max(abs(x-f.x)-f.rx,abs(z-f.z)-f.rz));
  }
  return max(0,r-half);
}
function tile(x,z,step,field,features){
  if(step===.5 && featureDistance(x+4,z+4,features,4)<=0)return solid(x,z,field);
  const pos=new Float32Array(COUNT*3),norm=new Float32Array(COUNT*3),parent=new Float32Array(COUNT*3);
  const a=new Float32Array(COUNT*4),b=new Float32Array(COUNT*4),target=new Float32Array(COUNT*3);
  const shade=new Float32Array(COUNT);
  for(let j=0;j<W;j++)for(let i=0;i<W;i++)field.sample(x+(i-2)*step,z+(j-2)*step,grid[j*W+i]);
  for(let j=0;j<=N;j+=2)for(let i=0;i<=N;i+=2){
    const p=(j+2)*W+i+2;
    const nx=grid[p-2].h-grid[p+2].h,nz=grid[p-W*2].h-grid[p+W*2].h,ny=step*4;
    const q=1/sqrt(nx*nx+ny*ny+nz*nz);
    grad[p*3]=nx*q;grad[p*3+1]=ny*q;grad[p*3+2]=nz*q;
  }
  for(let j=0,k=0;j<=N;j++)for(let i=0;i<=N;i++,k++){
    const p=(j+2)*W+i+2,c=grid[p],off=(i&1)+(j&1)*W;
    const nx=grid[p-1].h-grid[p+1].h,nz=grid[p-W].h-grid[p+W].h,ny=step*2;
    const q=1/sqrt(nx*nx+ny*ny+nz*nz);
    const v=k*3,wx=x+i*step,wz=z+j*step;
    pos[v]=wx;pos[v+1]=c.h;pos[v+2]=wz;
    norm[v]=nx*q;norm[v+1]=ny*q;norm[v+2]=nz*q;
    target[v]=(grid[p-off].h+grid[p+off].h)*.5-c.h;
    target[v+1]=1/step;
    const f=sat((featureDistance(wx,wz,features)/step-41)/6);
    target[v+2]=cubic(f);
    for(let d=0;d<3;d++)parent[v+d]=(grad[(p-off)*3+d]+grad[(p+off)*3+d])*.5;
    biomes(c,a,b,k*4);
    shade[k]=1;
  }
  return geometry(pos,norm,triangles,target,parent,a,b,shade);
}

export function createTerrain(scene,{seed=7321,gentleRivers=false,mobile=false,detail=profile(mobile),vegetation=true,wx,damage}={}){
  const field=createField(seed,gentleRivers),viewer={value:new THREE.Vector2(),get scale(){return wx?.projection?.scale??1;}};
  const group=new THREE.Group(),visible=new Map(),retired=new Map();
  const reach={value:vegetation?detail.low:0};
  const mat=groundMaterial(viewer,wx,reach,grassPhase(seed)),depth=terrainDepth(viewer);
  scene.add(group);group.name='Horizons';
  const crowns=vegetation?canopyLayer({...field,seed},viewer,detail,wx,damage):null;
  let far=detail.horizon,resize=false;
  function setDetail(q){
    detail=q;far=q.horizon;resize=true;crowns?.setDetail(q);
    reach.value=vegetation?q.low:0;
  }
  let cx=Infinity,cz=Infinity,generation=0;
  let features=[];
  function rebuildFeatures(){
    features=[{x:17,z:-30,rx:23,rz:12}];
    // Multiple strokes in the same part of a sculpture share a single box.
    const bins=new Map();
    for(const e of field.history){
      const id=floor(e.x/16)+','+floor(e.z/16);
      const f=bins.get(id)||{x:floor(e.x/16)*16+8,z:floor(e.z/16)*16+8,rx:0,rz:0};
      f.rx=max(f.rx,abs(e.x-f.x)+(e.plan?.rx??e.radius)+2);
      f.rz=max(f.rz,abs(e.z-f.z)+(e.plan?.rz??e.radius)+2);
      bins.set(id,f);
    }
    features.push(...bins.values());
  }
  rebuildFeatures();
  const dispose=m=>{group.remove(m);m.geometry.dispose();};
  function update(position,dirty){
    const {x,z}=position;viewer.value.set(x,z);
    if(!dirty&&!resize&&(x-cx)**2+(z-cz)**2<1.6**2)return;
    const jump=resize||(x-cx)**2+(z-cz)**2>256*256;
    resize=false;
    cx=x;cz=z;generation++;
    if(dirty||generation===1)rebuildFeatures();
    function visit(tx,tz,s,near){
      const size=N*s,half=size*.5,mx=tx+half,mz=tz+half;
      const dx=max(0,abs(x-mx)-half),dz=max(0,abs(z-mz)-half);
      const d2=dx*dx+dz*dz;
      if(d2>far*far)return;
      const local=near.length?near.filter(f=>max(abs(mx-f.x)-f.rx,abs(mz-f.z)-f.rz)-half<47*s):near;
      // A child finishes morphing at 96 child steps. Split at 52 parent
      // steps (104 child steps), leaving room for camera movement in between.
      if(s>.5&&(d2<(52*s)**2||featureDistance(mx,mz,local,half)<24*s)){
        visit(tx,tz,s/2,local);visit(tx+half,tz,s/2,local);
        visit(tx,tz+half,s/2,local);visit(tx+half,tz+half,s/2,local);
        return;
      }
      const key=s+':'+tx+':'+tz;
      let mesh=visible.get(key);
      if(!mesh){
        mesh=retired.get(key);
        if(mesh){retired.delete(key);group.add(mesh);visible.set(key,mesh);}
      }
      if(mesh&&dirty&&max(abs(mx-dirty.x),abs(mz-dirty.z))<half+52*s+dirty.radius+20){
        // The sculpt only changes the density grid where the brush cut it.
        // On neighbouring tiles we can update the morph mask in place.
        const needsSolid=s===.5&&featureDistance(mx,mz,local,half)<=0;
        if(mesh.geometry.userData.solid!==needsSolid||
          (needsSolid&&max(abs(mx-dirty.x),abs(mz-dirty.z))<half+dirty.radius+2.5)){
          dispose(mesh);visible.delete(key);mesh=null;
        }else if(!needsSolid){
          const t=mesh.geometry.attributes.target;
          let changed=false;
          for(let iz=0,k=0;iz<=N;iz++)for(let ix=0;ix<=N;ix++,k++){
            const limit=featureDistance(tx+s*ix,tz+s*iz,local)/s;
            const value=Math.fround(cubic(sat((limit-41)/6)));
            if(t.getZ(k)===value)continue;
            t.setZ(k,value);changed=true;
          }
          if(changed){
            t.needsUpdate=true;
            mesh.userData.syncRoots?.();
          }
        }
      }
      if(!mesh){
        mesh=new THREE.Mesh(tile(tx,tz,s,field,local),mat);
        if(mesh.geometry.userData.solid&&mesh.geometry.index.count>3*1024)mesh.raycast=castSolid;
        mesh.customDepthMaterial=depth;mesh.castShadow=s<=2;
        mesh.receiveShadow=true;mesh.userData.step=s;
        visible.set(key,mesh);group.add(mesh);
      }
      if(crowns&&!mesh.userData.surveyed&&!mesh.geometry.userData.solid&&
        (abs(x-mx)+half)**2+(abs(z-mz)+half)**2>=(detail.trees*.60*.52-3)**2){
        crowns.populate(mesh,tx,tz,s);
        mesh.userData.surveyed=true;
      }
      mesh.userData.generation=generation;
    }
    if(dirty||jump){for(const m of retired.values())dispose(m);retired.clear();}
    const root=32*N;
    for(let i=floor((x-far)/root);i<=floor((x+far)/root);i++)
    for(let j=floor((z-far)/root);j<=floor((z+far)/root);j++)visit(i*root,j*root,32,features);
    for(const [key,mesh] of visible)if(mesh.userData.generation!==generation){
      visible.delete(key);group.remove(mesh);
      if(dirty||jump)mesh.geometry.dispose();else retired.set(key,mesh);
    }
    while(retired.size>(mobile?72:164)){
      const key=retired.keys().next().value;
      retired.get(key).geometry.dispose();retired.delete(key);
    }
  }
  function edit(x,y,z,radius,add,shape){
    field.edit(x,y,z,radius,add,shape);
    if(Number.isFinite(cx))update({x:viewer.value.x,z:viewer.value.y},{x,z,radius});
    return true;
  }
  function undo(){
    const e=field.undo();if(e&&Number.isFinite(cx))update({x:viewer.value.x,z:viewer.value.y},e);
    return e;
  }
  return {...field,seed,group,edit,undo,update,setDetail,fellTree:crowns?.fellTree,get revision(){return generation}};
}
