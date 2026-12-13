import {createFlow,flowStep,scan} from './flow.js';
import {createField} from './field.js';

// The unmodified sea is analytic. Only water-level or deeper brush strokes
// require a solver. Snap the margins to 4 m so neighbouring edits on a
// shoreline usually reuse the same grid. All column centres stay aligned.
const step=.5,sea=0,margin=4;
const down=x=>Math.floor(x/4)*4, up=x=>Math.ceil(x/4)*4;
const right=p=>p.minX+p.nx*p.step, far=p=>p.minZ+p.nz*p.step;
function water(s,level){
  return {floor:s.floor,ceiling:s.ceiling,level,depth:level-s.floor};
}

export function createHydro(terrain){
  const patches=[];
  let edited=false,elapsed=0,original;

  function expand(x,z,r){
    let a=down(x-r-margin),b=down(z-r-margin);
    let c=up(x+r+margin),d=up(z+r+margin);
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
      if((x-px)**2+(z-pz)**2>(r+.4)**2)return terrain.column(px,pz);
      if(terrain.seed!=null){
        original??=createField(terrain.seed);
        return original.column(px,pz);
      }
      return {h:terrain.column(px,pz).h,complex:false};
    }
    const p=createFlow(terrain,{minX:a,minZ:b,nx:(c-a)/step,nz:(d-b)/step,
      step,sea,inherit,columnAt});
    patches.push(p);
    return p;
  }

  function refresh(x,y,z,radius,add){
    if(y-radius<=sea){
      // Dig, build and undo all rescan the resulting geometry. The edit
      // direction alone doesn't tell us how a passage changed underneath.
      expand(x,z,radius).refresh(x,z,radius);
      edited=true;
    }else{
      // Above-water edits can change a ceiling or displace a raised pool
      // but a mountain-top brush must never allocate a whole new sea.
      for(const p of patches){
        const before=p.revision;
        p.refresh(x,z,radius);
        if(p.revision!==before)edited=true;
      }
    }
    return edited;
  }
  function advance(dt){
    let changed=edited;
    edited=false;
    // One world clock. Camera movement, atlas travel and patch joins must
    // not restart a remote pool or make it advance on a different timeline.
    elapsed+=Math.max(0,Math.min(dt,.1));
    while(elapsed>=flowStep){
      elapsed-=flowStep;
      for(const p of patches)if(p.awake&&p.tick())changed=true;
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
  return {get patches(){return patches;},advance,refresh,waterAt,snapshot,restore};
}
