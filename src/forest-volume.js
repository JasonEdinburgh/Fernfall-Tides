import {spacing} from './woodland.js';

// Fixed world-space grid, independent of the height field's quadtree level.
// Each tile owns its trees, including the small overhang beyond its edges.
const pitch=4, rise=3;
const palette={
  canopy:[.077,.205,.048], blossom:[.73,.22,.30], spruce:[.23,.38,.35],
  pine:[.027,.145,.081], acacia:[.23,.26,.058], palm:[.092,.235,.034],
  cycad:[.092,.235,.034], mangrove:[.044,.157,.067]
};

export function forestVolume(treeAt,x,z,width){
  const grid=new Map(),stride=width/pitch+8,layer=stride*stride;
  const stats={trees:0,occupied:0,merged:0,interior:0,surface:0,trunks:0,pitch,rise};
  function stamp(tree,ix,iy,iz,leaf,shade,tip=0){
    const key=(iy*stride+iz-z/pitch+4)*stride+ix-x/pitch+4;
    const prev=grid.get(key);
    // Keep the first tree that would become visible as the slider rises.
    // Once a cell appears, higher densities cannot move it to another root.
    if(prev){
      stats.merged++;
      if(prev.tree.rank<tree.rank || (prev.tree.rank===tree.rank && (prev.leaf||!leaf)))return;
    }
    grid.set(key,{tree,ix,iy,iz,leaf,shade,tip});
  }
  for(let X=x;X<x+width;X+=spacing)for(let Z=z;Z<z+width;Z+=spacing){
    const tree=treeAt(X,Z);
    if(!tree)continue;
    stats.trees++;
    const {name,size,h}=tree;
    const cone=name==='pine'||name==='spruce';
    const palm=name==='palm'||name==='cycad';
    const flat=name==='mangrove'||name==='acacia';
    const height=(cone?15.7:flat?7.8:palm?11:12.75)*size;
    const radius=(cone?3.6:palm?4.4:5.1)*size;
    const base=height*(cone?.22:palm?.66:flat?.57:.38);
    const cx=tree.x/pitch,cz=tree.z/pitch,tx=Math.floor(cx),tz=Math.floor(cz);
    const start=Math.floor((h+base)/rise),end=Math.max(start,Math.round((h+height)/rise)-1);
    for(let iy=Math.floor(h/rise);iy<start;iy++)stamp(tree,tx,iy,tz,false,.65);
    for(let iy=start;iy<=end;iy++){
      const f=(iy+.5-start)/(end-start+1);
      const r=radius*(cone?1.13-f:Math.sqrt(4*f*(1-f)))/pitch;
      for(let ix=Math.floor(cx-r);ix<=Math.floor(cx+r);ix++)
        for(let iz=Math.floor(cz-r);iz<=Math.floor(cz+r);iz++){
          const dx=ix+.5-cx,dz=iz+.5-cz;
          if(dx*dx+dz*dz>r*r && (ix!==tx||iz!==tz))continue;
          stamp(tree,ix,iy,iz,true,.5+.74*f,cone?f:0);
        }
    }
  }
  stats.occupied=grid.size;
  const cells=[],counts=new Uint32Array(101);
  const faces=[-1,1,-stride,stride,-layer,layer];
  for(const [key,cell] of grid){
    const {tree,leaf}=cell;
    // A lower density must never reveal a hole from a removed neighbour.
    if(leaf&&faces.every(d=>{
      const n=grid.get(key+d);
      return n?.leaf&&n.tree.rank<=tree.rank;
    })){
      stats.interior++;continue;
    }
    if(!leaf)stats.trunks++;
    counts[tree.rank+1]++;
    cells.push(cell);
  }
  stats.surface=cells.length;
  for(let i=1;i<=100;i++)counts[i]+=counts[i-1];
  const next=counts.slice(),n=cells.length;
  const anchor=new Float32Array(4*n),dimensions=new Int16Array(4*n),tint=new Uint8Array(3*n);
  for(const {tree,ix,iy,iz,leaf,shade,tip} of cells){
    const i=next[tree.rank]++,j=i*4;
    anchor[j]=tree.x;anchor[j+1]=tree.h;anchor[j+2]=tree.z;
    // Relative offsets and radius in centimetres. Narrow trunks follow
    // their seed position within a column and penetrate the soil slightly.
    // Fit the tapered leader back onto its trunk inside its occupied cell.
    // A tall pine keeps the full vertical overlap as its top narrows.
    const fit=100*(1-.88*tip*tip);
    dimensions[j]=leaf?Math.round(((ix+.5)*pitch-tree.x)*fit):0;
    dimensions[j+1]=Math.round(((iy+.5)*rise-tree.h)*100);
    dimensions[j+2]=leaf?Math.round(((iz+.5)*pitch-tree.z)*fit):0;
    const grain=((Math.imul(ix,73856093)^Math.imul(iy,19349663)^Math.imul(iz,83492791))&255)/255;
    const width=(.94+.12*grain)*Math.min(1,.66+.4*tree.size);
    // Values above 400 encode a pine cell. Negative values encode bark.
    dimensions[j+3]=!leaf?-Math.round(50*tree.size):tip?
      400+Math.round(286*width*(1-.78*tip*tip)):Math.round(279*width);
    const tone=(.74+.48*((tree.tintSeed>>>0)/4294967296))*shade*(.90+.2*grain);
    const rgb=leaf?palette[tree.name]:[.16,.081,.037];
    for(let c=0;c<3;c++)tint[3*i+c]=Math.min(255,Math.round(255*rgb[c]*tone));
  }
  return {anchor,dimensions,tint,counts,stats};
}
