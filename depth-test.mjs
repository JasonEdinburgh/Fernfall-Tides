// Run with node depth-test.mjs. Uses real terrain meshes without a browser.
import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera} from 'three';
import {createTerrain} from './src/surface.js';
import {adjustDepth} from './src/depth.js';

const terrain=createTerrain(new Scene(),{seed:7321,vegetation:false});
const camera=new PerspectiveCamera(64,16/9,.087,6700);
function nearAt(x,y,z){
  camera.position.set(x,y,z);
  terrain.update(camera.position);
  adjustDepth(camera,terrain);
  const {near,far,projectionMatrix}=camera;
  assert(Math.abs(projectionMatrix.elements[14]+2*near*far/(far-near))<1e-8,
    'The projection matrix must reflect the current clipping distance');
  return near;
}

assert.equal(nearAt(0,8.41,43),.087);
assert(nearAt(0,321.75,43)>4.5,'More depth precision above the lagoon');
assert.equal(nearAt(0,8.41,43),.087,'Restore close views on descent');
assert.equal(nearAt(17,9,-30),.087,'Under the arch');

// A narrow sculpture beside the camera is invisible to a single height
// sample directly under the player. Its tile must still protect it.
const clear=nearAt(150,160,50);
assert(clear>1);
terrain.edit(154,160,51,.7,true);
assert.equal(nearAt(150,160,50),.087,'Keep a nearby sculpture visible');
terrain.undo();
assert.equal(nearAt(150,160,50),clear,'Restore clearance after undo');
camera.aspect=5;
camera.updateProjectionMatrix();
const near=nearAt(150,321.75,50);
const halfHeight=near*Math.tan(camera.fov*Math.PI/360);
assert(Math.hypot(near,halfHeight,halfHeight*camera.aspect)<=12.00001,
  'Ultrawide near-plane corners must stay within the protected area');
console.log('Depth passed. Altitude, descent, arch, thin sculpture, undo and ultrawide view.');
