// Run node rex-test.mjs to test the live animal without a browser.
import {Scene,Vector3} from 'three';
import assert from 'node:assert/strict';
import {createField} from './src/field.js';
import {createRex} from './src/rex/index.js';
import {stance} from './src/rex/rig.js';

for(const mobile of [false,true]){
  const field=createField(7321),scene=new Scene(),camera={position:new Vector3(24,10,52)};
  let clock=0,wet=false,voice;
  const hydro={waterAt(x,y,z){
    if(wet&&Math.hypot(x-22,z-39.2)<1.9){
      const floor=field.height(x,z);
      return {floor,ceiling:Infinity,level:floor+1.4,depth:1.4};
    }
    return null;
  }};
  const rex=createRex(scene,field,{seed:7321,mobile,hydro,onRoar:play=>{voice=play;}});
  const {skin}=rex,dt=mobile?1/30:1/60;
  const tick=(d=dt)=>{clock+=d;rex.update(clock,camera,d);};
  const run=seconds=>{for(let i=0;i<Math.round(seconds/dt);i++)tick();};
  tick(0);
  assert.equal(skin.skeleton.bones.length,20);
  assert(skin.visible);
  const feet=['Left','Right'].map(name=>skin.getObjectByName(name+' toes'));
  const last=[null,null],origin=skin.position.clone(),jaw=skin.getObjectByName('Jaw');
  const g=skin.geometry,pt=new Vector3(),lid=g.userData.lids[190].id;
  const eyeOpen=g.getAttribute('position').getY(lid);
  let blink=0,slip=0,gap=0,lowest=1,tailClearance=10,plants=0;
  let maxOpen=0;
  assert(rex.roar());assert(!rex.roar());
  let audio,started=false;
  voice({sampleRate:mobile?44100:48000,
    createBuffer(channels,size,sampleRate){
      assert.equal(channels,1);audio=new Float32Array(size);
      return {sampleRate,getChannelData(){return audio;}};
    },
    createBufferSource(){return {connect(){},start(){started=true;}};}
  },{});
  const peak=audio.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
  assert(started&&peak>.1&&peak<1&&audio.at(-1)===0);
  for(let i=0;i<Math.round(16*2.26/dt);i++){
    tick();
    maxOpen=Math.max(maxOpen,-jaw.rotation.z);
    blink=Math.max(blink,Math.abs(g.getAttribute('position').getY(lid)-eyeOpen));
    const phase=clock/2.26+(stance-.5)*.5;
    for(const [j,foot] of feet.entries()){
      // Two points test both pad translation and rotation through turns.
      const centre=new Vector3(0,-.15,0).applyMatrix4(foot.matrixWorld);
      const toe=new Vector3(.61,-.15,.04).applyMatrix4(foot.matrixWorld);
      const bearing=(phase+j*.5)%1<stance;
      const ground=field.height(centre.x,centre.z);
      lowest=Math.min(lowest,centre.y-ground,toe.y-field.height(toe.x,toe.z));
      if(bearing){
        if(last[j]){
          slip=Math.max(slip,centre.distanceTo(last[j].centre),toe.distanceTo(last[j].toe));
        }else plants++;
        gap=Math.max(gap,Math.abs(centre.y-ground));
        last[j]={centre,toe};
      }else last[j]=null;
    }
    // Sample a few real vertices at the end of the flexible tail.
    for(let k=0;k<220;k+=17){
      skin.getVertexPosition(k,pt).applyMatrix4(skin.matrixWorld);
      tailClearance=Math.min(tailClearance,pt.y-field.height(pt.x,pt.z));
    }
  }
  console.log({mobile,triangles:g.index.count/3,slip,gap,lowest,plants,tailClearance,maxOpen,blink,peak});
  assert(origin.distanceTo(skin.position)<.03);
  assert(maxOpen>.39&&blink>.05&&plants>=32);
  assert(slip<1e-6&&gap<.035&&lowest>-.05&&tailClearance>.01);

  // The same route must pause and then recover after a cut, mound or flood.
  for(const kind of ['cut','mound','flood']){
    const x=22,z=39.2,r=1.75,add=kind==='mound';
    if(kind==='flood')wet=true;
    else{
      field.edit(x,field.height(x,z)+(add?.8:0),z,r,add);
      rex.reground(x,z,r);
    }
    let previous,elapsed=0;
    do{
      previous=skin.position.clone();tick();elapsed+=dt;
      assert(elapsed<40&&skin.visible);
    }while(previous.distanceTo(skin.position)>1e-7);
    run(1.2);
    assert(previous.distanceTo(skin.position)<1e-6);
    assert(Math.hypot(previous.x-x,previous.z-z)>r);
    if(wet)wet=false;
    else{field.undo();rex.reground(x,z,r);}
    run(2);
    assert(previous.distanceTo(skin.position)>1);
    run(6); // Clear the site before changing it again.
    console.log(kind,'stopped before obstacle and resumed');
  }
  const pos=skin.position.clone();
  rex.reground(800,-100,4);tick(0);
  assert(skin.position.distanceTo(pos)<1e-8);
  camera.position.set(900,40,-300);tick();assert(!skin.visible);
  camera.position.set(24,10,52);tick();assert(skin.visible);
  assert.equal(field.history.length,0);
}
