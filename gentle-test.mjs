import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createField} from './src/field.js';
import {createTerrain} from './src/surface.js';
import {createHydro} from './src/hydro.js';
import {walkingGround} from './src/sidestep/ground.js';
import {arena} from './src/sidestep/arena.js';

// Sample near the waterline between two raised banks, away from the lagoon.
// The change in metres of height per horizontal metre measures steepness.
function banks({height:h}){
  const slopes=[];
  for(let z=-980;z<=980;z+=7)for(let x=-980;x<=980;x+=7){
    if(x*x+z*z<220*220||Math.abs(h(x,z))>1)continue;
    if(Math.min(h(x-22,z),h(x+22,z))<3&&Math.min(h(x,z-22),h(x,z+22))<3)continue;
    slopes.push(Math.hypot(h(x+.5,z)-h(x-.5,z),h(x,z+.5)-h(x,z-.5)));
  }
  slopes.sort((a,b)=>a-b);
  return {count:slopes.length,median:slopes[slopes.length>>1],p90:slopes[Math.floor(.9*slopes.length)]};
}
for(const seed of [7321,12345]){
  const original=createField(seed),explicit=createField(seed,false);
  const gentle=createField(seed,true),replay=createField(seed,true);
  for(let i=-45;i<=45;i++){
    const x=i*26.75,z=381-i*3.125;
    assert.deepEqual(original.sample(x,z),explicit.sample(x,z));
    assert.deepEqual(gentle.sample(x,z),replay.sample(x,z));
    assert.deepEqual(gentle.sample(i,2*i),original.sample(i,2*i));
  }
  const a=banks(original),b=banks(gentle);
  console.log('Bank gradients',seed,{original:a,gentle:b});
  assert(a.count>500&&b.count>500&&b.median<a.median&&b.p90<a.p90);
}

const original=createField(7321);
const terrain=createTerrain(new Scene(),{seed:7321,gentleRivers:true,vegetation:false});
const hydro=createHydro(terrain);
assert(terrain.gentleRivers);
assert(Math.abs(original.height(-976,468)-22.0562017553)<1e-8);
assert(terrain.height(-976,468)<4);
for(const [x,z] of [[100,-260],[-917,381],[17,-30],[0,43]]){
  assert.equal(terrain.height(x,z),original.height(x,z));
}

// Walk the river south of the meadow in both directions. Each run must
// enter the water and climb out under its own power without tumbling.
const world=walkingGround(terrain,hydro),sim=arena(world);
for(const dir of [1,-1]){
  const z=dir>0?420:468;
  sim.reset(world.startAt(-976,z,dir*Math.PI/2));
  const p=sim.actors[0];
  let deepest=0;
  for(let i=0;i<120*35&&(p.z-z)*dir<48;i++){
    world.follow(p.y);sim.tick(1/120,{forward:1});
    deepest=Math.max(deepest,p.depth);
    assert(!p.fall&&!p.blocked);
  }
  assert(deepest>2&&p.depth===0&&p.y>3&&(p.z-z)*dir>=48);
}

// This strip is underwater on the gentler bank but dry in the original.
// Digging it deeper must carry over the water from the matching generator.
const x=-975.75,z=457.25,y=terrain.height(x,z);
assert(y<0&&original.height(x,z)>0);
terrain.edit(x,y,z,1.5,false);
hydro.refresh(x,y,z,1.5,false);
const wet=hydro.waterAt(x,terrain.height(x,z)+.2,z);
assert(Math.abs(wet.depth+y)<1e-6&&wet.level<-1);
console.log('Both T. rex crossings and water under the reshaped bank passed.');
