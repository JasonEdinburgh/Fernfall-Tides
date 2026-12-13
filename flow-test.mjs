// Run with node flow-test.mjs. Uses the real beach and brush field, independent
// of the renderer. Distances are metres and water volumes are cubic metres.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createFlow} from './src/flow.js';
import {createField} from './src/field.js';

const box={minX:-12,minZ:18,nx:48,nz:48,step:.5,sea:0};
const cellArea=box.step**2, dt=1/60;
const tickMS=[],editMS=[];
const round=x=>Number(x.toFixed(5));

function run(tunnel){
  const label=tunnel?'Buried tunnel':'Open channel';
  const field=createField(7321), flow=createFlow(field,{...box});
  const initial=flow.volume()-flow.exchange;
  assert.ok(Number.isFinite(initial)&&initial>0,'Expected existing water in the lagoon');
  let worstError=0;
  function budget(){
    const error=Math.abs(flow.volume()-flow.exchange-initial);
    worstError=Math.max(error,worstError);
    assert.ok(error<.0001,label+' water imbalance of '+error+' m³');
  }
  function inspect(){
    let total=0,trapped=0;
    for(let j=0;j<box.nz;j++){
      const z=box.minZ+(j+.5)*box.step;
      for(let i=0;i<box.nx;i++){
        const x=box.minX+(i+.5)*box.step;
        for(const s of flow.spans(x,z)){
          assert.ok(Number.isFinite(s.depth)&&s.depth>=-1e-10,'Invalid depth at '+[x,z]);
          total+=s.depth*cellArea;
          // Both fixtures have a continuous barrier across this section
          // when closed. Measure the whole pool, allowing for sloshing.
          if(z>=28)trapped+=s.depth*cellArea;
        }
      }
    }
    assert.ok(Math.abs(total-flow.volume())<.0001,'Water missing from column accounting');
    budget();
    return trapped;
  }
  function change(stroke){
    const start=performance.now();
    if(stroke)field.edit(...stroke);
    const {x,z,radius}=stroke?field.history.at(-1):field.undo();
    flow.refresh(x,z,radius);
    editMS.push(performance.now()-start);
    budget();
  }
  function advance(ticks){
    for(let t=0;t<ticks;t++){
      const start=performance.now();
      flow.tick();
      tickMS.push(performance.now()-start);
      if(t%30===29)inspect();
    }
  }
  const pool=()=>flow.spans(.25,35.25)[0].depth;
  change([0,0,35,5,false]);
  advance(120);
  assert.ok(inspect()<1e-7,'An isolated hole below sea level flooded');
  if(tunnel){
    for(const z of [29.5,27.5]){
      change([0,-1.5,z,1.5,false]);
      advance(120);
      assert.ok(pool()<1e-7,'Unfinished tunnel leaked');
    }
    change([0,-1.5,25.5,1.5,false]);
    const gaps=flow.spans(.25,29.75);
    assert.ok(gaps.length>=2&&gaps[0].ceiling<gaps.at(-1).floor,'Missing solid tunnel roof');
  }else change([0,0,28,3.5,false]);

  assert.ok(pool()<1e-7,'Connectivity alone instantly filled the pool');
  advance(1);
  assert.ok(pool()<1e-7,'Flow reached the far side in one tick');
  let arrival=1;
  while(pool()<.01&&arrival<1200){advance(1);arrival++;}
  assert.ok(pool()>=.01,label+' never carried water to the pit centre');
  advance(90);
  const depth=pool(),before=inspect();
  assert.ok(depth>.01&&before>0);
  if(tunnel){
    const gaps=flow.spans(.25,29.75);
    assert.ok(gaps[0].depth>0&&gaps.at(-1).depth<1e-6,'Water must pass beneath the roof');
  }
  change(tunnel?[0,-1.5,27.5,2,true]:[0,-.75,28,4.5,true]);
  advance(180);
  const held=inspect();
  assert.ok(held>0&&pool()>0,'Water vanished after closing the inlet');
  advance(300);
  const drift=inspect()-held;
  assert.ok(Math.abs(drift)<.01,label+' leaked '+drift+' m³ over five seconds behind the seal');
  change(); // Undo the plug. Water already in the pool must stay there.
  const reopened=inspect();
  advance(360);
  const gained=inspect()-reopened;
  assert.ok(gained>.05,label+' did not refill when the plug was undone');
  console.log(label,{arrivalSeconds:round(arrival*dt),centreDepthM:round(depth),
    beforePlugM3:round(before),heldM3:round(held),sealedDriftM3:round(drift),
    afterUndoGainM3:round(gained),worstBudgetErrorM3:worstError});
}

run(false);
run(true);
for(const [name,samples] of [['solver tick',tickMS],['field edit or undo + water refresh',editMS]]){
  samples.sort((a,b)=>a-b);
  console.log(name,{samples:samples.length,medianMS:round(samples[Math.floor(samples.length/2)]),
    p95MS:round(samples[Math.ceil(.95*samples.length)-1]),maxMS:round(samples.at(-1))});
}
// Two shafts separated by rock except for a flooded, 1 m high pipe.
// Surface equilibrium must be ABOVE the ceiling on both sides.
function pressure(){
  let closed=false;
  const terrain={column(x){
    if(x<4.5||x>=7.5)return {h:x<4.5?-3:-4,complex:false};
    if(closed&&x>=6&&x<6.5)return {h:5,complex:false};
    return {lo:-2,hi:5,h:5,complex:true,value:y=>Math.max(-2-y,Math.min(y+1,5-y))};
  }};
  for(const close of [false,true]){
    closed=false;
    const f=createFlow(terrain,{minX:0,minZ:0,nx:24,nz:2,step:.5,sea:null});
    for(let i=0;i<48;i++)if(i%24<9)f.cells[i][0].depth=6;
    const initial=f.volume(),right=()=>f.cells.reduce((sum,c,i)=>sum+(i%24>12?c[0].depth*.25:0),0);
    let held;
    for(let t=0;t<5400;t++){
      if(close&&t===300){
        closed=true;f.refresh(6.25,.5,.75);held=right();
        assert(held>0);
      }
      f.tick();
      if(held!==undefined)assert(Math.abs(right()-held)<1e-8);
    }
    const a=f.cells[0][0].depth-3,b=f.cells[23][0].depth-4;
    assert(Math.abs(f.volume()-initial)<1e-8);
    if(!closed)assert(a>-1&&b>-1&&Math.abs(a-b)<.002);
    console.log(closed?'Sealed passage':'Flooded passage',{initial,final:f.volume(),upstream:a,downstream:b,held});
  }
}
pressure();
