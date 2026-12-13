import * as T from 'three';
import {WeatherEngine} from './weather-study/weatherEngine.ts';
import {createDemoWeather} from './weather-study/demo.ts';

const $=id=>document.getElementById(id);
const {lerp,smoothstep}=T.MathUtils;
const UP=new T.Vector3(0,1,0);

// Two independent samples of the MIT Weather Study demo, combined in world
// coordinates. Neither the cell nor its lightning is attached to the viewer.
export function createWeather(camera){
  const data=createDemoWeather();
  const fair=new WeatherEngine(data),front=new WeatherEngine(data);
  fair.timeSpeed=front.timeSpeed=0;
  fair.setWeather('SCATTERED',true);front.setWeather('THUNDERSTORM',true);
  const wx={
    time:0,hour:16.5,day:1,warm:0,sun:new T.Vector3(),moon:new T.Vector3(),sunColor:new T.Color(),
    cloud:.44,cover:0,storm:new T.Vector4(0,0,415,0),wind:5,windDir:new T.Vector2(.34,.94),
    offset:new T.Vector2(),wet:0,rain:0,flash:0,strike:0,bolt:new T.Vector3(),update
  };
  const cell=wx.storm, forward=new T.Vector3(),drift=new T.Vector2(),wind=new T.Vector2();
  const panel=$('weatherPanel'),clock=$('skyClock'),time=$('hour'),run=$('cycle');
  let active=false,mode='fair',next=Infinity,last=-Infinity;
  function show(open){
    if(open&&document.pointerLockElement)document.exitPointerLock();
    if(!open&&$('weather').contains(document.activeElement))document.activeElement.blur();
    panel.hidden=!open; clock.setAttribute('aria-expanded',String(open));
  }
  clock.onclick=()=>show(panel.hidden);
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#weather'))show(false);});
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]'))return;
    if(e.code==='KeyT'&&!e.repeat&&!document.body.classList.contains('editing'))show(panel.hidden);
    if(e.code==='Escape'&&!panel.hidden){show(false);e.stopImmediatePropagation();}
    if(!panel.hidden&&e.target.closest?.('#weather')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.stopImmediatePropagation();
    if(e.code==='KeyE'||e.code==='KeyM')show(false);
  });
  time.oninput=()=>{run.checked=false;wx.hour=Number(time.value)/60;};
  for(const b of panel.querySelectorAll('[data-hour]')){
    b.onclick=()=>{time.value=Number(b.dataset.hour)*60;time.oninput();};
  }
  for(const b of panel.querySelectorAll('[data-weather]')){
    b.onclick=()=>{
      mode=b.dataset.weather;active=mode==='here'||mode==='ahead';
      fair.setWeather(mode==='clear'?'SUNNY':'SCATTERED',true);
      if(active){
        camera.getWorldDirection(forward);forward.y=0;forward.normalize();
        const distance=mode==='ahead'?1040:0;
        cell.set(camera.position.x+forward.x*distance,camera.position.z+forward.z*distance,415,0);
        drift.set(-forward.x,-forward.z).multiplyScalar(5.5);
        next=wx.time+4;last=-Infinity;
      }else next=Infinity;
      for(const choice of panel.querySelectorAll('[data-weather]'))choice.setAttribute('aria-pressed',String(choice===b));
    };
  }
  function update(dt,view,terrain,testing=false){
    wx.time+=dt;
    if(run.checked&&!testing)wx.hour=(wx.hour+dt*.1)%24;
    fair.timeOfDayHours=front.timeOfDayHours=wx.hour;
    const a=fair.step(dt),b=front.step(dt),p=view.position;
    wx.sun.fromArray(a.sunDir).applyAxisAngle(UP,-1.62);
    wx.moon.fromArray(a.moonDir).applyAxisAngle(UP,-1.62);
    wx.day=smoothstep(wx.sun.y,-.235,.16);
    wx.warm=Math.exp(-Math.pow((wx.sun.y-.055)/.236,2));
    wx.sunColor.setRGB(a.sunCol[0],a.sunCol[1]*(1-.59*wx.warm),a.sunCol[2]*(.94-.79*wx.warm));
    cell.x+=dt*drift.x;cell.y+=dt*drift.y;
    cell.w=T.MathUtils.damp(cell.w,active?1:0,1.35,dt);
    if(!active&&cell.w<.001)cell.w=0;
    const distance=Math.hypot(cell.x-p.x,cell.y-p.z);
    const altitude=1-smoothstep(p.y,335,400);
    wx.cover=(1-smoothstep(distance/cell.z,.35,1))*cell.w*altitude;
    wx.cloud=T.MathUtils.damp(wx.cloud,a.cloudCoverage,1.5,dt);
    wx.density=a.cloudDensity; wx.phase=a.cloudAnisotropy;
    wx.rain=smoothstep(wx.cover,.16,.88)*b.rainIntensity;
    wx.wind=lerp(a.windTotalSpeed,b.windTotalSpeed,wx.cover);
    wx.windDir.fromArray(a.windDirXZ).lerp(wind.fromArray(b.windDirXZ),wx.cover).normalize();
    wx.offset.addScaledVector(wind.fromArray(a.windDirXZ),dt*a.windTotalSpeed*a.cloudWindScale);
    wx.wet=T.MathUtils.damp(wx.wet,wx.rain,wx.rain>wx.wet ? .65 : .12,dt);
    if(wx.time>=next){
      next=wx.time+8+Math.random()*7;
      if(distance<2800){
        const angle=Math.random()*Math.PI*2;
        const x=cell.x+Math.cos(angle)*170,z=cell.y+Math.sin(angle)*170;
        wx.bolt.set(x,Math.max(0,terrain.height(x,z)),z);
        wx.strike++; last=wx.time;
      }
    }
    wx.flash=Math.exp((last-wx.time)*6.8);
    const minutes=Math.floor(wx.hour*60);
    const timestamp=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    const label=active?(wx.rain>.06?'Rain':'Storm · '+Math.round(distance/10)*10+' m'):mode==='clear'?'Clear':'Breezy';
    if($('clockText').textContent!==timestamp)$('clockText').textContent=timestamp;
    if($('skyLabel').textContent!==label)$('skyLabel').textContent=label;
    if(run.checked)time.value=minutes;
    if(time.getAttribute('aria-valuetext')!==timestamp)time.setAttribute('aria-valuetext',timestamp);
  }
  return wx;
}
