import {createFlow,flowStep,scan} from './flow.js';
import {createField} from './field.js';
import {compileArea,coverage} from './earthworks.js';

// The unmodified sea is analytic. Wet strokes, including a pour on dry
// ground, get a local solver. Snap margins to 4 m so neighbouring edits
// usually reuse the same grid. All column centres stay aligned.
const step=.5,sea=0,margin=4;
const down=x=>Math.floor(x/4)*4, up=x=>Math.ceil(x/4)*4;
const right=p=>p.minX+p.nx*p.step, far=p=>p.minZ+p.nz*p.step;
function water(s,level){
  return {floor:s.floor,ceiling:s.ceiling,level,depth:level-s.floor};
}

export function createHydro(terrain){
  const patches=[];
  let edited=false,elapsed=0,original;

  function expand(x,z,r,plan,pouring=false){
    const rx=plan?.rx??r,rz=plan?.rz??r;
    let a=down(x-rx-margin),b=down(z-rz-margin);
    let c=up(x+rx+margin),d=up(z+rz+margin);
    if(pouring){
      // Include existing raised basins and their channels. Above sea level
      // a dry excavation need not have had a simulation grid until now.
      for(const e of terrain.history??[]){
        const w=e.plan?.rx??e.radius,h=e.plan?.rz??e.radius;
        if(e.x-w>c||e.z-h>d||e.x+w<a||e.z+h<b)continue;
        a=Math.min(a,down(e.x-w-margin));b=Math.min(b,down(e.z-h-margin));
        c=Math.max(c,up(e.x+w+margin));d=Math.max(d,up(e.z+h+margin));
      }
    }
    const inherit=[];
    // A union can bring a third patch inside the new rectangle. Repeat until
    // every column belongs to at most one solver, even at a corner.
    for(let i=0;i<patches.length;){
      const p=patches[i];
      if(a>right(p)||b>far(p)||c<p.minX||d<p.minZ){i++;continue;}
      if(!inherit.length&&a>=p.minX&&b>=p.minZ&&c<=right(p)&&d<=far(p))return p;
      a=Math.min(a,p.minX);b=Math.min(b,p.minZ);
      c=Math.max(c,right(p));d=Math.max(d,far(p));
      inherit.push(p);patches.splice(i,1);i=0;
    }

    // refresh runs AFTER terrain.edit. New cells touched by this stroke must
    // start from the old sea floor, or digging the bed would invent water.
    // Sample the original seed here to preserve natural arches too.
    function columnAt(px,pz){
      if(plan?!coverage(plan,px,pz):(x-px)**2+(z-pz)**2>(r+.4)**2)return terrain.column(px,pz);
      if(terrain.seed!=null){
        original??=createField(terrain.seed,terrain.gentleRivers);
        return original.column(px,pz);
      }
      return {h:terrain.column(px,pz).h,complex:false};
    }
    const p=createFlow(terrain,{minX:a,minZ:b,nx:(c-a)/step,nz:(d-b)/step,
      step,sea,inherit,columnAt:pouring?terrain.column:columnAt});
    patches.push(p);
    return p;
  }

  function pour(x,z,radius){
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radius)||radius<=0)return 0;
    const p=expand(x,z,2*radius,null,true);
    const drops=[];
    let total=0;
    // Sample a sphere on the half-metre lattice. Use only the outdoor
    // opening so that a dry cave below a roof stays dry. Normalise the
    // weights to keep every click at this radius the same volume.
    for(let j=Math.floor((z-radius)/step);(j+.5)*step<=z+radius;j++)
    for(let i=Math.floor((x-radius)/step);(i+.5)*step<=x+radius;i++){
      const px=(i+.5)*step,pz=(j+.5)*step;
      const chord=radius*radius-(px-x)**2-(pz-z)**2;
      if(chord<=0)continue;
      const w=Math.sqrt(chord);
      drops.push([p.spans(px,pz).at(-1),w]);
      total+=w;
    }
    if(!total)return 0;
    const volume=4*Math.PI*radius**3/3;
    for(const [s,w] of drops)s.depth+=w*volume/(total*step*step);
    p.wake();edited=true;
    return volume;
  }

  function coastal(p){
    // Sample the original floor on the flow lattice. A long wall on a
    // hillside needs no ocean patch, but a short one can cross a deep pool.
    for(let j=Math.floor((p.z-p.rz)/step);(j+.5)*step<=p.z+p.rz;j++)
    for(let i=Math.floor((p.x-p.rx)/step);(i+.5)*step<=p.x+p.rx;i++){
      const x=(i+.5)*step,z=(j+.5)*step;
      if(coverage(p,x,z)&&terrain.sample(x,z).h<=sea)return true;
    }
    return false;
  }
  function refresh(x,y,z,radius,add,shape){
    const plan=shape&&compileArea(shape);
    const touches=patches.some(p=>x+(plan?.rx??radius)>=p.minX&&x-(plan?.rx??radius)<=right(p)&&
      z+(plan?.rz??radius)>=p.minZ&&z-(plan?.rz??radius)<=far(p));
    if(plan?(y<=sea||coastal(plan)):y-radius<=sea){
      // Dig, build and undo all rescan the resulting geometry. The edit
      // direction alone doesn't tell us how a passage changed underneath.
      expand(x,z,radius,plan).refresh(x,z,radius,!!plan);
      edited=true;
    }else if(touches){
      // Grow a poured pool's footprint as the player digs an outlet.
      // The new dry columns already have the correct, edited ground.
      expand(x,z,radius,plan,true).refresh(x,z,radius,!!plan);
      edited=true;
    }
    return edited;
  }
  function advance(dt,now){
    let changed=edited;
    edited=false;
    // One world clock. Camera movement, atlas travel and patch joins must
    // not restart a remote pool or make it advance on a different timeline.
    elapsed+=Math.max(0,Math.min(dt,.1));
    // A very large flood can take longer to compute than the time it
    // simulates. Don't multiply that cost by running every overdue step
    // before drawing the next frame. Keep a short backlog for recovery.
    // Explicit advances without a real-time clock still run every step.
    const catchingUp=now&&elapsed>=2*flowStep;
    const start=catchingUp?now():0;
    if(catchingUp)elapsed=Math.min(elapsed,.1);
    while(elapsed>=flowStep){
      elapsed-=flowStep;
      for(const p of patches)if(p.awake&&p.tick())changed=true;
      if(catchingUp&&elapsed>=flowStep&&now()-start>=1000*flowStep)break;
    }
    return changed;
  }
  function waterAt(x,y,z){
    for(const p of patches){
      if(x<p.minX||z<p.minZ||x>=right(p)||z>=far(p))continue;
      const s=p.spans(x,z).find(v=>y>=v.floor&&y<v.ceiling);
      if(!s||s.depth<.00001)return null;
      return water(s,Math.min(s.ceiling,s.floor+s.depth));
    }
    const col=terrain.column(x,z);
    if(col.h>=sea)return null;
    if(!col.complex)return y>=col.h?water({floor:col.h,ceiling:Infinity},sea):null;
    // Under an unedited stone arch or an elevated bridge, a player on
    // the deck and a swimmer below it occupy different openings.
    const s=scan(col).find(v=>v.floor<sea&&sea<=v.ceiling);
    return s&&y>=s.floor&&y<s.ceiling?water(s,sea):null;
  }

  // The same brush list can leave very different reservoirs depending on
  // when a dam was closed. Store depth (including pressure in full pipes)
  // relative to a simple reference. Only runs differing from that reference
  // take space. In particular a dry opening at sea level saves an explicit 0.
  const reference=s=>s.floor<sea&&s.ceiling>=sea?sea-s.floor:0;
  function snapshot(){
    return patches.map(p=>{
      const runs=[];
      let n=0,run=null;
      for(const column of p.cells)for(const s of column){
        if(Math.abs(s.depth-reference(s))<1e-10)run=null;
        else{
          if(!run){run=[n];runs.push(run);}
          run.push(Math.round(s.depth*1e9));
        }
        n++;
      }
      return [p.minX,p.minZ,p.nx,p.nz,n,runs];
    });
  }
  function restore(data){
    if(!Array.isArray(data)||!data.length)return false;
    // Undo can leave a region larger than one created by replaying the
    // remaining strokes. Restore the exact bounds before decoding cells.
    const restored=[];
    for(const [minX,minZ,nx,nz,n,runs] of data){
      const p=createFlow(terrain,{minX,minZ,nx,nz,step,sea});
      let index=0,run=0;
      for(const column of p.cells)for(const s of column){
        const values=runs[run];
        if(values&&index>=values[0]){
          const offset=index-values[0]+1;
          s.depth=values[offset]*1e-9;
          if(offset===values.length-1)run++;
        }else s.depth=reference(s);
        index++;
      }
      if(index!==n||run!==runs.length)return false;
      restored.push(p);
    }
    patches.splice(0,patches.length,...restored);
    edited=true;elapsed=0;
    return true;
  }
  return {get patches(){return patches;},advance,refresh,waterAt,snapshot,restore,pour};
}
