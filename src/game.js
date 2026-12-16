import {createBrushPanel} from './brush-panel.js';
import {areaEntry,roundEntry,dimensions} from './earthworks.js';
import {createAreaPreview} from './area-preview.js';
import {makePicker} from './picking.js';
import {createPour} from './tools.js';
import {rexControls} from './rex-controls.js';
import {graphicsControls} from './graphics.js';
import {adjustDepth} from './depth.js';
import {createFlight} from './flight.js';
import {profile,frameCounter} from './quality.js';
import {createAtlas} from './atlas.js';
import {createMinimap} from './minimap.js';
import {createWorldPicker} from './world-picker.js';
import {makeLens} from './lens.js';
import * as T from 'three';
import {createTerrain} from './surface.js';
import {createFlora} from './flora.js';
import {brokenPlants} from './breakage.js';
import {createCrashFX} from './crash-fx.js';
import {createVoxelLight} from './voxel-light.js';
import {createButterflies} from './butterflies.js';
import {createHydro} from './hydro.js';
import {createRex} from './rex/index.js';
import {createReef} from './reef.js';
import {createFauna} from './fauna.js';
import {createWeather} from './weather.js';
import {createRain} from './rain.js';
import {daylight} from './sky.js';
import {ocean,waterfall} from './world.js';
import {ambience} from './audio.js';

const $=id=>document.getElementById(id);
const clamp=T.MathUtils.clamp;
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<1100;
const pristine='<!doctype html>\n'+document.documentElement.outerHTML;
const canvas=$('world'),menu=$('settings'),body=document.body;
let timeout;
function notify(msg,ms=2450){
  clearTimeout(timeout);$('message').textContent=msg;$('message').classList.add('show');
  timeout=setTimeout(()=>$('message').classList.remove('show'),ms);
}
function fail(err){
  console.error(err); $('loading').className=''; $('loading').hidden=false;
  $('loading').querySelector('p').textContent='The world could not start. Enable hardware acceleration or try a browser with WebGL 2. '+err.message;
}

function start(){
  document.title=island.title+' Tides · '+island.subtitle;
  document.querySelector('h1').textContent=island.title;
  document.querySelector('#brand p').textContent=island.subtitle;
  if(mobile){
    body.classList.add('mobile');
    $('controls').textContent='Drag the left stick to move. Swipe to look around. Tap the map to travel to the reef, T. rex or Waterworks. Swim into deep water and use the arrows to dive or rise. Tap Fly and use the arrows to change altitude. In Sculpt, tap the land to dig, build or pour water. Tap repeatedly with a round brush or tap two corners for a rectangle. As a T. rex, hold Run while steering, or tap Sidestep to change the stick. Swipe to orbit and pinch to zoom. In Chase view, let go and move to follow again.';
  }
  const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance',alpha:false});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.087,6700);
  let eco=mobile,reflections=!mobile;
  function resize(){
    const ratio=innerWidth/innerHeight;
    camera.aspect=ratio;
    if(!body.classList.contains('playingRex'))camera.fov=ratio<1?79:64;
    camera.updateProjectionMatrix();
    const scale=eco?.85:1.55,budget=eco?950000:3200000;
    renderer.setPixelRatio(Math.min(devicePixelRatio,scale,Math.sqrt(budget/(innerWidth*innerHeight))));
    renderer.setSize(innerWidth,innerHeight,false);
  }
  resize();
  addEventListener('resize',()=>{
    resize();
    if(testFlight.running)testFlight.cancel();
    else if(menu.open){$('result').hidden=true;controls.info();preview();}
  });
  const fps=frameCounter($('fps'),$('showFps'));
  const detail=profile(mobile);
  const draw=makeLens(renderer,camera,mobile);
  const wx=createWeather(camera);
  wx.projection={focal:0,scale:1};
  wx.voxelLight=createVoxelLight(mobile);
  wx.voxelLight.setEnabled(detail.voxelLight && island.vegetation);
  const lighting=daylight(scene,renderer,mobile,detail,wx);
  const damage=brokenPlants(island.brokenPlants);
  const options={seed:island.seed,gentleRivers:!!island.gentleRivers,mobile,detail,wx,vegetation:island.vegetation,damage,impact};
  const terrain=createTerrain(scene,options);
  const log=[],hydro=createHydro(terrain);
  options.hydro=hydro;
  for(const entry of island.edits)if(terrain.edit(...entry)){
    log.push(entry);hydro.refresh(...entry);
  }
  if(island.waterLevels?.length&&!hydro.restore(island.waterLevels))notify('Water levels could not be matched to the saved terrain');
  const water=ocean(scene,terrain,renderer,mobile,detail,wx,hydro),falls=waterfall(scene,terrain,wx);
  const flora=island.vegetation?createFlora(scene,terrain,options):null;
  const butterflies=flora&&createButterflies(scene,terrain,hydro,mobile,island.seed);
  const fauna=island.dinosaurs?createFauna(scene,terrain,{...options,keepPlayerVisible:flora?.keepPlayerVisible}):null;
  const audio=ambience(),rain=createRain(scene,terrain,mobile);
  const debris=createCrashFX(scene,terrain,hydro,mobile);
  const hoofbeats=new WeakMap();
  let roared=false;
  function impact(event){
    const {x,y,z,kind,size}=event;
    if(kind==='trunk'){
      terrain.fellTree?.(x,z);
      wx.voxelLight.invalidate();
      renderer.shadowMap.needsUpdate=true;
    }
    const distance=Math.hypot(x-camera.position.x,y-camera.position.y,z-camera.position.z);
    if(distance>74)return;
    debris.burst(event);
    if(kind!=='grass')audio.impact(kind,distance,size);
  }
  function wildlife(time,dt,testing){
    const body=!testing&&rider.active?rider.player.actor:null;
    const threat=body?{x:body.x,y:body.y,z:body.z,a:body.a,speed:body.speed,vx:body.vx,vz:body.vz,roar:roared}:null;
    fauna?.update(time,camera,dt,threat);
    if(testing)return;
    roared=false;
    for(const h of fauna?.herd??[]){
      if(hoofbeats.get(h)===h.hoof)continue;
      hoofbeats.set(h,h.hoof);
      if(!h.hoof||!h.skin.visible||h.panic<.24||h.speed<1.1)continue;
      impact({kind:'herd',x:h.hoofX,y:h.hoofY,z:h.hoofZ,dx:Math.cos(h.a),dz:Math.sin(h.a),size:h.scale*1.52});
    }
    debris.update(dt,camera,wx);
  }
  const rex=island.dinosaurs?createRex(scene,terrain,{...options,onRoar:play=>audio.roar(play)}):null;
  const reef=createReef(scene,terrain,options);
  function grow(time,testing=false,dt=0){
    // Focal length in drawing-buffer pixels includes resolution, zoom and FOV.
    // Keep graphics distances as upper bounds for the streamed tree meshes.
    const projection=wx.projection;
    projection.focal=.5*canvas.height*camera.projectionMatrix.elements[5];
    projection.scale=Math.min(1,Math.max(.52,projection.focal/(mobile?410:780)));
    terrain.update(pos);
    if(!flora)return;
    const player=!testing&&rider.active?rider.player:null;
    const target=player?.skin;
    flora.focusRex(target?.position??null,target?.rotation.y,player?.actor.swimming?null:player?.state.legs);
    flora.update(time,camera,player?.actor,dt);
    wx.voxelLight.update(camera.position,terrain,flora.group,wx);
    butterflies.update(time,camera,target?.position,wx,testing);
  }
  function preview(){
    localConditions();
    wx.update(0,camera,terrain);rain(wx,camera);
    grow(time);fauna?.update(time,camera);rex?.update(time,camera,0);reef.update(time,camera,wx.underwater);falls(time);lighting.update(time,camera);
    if(!rider.active)adjustDepth(camera,terrain);
    water.update(time,camera,reflections?'fine':'eco');draw(scene,eco,wx);
  }
  function applyGraphics(settings,landChanged){
    reflections=settings.reflections;
    const reduced=!settings.effects;
    if(eco!==reduced){eco=reduced;resize();}
    slow=0;fps.reset();
    wx.voxelLight.setEnabled(settings.voxelLight && island.vegetation);
    if(landChanged){
      terrain.setDetail(settings);flora?.setDetail(settings);
      wx.voxelLight.invalidate();
    }
    lighting.setDetail(settings);water.setDetail(settings);
    renderer.shadowMap.needsUpdate=true;
    if(menu.open)preview();
  }
  const controls=graphicsControls(mobile,renderer,applyGraphics);
  let custom;
  const keys=new Set(),pos=camera.position,vel=new T.Vector3(),wish=new T.Vector3();
  let yaw=0,pitch=0,flight=false,edit=false,add=false,vertical=0,grounded=false,walking=0,feet=0;
  let swimming=false,workshop=false;
  let stickX=0,stickY=0,stickId,drag,altTimer;
  const locked=()=>document.pointerLockElement===canvas;
  const release=()=>{if(locked())document.exitPointerLock();};
  const rider=rexControls({scene,camera,terrain,hydro,mobile,notify,audio,onRoar:()=>{roared=true;}},{
    keys,start:playRex,exit:explore
  });
  function playRex(route){
    release();velocityReset();cancelArea();
    if(rider.active)explore(false);
    const start=route==='cliff'?[58,-20,-Math.PI]:route==='meadow'?[-917,381,Math.PI]:
      route==='wilds'?[-896,383,-.68]:[pos.x,pos.z,yaw];
    if(!rider.enter(...start))return;
    if(route==='wilds')rider.player.startChase();
    swimming=false;
    flight=edit=workshop=swimming=grounded=false;
    mode();moving();renderer.shadowMap.needsUpdate=true;
    if(route==='cliff'){
      rider.view();
      notify(mobile?'Push forward to go over the edge':'Hold W to run off the edge · X to try again');
    }else if(route==='wilds'){
      notify(mobile?'Roar to scatter the herd · Hold Run and push forward':'R to scare the herd · Shift + W to smash through saplings',4000);
    }else{
      notify(mobile?'Hold Run and push forward · Swipe to look':'Shift + W to charge · Q and E to sidestep · R to roar',3650);
    }
  }
  function explore(build){
    const here=rider.leave();
    if(!here)return;
    velocityReset();
    yaw=here.yaw;pitch=build?-.82:-.09;
    const ground=terrain.height(here.x,here.z);
    const wet=hydro.waterAt(here.x,ground+.45,here.z);
    feet=Math.max(ground,wet?.level??ground)+(build?10:0);
    pos.set(here.x,feet+1.75,here.z);
    flight=edit=build;grounded=!flight;
    aim();mode();moving();renderer.shadowMap.needsUpdate=true;
    notify(build?'Shape your course · Be T. rex to try it':'Exploring on foot');
  }
  function aim(){camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateMatrixWorld();}
  function look(dx,dy){
    const sensitivity=Number($('sensitivity').value)*(mobile?.005:locked()?.0024:.004);
    yaw-=dx*sensitivity;pitch=clamp(pitch-dy*sensitivity,-1.546,1.546);aim();
  }
  function moving(){
    body.classList.add('moving');clearTimeout(altTimer);
    altTimer=setTimeout(()=>{if(!edit&&!flight&&!locked()&&!keys.size&&!drag&&stickId==null)body.classList.remove('moving')},5200);
  }
  function mode(){
    if(!edit)cancelArea();
    $('fly').setAttribute('aria-pressed',String(flight));
    $('fly').querySelector('span').textContent=flight?'Walk':'Fly';
    $('sculpt').setAttribute('aria-pressed',String(edit));
    $('sculpt').querySelector('span').textContent=edit?'Finish':'Sculpt';
    $('down').hidden=!flight&&!swimming;
    $('waterTools').hidden=!workshop;
    $('undoWater').disabled=!log.length;$('brush').hidden=!edit;
    $('aim').hidden=!locked();$('undo').disabled=!log.length;
    body.classList.toggle('editing',edit);
  }
  function fly(){
    flight=!flight;vertical=flight?5:0;grounded=false;mode();moving();
    notify(flight?(mobile?'Flying · Use ↑ and ↓ to change height':'Flying · Space to rise, C to descend, Shift to hurry'):'Landing gently');
  }
  function sculpt(){
    workshop=false;edit=!edit;release();mode();moving();
    if(!edit)notify('Exploring');
  }
  function reset(){
    rider.leave();
    flight=edit=workshop=swimming=false;velocityReset();
    yaw=innerWidth<innerHeight?.115:0;pitch=-.047;
    const [x,z]=island.start;
    feet=terrain.height(x,z);
    const startWater=hydro.waterAt(x,feet+.5,z);
    if(startWater)feet=Math.max(feet,startWater.level-1.42);
    pos.set(x,feet+1.75,z);grounded=true;aim();mode();
    body.classList.remove('moving');
  }
  function velocityReset(){
    rider.clear();
    keys.clear();vel.set(0,0,0);vertical=0;stickX=stickY=0;stickId=drag=null;$('stick').firstElementChild.style.transform='';
  }

  // A swimmer keeps the same eye reference as a walker but can tuck in
  // their legs. Probe the opening at chest height so a pool above a cave
  // never puts a player inside the cave into swimming mode.
  function swimmingHere(){
    const water=hydro.waterAt(pos.x,feet+1.15,pos.z);
    const wet=water&&water.depth>(swimming?1.09:1.26)&&feet<water.level-(swimming?.98:1.16);
    if(swimming!==!!wet){
      swimming=!!wet;mode();
      if(swimming){
        grounded=false;vertical=Math.max(-3,Math.min(0,vertical));
        if(!flight)notify(mobile?'Swimming · ↓ to dive, ↑ to surface':'Swimming · C to dive, Space to surface',2400);
      }else if(!flight)vertical=Math.min(vertical,1.4);
    }
    return wet?water:null;
  }
  function walk(dt){
    const held=k=>keys.has(k)?1:0;
    const forward=held('KeyW')-held('ArrowDown')+held('ArrowUp')-held('KeyS')-stickY;
    const right=held('KeyD')-held('KeyA')+held('ArrowRight')-held('ArrowLeft')+stickX;
    let pool=swimmingHere();
    const in3d=flight||swimming;
    const speed=(flight?island.flightSpeed:swimming?3.7:island.walkSpeed)*((held('ShiftLeft')||held('ShiftRight'))?(flight?2.45:1.95):1);
    const f=in3d?forward*Math.cos(pitch):forward;
    wish.set(right*Math.cos(yaw)-f*Math.sin(yaw),0,-f*Math.cos(yaw)-right*Math.sin(yaw));
    const rise=held('Space')-Math.max(held('KeyC'),held('ControlLeft'));
    if(in3d)wish.y=forward*Math.sin(pitch)+rise;
    wish.clampLength(0,1).multiplyScalar(speed);
    vel.lerp(wish,1-Math.exp(-dt*(flight?6:swimming?8:15)));
    if(vel.lengthSq()<.0002)vel.setScalar(0);
    if(wish.lengthSq()>.02)moving();
    const steps=Math.max(1,Math.ceil(dt*(vel.length()+Math.abs(vertical))/.24));
    const delta=dt/steps;
    for(let i=0;i<steps;i++){
      const oldX=pos.x,oldZ=pos.z;
      const tryStep=(x,z)=>{
        if(terrain.density(x,feet+1.78,z)>-.08||terrain.density(x,feet+(swimming?1.21:.68),z)>0)return;
        pos.x=x;pos.z=z;
      };
      tryStep(pos.x+vel.x*delta,pos.z);
      tryStep(pos.x,pos.z+vel.z*delta);
      pool=swimmingHere();
      const bottom=swimming?.81:0;
      const ground=terrain.ground(pos.x,pos.z,feet+(swimming?1.26:.7))-bottom;
      if(flight)vertical*=Math.exp(-delta*2.9);
      else if(pool){
        const surface=pool.level-1.42;
        const idle=Math.abs(wish.y)<.045;
        // Hold depth when diving. Close to the surface, rest with eyes
        // above the waves. A submerged tunnel ceiling has priority.
        const float=idle&&feet>surface-.52&&pool.ceiling>pool.level+.45;
        const target=float?clamp((surface-feet)*7,-2.5,2.5):vel.y;
        vertical+=(target-vertical)*(1-Math.exp(-delta*12));
      }else{
        vertical=Math.max(-16,vertical-22*delta);
        if(grounded&&ground>feet-.33)feet=ground;
      }
      let next=feet+(flight?vel.y+vertical:vertical)*delta;
      if(pool&&!flight&&next>feet)next=Math.max(feet,Math.min(next,pool.level-1.36));
      if(next>feet&&terrain.density(pos.x,next+1.96,pos.z)>0){
        // Slide along sloping cave ceilings when rising, including a
        // narrow overhang at the point where a tunnel opens into the sea.
        if(swimming){
          const [nx,,nz]=terrain.normal(pos.x,next+1.96,pos.z);
          if(Math.hypot(nx,nz)>.12)tryStep(pos.x+nx*delta*4,pos.z+nz*delta*4);
        }
        next=feet;vertical=0;
      }
      feet=clamp(next,ground,320);
      grounded=!flight&&!pool&&feet<=ground+.001;
      if(grounded||feet===ground)vertical=Math.max(0,vertical);
      if(grounded){
        const dist=Math.hypot(pos.x-oldX,pos.z-oldZ);
        walking+=dist; audio.step(dist,!!hydro.waterAt(pos.x,feet+.1,pos.z));
      }
    }
    const bob=grounded?Math.sin(walking*3.1)*.032*Math.min(vel.length()/4,1):0;
    pos.y=T.MathUtils.lerp(pos.y,feet+1.75+bob,1-Math.exp(-(flight||!grounded?27:16)*dt));
    pos.y=clamp(pos.y,feet+1.35,feet+1.84);camera.updateMatrixWorld();
  }
  const point=new T.Vector3(),reach=190,cast=makePicker(terrain,camera,reach);
  const marker=new T.Mesh(new T.SphereGeometry(1,32,20),new T.MeshBasicMaterial({transparent:true,opacity:.27,depthWrite:false,color:0xffce76}));
  scene.add(marker);marker.visible=false;marker.renderOrder=10;
  let pointer=null,first=null,repeat=null;
  const pour=createPour(scene,terrain,hydro);
  const survey=createAreaPreview(scene,terrain);
  const tools=createBrushPanel(tool=>{
    cancelArea();
    add=tool==='build';
    marker.material.color.setHex(tool==='pour'?0x65ddec:add?0x9bfdab:0xffce76);
    marker.visible=false;
    $('message').classList.remove('show');
  });
  const isArea=()=>!tools.round&&tools.tool!=='pour'&&tools.tool!=='dig'&&tools.tool!=='build';
  function cancelArea(){
    first=repeat=null;
    if(drag?.drawing)drag=null;
    $('cancelArea').hidden=true;
    survey.hide();tools.feedback('');
  }
  $('cancelArea').onclick=cancelArea;
  function terrainPoint(p){
    if(!p||!pick(p))return null;
    const {x,z}=point,y=terrain.height(x,z);
    // The area tools act on the surface. Don't translate a click on a
    // cave floor to a point on the unseen roof above the player.
    if(y>point.y+.6&&terrain.density(x,point.y+.45,z)<-.05)return null;
    return {x,z,y};
  }
  // The same screen ray hits a different point after a rise or cut. Keep
  // the centre fixed for repeat taps until the player aims somewhere else.
  function brushPoint(p){
    if(!p)return null;
    if(repeat){
      const {x,z,px,py,eye,heading,tilt,w,h}=repeat;
      if(Math.hypot(p.x-px,p.y-py)<=(mobile?10:2)&&heading===yaw&&tilt===pitch&&
        w===innerWidth&&h===innerHeight&&eye.distanceToSquared(pos)<.01){
        const centre={x,z,y:terrain.height(x,z)};
        if(pos.distanceTo(centre)<=reach)return centre;
      }
      repeat=null;
    }
    return terrainPoint(p);
  }
  function brushStamp(p){
    const centre=brushPoint(p);
    if(!centre)return notify('Aim at open ground · Use Dig or Build inside caves');
    const {x,z}=centre;
    const entry=roundEntry(tools.tool,centre,tools.brushRadius,tools.brushStep);
    if(!stampAt(entry))return;
    repeat={x,z,px:repeat?.px??p.x,py:repeat?.py??p.y,eye:pos.clone(),
      heading:yaw,tilt:pitch,w:innerWidth,h:innerHeight};
  }
  function selection(b){
    if(!b||!first)return null;
    const dx=Math.abs(first.x-b.x),dz=Math.abs(first.z-b.z);
    if(tools.tool==='wall'?Math.hypot(dx,dz)<.25:Math.min(dx,dz)<.25)return null;
    return areaEntry(tools.tool,first,b,tools.height,tools.width);
  }
  function beginArea(p){
    const a=terrainPoint(p);if(!a)return false;
    if(!first){first=a;$('cancelArea').hidden=false;}
    survey.anchor(first.x,first.y,first.z);
    return true;
  }
  function aimArea(p){
    if(first&&pos.distanceTo(first)>reach){
      cancelArea();notify('First point out of reach · Start a new shape');return;
    }
    const b=terrainPoint(p);
    if(!first){
      if(b)survey.anchor(b.x,b.y,b.z);else survey.hide();
      return;
    }
    const entry=selection(b);
    if(entry){
      survey.show(entry);tools.feedback(dimensions(entry));
    }else{
      survey.anchor(first.x,first.y,first.z);
      tools.feedback(tools.tool==='wall'?'Choose the other end':'Choose the opposite corner');
    }
  }
  function finishArea(p){
    const entry=selection(terrainPoint(p));
    if(!entry){
      aimArea(null);return;
    }
    const what={wall:'Wall raised',rim:'Courtyard enclosed',level:'Site levelled',raise:'Land raised',lower:'Land lowered'}[tools.tool];
    cancelArea();
    if(stampAt(entry))notify(what+' · '+dimensions(entry),1500);
  }
  function pick(p){
    return cast(p,point,add);
  }
  function refresh(x,y,z,radius,fill,shape){
    hydro.refresh(x,y,z,radius,fill,shape);
    wx.voxelLight.invalidate();butterflies?.invalidate();
    reef.refresh(x,z,radius);rex?.reground(x,z,radius);
    water.refresh(x,z,radius);flora?.refresh(x,z,radius);fauna?.reground(x,z,radius);
    rider.invalidate();
    renderer.shadowMap.needsUpdate=true;
    if(!rider.active&&terrain.density(pos.x,feet+(swimming?1.12:.35),pos.z)>0){
      const limit=terrain.density(pos.x,pos.y,pos.z)>0?Infinity:pos.y;
      feet=Math.max(feet,terrain.ground(pos.x,pos.z,limit)-(swimming?.81:0));pos.y=feet+1.75;
    }
    mode();
  }
  function stamp(p){
    if(tools.round)return brushStamp(p);
    if(!pick(p))return notify('Aim at closer ground');
    if(tools.tool==='pour'){
      if(!pour(point.x,point.y,point.z,+$('radius').value))notify('Aim at open ground to drop water');
      return;
    }
    stampAt([point.x,point.y,point.z,+$('radius').value,add]);
  }
  function stampAt(entry){
    const [x,y,z,r,fill,shape]=entry;
    if(!shape&&fill&&Math.hypot(pos.x-x,pos.y-y,pos.z-z)<r+.4)return notify('Step back to build here');
    if(terrain.edit(...entry)){log.push(entry);refresh(...entry);return true;}
  }
  function undo(){
    cancelArea();
    const result=terrain.undo();if(!result)return notify('No edits to undo');
    log.pop();refresh(result.x,result.y,result.z,result.radius,!result.add,result.shape);notify('Edit undone',1100);
  }
  $('undo').onclick=undo;$('done').onclick=sculpt;
  $('move').onclick=()=>notify('WASD to move · Shift to hurry · Space to jump');
  $('look').onclick=()=>notify('Drag to look or double-click the view to capture your mouse');
  $('fly').onclick=fly;$('sculpt').onclick=sculpt;
  $('sound').onclick=()=>{
    try{const playing=audio.toggle();$('sound').setAttribute('aria-pressed',String(playing));$('sound').title=playing?'Mute island sounds':'Turn on island sounds';}
    catch{notify('Sound is unavailable in this browser');}
  };
  function visit(x,y,z,heading,tilt,label,duration){
    rider.leave();
    workshop=swimming=false;
    velocityReset();flight=true;edit=grounded=false;
    feet=Math.max(y-1.75,terrain.height(x,z)+3,1);
    pos.set(x,feet+1.75,z);yaw=heading;pitch=tilt;aim();mode();moving();notify(label,duration);
    renderer.shadowMap.needsUpdate=true;
  }
  function focusSite(site){
    if(site==='run'){playRex('wilds');return;}
    rider.leave();
    if(site==='rex'){
      const x=24,z=52;
      visit(x,10.3,z,Math.atan2(x-26,z-39),-.29,'T. rex beach');
      return;
    }
    if(site==='reef'){
      // Find open water even if someone has built over the usual entry.
      for(const [x,z] of [[5,14],[1,9],[9,9],[-3,5],[0,0],[4,-6]]){
        const w=hydro.waterAt(x,-1.7,z);
        if(!w||w.floor>-3.3||w.level<-.4||w.ceiling<-.5||terrain.density(x,-1.8,z)>-.48)continue;
        velocityReset();flight=grounded=edit=false;swimming=true;
        pos.set(x,-1.8,z);feet=pos.y-1.75;yaw=.09;pitch=-.11;aim();mode();moving();
        renderer.shadowMap.needsUpdate=true;
        notify(mobile?'Lagoon reef · ↑ to surface, ↓ to dive':'Lagoon reef · Space to surface, C to dive');return;
      }
      visit(5,9,14,0,-.8,'The reef entrance is blocked');
      return;
    }
    const narrow=innerWidth<innerHeight;
    const x=narrow?1:-6,z=narrow?44:33,y=narrow?17:11.5;
    visit(x,y,z,Math.atan2(x,z-31),-Math.atan2(y+.8,Math.hypot(x,z-31)),'Dig a basin, then open a channel or tunnel to the lagoon',3500);
    workshop=true;mode();
  }
  $('poolDepth').onclick=()=>{
    const pool=hydro.waterAt(.25,-4.75,35.25);
    if(!pool||pool.depth<1.6)return;
    const y=Math.min(-1.48,pool.level-.58);
    if(terrain.density(.25,y,35.25)>-.45||terrain.density(.25,y-.8,35.25)>0)return notify('The dive point is blocked');
    velocityReset();workshop=flight=grounded=edit=false;swimming=true;
    pos.set(.25,y,35.25);feet=y-1.75;yaw=0;pitch=0;
    aim();mode();moving();notify('In the basin · Facing the lagoon');
  };
  $('basin').onclick=()=>stampAt([0,0,35,5,false]);
  $('channel').onclick=()=>stampAt([0,1.05,27.7,3.55,false]);
  $('dam').onclick=()=>stampAt([0,-.6,28,4.05,true]);
  $('tunnel').onclick=()=>{
    for(const z of [29.5,27.5,25.5])stampAt([0,-1.5,z,1.5,false]);
    // Taper the lagoon end up to the shallows, clear of the rock lip.
    stampAt([0,-.7,24,1.55,false]);
    notify('Tunnel dug · Undo once for each of the four cuts');
  };
  $('undoWater').onclick=undo;
  $('closeWater').onclick=()=>{workshop=false;mode();};
  function roar(){
    if(!rex||!rex.skin.visible||pos.distanceTo(rex.skin.position)>39)return;
    if(rex.roar()&&$('sound').getAttribute('aria-pressed')!=='true')notify('Turn on island sounds to hear the roar');
  }
  $('roar').onclick=roar;
  function localConditions(){
    const water=hydro.waterAt(pos.x,pos.y,pos.z);
    const depth=water?water.level-pos.y:0;
    wx.underwater=depth>.002;wx.submersion=Math.max(0,depth);
    wx.poolTop=water?.level??0;
    wx.sheltered=wx.underwater&&terrain.hasEdits(pos.x,pos.z)&&terrain.height(pos.x,pos.z)>pos.y+.25;
    if(workshop){
      const pool=hydro.waterAt(.25,-4.75,35.25);
      const depth=$('poolDepth'),ready=pool&&pool.depth>=1.6;
      depth.disabled=!ready;
      const label=pool?(ready?'Dive ':'')+pool.depth.toFixed(2)+' m':'Dry basin';
      if(depth.textContent!==label)depth.textContent=label;
    }
    const near=rex&&rex.skin.visible&&Math.hypot(pos.x-27,pos.z-35.8)<26;
    $('roar').hidden=rider.active||!near||workshop||edit||wx.underwater;
  }
  const atlas=createAtlas({terrain,camera,visit,home:reset,focusSite,hasRex:!!rex});
  function chart(){
    cancelArea();
    if(atlas.open){atlas.close();return;}
    if(menu.open)menu.close();
    release();velocityReset();atlas.showModal();
  }
  $('openAtlas').onclick=chart;
  const minimap=createMinimap(terrain,chart);
  $('last').onclick=()=>{
    if(!log.length)return;
    const [x,y,z]=log.at(-1);
    menu.close();visit(x,Math.max(y,0)+12,z+11,0,-.8,'Last edit');
  };
  function settings(){
    cancelArea();
    if(menu.open){menu.close();return;}
    release();velocityReset();$('last').hidden=!log.length;controls.info();menu.showModal();
  }
  const testFlight=createFlight(camera,terrain,average=>{
    fps.reset();
    if(Number.isFinite(average))$('fps').firstElementChild.textContent=average.toFixed(1);
    renderer.shadowMap.needsUpdate=true;
    preview();settings();$('runFlight').focus();
  });
  $('runFlight').onclick=()=>{
    menu.close();fps.reset();renderer.shadowMap.needsUpdate=true;testFlight.launch();
  };
  $('menu').onclick=$('close').onclick=$('resume').onclick=settings;
  $('home').onclick=()=>{menu.close();reset();};
  const worlds=createWorldPicker(pristine,island);
  $('save').onclick=()=>{
    worlds.save(log,hydro.snapshot(),damage.snapshot());
    menu.close();notify('Playable copy created');
  };
  // A second finger can select tools while the first is still moving.
  // Some browsers omit the synthetic click following a multi-touch drag.
  // Open the atlas on the native click. Opening it on pointerup would
  // send that click through to a destination underneath the finger.
  if(mobile)for(const button of document.querySelectorAll('#tips button,#options button,#minimap button,#brush button,#waterTools button,#roar,#rexBar button,#strafe')){
    const opensAtlas=button.id==='openAtlas'||button.id==='mapFace';
    let press;
    button.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')press=e.pointerId;});
    button.addEventListener('pointerup',e=>{
      if(e.pointerType!=='touch'||press!==e.pointerId)return;
      press=null;
      if(opensAtlas&&e.isPrimary)return;
      if(button.contains(document.elementFromPoint(e.clientX,e.clientY)))button.click();
    });
    if(opensAtlas)continue;
    button.addEventListener('click',e=>{
      if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents&&e.isTrusted){
        e.stopImmediatePropagation();e.preventDefault();
      }
    },true);
  }
  function jump(){if(grounded&&!flight&&!swimming){vertical=7.4;grounded=false;}}
  addEventListener('keydown',e=>{
    if($('worldPicker').open)return;
    if(e.code==='F3'){e.preventDefault();if(!e.repeat)fps.toggle();return;}
    if(testFlight.running)return;
    if(e.code==='KeyM'&&!e.repeat){chart();return;}
    if(menu.open||atlas.open)return;
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();if(!e.repeat)undo();return;}
    if(e.altKey||e.metaKey)return;
    if(!e.ctrlKey&&!e.repeat&&minimap.key(e))return;
    if(e.code==='KeyV'&&!e.ctrlKey){
      if(!e.repeat&&island.dinosaurs){if(rider.active)explore(false);else playRex();}
      return;
    }
    if(rider.active){
      if(e.code==='Escape'&&!e.repeat)settings();
      else rider.keyboard(e);
      return;
    }
    if(e.ctrlKey&&e.code!=='ControlLeft')return;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
    if(e.repeat)return;
    keys.add(e.code);
    if(e.code==='KeyR')roar();
    if(e.code==='KeyF')fly();
    if(e.code==='Space')jump();
    if(e.code==='KeyE')sculpt();
    if(e.code==='Escape'&&first){cancelArea();return;}
    if(e.code==='Escape'&&!locked()){if(edit)sculpt();else settings();}
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  addEventListener('blur',()=>{cancelArea();velocityReset();});
  document.addEventListener('pointerlockchange',()=>{mode();moving();drag=null;});
  document.addEventListener('pointerlockerror',()=>notify('Drag to look around'));
  canvas.ondblclick=()=>{
    if(rider.active)return rider.recenter();
    if(!edit&&!mobile&&!locked())canvas.requestPointerLock?.()?.catch(()=>notify('Drag to look around'));
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(rider.active)return rider.drag(e);
    if(locked()||drag)return;
    pointer={x:e.clientX,y:e.clientY};
    const drawing=edit&&isArea()&&e.button===0,finishing=!!first;
    if(drawing&&!beginArea(pointer))return notify('Choose nearby open ground · Use Dig or Build inside caves');
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,d:0,drawing,finishing,lookOnly:e.button!==0};
    canvas.setPointerCapture(e.pointerId);moving();
  };
  canvas.onpointermove=e=>{
    if(rider.active)return rider.drag(e);
    if(locked()){look(e.movementX,e.movementY);return;}
    pointer={x:e.clientX,y:e.clientY};
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.d+=Math.hypot(dx,dy);
    if(drag.d>3&&!drag.drawing)look(dx,dy);
    drag.x=e.clientX;drag.y=e.clientY;
  };
  canvas.onpointerup=e=>{
    if(rider.active)return rider.drag(e);
    if(drag?.id!==e.pointerId)return;
    const released={x:e.clientX,y:e.clientY};
    if(drag.drawing){
      if(drag.finishing||drag.d>=5)finishArea(released);
      else aimArea(null);
    }else if(drag.lookOnly&&drag.d<7&&first)cancelArea();
    else if(edit&&!isArea()&&!drag.lookOnly&&drag.d<7)stamp(released);
    if(e.pointerType==='touch')pointer=null;
    drag=null;moving();
  };
  canvas.onpointerleave=()=>pointer=null;
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(rider.active)return rider.drag(e);
    if(drag?.id===e.pointerId){drag=null;pointer=null;cancelArea();}
  };
  const stick=$('stick');
  stick.onpointermove=e=>{
    if(stickId!==e.pointerId)return;
    const box=stick.getBoundingClientRect(),r=box.width*.35;
    const dx=e.clientX-box.x-box.width*.5,dy=e.clientY-box.y-box.height*.5,len=Math.max(r,Math.hypot(dx,dy));
    stickX=dx/len;stickY=dy/len;
    stick.firstElementChild.style.transform='translate('+stickX*r+'px,'+stickY*r+'px)';
  };
  stick.onpointerdown=e=>{stickId=e.pointerId;stick.setPointerCapture(e.pointerId);stick.onpointermove(e);moving();};
  stick.onlostpointercapture=()=>{stickId=null;stickX=stickY=0;stick.firstElementChild.style.transform='';};
  for(const [id,code] of [['up','Space'],['down','KeyC']]){
    $(id).onpointerdown=e=>{$(id).setPointerCapture(e.pointerId);keys.add(code);if(id==='up')jump();};
    $(id).onlostpointercapture=()=>keys.delete(code);
  }
  reset();
  custom=myGame({THREE:T,scene,camera,terrain,notify,weather:wx,hydro,rex,flora,fauna,debris,get playerRex(){return rider.player;}});
  const now=()=>performance.now();
  let time=0,prev=0,slow=0,frames=0,paused=false;
  function frame(ms){
    const elapsed=(ms-prev)*.001,dt=Math.min(.085,elapsed);prev=ms;
    if(!menu.open&&!atlas.open&&!document.hidden){
      if(paused){fps.reset();paused=false;}
      const testing=testFlight.running;
      if(testing){
        testFlight.tick();
        if(!testFlight.running){requestAnimationFrame(frame);return;}
      }else{
        time+=dt;hydro.advance(dt,now);pour.update(dt);
        if(rider.active)rider.update(dt,stickX,stickY);
        else walk(dt);
        const rexBody=rider.active?rider.player.actor:null;
        minimap.update(rexBody||pos,rexBody?rexBody.a+Math.PI/2:-yaw);
      }
      const renderTime=time+(testing?$('flightProgress').value:0);
      // Keep sky updates and rain at the regular rate for a representative flight.
      localConditions();wx.update(dt,camera,terrain,testing);rain(wx,camera);audio.update(wx,camera);
      const slowed=rider.active&&(rider.player.slowed||rider.player.inspecting);
      const simDt=testing?0:slowed?dt*.5:dt;
      grow(renderTime,testing,simDt);wildlife(renderTime,simDt,testing);
      rex?.update(renderTime,camera,testing?0:dt);reef.update(renderTime,camera,wx.underwater);falls(renderTime);
      if(!testing)custom?.(time,dt);
      lighting.update(renderTime,camera);marker.visible=false;
      if(testing||!rider.active)adjustDepth(camera,terrain);
      water.update(renderTime,camera,reflections?'fine':'eco');
      if(!testing&&edit&&tools.round){
        const centre=brushPoint(drag&&(drag.lookOnly||drag.d>3)?null:pointer);
        if(centre)survey.circle(centre,tools.tool,tools.brushRadius);
        else survey.hide();
      }else if(!testing&&edit&&isArea()){
        aimArea(drag&&!drag.drawing?null:pointer);
      }else if(!testing&&edit&&!mobile&&pointer&&!drag&&pick(pointer)){
        marker.position.copy(point);marker.scale.setScalar(+$('radius').value);marker.visible=true;
      }
      draw(scene,eco,wx);fps.tick();
      if(!frames++){$('loading').classList.add('ready');setTimeout(()=>$('loading').hidden=true,550);}
      if(!testing&&frames>12&&!eco&&$('quality').value==='auto'){
        slow=elapsed>.042?slow+1:Math.max(0,slow-1);
        if(slow>35)controls.reduce();
      }
    }else paused=true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
setTimeout(()=>{try{start();}catch(e){fail(e);}},70);
