import assert from 'node:assert/strict';
import {arena,sprint} from './src/sidestep/arena.js';
import {createBreakage,brokenPlants} from './src/breakage.js';

const run={forward:1,fast:true};
function route(floorAt,input=run,swim=false){
  const sim=arena({floorAt,waterAt:()=>swim?{level:0,ceiling:Infinity}:null,obstacles:[]});
  sim.reset([0,0,0]);
  const a=sim.actors[0];
  const advance=(duration,controls=input)=>{
    for(let i=0;i<Math.round(duration*120);i++)sim.tick(1/120,controls);
    return a.speed;
  };
  return {advance,a};
}
const speed=(ground,input,wet)=>route(ground,input,wet).advance(9);
const flat=()=>0;
assert.equal(speed(flat),sprint);
assert.equal(speed(x=>-.2*x),sprint);
assert.equal(speed((x,z)=>.25*z),sprint,'Traverse slowed as if climbing');
const gentle=speed(x=>.1*x),steep=speed(x=>.35*x);
assert(gentle<sprint-1&&steep<gentle-3&&steep>6);
const walk={forward:1},reverse={forward:-1},side={side:1};
assert(speed(x=>.35*x,walk)<speed(flat,walk));
assert(speed(x=>-.35*x,reverse)<speed(flat,reverse));
assert(speed((x,z)=>.35*z,side)<speed(flat,side));
assert.equal(speed(x=>-50+x*.3,run,true),speed(()=>-50,run,true),'Swimming followed the seabed');
const hill=route(x=>.3*Math.max(0,Math.min(x-80,55)));
let previous=0,minClimb=sprint;
while(hill.a.x<205){
  const v=hill.advance(1/120);
  assert(!hill.a.blocked&&!hill.a.air&&!hill.a.fall);
  assert(Math.abs(previous-v)<.065,'Instantaneous change in speed');
  if(hill.a.x>100&&hill.a.x<135)minClimb=Math.min(minClimb,v);
  if(hill.a.x>80&&hill.a.x<85)assert(v>17.5,'Lost momentum at the foot of the hill');
  assert(v>0&&hill.a.brake===0,'Slope triggered the brakes');
  previous=v;
}
assert(minClimb<13&&hill.a.speed===sprint);
console.log('Level, gentle and steep charge speeds (km/h)',[sprint,gentle,steep].map(v=>(v*3.6).toFixed(1)));

function crash(size,speed,second=false){
  const damage=brokenPlants(),events=[];
  const terrain={height:()=>2,sample:()=>({dry:0,snow:0,ash:0})};
  const stump={add(){}};
  const b=createBreakage(terrain,damage,e=>events.push(e),stump,32);
  const a={x:0,y:2,z:0,speed,vx:speed*.6,vz:speed*.8};
  const batch={members:[],pose(){}};
  for(const d of second?[3.5,2]:[2]){
    const item={x:.6*d,z:.8*d,y:2,size,name:'canopy',minY:.22,angle:0};
    batch.members.push({item,batch,i:batch.members.length});
  }
  const cells=new Map([['0,0',{nearEntries:batch.members,farEntries:[]}]]);
  b.update(a,1/60,cells);
  const v=a.speed;
  assert(Math.abs(a.vx-v*.6)<1e-8&&Math.abs(a.vz-v*.8)<1e-8);
  for(let i=0;i<100;i++)b.update(a,1/60,cells);
  assert.equal(v,a.speed,'Trunk hit twice');
  assert.equal(events.filter(e=>e.kind==='trunk').length,events.filter(e=>e.kind==='landing').length);
  for(const row of damage.snapshot()){
    const item={x:row[1]/1000,z:row[2]/1000,y:2,size,name:row[0]};
    b.restore(item);assert(item.down.tree&&item.down.progress===1);
  }
  return {v,rows:damage.snapshot()};
}
const small=crash(.3,19),large=crash(1,19),giant=crash(1.45,19);
assert(giant.v>5&&giant.v<large.v&&large.v<small.v&&small.v<19);
assert.equal(crash(1,9).rows.length,0);
const pair=crash(1,19,true);
assert(pair.rows.length===1&&pair.rows[0][1]===1200,'Second tree consumed the same momentum');
console.log('Speed after sapling, mature and large trunk impacts (km/h)',[small,large,giant].map(r=>(r.v*3.6).toFixed(1)));
