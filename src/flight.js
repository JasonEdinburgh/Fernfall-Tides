// A short controlled run for comparing machines or settings. Only the
// camera moves. Keep gameplay, custom rules and the player's feet paused.
const $=id=>document.getElementById(id);
export function createFlight(camera,terrain,restore){
  const dialog=$('trial'),result=$('result'),progress=$('flightProgress'),label=$('trialText');
  const duration=8;
  let start,previous,intervals,saved,stage;
  function launch(){
    saved={position:camera.position.clone(),rotation:camera.rotation.clone(),near:camera.near,fov:camera.fov};
    camera.fov=camera.aspect<1?79:64;camera.updateProjectionMatrix();
    start=previous=undefined;stage=0;intervals=[];
    label.textContent='Preparing flight…';progress.value=0;
    result.hidden=true;
    document.body.classList.add('testing');dialog.showModal();
  }
  function finish(message,average){
    if(!dialog.open)return;
    dialog.close();document.body.classList.remove('testing');
    camera.position.copy(saved.position);camera.rotation.copy(saved.rotation);
    camera.near=saved.near;
    camera.fov=document.body.classList.contains('playingRex')?saved.fov:camera.aspect<1?79:64;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    result.textContent=message;result.hidden=!message;
    restore(average);
  }
  $('stopFlight').onclick=()=>finish('');
  dialog.oncancel=e=>{e.preventDefault();finish('');};
  // Switching away can throttle frames. Don't mix that into a comparison.
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&dialog.open)finish('Test stopped when the tab was hidden.');
  });
  function place(t){
    const d=160*Math.min(1,t/duration),x=234+d*.21,z=170-d;
    const y=Math.max(47+Math.max(0,d-98)*.41,terrain.height(x,z)+6);
    camera.position.set(x,y,z);camera.rotation.set(-.33,-.21,0,'YXZ');
    camera.updateMatrixWorld();
  }
  function tick(){
    const now=performance.now();
    // Start the warm-up only after the new valley is loaded and drawn.
    if(!stage){stage=1;place(0);return;}
    if(stage===1){start=now;stage=2;}
    if(stage===2){
      if(now-start<900)return;
      stage=3;start=previous=now;
    }else{
      intervals.push(now-previous);previous=now;
    }
    const t=(now-start)*.001;
    if(t>=duration){
      intervals.sort((a,b)=>a-b);
      const p95=intervals[Math.ceil(intervals.length*.95)-1];
      const average=intervals.length/t;
      finish(average.toFixed(1)+' FPS average\n95% of frames within '+p95.toFixed(1)+' ms',average);
      return;
    }
    place(t);
    const seconds=Math.ceil(duration-t);
    if(seconds!==Math.ceil(duration-progress.value)||t===0)
      label.textContent='Pine valley · '+seconds+' s left';
    progress.value=t;
  }
  return {launch,tick,get running(){return dialog.open;},cancel:()=>finish('')};
}
