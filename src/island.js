// Edit these values to make your own version of the island.
const island = {
  title: "Fernfall",
  subtitle: "Alice’s Wilds",
  seed: 7321,                 // changes the details of the surrounding world
  gentleRivers: false,        // use wider, gentler banks on new landscapes
  start: [0,43],              // x and z in metres
  walkSpeed: 4.8,             // metres per second
  flightSpeed: 22,
  dinosaurs: true,
  vegetation: true,
  // Water volumes for the saved terrain, restored after replaying edits.
  waterLevels: [],
  // Saved trees and bushes. Each row is [species, x mm, z mm, fall angle in milliradians].
  brokenPlants: [],
  edits: []                   // [x, y, z, radius, build] per brush stroke
};

// A place for your game rules. Called after the island has been generated.
// Return a function to animate your own objects every frame.
function myGame({THREE, scene, camera, terrain, notify, weather, hydro, rex}) {
  // For example, put a golden ball on the beach.
  // const ball = new THREE.Mesh(new THREE.SphereGeometry(0.7), new THREE.MeshStandardMaterial({color:0xffae21}));
  // ball.position.set(1, terrain.height(1, 29) + 1, 29);
  // scene.add(ball);
  // return (time, dt) => { ball.position.y = terrain.height(1, 29) + 1 + .3*Math.sin(time*2); };
}
