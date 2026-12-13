// A close near plane gives the player room to inspect leaves and tunnels.
// From the air it wastes most of the depth buffer on empty space, making
// shallow water indistinguishable from the ground. Keep sea level fixed.
export function adjustDepth(camera,terrain){
  const {x,y,z}=camera.position;
  const close=.087, margin=35;
  let near=close;
  if(y>margin){
    // The local half-metre tiles are 8 m wide. Their world-space bounds
    // include cliffs, overhangs and even narrow sculptures between samples.
    // A tile within 20 m of us gets full weight, tapering out by 36 m,
    // before the terrain begins switching to a coarser mesh.
    let top=0;
    for(const mesh of terrain.group.children){
      if(mesh.userData.step!==.5)continue;
      const {center,radius}=mesh.geometry.boundingSphere;
      const d2=(x-center.x)**2+(z-center.z)**2;
      if(d2>=36*36)continue;
      const t=Math.max(0,(Math.sqrt(d2)-20)/16);
      top=Math.max(top,(center.y+radius)*(1-t*t*(3-2*t)));
      if(y-top<=margin)break;
    }
    // Even on an ultrawide display the near plane's corners must stay
    // inside the protected area, allowing for the tile's half diagonal.
    const halfHeight=Math.tan(camera.fov*Math.PI/360);
    const limit=12/Math.hypot(1,halfHeight,halfHeight*camera.aspect);
    near+=Math.max(0,Math.min(5,limit-close,(y-top-margin)*.02));
  }
  if(camera.near!==near){
    camera.near=near;
    camera.updateProjectionMatrix();
  }
}
