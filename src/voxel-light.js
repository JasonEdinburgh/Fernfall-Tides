import * as T from 'three';

// Approximate sky visibility and diffuse colour transfer on a camera-local
// voxel grid. World Y is the slow axis in memory (texture Z). The grid moves
// in four-cell steps to keep all three sampled mip levels fixed to the world.
export const voxelLightGLSL = `
uniform highp sampler3D ffLightGrid;
uniform vec3 ffLightOrigin, ffLightInv, ffLightEye, ffLightTint;
uniform float ffLightRange, ffLightStep;
vec3 applyVoxelLight(vec3 outgoing, vec3 albedo, vec3 p) {
  if (ffLightRange <= 0.) return outgoing;
  vec3 uv = (p - ffLightOrigin) * ffLightInv;
  float edge = max(max(abs(uv.x-.5), abs(uv.z-.5)), abs(uv.y-.5));
  float fade = (1. - smoothstep(.34, .47, edge)) *
               (1. - smoothstep(.70, 1., length(p.xz-ffLightEye.xz)/ffLightRange));
  if (fade <= 0.) return outgoing;
  vec3 stepY = vec3(0., ffLightStep * ffLightInv.y, 0.);
  vec4 overhead = textureLod(ffLightGrid, (uv + .35*stepY).xzy, 0.);
  vec4 ambient = textureLod(ffLightGrid, uv.xzy, 1.35);
  vec3 floorLight = textureLod(ffLightGrid, (uv - .65*stepY).xzy, .45).rgb;
  float shade = dot(vec2(overhead.a, ambient.a), vec2(.76,.24));
  vec3 bounce = floorLight*.48 + ambient.rgb*.36 + overhead.rgb*.16;
  return mix(outgoing, outgoing*(1. - .48*shade) + albedo*bounce*ffLightTint, fade);
}
`;

// Crown envelopes in tree-local metres: centre height, radius, vertical
// radius, diffuse RGB, peak opacity. These follow the silhouettes in flora.js.
const crowns = {
  'pine crown':     [10, 3.2, 6.3, 83,128,56,.79],
  'spruce crown':   [10, 3.2, 6.3, 66,122,67,.79],
  'canopy crown':   [9.5,5.1, 3.9,112,162,52,.76],
  'blossom crown':  [9.5,5.1, 3.9,219,121,126,.72],
  'acacia crown':   [5.8,4.6, 2.4,147,155,52,.68],
  'mangrove crown': [5.8,4.5, 2.8,100,154,52,.74],
  'palm crown':     [8.0,3.8, 2.1,110,156,58,.55],
  'cycad crown':    [8.0,3.5, 2.1,107,148,55,.63],
};
const rock = [0,0,0,134,126,108], meadow = [0,0,0,142,163,72], sand = [0,0,0,207,172,111];
const saturate = x => Math.max(0, Math.min(1,x));

export function createVoxelLight(mobile=false) {
  const N=mobile?32:48, H=mobile?24:32, S=mobile?3.5:3, layer=N*N, cells=layer*H;
  const rgba=new Uint8Array(cells*4), opacity=new Uint8Array(cells), sky=new Float32Array(cells);
  const texture=new T.Data3DTexture(rgba,N,N,H);
  texture.format=T.RGBAFormat;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  const origin=new T.Vector3(), eye=new T.Vector3(), tint=new T.Vector3();
  const uniforms={
    ffLightGrid:{value:texture}, ffLightOrigin:{value:origin}, ffLightEye:{value:eye},
    ffLightInv:{value:new T.Vector3(1/(N*S),1/(H*S),1/(N*S))},
    ffLightTint:{value:tint}, ffLightRange:{value:0}, ffLightStep:{value:S},
  };
  const stats={enabled:true,builds:0,trees:0,cells,terrainCells:0,canopyCells:0};
  // A toroidal cache avoids re-running the island generator in every column
  // on a walk. Keep the density function only for arches and sculpted areas.
  const cacheX=new Int32Array(layer),cacheZ=new Int32Array(layer);
  const heights=new Float64Array(layer),values=new Array(layer);
  let dirty=true,previousTerrain=null;
  function invalidate(){dirty=true;}
  function setEnabled(on){
    if (!on) uniforms.ffLightRange.value=0;
    if (stats.enabled!==!!on) invalidate();
    stats.enabled=!!on;
  }
  function fillTerrain(field){
    for(let z=0;z<N;z++)for(let x=0;x<N;x++){
      const gx=origin.x/S+x,gz=origin.z/S+z;
      const slot=((gz%N+N)%N)*N+(gx%N+N)%N;
      if(dirty||cacheX[slot]!==gx||cacheZ[slot]!==gz){
        const c=field.column((gx+.5)*S,(gz+.5)*S);
        cacheX[slot]=gx;cacheZ[slot]=gz;
        heights[slot]=c.h;values[slot]=c.complex?c.value:null;
      }
      const h=heights[slot],value=values[slot];
      const colour=h<1.6?sand:h>35?rock:meadow;
      for(let y=0,i=z*N+x;y<H;y++,i+=layer){
        const wy=origin.y+(y+.5)*S;
        const d=value?value(wy):h-wy;
        if(d<=-S*.5){if(!value)break;continue;}
        const surface=h-wy>S*1.25?rock:colour;
        opacity[i]=255*saturate(.5+d/S);
        rgba[4*i]=surface[3]; rgba[4*i+1]=surface[4]; rgba[4*i+2]=surface[5];
        stats.terrainCells++;
      }
    }
  }
  function fillTrees(group){
    if(!group)return;
    for(const mesh of group.children){
      const shape=crowns[mesh.name];
      if(!shape || !mesh.instanceMatrix)continue;
      const a=mesh.instanceMatrix.array, bend=mesh.name==='palm crown'?2.5:0;
      for(let k=0;k<mesh.count*16;k+=16){
        const scale=a[k+5];
        if(scale<.01)continue;
        const cx=(a[k+12]+bend*a[k]-origin.x)/S-.5;
        const cy=(a[k+13]+shape[0]*scale-origin.y)/S-.5;
        const cz=(a[k+14]+bend*a[k+2]-origin.z)/S-.5;
        const r=shape[1]*scale/S+.32, ry=shape[2]*scale/S+.32;
        if(cx+r<0 || cz+r<0 || cy+ry<0 || cx-r>=N || cz-r>=N || cy-ry>=H)continue;
        stats.trees++;
        for(let y=Math.max(0,Math.ceil(cy-ry));y<=Math.min(H-1,cy+ry);y++)
          for(let z=Math.max(0,Math.ceil(cz-r));z<=Math.min(N-1,cz+r);z++)
            for(let x=Math.max(0,Math.ceil(cx-r));x<=Math.min(N-1,cx+r);x++){
              const d=((cx-x)**2+(cz-z)**2)/(r*r)+(cy-y)**2/(ry*ry);
              if(d>=1)continue;
              const i=y*layer+z*N+x;
              if(opacity[i]>240)continue;
              opacity[i]+=(255-opacity[i])*shape[6]*Math.min(1,1.8*(1-d));
              rgba[4*i]=shape[3];rgba[4*i+1]=shape[4];rgba[4*i+2]=shape[5];
              stats.canopyCells++;
            }
      }
    }
  }
  function propagate(){
    // Integrate light downwards from a hemisphere of sky. Each slice
    // receives a filtered fraction of the sky transmitted by the last.
    for(let y=H-1;y>=0;y--)for(let z=0;z<N;z++)for(let x=0;x<N;x++){
      const i=y*layer+z*N+x, above=i+layer;
      let incoming=1;
      if(y<H-1){
        incoming=(x===0 || z===0 || x===N-1 || z===N-1) ? sky[above] :
          .52*sky[above]+.12*(sky[above-1]+sky[above+1]+sky[above-N]+sky[above+N]);
      }
      const reflected=incoming*opacity[i]/255;
      sky[i]=incoming-reflected;
      const j=4*i;
      rgba[j]*=reflected;rgba[j+1]*=reflected;rgba[j+2]*=reflected;
      rgba[j+3]=255*(1-incoming);
    }
  }
  function update(position,terrain,group,wx={}){
    if(!stats.enabled)return false;
    if(previousTerrain!==terrain){dirty=true;previousTerrain=terrain;}
    eye.copy(position);
    const day=saturate(wx.day??1), warm=saturate(wx.warm??0);
    const power=(.055+.59*day)*(1-.55*saturate(wx.cover??0));
    tint.set(power*(.8+.32*day+.32*warm),power*(.86+.12*day-.16*warm),power*(1.3-.48*day-.32*warm));
    const x=(4*Math.round(position.x/(4*S))-N/2)*S;
    const y=(4*Math.round(position.y/(4*S))-H/2)*S;
    const z=(4*Math.round(position.z/(4*S))-N/2)*S;
    if(!dirty && x===origin.x && y===origin.y && z===origin.z)return false;
    origin.set(x,y,z);
    stats.terrainCells=stats.canopyCells=stats.trees=0;
    opacity.fill(0);rgba.fill(0);
    fillTerrain(terrain);
    fillTrees(group);
    propagate();
    texture.needsUpdate=true;
    uniforms.ffLightRange.value=(N*.5-5)*S;
    stats.builds++;
    dirty=false;
    return true;
  }
  return {uniforms,stats,setEnabled,invalidate,update,dispose:()=>texture.dispose()};
}
