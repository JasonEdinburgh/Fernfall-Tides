// Distances in world metres. "near" and "trees" are the far ends of
// two gradual fades. Fog is nearly opaque by the time the last tiles end.
const desktop={
  ultra:{horizon:3712,near:244,trees:840,low:145,blades:100,density:2},
  fine: {horizon:3200,near:174,trees:704,low:115,blades:75,density:1.5},
  auto: {horizon:2560,near:142,trees:592,low:90,blades:55},
  eco:  {horizon:1472,near:96, trees:432,low:54,blades:30}
};
const touch={
  ultra:{horizon:2496,near:156,trees:576,low:96,blades:58,density:1.5},
  fine: {horizon:2048,near:104,trees:488,low:68,blades:46},
  auto: {horizon:1248,near:68, trees:368,low:44,blades:32},
  eco:  {horizon:1024,near:58, trees:320,low:33,blades:20}
};
export function profile(mobile,quality='auto'){
  const lighting=quality!=='eco',fine=lighting&&(!mobile||quality!=='auto');
  return {density:1,treeDensity:100,effects:fine,reflections:fine,clouds:lighting,shadows:lighting,voxelLight:lighting,
    ...(mobile?touch:desktop)[quality]};
}

// Count completed draws over wall time. Neither simulation time (which is
// clamped during a long frame) nor the monitor's nominal Hz enters the math.
export function frameCounter(readout,switcher){
  let started=null,frames=0;
  function reset(){
    started=null;frames=0;
    readout.firstElementChild.textContent='–';
  }
  switcher.onchange=()=>{readout.hidden=!switcher.checked;reset();};
  document.addEventListener('visibilitychange',reset);
  return {
    toggle(){switcher.checked=!switcher.checked;switcher.onchange();},
    reset,
    tick(){
      if(readout.hidden)return;
      const now=performance.now();
      if(started===null){started=now;return;}
      frames++;
      const elapsed=now-started;
      if(elapsed<600)return;
      const fps=1000*frames/elapsed;
      readout.firstElementChild.textContent=fps.toFixed(fps<10?1:0);
      readout.title=(elapsed/frames).toFixed(1)+' ms per frame · F3 to hide';
      started=now;frames=0;
    }
  };
}
