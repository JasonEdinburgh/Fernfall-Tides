import {createClimate} from './climate.js';
import {compileArea,coverage,distanceToPlan,smoothTarget} from './earthworks.js';
const {floor, min, max, abs, sqrt, sin} = Math;
const sat = x => min(1, max(0, x));
const cubic = t => t*t*(3 - 2*t);
const smooth = (a,b,x) => cubic(sat((x-a)/(b-a)));
const mix = (a,b,t) => a+(b-a)*t;

// A wrapping lattice lets the same noise function generate both large-scale
// landforms and a tiny tileable texture without loading external image files.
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


// Coordinates in metres. Broad elliptical landforms are warped independently of
// the small-scale erosion so that changing the seed preserves the major sights.
const massifs = [
  [-32,-55,19,21,45], [-50,-43,14,17,30], [-14,-64,13,22,32], [-56,-22,13,12,23],
  [-37,-23,10,16,19], [-46,1,13,17,17], [-68,14,11,23,20], [-52,38,14,18,11],
  [13,-73,21,14,18], [45,-49,17,28,30], [65,-39,15,20,19], [49,-16,11,15,19],
  [49,13,9,17,11], [58,31,9,10,12], [43,54,13,19,14], [13,68,16,13,9],
  [-20,72,16,13,13], [-90,-57,8,7,23],[-99,-52,5,4,14],[80,-65,8,12,29],
  [86,-51,6,5,16], [97,-31,5,8,20], [90,32,8,9,15], [-79,62,7,9,22],
  [-87,68,5,4,12],[61,82,10,6,17],[53,88,4,5,10],[-28,-101,14,9,24],
  [3,-97,8,7,18],[-18,101,9,7,22],[-86,-5,9,7,22],
  [-5,-29,7,10,10],[-8,-18,4,5,4],[32,-23,9,7,10],[34,-16,5,6,6]
];

function shape(noise,x,z) {
  const a = noise(.045*x,.045*z), b = noise(.082*x+63,.082*z);
  const c = noise(.155*x,.155*z), d = noise(.32*x,.32*z);
  const u=x+6*a+2*b+.79*c+.29*d;
  const v=z+6*noise(.038*x,.038*z+70)+2*noise(.077*x,.077*z)+.8*b+.32*d;
  const shelf=74-sqrt(u*u+v*v*.81);
  const lake=sqrt((x-3+2*a)**2 + (z+2*b)**2*1.1)-27;
  let h=max(-7,min(4.5+.85*a+.65*b+.26*c+.14*d,shelf*.39,lake*.35));
  let rock=0;
  for(let i=0;i<massifs.length;i++) {
    const [cx,cz,rx,rz,rise]=massifs[i];
    const px=u-cx,pz=v-cz;
    if(abs(px)>=rx||abs(pz)>=rz) continue;
    const q=(px/rx)**2+(pz/rz)**2;
    if(q<1) rock=max(rock, rise*(1-q**1.5)**.77);
  }
  h+=rock*(.965+.104*b+.049*c+.025*d-.16*abs(noise(u*.14,v*.14)));
  // Keep the passage under the stone span open to the outer sea.
  const channel=abs(x-17+(z+30)*.23+2*b+.5*c);
  h=mix(h,min(h,-3.3+.38*b+.2*c),smooth(16,6.8,channel)*smooth(-11,-28,z));
  // A low headland bends into the lagoon at the starting overlook.
  const meadow=smooth(24,7,abs(x+16))*smooth(2,15,z)*smooth(40,23,z);
  h=max(h,-4+meadow*7.4+.5*a+.28*b+.09*d);
  const bluff=smooth(26,7,abs(x))*smooth(18,27,z)*smooth(67,50,z);
  h=mix(h,min(6.6,(z-25.6)*.4)+.44*a+.26*b+.1*c,bluff);
  const fall=smooth(11,3,abs(x+19))*smooth(-23,-26.1,z)*smooth(-54,-33,z);
  h=mix(h,18+(.51*a+.27*c)*smooth(2,5,abs(x+19)),fall);
  // The river lips over the ledge here. Leave a shallow rock chute beneath
  // the top of the free-falling sheet instead of cutting through the water.
  h-=.72*smooth(4.3,2.4,abs(x+19))*smooth(-27.1,-26.1,z)*smooth(-24,-25.5,z);
  const cove=sqrt((x+19+.63*b+.43*d)**2+(.71*(z+21))**2);
  h=mix(h,min(h,-3.3+.34*c+.13*d),smooth(10.5,4.35,cove)*smooth(-25.4,-23.3,z));
  return min(h,58);
}



// One deterministic geological recipe, with a separate layer of brush strokes.
// A future painted height or climate guide belongs in sample(), before column().
export function createField(seed,gentleRivers=false) {
  const climate=createClimate(seed,gentleRivers),noise=makeNoise(seed);
  const history=[], buckets=new Map(), B=16;
  const key=(i,j)=>i+','+j;
  const at=(x,z)=>buckets.get(key(floor(x/B),floor(z/B)));
  const arch=(x,z)=>abs(x-17)<22&&abs(z+30)<11;
  function sample(x,z,out={}){
    const c=climate(x,z,out);
    if(x*x+z*z<132*132){
      const blend=smooth(132,100,sqrt(x*x+z*z));
      c.h=mix(c.h,shape(noise,x,z),blend);
      c.home=blend;
      c.forest=mix(c.forest,.72,blend);
    }
    return c;
  }
  function column(x,z) {
    let h=sample(x,z).h;
    let lo=h,hi=h,local,topY;
    const ax=x-17,az=z+30-.17*ax;
    const span=arch(x,z);
    if(span){lo=min(h,-5);hi=max(h,30);}
    const list=at(x,z);
    if(list)for(const e of list){
      if(e.plan){
        if(e.plan.kind==='wall'||e.plan.kind==='rim'){
          // A steep diagonal height step on a half-metre lattice makes
          // teeth. Intersect the actual sloping side planes with every
          // voxel instead, keeping one sample of air past the footprint.
          const d=distanceToPlan(e.plan,x,z),skirt=e.plan.skirt;
          if(d>=skirt+.8)continue;
          const old=topY??(local||span?surfaceBefore():h);
          if(old>=e.y)continue;
          const top=e.y,base=old-.5;
          (local??=[]).push({base,top,d,skirt,batter:skirt/(top-old)});
          topY=top-(top-old)*min(1,max(0,d/skirt));
          lo=min(lo,base);hi=max(hi,top+.5);
          continue;
        }
        const w=coverage(e.plan,x,z);
        if(w===0)continue;
        const old=topY??(local||span?surfaceBefore():h);
        const next=e.smooth?mix(old,e.smooth(x,z),.72):
          e.plan.kind==='level'?e.y:e.plan.kind==='lower'?min(old,e.y):max(old,e.y);
        const top=w===1?next:mix(old,next,w);
        if(abs(top-old)<1e-8)continue;
        topY=top;
        if(!span&&!local){
          // A single-valued column stays simple. It can still be tunnelled
          // with the ordinary brush and uses the same water/mesh queries.
          h=lo=hi=top;
        }else{
          // Rewrite the surface but keep deeper openings. When grading down
          // through a cave, leave a half-metre cap supporting the new lot.
          const base=min(old,top)-.5;
          (local??=[]).push({base,top});
          lo=min(lo,base-.5);hi=max(hi,top+.5);
        }
        continue;
      }
      const radial=(x-e.x)**2+(z-e.z)**2;
      if(radial>(e.radius+1)**2)continue;
      topY=undefined;
      lo=min(lo,e.y-e.radius-1);hi=max(hi,e.y+e.radius+1);
      (local??=[]).push({e,radial});
    }
    const complex=!!(span||local);
    function surfaceBefore(){
      // Only needed for an overhang, tunnel or a previous spherical edit.
      // value() here includes exactly the edits preceding the current one.
      let a=hi+.5;
      for(let b=hi;b>=lo-.5;b-=.25){
        if(value(b)>0){
          let left=b,right=a;
          for(let i=0;i<15;i++){
            const mid=(left+right)*.5;
            if(value(mid)>0)left=mid;else right=mid;
          }
          return (left+right)*.5;
        }
        a=b;
      }
      return h;
    }
    function value(y){
      let val=h-y;
      if(span){
        const wobble=.9*noise(x*.21,y*.21)+.53*noise(z*.35,y*.35)+.2*noise(x*.55,y*.6);
        const outer=1-(ax/18)**2-((y-5)/20)**2-(az/7)**2;
        const inner=1-(ax/10)**2-(max(0,y-3)/15)**2-(max(0,abs(az)-6)/5.5)**2;
        val=max(val,outer*6+wobble);
        val=mix(val,min(val,max(-inner*5+wobble+.68*sin(.42*y+x*.35),-3.1-y)),smooth(11,7,abs(z+30)));
      }
      if(local)for(let k=0;k<local.length;k++){
        const {e,radial}=local[k];
        if(!e){
          const {base,top,d,skirt,batter}=local[k];
          if(d===undefined)val=min(max(val,y-base),top-y);
          else val=max(val,min(y-base,top-y,min(skirt,(top-y)*batter)-d));
          continue;
        }
        if(abs(y-e.y)>e.radius+1)continue;
        const d=sqrt(radial+(y-e.y)**2);
        if(d>e.radius+1)continue;
        val=e.add?max(val,e.radius-d):min(val,d-e.radius);
      }
      return val;
    }
    return {h,lo,hi,complex,value,topY};
  }
  function density(x,y,z){
    return arch(x,z)||at(x,z)?column(x,z).value(y):sample(x,z).h-y;
  }
  function normal(x,y,z){
    let a=density(x-.5,y,z)-density(x+.5,y,z);
    let b=density(x,y-.5,z)-density(x,y+.5,z);
    let c=density(x,y,z-.5)-density(x,y,z+.5);
    const r=1/(Math.hypot(a,b,c)||1);
    return [a*r,b*r,c*r];
  }
  // Start below an overhang to find the tunnel floor rather than its roof.
  function ground(x,z,ceiling=Infinity){
    if(!arch(x,z)&&!at(x,z))return min(ceiling,sample(x,z).h);
    const col=column(x,z);
    if(!col.complex)return min(ceiling,col.h);
    if(col.topY!==undefined&&col.topY<=ceiling)return col.topY;
    let y=min(ceiling,col.hi+.5), above=col.value(y);
    if(above>0)return y;
    for(let k=Math.ceil(y*2)-1;k>=floor(col.lo*2)-2;k--){
      const below=col.value(k*.5);
      if(below>=0)return mix(k*.5,y,below/(below-above||1));
      above=below;y=k*.5;
    }
    return col.lo;
  }
  function index(e,remove){
    const rx=(e.plan?.rx??e.radius)+1,rz=(e.plan?.rz??e.radius)+1;
    for(let a=floor((e.x-rx)/B);a<=floor((e.x+rx)/B);a++)
    for(let b=floor((e.z-rz)/B);b<=floor((e.z+rz)/B);b++){
      const id=key(a,b), list=buckets.get(id)||[];
      if(e.replaces)list[list.length-1]=remove?history.at(-1):e;
      else if(remove)list.pop();
      else list.push(e);
      if(list.length)buckets.set(id,list);else buckets.delete(id);
    }
  }
  function edit(x,y,z,radius,add,shape){
    const e={x,y,z,radius,add};
    if(shape){
      e.shape=shape;e.plan=compileArea(shape);
      if(shape.round){
        if(shape.kind==='smooth')e.smooth=smoothTarget(e,ground);
        // Repeated presses on the same circle move one terrace. Apply
        // the latest target to the original ground, otherwise each pass
        // would blend the rim again and turn a gradual slope into a lip.
        // Only the query index replaces the last stroke. Undo and saved
        // copies still have every press in chronological order.
        const prev=history.at(-1);
        e.replaces=prev?.shape?.round&&prev.shape.kind===shape.kind&&
          x===prev.x&&z===prev.z&&radius===prev.radius&&
          (shape.kind==='raise'&&y>=prev.y||shape.kind==='lower'&&y<=prev.y||
           shape.kind==='level'&&y===prev.y);
      }
    }
    history.push(e);index(e,false);return true;
  }
  function undo(){
    if(!history.length)return false;
    const e=history.pop();index(e,true);return e;
  }
  return {gentleRivers,sample,ground,height:(x,z)=>ground(x,z),density,normal,column,edit,undo,history,buckets,
    hasEdits:(x,z)=>!!at(x,z)||arch(x,z)};
}
