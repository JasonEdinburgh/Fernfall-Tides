import assert from 'node:assert/strict';
import {Scene} from 'three';
import {areaEntry} from './src/earthworks.js';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';
import {scan} from './src/flow.js';
import {createFlowMesh} from './src/flow-mesh.js';
import {createPour} from './src/tools.js';

const near=(a,b,tolerance=.0002)=>assert(Math.abs(a-b)<tolerance,`${a} vs ${b}`);
function world(){
  const land=Object.assign(createField(7321),{seed:7321});
  const water=createHydro(land),scene=new Scene(),pour=createPour(scene,land,water);
  const height=land.height;
  const log=[];
  function draw(kind,x,z,bx,bz,h=3,w=2){
    return edit(areaEntry(kind,{x,z,y:height(x,z)},{x:bx,z:bz},h,w));
  }
  function edit(entry){
    land.edit(...entry);water.refresh(...entry);log.push(entry);return entry;
  }
  function undo(){
    const e=land.undo();
    water.refresh(e.x,e.y,e.z,e.radius,!e.add,e.shape);log.pop();
  }
  function run(seconds){
    for(let i=0;i<seconds*30;i++){water.advance(1/30);pour.update(1/30);}
  }
  function reopen(){
    const other=world();
    for(const entry of JSON.parse(JSON.stringify(log)))other.edit(entry);
    assert(other.water.restore(JSON.parse(JSON.stringify(water.snapshot()))));
    return other;
  }
  const volume=()=>water.patches.reduce((n,p)=>n+p.volume(),0);
  return {land,height,water,scene,pour,volume,draw,edit,undo,run,reopen};
}

const X=-906,Z=367;
{
  const {land,height,water,draw,edit,undo}=world();
  const ground=height(X,Z);
  const [,y]=draw('wall',X-4,Z-5,X+4,Z+5,4,1.5);
  for(let i=0;i<=40;i++){
    const x=X-4+i*.2,z=Z-5+i*.25;
    near(height(x,z),y);near(scan(land.column(x,z)).at(-1).floor,y);
  }
  assert.equal(water.patches.length,0);
  edit([X,y,Z,1.4,false]);assert(height(X,Z)<y-1);
  undo();near(height(X,Z),y);undo();near(height(X,Z),ground);
  edit([X,ground-4,Z,1.1,false]);
  const old=scan(land.column(X,Z));
  assert.equal(old.length,2);
  for(const kind of ['raise','level']){
    const [,target]=draw(kind,X-3,Z+4,X+3,Z-4);
    const spans=scan(land.column(X,Z));
    assert.equal(spans.length,2);near(spans[0].floor,old[0].floor);
    near(spans[0].ceiling,old[0].ceiling);near(spans[1].floor,target);
  }
  draw('rim',X-3,Z-4,X+3,Z+4,3);
  assert(height(X+3,Z)>height(X,Z)+2);
  assert.equal(land.history.length,4);undo();assert.equal(land.history.length,3);
  console.log('Diagonal walls, courtyard, raised and level lots, tunnel and undo passed');
}
{
  const {height,water,pour,scene,run,reopen,volume}=world();
  const amount=pour(X,height(X,Z),Z,2);
  near(amount,4*Math.PI*8/3);
  assert.equal(scene.children.length,1);
  const next=reopen();near(next.volume(),amount);
  assert.equal(next.land.history.length,0);
  run(3);assert.equal(scene.children.length,0);near(volume(),amount);
  const p=water.patches[0];
  assert(p.cells.filter(c=>c[0].depth>.01).length>60);
  const {geometry}=createFlowMesh(p);
  const {position,flux}=geometry.attributes;
  for(let i=0;i<geometry.drawRange.count/6*4;i++){
    assert(position.getY(i)>0,'Hillside water drops to the sea plane');
    assert(flux.getZ(i)>=0&&flux.getZ(i)<2,'Invalid mountain pool depth');
  }
  geometry.dispose();
  near(reopen().volume(),amount);
  console.log('Pour on unedited dry land, splash cleanup, spread and immediate save passed');
}
{
  const {land,height,water,pour,draw,edit,run,reopen,volume,undo}=world();
  const [,floor]=draw('lower',X-4,Z-3,X+4,Z+3,4);
  near(height(X,Z),floor);assert(floor>0);
  edit([X,floor-3,Z,1.25,false]);
  assert.equal(pour(X,floor-4.25,Z,1.5),0);
  const amount=pour(X,floor,Z,2);
  const depth=()=>water.waterAt(X+.25,floor+.1,Z+.25)?.depth??0;
  run(6);
  assert(depth()>.25);assert(!water.waterAt(X+.25,floor-3,Z+.25));
  near(reopen().volume(),amount);near(volume(),amount);
  const before=depth();
  draw('lower',X+2,Z-1,X+15,Z+1,.5);
  run(8);assert(depth()<before);near(volume(),amount);
  assert(water.waterAt(X+10,floor,Z));
  undo();near(volume(),amount);
  near(reopen().volume(),amount);
  assert.equal(land.history.length,2);
  console.log('Lower, fill, dry cave, outlet, displacement and water save passed');
}
{
  const {water,edit,draw,undo,run,reopen}=world();
  edit([0,0,35,5,false]);edit([0,1.05,27.7,3.55,false]);
  draw('wall',-6,28,6,28,4,2);
  const pool=()=>water.waterAt(.25,-3.9,35.25)?.depth??0;
  run(18);assert(pool()<.05);
  undo();run(32);assert(pool()>.2);
  draw('wall',-6,28,6,28,4,2);run(5);assert(pool()>.1);
  near(reopen().water.waterAt(.25,-3.9,35.25).depth,pool());
  console.log('Wall blocked a sea inlet, undo reopened it, a second wall trapped water');
}
