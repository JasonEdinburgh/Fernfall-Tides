import assert from 'node:assert/strict';
import * as T from 'three';
import {createCrashFX} from './src/crash-fx.js';
import {createField} from './src/field.js';
import {createHydro} from './src/hydro.js';
for(const mobile of [false,true]){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const terrain=createField(123),hydro=createHydro(terrain);
  const x=0,z=35,y=terrain.height(x,z);
  const fx=createCrashFX(scene,terrain,hydro,mobile);
  const wx={wind:7,windDir:new T.Vector2(.7,.7),day:1};
  const ev={x,y,z,dx:1,dz:0,size:1,color:new T.Color(0x567890)};
  camera.position.set(0,6,40);
  fx.burst({...ev,x:0,y:-4,z:0,kind:'trunk'});
  assert.equal(fx.stats.bursts,0);
  for(const kind of ['trunk','bush','landing','grass','herd']){
    fx.burst({...ev,kind});
    fx.update(.016,camera,wx);
    assert.equal(fx.stats.bursts,1);
    assert.equal(fx.stats.fragments>0,kind!=='herd');
    assert.equal(fx.stats.dust>0,kind!=='grass');
    fx.update(.016,camera,{...wx,underwater:true});
    assert.equal(fx.stats.fragments+fx.stats.dust,0);
    fx.clear();
    assert.equal(fx.stats.bursts,0);
  }
  // Overfill all three pools at once, then sustain a charge with fleeing animals.
  for(let n=0;n<40;n++)fx.burst({...ev,kind:'landing'});
  fx.update(.016,camera,wx);
  for(const m of scene.children){
    assert.ok(m.count<=m.instanceMatrix.count);
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    assert.ok(m.instanceColor.array.every(Number.isFinite));
  }
  for(let n=0;n<240;n++){
    if(n%12===0)fx.burst({...ev,kind:'trunk'});
    if(n%2===0)fx.burst({...ev,kind:'herd'});
    if(n%5===0)fx.burst({...ev,kind:'grass'});
    fx.update(1/60,camera,wx);
  }
  assert.ok(fx.stats.fragments>0&&fx.stats.dust>0);
  const mist=scene.children.find(m=>m.geometry.getAttribute('density'));
  const density=mist.geometry.getAttribute('density');
  const sunlit=density.getX(0),green=scene.children[0].instanceColor.getY(0);
  fx.update(0,camera,{...wx,day:0,rain:1});
  assert.ok(density.getX(0)<sunlit&&scene.children[0].instanceColor.getY(0)<green);
  for(let n=0;n<180;n++)fx.update(1/60,camera,wx);
  assert.equal(fx.stats.fragments+fx.stats.dust,0);
}
console.log('Wilds debris and footfall effects passed on both pool sizes.');
