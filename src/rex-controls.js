import {createPlayer} from './sidestep/player.js';

const $=id=>document.getElementById(id);
const lateral=['KeyA','KeyD','ArrowLeft','ArrowRight'];
const nav=[...lateral,'KeyW','KeyS','ArrowUp','ArrowDown','KeyQ','KeyE','ShiftLeft','ShiftRight','ControlLeft','ControlRight'];

// Keep one camera, terrain and weather clock. Only the active controller
// receives movement and owns the camera. Allocate the extra rig on demand.
export function rexControls(options,{keys,start,exit}){
  const {notify,mobile}=options;
  let player,running=false,strafe=false;
  const taps=new Set(),points=new Map();
  const down=(...codes)=>Number(codes.some(code=>keys.has(code)||taps.has(code)));
  function clear(){
    running=false;taps.clear();points.clear();
    $('run').classList.remove('held');
  }
  function display(active){
    document.body.classList.toggle('playingRex',active);
    for(const id of ['rexBar','rexStats','rexExtras'])$(id).hidden=!active;
    $('rexPad').hidden=!active||!mobile;
    $('rexSettings').open=active;
    strafe=false;$('strafe').setAttribute('aria-pressed','false');
    clear();
  }
  function sync(){
    $('slow').checked=player.slowed;
    $('inspect').checked=player.inspecting;
  }
  function enter(x,z,yaw){
    player??=createPlayer(options);
    if(!player.enter(x,z,yaw)){
      notify('Look for open ground on land, then try Be T. rex again');
      return false;
    }
    player.paint(+$('colour').value);
    display(true);sync();
    return true;
  }
  function leave(){
    if(!player?.active)return;
    const {x,y,z,a}=player.actor;
    player.leave();display(false);
    return {x,y,z,yaw:-Math.PI/2-a};
  }
  function roar(){
    if(player.roar()&&$('sound').getAttribute('aria-pressed')!=='true')notify('Turn on the speaker to hear your roar');
  }
  function slow(){player.slow();sync();}
  function inspect(){player.inspect();sync();}
  function view(){player.cycle();sync();}
  function restart(){clear();player.reset();sync();}
  $('beRex').hidden=$('rexSettings').hidden=!island.dinosaurs;
  $('beRex').onclick=()=>start();
  $('tumble').onclick=()=>{$('settings').close();start('cliff');};
  $('sprint').onclick=()=>{$('settings').close();start('meadow');};
  $('restart').onclick=()=>{$('settings').close();restart();};
  $('slow').onchange=slow;
  $('inspect').onchange=inspect;
  $('colour').onchange=()=>player?.paint(+$('colour').value);
  $('call').onclick=roar;
  $('view').onclick=view;
  $('rexSculpt').onclick=()=>exit(true);
  $('explore').onclick=()=>exit(false);
  $('strafe').onclick=()=>{
    strafe=!strafe;$('strafe').setAttribute('aria-pressed',String(strafe));
    notify(strafe?'Push left or right to sidestep':'Push left or right to turn',1400);
  };
  $('run').onpointerdown=e=>{
    $('run').setPointerCapture(e.pointerId);running=true;$('run').classList.add('held');
  };
  $('run').onlostpointercapture=()=>{running=false;$('run').classList.remove('held');};
  function keyboard(e){
    const code=e.code;
    if(e.ctrlKey&&!lateral.includes(code)&&!code.startsWith('Control')&&!code.startsWith('Arrow'))return;
    if(nav.includes(code)){
      e.preventDefault();keys.add(code);
      // A quick tap can start and finish between two rendered frames.
      if(!e.repeat){
        taps.add(code);
        if(e.ctrlKey&&lateral.includes(code))taps.add('SideTap');
      }
      return;
    }
    const action={KeyR:roar,Space:roar,KeyB:()=>exit(true),KeyC:view,KeyF:inspect,KeyL:slow,KeyX:restart}[code];
    if(action){e.preventDefault();if(!e.repeat)action();}
  }
  function update(dt,x,y){
    const horizontal=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
    const side=down('KeyE')-down('KeyQ')||(down('ControlLeft','ControlRight','SideTap')?horizontal:0)||
      (strafe&&Math.abs(x)>.2?Math.sign(x):0);
    player.update(dt,{
      forward:-y||down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),
      turn:side?0:(!strafe&&x)||horizontal,side,
      fast:running||!!down('ShiftLeft','ShiftRight')
    });
    taps.clear();
    const speed=Math.abs(player.speed)*3.6;
    if($('gait').textContent!==player.pace)$('gait').textContent=player.pace;
    const value=speed.toFixed(1);
    if($('speed').textContent!==value){
      $('speed').textContent=value;
      $('rexStats').style.setProperty('--speed',Math.min(1,speed/68.4));
    }
  }
  const canvas=$('world');
  const gap=()=>{
    const [a,b]=points.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  function drag(e){
    const id=e.pointerId,x=e.clientX,y=e.clientY;
    if(e.type==='pointerdown'){points.set(id,{x,y});canvas.setPointerCapture(id);return;}
    const old=points.get(id);
    if(!old)return;
    if(e.type!=='pointermove'){points.delete(id);return;}
    const before=points.size===2?gap():0;
    points.set(id,{x,y});
    if(before)player.zoom(gap()/before);
    else if(points.size===1){
      const gain=+$('sensitivity').value;
      player.look((x-old.x)*gain,(y-old.y)*gain);
    }
  }
  canvas.addEventListener('wheel',e=>{
    if(!player?.active||document.querySelector('dialog[open]'))return;
    e.preventDefault();player.zoom(Math.exp(-e.deltaY*.001));
  },{passive:false});
  return {enter,leave,clear,keyboard,drag,update,view,
    invalidate:()=>player?.invalidate(),recenter:()=>player.recenter(),
    get player(){return player;},get active(){return !!player?.active;}};
}
