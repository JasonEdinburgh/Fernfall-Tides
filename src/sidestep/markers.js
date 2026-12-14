import * as T from 'three';
function paint(p,mat,shape){
  const m=new T.Mesh(shape,mat);p.add(m);return m;
}
function setFrame(m,p,offset=.025){
  m.position.set(p.x,p.y+offset,p.z);m.rotation.set(p.roll||0,-p.a,p.pitch||0,'YZX');
}
// Transient prints only on soft ground. They also reveal the pivot in a turn.
export function trail(scene){
  const map=document.createElement('canvas');map.width=128;map.height=96;
  const ctx=map.getContext('2d');ctx.fillStyle='rgba(64,35,16,.68)';
  function ellipse(x,y,h,v,a=0){ctx.beginPath();ctx.ellipse(x,y,h,v,a,0,Math.PI*2);ctx.fill()}
  ellipse(28,48,20,20);
  for(const s of [-1,0,1]){
    ellipse(64,48+s*17,s?29:38,9,s*.433);ellipse(s?92:105,48+s*31,9,6,s*.433);
  }
  const tex=new T.CanvasTexture(map);
  const g=new T.PlaneGeometry(1.13,.887);g.rotateX(-Math.PI/2);g.translate(.266,0,0);
  const marks=Array.from({length:24},()=>{
    const m=paint(scene,new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:tex}),g);
    m.visible=false;return m;
  });
  let id=0;
  return {clear:()=>marks.forEach(m=>m.visible=false),
    add(e){if(e.surface==='rock')return;const m=marks[id++%marks.length];
      m.visible=true;setFrame(m,e.contact,.015);m.userData.life=1;
      m.material.opacity=m.userData.amount=e.surface==='grass' ? .3 : .54;},
    update(dt){for(const m of marks)if(m.visible){
      m.userData.life-=dt/11;
      if(m.userData.life<=0)m.visible=false;
      m.material.opacity=m.userData.amount*Math.max(0,Math.min(1,3*m.userData.life));
    }}
  };
}
