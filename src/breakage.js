import {Matrix4,Vector3} from 'three';

const {round,cos,sin,abs,min,max,hypot,atan2,PI}=Math;
const heights={pine:16,spruce:16,palm:11,cycad:11,canopy:12.75,blossom:12.75,acacia:7.8,mangrove:7.8};
// Base radii from the corresponding branch models in flora.js.
const radii={pine:.41,spruce:.41,palm:.29,cycad:.29,canopy:.55,blossom:.55,acacia:.55,mangrove:.55};
const shrubs=new Set(['thicket','fern','banana','blooms','rosette','scrub','cactus']);
const height=item=>(heights[item.name]||0)*item.size;
const radius=item=>radii[item.name]*item.size;
function resistance(item){
  // A tall, thin palm yields more easily than a broad hardwood.
  return min(1,max(0,height(item)-4)/21+max(0,radius(item)-.19)*.96);
}

// Plant roots are stable across cell reloads, density changes and terrain edits.
// Millimetres distinguish close neighbours without serialising render objects.
export function brokenPlants(rows=[]){
  const roots=new Map(),history=[];
  function add(row){
    const [,x,z]=row;
    if(!roots.has(x))roots.set(x,new Map());
    const column=roots.get(x);
    if(column.has(z))return;
    column.set(z,row);history.push(row);
  }
  for(const row of rows)add(row);
  function find(item){
    if(!roots.size)return;
    const row=roots.get(round(item.x*1000))?.get(round(item.z*1000));
    if(row?.[0]===item.name)return row[3]/1000;
  }
  function snap(item,angle){
    add([item.name,round(item.x*1000),round(item.z*1000),round(angle*1000)]);
  }
  return {find,snap,snapshot:()=>history.slice()};
}

const rotation=new Matrix4(),pose=new Matrix4(),axis=new Vector3(),scale=new Vector3();
// Rotate the whole instance about a hinge just above its root, including
// the branches, depth pass and shadow. Flatten bushes along their stems.
export function fallenPose(item,matrix,offset){
  const {x,y,z,angle,size,down:d}=item;
  const {dx,dz,tilt,tree}=d;
  const hinge=tree?max(.34,.85*item.size):0;
  const flatten=tree?1:1-.77*d.progress;
  const spread=size*(tree?1:1-.23*d.progress);
  rotation.makeRotationAxis(axis.set(dz,0,-dx),tilt);
  pose.makeRotationY(angle).premultiply(rotation).scale(scale.set(spread,size*flatten,spread));
  const move=hinge*sin(tilt);
  pose.setPosition(x+dx*move,y+hinge*(1-cos(tilt)),z+dz*move);
  pose.toArray(matrix,offset);
}

export function createBreakage(terrain,damage,impact,stump,cellSize){
  const falling=[],hits=[];
  let lastX,lastZ,travel=0;
  function fit(item){
    const d=item.down;
    if(!d.tree)return;
    // The crown cushions the tip. Fit the trunk to the local slope.
    const reach=height(item)*.69;
    d.tx=item.x+d.dx*reach;d.tz=item.z+d.dz*reach;
    d.ty=terrain.height(d.tx,d.tz);
    let rise=d.ty-item.y+reach*.22;
    if(reach>5){
      // On a ridgeline the trunk can meet the ground before the crown.
      for(const t of [.33,.66]){
        const h=terrain.height(item.x+t*reach*d.dx,item.z+t*reach*d.dz);
        rise=max(rise,(h-item.y-radius(item)*.5)/t);
      }
    }
    d.end=max(.69,min(2.12,atan2(reach,rise)));
    if(d.progress===1)d.tilt=d.end;
  }
  function breakAt(item,angle,resting){
    const tree=!!heights[item.name];
    const d=item.down={tree,dx:cos(angle),dz:sin(angle),time:0,end:1.04,
      progress:resting?1:0,tilt:resting?1.04:0};
    fit(item);
    return d;
  }
  function restore(item){
    if(!heights[item.name]&&!shrubs.has(item.name))return;
    const angle=damage.find(item);
    if(angle!==undefined)breakAt(item,angle,true);
  }
  function animate(dt){
    for(let i=falling.length-1;i>=0;i--){
      const ref=falling[i],{batch,item}=ref;
      const d=item.down;
      const before=d.time;
      d.time+=dt;
      // A detached instance slot can already contain another plant.
      if(batch.members[ref.i]!==ref){
        d.tilt=d.end;d.progress=1;falling.splice(i,1);continue;
      }
      const duration=d.tree?.43+.038*height(item):.185;
      const p=min(1,d.time/duration);
      d.progress=d.tree?p*(.32+.68*p):1-(1-p)**3;
      const rebound=max(0,(d.time-duration)/.25);
      d.tilt=d.end*d.progress;
      if(d.tree&&rebound<1)d.tilt-=.13*sin(PI*rebound)*(1-rebound);
      if(d.tree&&before<duration&&d.time>=duration)
        impact({kind:'landing',x:d.tx,y:d.ty,z:d.tz,dx:d.dx,dz:d.dz,size:height(item)*.28});
      batch.pose(ref);
      if(p===1&&(!d.tree||rebound>=1))falling.splice(i,1);
    }
  }
  function update(actor,dt,cells){
    if(dt<=0)return;
    animate(dt);
    if(!actor||actor.air||actor.fall||actor.swimming||actor.speed<3.7){
      lastX=lastZ=undefined;travel=0;return;
    }
    const {x,y,z,speed,vx,vz}=actor;
    const dx=vx/speed,dz=vz/speed;
    const length=hypot(x-lastX,z-lastZ);
    const continuous=length>0&&length<3;
    const ox=continuous?lastX:x,oz=continuous?lastZ:z;
    lastX=x;lastZ=z;
    if(continuous)travel+=length;
    if(travel>=1.8){
      travel%=1.8;
      const q=terrain.sample(x,z);
      if(y>.68&&max(q.snow,q.ash,q.dry)<.6)impact({kind:'grass',x,y,z,dx,dz,size:min(1,speed/12)});
    }
    // Sweep from the last pelvis position to the front of the chest.
    // Test only nearby 32 m cells, allowing for drifts over a cell edge.
    const ux=x+dx*2.35-ox,uz=z+dz*2.35-oz;
    const len2=max(.001,ux*ux+uz*uz);
    function knockDown(ref,cell,tree,side){
      const {item}=ref;
      const angle=atan2(dz,dx)+max(-1,min(1,side*.67))+(item.angle-PI)*.065;
      damage.snap(item,angle);
      const d=breakAt(item,angle,false);
      falling.push(ref);
      if(tree){
        const proxy=cell.farEntries.find(r=>r.item===item);
        if(proxy)proxy.batch.pose(proxy);
        stump.add(item,cell.nearEntries);
      }
      impact({kind:tree?'trunk':'bush',x:item.x,y:item.y,z:item.z,dx:d.dx,dz:d.dz,
        size:tree?min(1.6,height(item)*.28):item.size,color:item.name==='blossom'?0xff8db8:undefined});
    }
    hits.length=0;
    function sweep(entries,cell,tree){
      if(!entries||tree&&speed<8.5)return;
      for(const ref of entries){
        const {item}=ref;
        if(item.down||abs(item.x-x)>5.5||abs(item.z-z)>5.5||(!tree&&!shrubs.has(item.name))||
           item.submerged||item.y<=item.minY||abs(item.y-y)>1.65)continue;
        const ax=item.x-ox,az=item.z-oz;
        const t=max(0,min(1,(ax*ux+az*uz)/len2));
        const rx=ax-t*ux,rz=az-t*uz;
        const reach=tree?1.63+max(0,radius(item)-.2):1.38+min(.58,.42*item.size);
        if(rx*rx+rz*rz>reach*reach)continue;
        const side=az*dx-ax*dz;
        if(tree)hits.push({ref,cell,side,along:ax*dx+az*dz});
        else knockDown(ref,cell,false,side);
      }
    }
    for(let i=Math.floor((x-10)/cellSize);i<=Math.floor((x+10)/cellSize);i++)
      for(let j=Math.floor((z-10)/cellSize);j<=Math.floor((z+10)/cellSize);j++){
        const cell=cells.get(i+','+j);
        if(!cell)continue;
        sweep(cell.nearEntries,cell,true);
        sweep(cell.lowEntries,cell,false);
        sweep(cell.cliffs,cell,false);
      }
    // Spend momentum in travel order, even when two trunks straddle a
    // streaming boundary. Never count the stump or repeat a previous hit.
    if(hits.length>1)hits.sort((a,b)=>a.along-b.along);
    for(const {ref,cell,side} of hits){
      const load=resistance(ref.item);
      if(actor.speed<8.5+5.2*load)continue;
      const keep=.98-.53*load;
      actor.vx*=keep;actor.vz*=keep;actor.speed*=keep;
      knockDown(ref,cell,true,side);
    }
  }
  return {update,restore,fit,get moving(){return falling.length;}};
}
