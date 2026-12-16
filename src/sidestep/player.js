import * as T from 'three';
import {rig} from './rig.js';
import {moveLids} from '../rex/animal.js';
import {arena} from './arena.js';
import {gait} from './motion.js';
import {effects} from './effects.js';
import {rexCamera} from './camera.js';
import {walkingGround} from './ground.js';
import {inspector} from './footwork.js';
import {voice,playRoar} from '../rex/sound.js';

const {cos,min,PI,abs}=Math;
const views=['Chase view','Side view','Over the snout','Overhead view'];

// The explorer owns all input and the render loop. The controllable animal
// lives in its own group so it can leave the scene in a single frame.
export function createPlayer({scene,camera,terrain,hydro,mobile=false,notify=()=>{},audio}){
  const world=walkingGround(terrain,hydro);
  const group=new T.Group();
  group.name='Sidestep';group.visible=false;scene.add(group);
  const animal=rig(world,mobile),{skin}=animal;
  skin.name='Player T. rex';skin.visible=false;group.add(skin);
  const markers=inspector(group,animal),fx=effects(group,world,audio);
  const sim=arena(world,e=>fx.event(e)),actor=sim.actors[0];
  const character=gait(world,e=>fx.step({...e,speed:actor.speed}));
  let state,t=0,call=-100,inspect=false,slow=false,home=null,dirty=false;
  const view=rexCamera(camera,world,terrain,actor,animal);
  let mode=0,lag=0,showBlock=0,blinkLast=0,waiting=false,pendingSide=0;
  function setInspection(value){
    inspect=value;markers.show(value);
    view.select(mode,inspect);
  }
  function cycle(){
    mode=inspect?0:(mode+1)%4;setInspection(false);
    notify(views[mode],1200);
  }
  function roar(){
    if(!group.visible||t-call<2.1)return false;
    call=t;audio?.roar(playRoar);return true;
  }
  function leave(){
    group.visible=skin.visible=false;
    markers.show(false);inspect=slow=false;
    fx.clear();sim.cancelSide();pendingSide=0;
    camera.fov=camera.aspect<1?79:64;camera.near=.087;
    camera.updateProjectionMatrix();
  }
  function enter(x,z,yaw){
    // Three cameras look down -Z; this skeleton is built facing +X.
    world.invalidate();
    const start=world.startAt(x,z,-PI/2-yaw);
    if(!start){
      notify('Find more room for the T. rex');
      return false;
    }
    home=start;dirty=false;
    group.visible=skin.visible=true;fx.clear();sim.reset(start);
    world.follow(actor.y);character.reset(actor);
    state=character.tick(0,actor);
    lag=showBlock=t=pendingSide=0;
    waiting=false;
    mode=0;slow=inspect=false;markers.show(false);
    view.reset();call=-100;
    update(0,{});
    if(x!==actor.x||z!==actor.z)notify('Found nearby ground for the T. rex',1600);
    return true;
  }
  function reset(){
    if(!home)return false;
    const [x,z,a]=home;
    return enter(x,z,-PI/2-a);
  }
  const coat=skin.geometry.getAttribute('color'),natural=coat.array.slice();
  function paint(degrees){
    const c=new T.Color(),hsl={};
    for(let i=0;i<coat.count;i++){
      c.fromArray(natural,3*i);c.getHSL(hsl);
      if(degrees && (hsl.h<.11||hsl.h>.935)&&hsl.l>.075&&hsl.l<.83&&hsl.s>.062){
        const t=Math.min(1,Math.max(0,(.714-hsl.l)/.197));
        const skinTint=new T.Color().setHSL(hsl.h+degrees/360,hsl.s*.768,hsl.l*.9);
        c.lerp(skinTint,t*t*(3-2*t));
      }
      coat.setXYZ(i,c.r,c.g,c.b);
    }
    coat.needsUpdate=true;
  }

  function pace(){
    if(actor.swimming&&!actor.fall)return actor.dive>.25?'Diving':actor.speed>.12?'Swimming':'Floating';
    if(!actor.fall&&!actor.air&&actor.depth>.08)return 'Wading';
    return actor.fall?(actor.air?'Falling':actor.fall.getUp>0?'Rising':'Tumbling'):actor.air?'Airborne':actor.brace>0?'Bracing':actor.land>.12?'Landing':
      actor.side&&actor.speed>.12?(actor.side>0?'Step right':'Step left'):actor.brake>.31?'Braking':actor.speed>=18.94?'Full charge':actor.speed>11?'Charging':actor.speed>3.7?'Running':actor.speed>.12?'Walking':
      abs(actor.omega)>.15?'Turning':'At rest';
  }
  function update(real,input={}){
    if(!group.visible)return;
    if(dirty){
      // A stamp or undo can remove a planted foot's support. Refit both
      // legs once rather than leaving a stationary foot floating forever.
      dirty=false;world.invalidate();
      if(!actor.fall&&!actor.air&&!actor.swimming){
        actor.y=world.floorAt(actor.x,actor.z);
        character.reset(actor);state=character.tick(0,actor);
      }
    }
    const dt=real*(inspect||slow?.5:1);
    t+=dt;lag+=dt;
    // Keep a very short sidestep through sub-tick frames at high refresh.
    if(input.side)pendingSide=input.side;
    while(lag>=1/120){
      world.follow(actor.y);
      sim.tick(1/120,pendingSide?{...input,side:pendingSide,turn:0}:input);
      pendingSide=0;
      state=character.tick(1/120,actor);lag-=1/120;
    }
    animal.pose(state,actor,voice(t-call));
    const d=min(...[1.9,5.75,9.21,9.64,14.73,18.55].map(x=>abs(x-t%20)));
    const blink=d<.139?.5+.5*cos(PI*d/.139):0;
    if(blink!==blinkLast)moveLids(skin.geometry,blink);
    blinkLast=blink;
    markers.update(state);fx.update(dt,actor);view.update(real,state,lag);
    const tooFast=!!input.side&&!actor.fall&&!actor.air&&!actor.side&&(actor.speed>2.54||input.fast&&input.forward>0);
    if(tooFast&&!waiting)notify('Slow to a walk to sidestep',1500);
    waiting=tooFast;
    if(actor.blocked&&t>showBlock){
      notify('Steep face · Turn or back up',1250);
      showBlock=t+2;
    }
  }
  return {
    enter,leave,update,cycle,roar,reset,paint,
    look:view.look,holdOrbit:view.hold,zoom:view.zoom,recenter:view.recenter,
    startChase(){mode=0;setInspection(false);},
    invalidate(){dirty=true},
    slow(){slow=!slow;notify(slow?'Half speed':inspect?'Footwork · Half speed':'Normal speed',900)},
    inspect(){setInspection(!inspect);notify(inspect?'Footwork · Half speed':'Full skin',1100)},
    get inspecting(){return inspect},
    get slowed(){return slow},
    get viewMode(){return mode},
    get actor(){return actor},
    get skin(){return skin},
    get state(){return state},
    get speed(){return actor.speed||0},
    get pace(){return pace()},
    get active(){return group.visible}
  };
}
