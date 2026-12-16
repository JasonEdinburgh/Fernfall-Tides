import assert from 'node:assert/strict';
import {createGrassTrail} from './src/grass-trail.js';

for(const mobile of [false,true]){
  const {update,uniforms:{grassPress,pressWindow}}=createGrassTrail(mobile);
  const texture=grassPress.value,box=pressWindow.value;
  const {width:n,data}=texture.image;
  const sample=(x,z)=>{
    if(!box.z||Math.max(Math.abs(x-box.x),Math.abs(z-box.y))*box.z>=.5)return [0,0,0,0];
    const wrap=v=>Math.floor(v*box.z*n)&(n-1);
    const k=4*(wrap(x)+n*wrap(z));
    return data.slice(k,k+4);
  };
  const run=(x,z,opts={})=>update({x,z,y:16,speed:19,...opts},.06);
  const idle=texture.version;
  for(const flags of [{swimming:true},{fall:{}},{air:true},{speed:0},{speed:3.6}])
    for(let i=0;i<5;i++)run(4+i,6,flags);
  assert.equal(texture.version,idle,'No uploads for walking, falling or swimming');

  // Cross two texture seams on a diagonal and check the whole segment,
  // including the gaps between consecutive positions at low frame rates.
  for(let i=-16;i<=16;i++)run(.93*i,-.75*i);
  for(let i=-15;i<=15;i+=.25){
    const [r,g,h,a]=sample(.93*i,-.75*i);
    assert(a>215&&r>184&&g<79&&h===16,'A continuous, directional trail on the correct floor');
  }
  assert.equal(sample(-4,-4)[3],0,'Grass beyond the charge is untouched');
  const full=sample(0,0)[3];
  update(null,0);
  assert.equal(sample(0,0)[3],full,'Pausing the game freezes the trail');
  run(22,4);
  run(23,4);
  assert.equal(sample(18,-4)[3],0,'Do not connect two sides of a map jump');
  assert(sample(0,0)[3]>200,'Previous marks remain in place when turning back');

  // Run past a whole texture width. The old swath must never appear ahead,
  // including when travelling towards negative coordinates.
  const span=1/box.z;
  for(const sign of [1,-1]){
    for(let i=0;i<2*span;i++){
      const x=sign*i;
      run(x,4);
      if(i>span){
        assert(sample(x-sign*12,4)[3]>220,'Recent trail still visible');
        assert.equal(sample(x+sign*7,4)[3],0,'No repeating marks');
      }
    }
  }
  for(let i=0;i<320;i++)update(null,.085);
  assert.equal(box.z,0,'Bent blades spring back after the run');
  const settled=texture.version;
  update(null,2);
  assert.equal(texture.version,settled,'No further uploads once the trail has settled');
  console.log('Grass trail passed',mobile?'touch':'desktop');
}
