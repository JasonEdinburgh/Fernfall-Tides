// Real terrain, no renderer. Run with node hydro-test.mjs.
import assert from 'node:assert/strict';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';

function world(){
  const field={seed:7321,...createField(7321)},h=createHydro(field);
  function edit(...stroke){
    field.edit(...stroke);h.refresh(...stroke);
  }
  function undo(){
    const e=field.undo();h.refresh(e.x,e.y,e.z,e.radius,!e.add);
  }
  function run(seconds){
    for(let i=0;i<60*seconds;i++)h.advance(1/60);
  }
  return {field,h,edit,undo,run};
}

// Simulate an overloaded frame without relying on the test machine's speed.
// Both pools must advance together, even if the first is expensive.
{
  const {h,edit}=world();
  edit(0,0,35,5,false);edit(24,-1,35,4,false);
  const steps=h.patches.map(p=>p.revision);
  const advanced=()=>h.patches.map((p,i)=>p.revision-steps[i]);
  let ms=0;
  const slow=()=>ms+=25,fast=()=>ms;
  h.advance(.085,slow);
  assert.deepEqual(advanced(),[1,1]);
  h.advance(.005,fast);
  assert.deepEqual(advanced(),[5,5],'short stall did not catch up');
  for(let i=0;i<4;i++)h.advance(.085,slow);
  assert.deepEqual(advanced(),[9,9]);
  h.advance(.085,fast);
  assert.deepEqual(advanced(),[15,15],'unbounded backlog after overload');
  h.advance(.05);
  assert.deepEqual(advanced(),[18,18],'manual advance skipped a step');
}

// Volume beyond the original sea. Subtract the open boundary's contribution
// and the volume of newly simulated natural seabed as each grid expands.
function excess(field,h){
  let total=0;
  for(const p of h.patches){
    total+=p.volume()-p.exchange;
    for(let j=0;j<p.nz;j++)for(let i=0;i<p.nx;i++){
      const {h:height}=field.sample(p.minX+(i+.5)*p.step,p.minZ+(j+.5)*p.step);
      total+=Math.min(height,0)*p.step*p.step;
    }
  }
  return total;
}

{
  const {field,h,edit,run}=world();
  assert.equal(h.patches.length,0);
  assert.equal(h.waterAt(17,-1,-30).level,0,'original arch must contain water below the roof');
  assert.equal(h.waterAt(17,30,-30),null);
  assert.equal(h.waterAt(0,-1,35),null);
  edit(0,4,0,1.5,true);
  assert.equal(h.patches.length,0,'elevated bridge created a water simulation');
  assert.equal(h.waterAt(0,-1,0).level,0);
  assert.equal(h.waterAt(0,7,0),null);
  edit(0,-8,0,1.5,false);
  assert(Math.abs(excess(field,h))<1e-6);
  run(5);
  assert.equal(h.waterAt(.25,-8,.25),null,'sealed cavity beneath seabed was flooded');
  assert(h.waterAt(.25,-1,.25).ceiling<4,'bridge missing from wet interval');
  assert.equal(h.waterAt(.25,7,.25),null);
  // Undersea excavation of the original floor must not instantly fill it.
  const before=excess(field,h);
  edit(5,-4,0,2.4,false);
  assert(Math.abs(excess(field,h)-before)<1e-6,'invented water under an ocean edit');
}

{
  const {field,h,edit,undo,run}=world();
  const pool=()=>h.waterAt(.25,-3.9,35.25);
  const neighbour=()=>h.waterAt(24.25,-3.9,35.25);
  edit(0,0,35,5,false);edit(24,-1,35,4,false);
  assert.equal(h.patches.length,2);
  run(1);assert(h.patches.every(p=>!p.awake),'settled water did not sleep');
  assert.equal(h.advance(.05),false);
  edit(0,-1.5,29.5,1.5,false);edit(0,-1.5,27.5,1.5,false);
  run(2);assert.equal(pool(),null,'unfinished tunnel flooded');
  edit(0,-1.5,25.5,1.5,false);
  run(25);assert(pool().depth>.5);
  assert.equal(neighbour(),null);
  assert.equal(h.waterAt(.25,5,29.75),null,'water appeared above the tunnel');
  // Shut off the inlet before connecting the pits. Only the water trapped
  // in the first pool can supply the second, so it must also drain down.
  edit(0,-1.5,27.5,2,true);
  run(10);
  const first=pool().level;
  for(let x=3;x<24;x+=2)edit(x,-3.4,35,1.5,false);
  assert.equal(h.patches.length,1);
  assert.equal(pool().level,first,'joining regions reset the original basin');
  assert.equal(neighbour(),null);
  assert(Math.abs(excess(field,h))<1e-6);
  run(60);
  assert(neighbour().depth>.1,'water did not cross former region boundary');
  assert(pool().level<first-.3,'trapped water did not drain down');
  assert(Math.abs(excess(field,h))<1e-6);
  const level=neighbour().level;
  edit(500,-1,500,2,false);
  assert.equal(h.patches.length,2);
  assert.equal(neighbour().level,level);
  assert.equal(h.waterAt(500,-1,500),null);
  run(1);
  assert(h.patches.some(p=>!p.awake),'a distant hole kept running');
  assert(neighbour().level>level,'remote edit halted the original flow');
  undo();
  run(5);
  const saved=JSON.parse(JSON.stringify(h.snapshot()));
  const copy=world();
  for(const e of field.history)copy.edit(e.x,e.y,e.z,e.radius,e.add);
  assert.equal(copy.h.restore(undefined),false);
  assert.equal(copy.h.waterAt(24.25,-3.9,35.25),null,'terrain replay should start dry');
  assert(copy.h.restore(saved),'failed to restore after undo and replay');
  assert(copy.h.advance(0),'no render update after restoring');
  assert(Math.abs(copy.h.waterAt(24.25,-3.9,35.25).level-neighbour().level)<1e-8);
  assert(Math.abs(copy.h.waterAt(.25,-3.9,35.25).level-pool().level)<1e-8);
  assert.deepEqual(copy.h.snapshot(),saved);
  const held=copy.h.patches[0].volume()-copy.h.patches[0].exchange;
  copy.run(5);
  assert(Math.abs(copy.h.patches[0].volume()-copy.h.patches[0].exchange-held)<1e-6);
  console.log('Joined basins, dry roof, remote edit, undo and save passed.',{
    originalLevel:first.toFixed(3),drainedLevel:pool().level.toFixed(3),
    downstreamLevel:level.toFixed(3),stateBytes:JSON.stringify(saved).length});
}
