// Layered water. Metres, seconds and cubic metres.
// An interval is one continuous opening above a floor. A bridge can have
// one interval under the deck and a second one above it, without a leak.
const {abs,min,max,floor}=Math;
export const flowStep=1/60;
const dt=flowStep;
function span(bottom,top){
  return {floor:bottom,ceiling:top,depth:0,head:bottom,delta:0,out:0,scale:1,vx:0,vz:0};
}
export function scan(c){
  if(!c.complex)return [span(c.h,Infinity)];
  const spans=[];
  let low=floor(c.lo*4)/4-.25,solid=c.value(low)>0,start=null;
  for(let y=low+.25;y<c.hi+.51;y+=.25){
    const next=c.value(y)>0;
    if(next!==solid){
      let a=y-.25,b=y;
      for(let n=0;n<12;n++){
        const mid=(a+b)/2;
        if((c.value(mid)>0)===solid)a=mid;else b=mid;
      }
      // A neighbouring edit can make a column complex without changing
      // the original bed. Preserve its exact height to avoid tiny waves.
      const root=c.h>=a&&c.h<=b&&c.value(c.h)===0?c.h:(a+b)/2;
      if(solid)start=root;
      else if(start!==null&&root-start>.004)spans.push(span(start,root));
      solid=next;
    }
  }
  spans.push(span(start??c.h,Infinity));
  return spans;
}
const overlap=(a,b)=>min(a.ceiling,b.ceiling)-max(a.floor,b.floor);
// All grid cells have the same area, so summing the displaced depths is
// enough. Sweep upward from the lowest surface. A cell joins at its current
// level and leaves when it reaches a roof. Only a fully enclosed component
// needs the pressure storage used by tick().
function fillSurfaces(targets,depth,cap=true){
  const events=[];
  for(const s of targets){
    const level=s.floor+s.depth;
    if(cap&&level>=s.ceiling)continue;
    events.push({h:level,change:1});
    if(cap&&s.ceiling<Infinity)events.push({h:s.ceiling,change:-1});
  }
  events.sort((a,b)=>a.h-b.h);
  let count=0,line=0;
  for(const {h,change} of events){
    const needed=(h-line)*count;
    if(count&&needed>=depth){line+=depth/count;depth=0;break;}
    depth-=needed;line=h;count+=change;
  }
  if(count){line+=depth/count;depth=0;}
  if(events.length)for(const s of targets){
    const level=cap?min(line,s.ceiling):line;
    s.depth+=max(0,level-(s.floor+s.depth));
  }
  if(cap&&depth>1e-10)fillSurfaces(targets,depth,false);
}
export function createFlow(terrain,{minX=-12,minZ=18,nx=48,nz=48,step=.5,sea=0,
    inherit=[],columnAt=terrain.column}={}){
  const area=step*step,cells=[],edges=[],list=[],wetEdges=[];
  const X=i=>minX+(i+.5)*step,Z=j=>minZ+(j+.5)*step;
  const ix=x=>floor((x-minX)/step),iz=z=>floor((z-minZ)/step);
  const valid=(i,j)=>i>=0&&j>=0&&i<nx&&j<nz;
  function spans(x,z){const i=ix(x),j=iz(z);return valid(i,j)?cells[i+j*nx]:[];}
  let exchange=0,elapsed=0,quiet=0,awake=true,revision=0;
  const channels=[];
  // Growing a region changes its outer edge. Carry all old openings and
  // their water over before sampling any new ground. Every grid is aligned.
  for(const old of inherit){
    const dx=(old.minX-minX)/step,dz=(old.minZ-minZ)/step;
    for(let j=0;j<old.nz;j++)for(let i=0;i<old.nx;i++)
      cells[i+dx+(j+dz)*nx]=old.cells[i+j*old.nx];
    exchange+=old.exchange;
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const k=i+j*nx,outer=i===0||j===0||i===nx-1||j===nz-1;
    if(cells[k]&&!outer)continue;
    const c=columnAt(X(i),Z(j)),s=cells[k]??scan(c);
    // Sea-level water under an arch occupies the lower opening. Do not
    // initialise the space above a bridge or a buried cavity under the bed.
    const ocean=sea!==null&&c.h<sea&&s.find(v=>v.floor<sea&&sea<=v.ceiling);
    if(ocean&&!cells[k])ocean.depth=sea-ocean.floor;
    if(ocean&&outer)channels.push(k);
    cells[k]=s;
  }
  function connect(a,b,axis){
    for(const l of a)for(const r of b){
      const bottom=max(l.floor,r.floor),top=min(l.ceiling,r.ceiling);
      if(top-bottom>.006)edges.push({l,r,bottom,top,axis,q:0,transfer:0});
    }
  }
  function rebuild(){
    list.length=edges.length=wetEdges.length=0;
    for(let k=0;k<cells.length;k++){
      const c=cells[k];
      for(const s of c)list.push(s);
      if(k%nx)connect(cells[k-1],c,0);
      if(k>=nx)connect(cells[k-nx],c,1);
    }
    awake=true;quiet=0;revision++;
  }
  rebuild();
  // A large terrace can replace thousands of wet cells at once. Visit each
  // formerly connected body of water once, even when it meets several cuts.
  function displaceArea(before,extra){
    const displaced=new Map(extra.map(e=>[e.prev,e.left]));
    const visited=new Set(),pending=[];
    for(const {i,j,prev} of extra){
      if(visited.has(prev))continue;
      const queue=[{k:i+j*nx,s:prev}],targets=new Set();
      visited.add(prev);
      let total=0;
      for(let q=0;q<queue.length;q++){
        const {k,s}=queue[q];
        const top=min(s.ceiling,s.floor+s.depth);
        total+=displaced.get(s)??0;
        // A surviving void must overlap the water itself. Overlap with just
        // the air above it would put displaced water on top of a new wall.
        for(const t of cells[k])
          if(min(top,t.ceiling)>max(s.floor,t.floor))targets.add(t);
        const visit=u=>{
          for(const t of before[u]){
            if(!t.depth||visited.has(t))continue;
            const sill=max(s.floor,t.floor);
            if(min(top,t.ceiling,t.floor+t.depth)<=sill||overlap(s,t)<=.006)continue;
            visited.add(t);queue.push({k:u,s:t});
          }
        };
        if(k%nx)visit(k-1);if(k%nx<nx-1)visit(k+1);
        if(k>=nx)visit(k-nx);if(k<cells.length-nx)visit(k+nx);
      }
      // When the whole body became rock, keep the old fallback local. Use
      // a remaining opening in its footprint before displacing upward.
      if(!targets.size)for(const {k,s} of queue)if(displaced.has(s))
        targets.add(cells[k].find(t=>overlap(s,t)>.004)??cells[k].at(-1));
      pending.push({targets,total});
    }
    // Unedited columns are shared by before and cells. Defer writes until
    // every traversal has observed the original waterline.
    for(const {targets,total} of pending)fillSurfaces(targets,total);
  }
  // Re-sample only columns touched by a terrain stamp. Keep wet volume
  // where the old and new voids overlap and displace the remainder locally.
  function refresh(x,z,radius,areaEdit=false){
    const r=radius+.4;
    const i0=max(0,ix(x-r)),i1=min(nx-1,ix(x+r)),j0=max(0,iz(z-r)),j1=min(nz-1,iz(z+r));
    if(i1<i0||j1<j0)return;
    const extra=[],before=cells.slice();
    let changed=false;
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      if((X(i)-x)**2+(Z(j)-z)**2>r*r)continue;
      const k=i+j*nx,c=scan(terrain.column(X(i),Z(j))),old=cells[k];
      if(c.length===old.length&&c.every((s,n)=>abs(s.floor-old[n].floor)<.0001&&
        (s.ceiling===old[n].ceiling||abs(s.ceiling-old[n].ceiling)<.0001)))continue;
      cells[k]=c;changed=true;
      for(const prev of old){
        if(!prev.depth)continue;
        let left=prev.depth;
        const level=min(prev.ceiling,prev.floor+prev.depth);
        for(const s of c){
          const keep=max(0,min(s.ceiling,level)-max(s.floor,prev.floor));
          s.depth+=keep;left-=keep;
        }
        if(left>1e-10)extra.push({i,j,prev,left});
      }
    }
    if(!changed)return;
    if(areaEdit&&extra.length>64){
      displaceArea(before,extra);
      rebuild();return;
    }
    for(const {i,j,prev,left} of extra){
      // Follow the former open path to the nearest place this water can
      // still occupy. Do not pour it over the new dam or through a roof.
      const level=min(prev.ceiling,prev.floor+prev.depth);
      const queue=[{k:i+j*nx,span:prev}],visited=new Set([prev]);
      let best=null,low=Infinity,stop=Infinity;
      for(let q=0;q<queue.length&&q<stop;q++){
        const {k,span:old}=queue[q];
        for(const s of cells[k]){
          if(overlap(s,old)<=.004)continue;
          const h=s.floor+s.depth;
          if(h<low){best=s;low=h;}
          if(s.floor<level&&h<=level+.15)stop=min(stop,queue.length);
        }
        if(stop<Infinity)continue;
        const visit=u=>{
          for(const other of before[u]){
            if(visited.has(other)||overlap(old,other)<=.004||other.floor>level+.01)continue;
            visited.add(other);queue.push({k:u,span:other});
          }
        };
        if(k%nx)visit(k-1);if(k%nx<nx-1)visit(k+1);
        if(k>=nx)visit(k-nx);if(k<cells.length-nx)visit(k+nx);
      }
      // If the entire old volume was turned to rock there is no solution
      // with incompressible water. For this sandbox only, displace it upward.
      (best??cells[i+j*nx].at(-1)).depth+=left;
    }
    rebuild();
  }
  // An edge carries signed discharge per metre of width. A completely
  // flooded tunnel stores a little compression, so it transmits pressure
  // to the other end. This is a gameplay approximation, not trapped air.
  function tick(){
    if(!awake)return false;
    const unit=dt/step;
    for(let i=0;i<list.length;i++){
      const s=list[i],h=s.floor+s.depth;
      s.head=h+3*max(0,h-s.ceiling);
      s.delta=s.out=s.vx=s.vz=0;
    }
    let count=0;
    for(let i=0;i<edges.length;i++){
      const e=edges[i],a=e.l,b=e.r,base=e.bottom;
      const da=max(0,a.head-base),db=max(0,b.head-base);
      if(da===0&&db===0){e.q=0;continue;}
      const aperture=min(.64,e.top-base,max(da,db));
      const q=e.q*.964+9.81*unit*aperture*(da-db);
      // A low opening cannot siphon water below its sill.
      const source=q>0?a:b;
      const available=max(0,source.floor+source.depth-base);
      const f=min(available,abs(q)*unit,4.8*aperture*unit);
      if(f<1e-12){e.q=0;continue;}
      source.out+=f;e.transfer=q>0?f:-f;wetEdges[count++]=e;
    }
    for(let i=0;i<list.length;i++){
      const s=list[i];s.scale=s.out>s.depth?s.depth/s.out:1;
    }
    let maxQ=0;
    for(let i=0;i<count;i++){
      const e=wetEdges[i],a=e.l,b=e.r,f=e.transfer*(e.transfer>0?a.scale:b.scale);
      a.delta-=f;b.delta+=f;
      const q=e.q=f/unit;
      maxQ=max(maxQ,abs(q));
      if(e.axis){a.vz+=q;b.vz+=q;}else{a.vx+=q;b.vx+=q;}
    }
    for(let i=0;i<list.length;i++){
      const s=list[i];s.depth=max(0,s.depth+s.delta);
      const inv=.5/max(.06,min(.64,s.depth));
      s.vx*=inv;s.vz*=inv;
    }
    // Only the pre-existing lagoon at the outer edge is an infinite source.
    // A disconnected hole can be below sea level and still be completely dry.
    for(let i=0;i<channels.length;i++){
      const s=cells[channels[i]].find(v=>v.floor<sea&&sea<=v.ceiling);
      if(!s)continue;
      const target=sea-s.floor;
      exchange+=(target-s.depth)*area;s.depth=target;
    }
    quiet=maxQ<.000015?quiet+1:0;
    if(quiet>=20)awake=false;
    revision++;return true;
  }
  function advance(seconds){
    elapsed+=min(seconds,.1);let changed=false;
    while(elapsed>=dt){elapsed-=dt;changed=tick()||changed;}
    return changed;
  }
  function volume(){let v=0;for(const s of list)v+=s.depth;return v*area;}
  return {minX,minZ,nx,nz,step,sea,cells,spans,volume,tick,advance,refresh,
    get revision(){return revision;},get exchange(){return exchange;},
    get awake(){return awake;},wake(){awake=true;quiet=0;}};
}
