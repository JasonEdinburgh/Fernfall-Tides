import * as T from 'three';
import {coreFraction} from './earthworks.js';

// The guides only draw in the colour pass. In particular a grading plane
// remains visible inside a hill and never changes the water or picking depth.
export function createAreaPreview(scene,terrain){
  const {min,max,ceil,abs,hypot,sin,cos,PI}=Math;
  const group=new T.Group();
  group.name='Earthworks · survey guides';
  group.visible=false;
  group.renderOrder=30;
  scene.add(group);
  const dye=hex=>new T.Color(hex);
  const amber=dye(0xffbf39),honey=dye(0xffe988),mint=dye(0x24f6d5);
  const ice=dye(0xacfff2),ink=dye(0x11342b),white=dye(0xffffeb);
  const blue=dye(0x339cff),sky=dye(0xa6e1ff);
  const options={transparent:true,vertexColors:true,depthTest:false,depthWrite:false,
    toneMapped:false,fog:false,side:T.DoubleSide};

  // Reuse two buffers during an entire drag. Bound the number of segments
  // on long edges so the amount of preview work is independent of map size.
  function layer(lines,capacity){
    const geo=new T.BufferGeometry();
    const pos=new T.BufferAttribute(new Float32Array(3*capacity),3).setUsage(T.DynamicDrawUsage);
    const tint=new T.BufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',pos);geo.setAttribute('color',tint);
    const object=lines?new T.LineSegments(geo,new T.LineBasicMaterial(options)):
      new T.Mesh(geo,new T.MeshBasicMaterial(options));
    object.material.forceSinglePass=true;
    object.frustumCulled=false;object.renderOrder=lines?32:31;
    group.add(object);
    let n=0;
    function vertex(p,c,a){
      pos.setXYZ(n,p[0],p[1],p[2]);tint.setXYZW(n++,c.r,c.g,c.b,a);
    }
    return {vertex,commit(){
      geo.setDrawRange(0,n);object.visible=n>0;
      for(const attr of [pos,tint]){
        attr.clearUpdateRanges();
        if(n){attr.addUpdateRange(0,attr.itemSize*n);attr.needsUpdate=true;}
      }
      n=0;
    }};
  }
  const faces=layer(false,4608),lines=layer(true,1024);
  const line=(a,b,c,alpha=1)=>{lines.vertex(a,c,alpha);lines.vertex(b,c,alpha)};
  function quad(a,b,c,d,colour,alpha){
    for(const p of [a,b,c,a,c,d])faces.vertex(p,colour,alpha);
  }
  function edge(a,b,width,colour,alpha){
    const dx=b[0]-a[0],dz=b[2]-a[2],d=hypot(dx,dz);
    if(d<1e-6)return;
    const k=width*.5/d;
    const side=(p,s)=>[p[0]-s*dz*k,p[1],p[2]+s*dx*k];
    quad(side(a,1),side(b,1),side(b,-1),side(a,-1),colour,alpha);
  }
  function handle(x,y,z,r,colour){
    const n=28;
    const at=(i,t)=>[x+r*t*cos(i*2*PI/n),y,z+r*t*sin(i*2*PI/n)];
    for(let i=0;i<n;i++){
      quad(at(i,0),at(i,1),at(i+1,1),at(i+1,0),ink,.85);
      quad(at(i,.61),at(i,.88),at(i+1,.88),at(i+1,.61),colour,1);
      quad(at(i,0),at(i,.28),at(i+1,.28),at(i+1,0),white,1);
    }
  }
  let key='';
  function finish(){faces.commit();lines.commit();group.visible=true;}
  function hide(){group.visible=false;key='';}
  function anchor(x,y,z){
    const next='a/'+x+'/'+y+'/'+z;
    if(key===next)return;
    key=next;
    handle(x,y+.06,z,.53,honey);
    for(let i=0;i<4;i++){
      const tip=r=>[x+cos(i*PI/2)*r,y+.06,z+sin(i*PI/2)*r];
      edge(tip(.52),tip(.78),.12,ink,.88);
      line(tip(.5),tip(.78),white);
    }
    finish();
  }
  // Follow the current surface, including the two sides of a ridge. The
  // dashed inner ring marks full strength, the narrow outline the last
  // point of the taper. Guide vertices never enter the terrain picker.
  function circle({x,y,z},kind,radius){
    const next=[kind,x,z,radius,terrain.revision].join('/');
    if(key===next&&group.visible)return;
    key=next;
    const wash=kind==='raise'?amber:kind==='lower'?blue:mint;
    const light=kind==='raise'?honey:kind==='lower'?sky:ice;
    const n=64,stroke=max(.055,radius*.012);
    const centre=[x,y+.05,z];
    let inner=Array(n).fill(centre);
    for(const fraction of [.32,coreFraction,.82,1]){
      const outer=[];
      for(let i=0;i<n;i++){
        const angle=i*2*PI/n;
        const a=x+cos(angle)*radius*fraction,b=z+sin(angle)*radius*fraction;
        outer.push([a,terrain.height(a,b)+.05,b]);
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n,a=outer[i],b=outer[j];
        quad(inner[i],inner[j],b,a,wash,fraction<=coreFraction?.18:fraction===1?.04:.11);
        if(fraction===1){
          edge(a,b,stroke*2.7,ink,.65);
          edge(a,b,stroke,light,1);
          line(a,b,light);
        }else if(fraction===coreFraction&&i%2===0){
          edge(a,b,stroke*1.35,ink,.45);
          line(a,b,white,.94);
        }
      }
      inner=outer;
    }
    handle(x,y+.07,z,min(.56,radius*.085),light);
    finish();
  }
  function show(entry){
    const [,top,,,,s]=entry;
    const {ax,az,bx,bz,kind,width}=s;
    const next=[ax,az,bx,bz,kind,width,top,terrain.history?.length].join('/');
    if(key===next)return;
    key=next;
    const level=kind==='level',wall=kind==='wall',rim=kind==='rim';
    const lower=kind==='lower';
    const wash=level?mint:lower?blue:amber,light=level?ice:lower?sky:honey;
    const dx=bx-ax,dz=bz-az,len=hypot(dx,dz);
    const u=wall&&len?dx/len:1,v=wall&&len?dz/len:0;
    const ox=(ax+bx)/2,oz=(az+bz)/2;
    const r=width*.5;
    const rx=wall?len/2+r:abs(dx)/2+(rim?r:0);
    const rz=wall?r:abs(dz)/2+(rim?r:0);
    const frame=rim&&rx>width&&rz>width;
    const point=(x,z)=>[ox+u*x-v*z,top,oz+v*x+u*z];
    const ring=(x,z)=>[point(-x,-z),point(x,-z),point(x,z),point(-x,z)];
    const outer=ring(rx,rz),inner=frame?ring(rx-width,rz-width):null;
    const rings=frame?[outer,inner]:[outer];
    const stroke=max(.08,min(.23,max(rx,rz)*.011));

    // Sample existing footing along each edge so a guide crossing the
    // stream, an earlier ramp or a cliff also shows the change in height.
    for(const pts of rings)for(let k=0;k<4;k++){
      const a=pts[k],b=pts[(k+1)%4],x=b[0]-a[0],z=b[2]-a[2];
      const n=min(48,max(1,ceil(hypot(x,z))));
      let end,foot;
      for(let i=0;i<=n;i++){
        const px=a[0]+x*i/n,pz=a[2]+z*i/n,h=terrain.height(px,pz);
        const p=[px,top,pz],g=[px,level?h:lower?max(top,h):min(top,h),pz];
        if(i){
          quad(end,foot,g,p,wash,.135);
          line(foot,g,light,.53);
        }else{
          line(g,p,white,.94);
          const d=stroke*.45;
          quad([px-d,g[1],pz],[px+d,g[1],pz],[px+d,top,pz],[px-d,top,pz],light,.73);
        }
        end=p;foot=g;
      }
    }
    if(frame){
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        quad(outer[i],outer[j],inner[j],inner[i],wash,.29);
      }
    }else{
      quad(...outer,wash,.25);
      if(!wall&&!rim){
        const step=max(2,ceil(max(rx,rz)/12));
        for(let x=-rx+step;x<rx-.2;x+=step)line(point(x,-rz),point(x,rz),light,.37);
        for(let z=-rz+step;z<rz-.2;z+=step)line(point(-rx,z),point(rx,z),light,.37);
      }
    }
    for(const pts of rings)for(let i=0;i<4;i++){
      const a=pts[i],b=pts[(i+1)%4];
      edge(a,b,stroke*2.35,ink,.53);
      edge(a,b,stroke,light,.96);line(a,b,light,.94);
    }
    const size=max(.32,min(.62,max(rx,rz)*.047));
    handle(ax,top,az,size,light);handle(bx,top,bz,size*1.16,white);
    finish();
  }
  return {show,anchor,circle,hide};
}
