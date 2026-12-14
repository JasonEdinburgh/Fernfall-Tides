import assert from 'node:assert/strict';
import {areaEntry,roundEntry,coreFraction,compileArea,coverage,smoothTarget} from './src/earthworks.js';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';
import {scan} from './src/flow.js';

const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`);
const clone=value=>JSON.parse(JSON.stringify(value));
function world(){
  const land={seed:7321,...createField(7321)},water=createHydro(land);
  const log=[],h=land.height;
  function edit(entry){
    land.edit(...entry);water.refresh(...entry);
    log.push(entry);return entry;
  }
  function round(kind,x,z,radius,step=1){
    return edit(roundEntry(kind,{x,z,y:h(x,z)},radius,step));
  }
  function undo(){
    const e=land.undo();
    water.refresh(e.x,e.y,e.z,e.radius,!e.add,e.shape);log.pop();
  }
  function reopen(){
    const other=world();
    for(const entry of clone(log))other.edit(entry);
    if(water.patches.length)assert(other.water.restore(clone(water.snapshot())));
    return other;
  }
  function run(seconds){for(let i=0;i<30*seconds;i++)water.advance(1/30);}
  return {land,water,h,edit,round,undo,reopen,run,log};
}

const X=-906,Z=367;
for(const kind of ['raise','lower']){
  const {h,land,round,undo,reopen,water}=world(),r=16;
  const sign=kind==='raise'?1:-1,y=h(X,Z);
  const points=[0,.25,coreFraction,.72,.81,.9,.98,.999,1,1.05].flatMap(t=>
    [0,1.4,2.4,4.7].map(a=>{
      const x=X+r*t*Math.cos(a),z=Z+r*t*Math.sin(a);
      return {x,z,t,original:h(x,z)};
    }));
  for(let i=1;i<=16;i++){
    const [,target,,,build,shape]=round(kind,X,Z,r,.25);
    const p=compileArea(shape);
    near(target,y+sign*i*.25);near(h(X,Z),target);
    assert.equal(build,sign===1);
    for(const {x,z,t,original} of points){
      const w=coverage(p,x,z);
      if(t<=coreFraction)near(w,1);
      if(t>=1)near(w,0);
      if(t===.999)assert(w<.00003);
      if(t===.81)assert(w>.49&&w<.55);
      const expected=original+sign*w*Math.max(0,sign*(target-original));
      near(h(x,z),expected);
    }
  }
  assert.equal(land.history.length,16);
  assert.equal(water.patches.length,0);
  const copy=reopen();
  for(const {x,z} of points)near(copy.h(x,z),h(x,z));
  for(let i=15;i>=0;i--){
    undo();copy.undo();
    near(h(X,Z),y+sign*i*.25);near(copy.h(X,Z),h(X,Z));
    for(const {x,z} of points)near(copy.h(x,z),h(x,z));
  }
  assert.equal(land.buckets.size,0);
  for(const {x,z,original} of points)near(h(x,z),original);
  console.log(kind,'repeats, directional flat core, taper, replay and undo passed');
}

{
  const slope=(x,z)=>15+x*.25-z*.75;
  const target=smoothTarget({x:1.75,z:2.5,radius:8},slope);
  for(let i=-8;i<=8;i+=.125)near(target(1.75+i,2.5-.32*i),slope(1.75+i,2.5-.32*i));
  const {h,land,edit,round,undo,reopen,log}=world(),y=h(X,Z);
  edit(areaEntry('level',{x:X-14,z:Z-14,y},{x:X+14,z:Z+14},0,0));
  edit([X,y-5,Z,1.5,false]);
  const [cave]=scan(land.column(X,Z));
  edit(areaEntry('wall',{x:X-8,z:Z,y},{x:X+8,z:Z},9,.6));
  near(h(X,Z),y+9);near(h(X,Z+1.5),y,.00001);
  round('smooth',X,Z,6);
  const peak=h(X,Z);
  assert(peak>y+1&&peak<y+8);
  assert(h(X,Z+1.5)>y+.1);
  near(h(X+6,Z),y+9);
  round('smooth',X,Z,6);assert(h(X,Z)<peak);
  round('lower',X,Z,5,4);assert(h(X,Z)<peak-4);
  round('level',X,Z+2,5);
  near(h(X,Z),h(X,Z+2));near(h(X+2,Z+2),h(X,Z+2));
  const spans=scan(land.column(X,Z));
  assert.equal(spans.length,2);
  near(spans[0].floor,cave.floor,.0001);near(spans[0].ceiling,cave.ceiling,.0001);
  near(spans[1].floor,h(X,Z),.0001);
  assert(JSON.stringify(log).length<1000,'Smooth caches leaked into edits');
  const copy=reopen();
  for(let i=-7;i<=7;i+=.25)near(copy.h(X,Z+i),h(X,Z+i));
  undo();undo();undo();near(h(X,Z),peak);
  undo();near(h(X,Z),y+9);
  // Soften a depression between two banks as well as a ridge.
  undo();
  round('lower',X,Z,2,2);
  round('smooth',X,Z,8);
  assert(h(X,Z)>y-1.9&&h(X,Z)<y);
  console.log('Uniform slope, sharp wall, hollow, tunnel, compact history and mixed replay passed');
}

{
  const {h,land,round,water,run,reopen,undo}=world();
  const x=17,z=-30,arch=()=>scan(land.column(x,z));
  const [before,deck]=arch();
  round('raise',x,z,3);round('smooth',x,z,3);
  const [floor,roof]=arch();
  near(floor.floor,before.floor,.0001);near(floor.ceiling,before.ceiling,.0001);
  near(roof.floor,h(x,z),.0001);
  assert(water.waterAt(x,0,z));
  assert.equal(water.waterAt(x,h(x,z)+.1,z),null);
  run(.5);near(reopen().h(x,z),h(x,z));
  undo();undo();near(arch()[1].floor,deck.floor);
  console.log('Natural arch and water passage passed');
}

{
  const {h,round,water,run,reopen,undo}=world();
  const x=0,z=0;
  round('raise',x,z,6,4);
  const p=water.patches[0],budget=()=>p.volume()-p.exchange,start=budget();
  round('raise',x,z,6,4);run(1);
  assert(h(x,z)>0);assert.equal(water.waterAt(x,h(x,z)+.1,z),null);near(budget(),start);
  round('lower',x,z,6,4);run(1);
  assert(h(x,z)<0);assert.equal(water.waterAt(x,0,z),null);
  round('smooth',x,z,6);
  run(20);near(budget(),start);
  const wet=water.waterAt(x,0,z);
  assert(wet?.depth>.05);
  const copy=reopen();
  near(copy.h(x,z),h(x,z));near(copy.water.waterAt(x,0,z).depth,wet.depth);
  undo();near(budget(),start);
  assert(water.waterAt(x,0,z)?.depth>0,'Rebuilding the bank lost the trapped water');
  undo();run(1);near(budget(),start);assert(h(x,z)>0);
  console.log('Lagoon displacement, refilling, water save and undo passed');
}

{
  const {h,round,water,run,reopen}=world();
  round('lower',X,Z,8,4);
  const amount=water.pour(X,Z,2);
  run(1);round('smooth',X,Z,8);run(1);
  assert(water.waterAt(X,h(X,Z)+.1,Z)?.depth>0);
  near(water.patches[0].volume(),amount);near(reopen().water.patches[0].volume(),amount,1e-5);
  console.log('Poured water conserved after smoothing dry-land basin');
}

{
  const {h,round,reopen,undo}=world(),y=h(X,Z);
  round('smooth',X,Z,32);
  for(let i=0;i<32;i++)round('smooth',X,Z,2);
  near(reopen().h(X+.25,Z-.1),h(X+.25,Z-.1));
  for(let i=0;i<33;i++)undo();
  near(h(X,Z),y);
  console.log('Largest radius and 32 more overlapping smooth strokes passed');
}
