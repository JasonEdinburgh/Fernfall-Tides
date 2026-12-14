import * as T from 'three';
import {rig} from './rig.js';
import {moveLids} from '../rex/animal.js';
import {arena} from './arena.js';
import {gait} from './motion.js';
import {effects} from './effects.js';
import {walkingGround,clamp,ease} from './ground.js';
import {inspector} from './footwork.js';
import {voice,playRoar} from '../rex/sound.js';

const {sin,cos,min,max,hypot,PI,abs}=Math;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const lerp=(a,b,u)=>a+(b-a)*u;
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
  let mode=0,az=0,tilt=0,zoom=1,wantAz=0,wantTilt=0,dragged=false;
  let base=0,anchor=0,distance=0,once=false,blinkLast=0,waiting=false;
  let bearing=0,lag=0,showBlock=0,headYaw=0,headPitch=0,sideLag=0;
  let tumbleRef=null,angleDuringFall=0,pendingSide=0;
  function pan(){
    if(inspect){wantAz=actor.side?PI/2-.23:.12;wantTilt=.37}
    else if(mode===0){wantAz=1.38;wantTilt=.318}
    else if(mode===1){wantAz=.12;wantTilt=.132}
    else{wantAz=PI/2;wantTilt=1.13}
    wantAz+=Math.round((az-wantAz)/(2*PI))*2*PI;
    dragged=false;headYaw=headPitch=0;
  }
  function setInspection(value){
    inspect=value;markers.show(value);
    pan();zoom=1;once=true;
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
    state=character.tick(0,actor);base=state.base;bearing=actor.a;
    lag=showBlock=t=sideLag=pendingSide=0;
    waiting=false;
    mode=0;slow=false;setInspection(false);
    once=false;distance=0;anchor=-.5;
    az=wantAz=camera.aspect<1?PI-.34:2.38;
    tilt=wantTilt=.193;
    call=-100;tumbleRef=null;
    update(0,{});
    if(x!==actor.x||z!==actor.z)notify('Found nearby ground for the T. rex',1600);
    return true;
  }
  function reset(){
    if(!home)return false;
    const [x,z,a]=home;
    return enter(x,z,-PI/2-a);
  }
  function look(dx,dy){
    dragged=true;
    if(mode===2&&!inspect){
      headYaw=clamp(-1.51,1.51,headYaw+dx*.006);
      headPitch=clamp(-.65,.88,headPitch+dy*.004);
    }else{
      wantAz+=dx*.007;wantTilt=clamp(-.039,1.48,wantTilt+dy*.005);
    }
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

  function view(dt){
    const k=1-Math.exp(-dt*5.4),l=1-Math.exp(-dt*8.15);
    const f=actor.fall,fallWeight=f?clamp(0,1,f.age*3.1)*(1-f.getUp):0;
    const hipHeight=animal.body.matrixWorld.elements[13];
    const focusY=lerp(state.base,hipHeight-2.02,fallWeight);
    base=lerp(base,focusY,f?1-Math.exp(-dt*12):k);
    az=lerp(az,wantAz,dragged?l:1-Math.exp(-dt*3.65));tilt=lerp(tilt,wantTilt,k);
    const {x,z,a}=state.root,run=state.run;
    const fast=clamp(0,1,(actor.speed-8)/11);
    const stride=fast*fast*(3-2*fast);
    bearing=lerp(bearing,a+(mode===0&&!inspect?.07*actor.look:0),l);
    const head=mode===2&&!inspect&&!f;
    camera.fov=head?78+stride*3:inspect?42:43+4.8*run+(mode===0?stride*4:0);
    camera.near=head?.032:.085;camera.updateProjectionMatrix();
    if(head){
      const m=animal.head.matrixWorld;
      camera.position.set(.84,.683,0).applyMatrix4(m);
      const dir=v(1,0,0).transformDirection(m);
      const angle=Math.atan2(dir.z,dir.x)+headYaw;
      const pitch=-.238+headPitch+.68*dir.y;
      camera.lookAt(camera.position.clone().add(v(cos(angle)*cos(pitch),sin(pitch),sin(angle)*cos(pitch))));
    }else{
      let angle=bearing+az;
      if(f&&!dragged&&!inspect&&mode!==3){
        // Keep the ridge behind the animal. This camera stays upright even
        // when the head rolls, then returns to the selected view.
        const normal=Math.atan2(f.nz,f.nx);
        const offset=normal-angle;
        const wrap=a=>Math.atan2(sin(a),cos(a));
        const lft=wrap(offset-.44),rgt=wrap(offset-PI+.44);
        if(tumbleRef!==f){
          tumbleRef=f;
          angleDuringFall=angle+(abs(lft)<abs(rgt)?lft:rgt);
        }
        angle+=fallWeight*wrap(angleDuringFall-angle);
      }
      const side=abs(cos(angle-bearing)),back=sin(angle-bearing);
      anchor=lerp(anchor,inspect?.29:lerp(-1.05*side+(2.53+run*1.3+stride*1.18)*max(0,back),.12,fallWeight),k);
      // Let the hips move across the frame on a sidestep. The camera
      // follows a fraction later, without steering the animal or its gaze.
      const offset=actor.side&&!inspect&&!f&&mode===0?cos(a)*actor.vz-sin(a)*actor.vx:0;
      sideLag=lerp(sideLag,offset*.58,1-Math.exp(-dt*3.1));
      const swim=state.swim||0;
      const centre=v(x+cos(a)*anchor+sin(a)*sideLag,base+(inspect?1.59:2.26+.73*swim),z+sin(a)*anchor-cos(a)*sideLag);
      const submerged=swim*ease(.08,1.28,actor.dive||0);
      const delta=inspect?9.35+fallWeight*3:mode===3?lerp(21.8,14,submerged):12.67+back*1.56+fallWeight*2.35;
      const portrait=max(1,(inspect?.91:1.46)/camera.aspect);
      const framing=lerp(1,portrait,min(1,side*1.19+.19));
      const target=delta*framing/zoom;
      distance=(!distance||dt===0)?target:lerp(distance,target,k);
      // Centre the surface swimmer in the frame. Lower the following
      // camera with a dive so the waterline doesn't hide the animal.
      // Overhead uses most of the available depth for a steeper angle.
      let bank=tilt+(mode===1?.123:0)*fallWeight;
      if(submerged){
        const low=Math.atan2((mode===3&&!inspect?.76:.31)*actor.dive,distance);
        bank=lerp(bank,min(bank,low),submerged);
      }
      const axis=v(-sin(angle)*cos(bank),sin(bank),cos(angle)*cos(bank));
      camera.position.copy(centre).addScaledVector(axis,distance);
      // Pull in along the boom instead of surfacing at a distant bank.
      // Keep the normal cliff clearance when there is very little room.
      let h=camera.position.y;
      for(let j=2;j<=14;j++){
        const d=j/14,point=centre.clone().lerp(camera.position,d);
        const floor=world.floorAt(point.x,point.z)+.68;
        if(submerged>.5&&point.y<floor&&distance*(j-1)/14>5&&h===camera.position.y){
          camera.position.lerpVectors(centre,camera.position,(j-1)/14);
          h=camera.position.y;
          break;
        }
        h=max(h,centre.y+(floor-centre.y)/d);
      }
      camera.position.y=h;camera.lookAt(centre);
    }
    camera.updateMatrixWorld();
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
    if(!once&&(input.forward||input.side)&&!dragged&&!inspect){once=true;pan()}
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
    markers.update(state);fx.update(dt,actor);view(real);
    const tooFast=!!input.side&&!actor.fall&&!actor.air&&!actor.side&&(actor.speed>2.54||input.fast&&input.forward>0);
    if(tooFast&&!waiting)notify('Slow to a walk to sidestep',1500);
    waiting=tooFast;
    if(actor.blocked&&t>showBlock){
      notify('Steep face · Turn or back up',1250);
      showBlock=t+2;
    }
  }
  return {
    enter,leave,update,look,cycle,roar,reset,paint,
    zoom(ratio){zoom=clamp(.48,2.4,zoom*ratio)},
    recenter(){zoom=1;pan()},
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
