import {DataTexture,RepeatWrapping,Vector3} from 'three';

// Each world-space texel holds the lay of the stems (RG), ground elevation
// (B), and how hard they have been pressed (A). All grass models sample the
// same field at their roots, even when their streaming cells are rebuilt.
export function createGrassTrail(mobile=false){
  const n=mobile?128:256,step=mobile?.625:.5,half=n/2,mask=n-1;
  const data=new Uint8Array(4*n*n);
  const texture=new DataTexture(data,n,n);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.needsUpdate=true;
  const bounds=new Vector3();
  const uniforms={grassPress:{value:texture},pressWindow:{value:bounds}};
  const index=(i,j)=>4*((j&mask)*n+(i&mask));
  let cx=0,cz=0,px,py,pz,elapsed=0;

  // The texture wraps at fixed world coordinates. Clear only the strips
  // that have just entered the window, so a long run cannot echo ahead.
  function slide(x,z){
    const u=Math.floor(x/step),v=Math.floor(z/step);
    if(Math.abs(cx-u)>=n||Math.abs(cz-v)>=n)data.fill(0);
    else {
      for(let i=Math.min(cx,u)-half;i<Math.max(cx,u)-half;i++)
        for(let j=0;j<n;j++)data[index(i,j)+3]=0;
      for(let j=Math.min(cz,v)-half;j<Math.max(cz,v)-half;j++){
        const row=index(0,j);
        data.fill(0,row,row+4*n);
      }
    }
    cx=u;cz=v;bounds.set(cx*step,cz*step,1/(step*n));
  }

  function sweep({x,y,z,speed}){
    if(px===undefined){px=x;py=y;pz=z;return false;}
    const dx=x-px,dz=z-pz,d=Math.hypot(dx,dz);
    if(d<.28)return false;
    // Reset on a map jump rather than joining two unrelated tracks.
    if(d>3||Math.abs(y-py)>2){px=x;py=y;pz=z;return false;}
    slide(x,z);
    const run=Math.min(1,speed/15),width=1.27+.79*run;
    const i0=Math.floor((Math.min(x,px)-width)/step),i1=Math.floor((Math.max(x,px)+width)/step);
    const j0=Math.floor((Math.min(z,pz)-width)/step),j1=Math.floor((Math.max(z,pz)+width)/step);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const u=(i+.5)*step-px,v=(j+.5)*step-pz;
      const along=Math.max(0,Math.min(1,(u*dx+v*dz)/(d*d)));
      const r=Math.hypot(u-dx*along,v-dz*along);
      const pressure=Math.round(Math.min(1,(width-r)*1.14)*(173+82*run));
      const k=index(i,j);
      if(pressure<=0||pressure<data[k+3])continue;
      // Stems on the outside of each footprint fan out to either side.
      const side=.54*(v*dx-u*dz)/(d*width);
      const scale=127/(d*Math.sqrt(1+side*side));
      data[k]=Math.round(127.5+scale*(dx-side*dz));
      data[k+1]=Math.round(127.5+scale*(dz+side*dx));
      data[k+2]=Math.max(0,Math.min(255,Math.round(py+(y-py)*along)));
      data[k+3]=pressure;
    }
    px=x;py=y;pz=z;
    return true;
  }

  function update(actor,dt){
    if(!(dt>0))return;
    let dirty=false;
    // Flexible blades slowly spring back. Stop refreshing the texture
    // entirely when the last stem has recovered.
    if(bounds.z){
      elapsed+=dt;
      const fade=Math.floor(elapsed*10);
      if(fade>=2){
        elapsed-=fade*.1;
        let live=0;
        for(let k=3;k<data.length;k+=4)if(data[k]){
          data[k]=Math.max(0,data[k]-fade);
          live|=data[k];
        }
        if(!live)bounds.z=0;
        dirty=true;
      }
    }
    if(actor&&actor.speed>3.7&&!actor.air&&!actor.fall&&!actor.swimming){
      if(sweep(actor))dirty=true;
    }else px=undefined;
    if(dirty)texture.needsUpdate=true;
  }
  return {update,uniforms};
}
