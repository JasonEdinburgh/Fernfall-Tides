import {profile} from './quality.js';

const $=id=>document.getElementById(id);
const distance=(key,value)=>key==='horizon'?(value/1000).toFixed(2)+' km':value+' m';

// This is the WebGL context that actually draws the game. A browser can
// choose to withhold the adapter or report a generic renderer.
export function describeRenderer(renderer){
  try{
    const gl=renderer.getContext();
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    const value=info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    if(value){
      // ANGLE on Windows includes a PCI id and shader version after the name.
      const raw=value.match(/^ANGLE \([^,]+, (.+?), [^,]+\)$/)?.[1]||value;
      return raw.replace(/\s*(?:\(0x[0-9A-F]+\)|Direct3D\d+).*$/i,'').trim()||value;
    }
  }catch{}
  return 'GPU name unavailable';
}

export function graphicsControls(mobile,renderer,onApply){
  // The ranges keep the first fade complete before individual trees fade
  // out. A change to one slider never silently moves a second slider.
  const ranges=mobile?
    {horizon:[896,2816,16],trees:[320,656,8],near:[48,200,2],low:[24,112,1]}:
    {horizon:[1024,4096,32],trees:[416,896,8],near:[64,272,2],low:[32,160,1]};
  ranges.blades=[0,100,1];
  ranges.treeDensity=[0,100,1];
  const mode=$('quality');
  const switches=['effects','reflections','clouds','shadows','voxelLight'];
  const land=['density',...Object.keys(ranges)];
  let active=profile(mobile);
  function output(key){
    const value=key==='treeDensity'?$(key).value+'%':
      key==='blades' && +$(key).value===0?'Off':distance(key,+$(key).value);
    $(key+'Value').textContent=value;$(key).setAttribute('aria-valuetext',value);
  }
  function info(){
    $('device').textContent=describeRenderer(renderer);
    const c=renderer.domElement;
    $('resolution').textContent=c.width+' × '+c.height+' px';
  }
  function reflect(){
    for(const key of Object.keys(ranges)){
      $(key).value=active[key];output(key);
    }
    $('density').value=String(active.density);
    for(const key of switches)$(key).checked=active[key];
    $('reach').textContent=distance('horizon',active.horizon);
    info();
  }
  function set(settings){
    const landChanged=land.some(key=>active[key]!==settings[key]);
    active=settings;
    $('result').hidden=true;
    onApply(settings,landChanged);reflect();
  }
  function customise(){
    mode.value='custom';
    const settings={};
    for(const key of land)settings[key]=+$(key).value;
    for(const key of switches)settings[key]=$(key).checked;
    set(settings);
  }
  for(const [key,[min,max,step]] of Object.entries(ranges)){
    const input=$(key);
    Object.assign(input,{min,max,step});
    // Sliding is cheap. Only regenerate the horizon when the control settles.
    input.oninput=()=>output(key);
    // Keep density independent of the selected preset and Auto's slowdown check.
    input.onchange=key==='treeDensity'?()=>set({...active,treeDensity:+input.value}):customise;
  }
  for(const key of switches)$(key).onchange=customise;
  $('density').onchange=customise;
  const preset=quality=>set({...profile(mobile,quality),treeDensity:active.treeDensity});
  mode.onchange=()=>{if(mode.value!=='custom')preset(mode.value);};
  reflect();
  return {info,reduce:()=>preset('eco')};
}
