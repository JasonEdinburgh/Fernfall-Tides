// Real sculpting strokes, independent of browser timing. Pass --stress
// to include a large active flood, or --long to measure settling times.
import assert from 'node:assert/strict';
import {createField} from './src/field.js';
import {createFlow,flowStep} from './src/flow.js';
import {createHydro} from './src/hydro.js';
import {areaEntry} from './src/earthworks.js';

const near=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`);
const round=x=>Number(x.toFixed(5));

// One stroke crosses an open inlet and a pond behind an intact ridge.
// Both start below sea level. Only the inlet can exchange with the ocean.
{
  let built=false;
  const field={column(x,z){
    const wet=z>1&&z<9&&(x<6||x>7&&x<14);
    const fill=built&&x>3&&x<10&&z>2&&z<8;
    return {h:wet&&!fill?-2:3};
  }};
  const f=createFlow(field,{minX:0,minZ:0,nx:40,nz:20});
  const pond=()=>f.cells.reduce((v,c,i)=>v+(i%40>=14?c[0].depth*.25:0),0);
  const initial=f.volume();
  near(pond(),112);
  built=true;f.refresh(6.5,5,5,true);
  near(f.exchange,-36);near(pond(),112);
  for(let i=0;i<120;i++)f.tick();
  near(f.volume()-f.exchange,initial);near(pond(),112);
  assert(!f.awake);
  built=false;f.refresh(6.5,5,5,true);
  for(let i=0;i<120;i++)f.tick();
  near(f.volume()-f.exchange,initial);near(pond(),112);
}

// Momentum can still point out of a cell the instant it empties. Check
// the sparse frontier against the same pair on a fully active tiny grid.
{
  const field={column:x=>({h:x<.5?1:x<1?.55:500})};
  const pair=nx=>createFlow(field,{minX:0,minZ:0,nx,nz:1,sea:null});
  const a=pair(2),b=pair(10);
  a.cells[0][0].depth=b.cells[0][0].depth=1;
  for(let tick=1;tick<=360;tick++){
    a.tick();b.tick();
    near(a.cells[0][0].depth,b.cells[0][0].depth,1e-12);
    near(b.volume(),.25);
    if(tick===27){
      near(b.cells[0][0].depth,.00329725);
      assert.equal(b.changed[0],b.revision);
      assert(b.changed[9]<b.revision);
    }
  }
  b.cells[9][0].depth=.3;
  b.wake();assert(b.changed.every(t=>t===b.revision));
  b.tick();assert(b.cells[8][0].depth>0);
}

function terrace(kind,x,z,bx,bz,height){
  const field={seed:7321,...createField(7321)},water=createHydro(field);
  const stroke=areaEntry(kind,{x,z,y:field.height(x,z)},{x:bx,z:bz},height,1);
  const start=performance.now();
  field.edit(...stroke);water.refresh(...stroke);
  const ms=performance.now()-start;
  const p=water.patches[0],initial=p.volume()-p.exchange;
  const times=[],samples=[];
  function sample(t){
    let top=0,side=0;
    for(const c of p.cells){
      const s=c.at(-1);
      assert(s.depth>=0&&Number.isFinite(s.depth));
      if(s.floor<=0||s.depth<.003)continue;
      if(Math.abs(s.floor-stroke[1])<.001)top+=s.depth*.25;
      else side+=s.depth*.25;
    }
    near(p.volume()-p.exchange,initial);
    samples.push([t,round(top),round(side)]);
    if(kind!=='lower'){
      assert(top<.001,'Sea water surged over the new top');
      assert(side<.001,'Sea water surged over the new banks');
    }
  }
  const seconds=kind==='lower'?4:process.argv.includes('--long')?360:10;
  sample(0);
  for(let i=1;i<=seconds/flowStep&&p.awake;i++){
    const t=performance.now();p.tick();times.push(performance.now()-t);
    if(i===30||i===120||i===240||i===600)sample(i*flowStep);
  }
  near(p.volume()-p.exchange,initial);
  times.sort((a,b)=>a-b);
  console.log(kind,[x,z,bx,bz],{
    cells:p.cells.length,editMS:round(ms),samplesSecondsTopM3SideM3:samples,
    exchangeM3:round(p.exchange),simSeconds:round(times.length*flowStep),asleep:!p.awake,
    medianTickMS:round(times[Math.floor(times.length*.5)]),p95TickMS:round(times[Math.floor(times.length*.95)])
  });
}
terrace('level',20,24,-21,-15,0);
terrace('raise',23,30,-21,-18,3);
terrace('level',31,31,-31,-42,0);
if(process.argv.includes('--stress')){
  terrace('level',20,24,-90,-81,0);
  terrace('lower',67,10,261,206,5);
}
