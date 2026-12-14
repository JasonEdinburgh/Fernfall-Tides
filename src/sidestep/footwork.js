import * as T from 'three';

// Inspect the rendered joints, the locked ground contacts and the current
// prediction for each swing. A sprint can have two legs in flight at once.
export function inspector(scene,animal){
  const overlay=new T.Group();
  overlay.visible=false;
  scene.add(overlay);
  const paint=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide,
    transparent:true,depthTest:false,depthWrite:false});
  const green=paint(0x66ffc8),gold=paint(0xffdb51),ink=paint(0x123032),white=paint(0xfffce1);
  function mesh(parent,shape,material,order){
    const m=new T.Mesh(shape,material);
    m.renderOrder=order;
    parent.add(m);
    return m;
  }
  const rim=new T.RingGeometry(.852,1.055,56),line=new T.RingGeometry(.904,1,56);
  for(const g of [rim,line]){
    g.rotateX(-Math.PI/2);
    g.scale(.635,1,.418);
    g.translate(.27,0,0);
  }
  const joint=new T.SphereGeometry(.082,12,8),dot=new T.SphereGeometry(.034,8,6);
  const link=new T.CylinderGeometry(.036,.036,1,12);
  const up=new T.Vector3(0,1,0),dir=new T.Vector3();
  const displays=animal.feet.map(f=>{
    const ring=new T.Group();
    overlay.add(ring);
    mesh(ring,rim,ink,3);
    const border=mesh(ring,line,green,4);
    const bones=[f.upper,f.lower,f.meta,f.sole];
    const joints=bones.map(()=>mesh(overlay,joint,white,7));
    const bars=bones.slice(1).map(()=>mesh(overlay,link,ink,6));
    const dots=Array.from({length:11},()=>mesh(overlay,dot,gold,5));
    return (p,path)=>{
      for(let j=0;j<bones.length;j++){
        const end=joints[j].position.setFromMatrixPosition(bones[j].matrixWorld);
        if(!j)continue;
        const origin=joints[j-1].position,bar=bars[j-1];
        dir.subVectors(end,origin);
        bar.position.copy(origin).lerp(end,.5);
        bar.scale.y=dir.length();
        bar.quaternion.setFromUnitVectors(up,dir.normalize());
      }
      joints[3].material=border.material=p.planted?green:gold;
      const target=p.planted?p:path?.to;
      ring.visible=!!target;
      if(target){
        ring.position.set(target.x,target.y+.027,target.z);
        ring.rotation.set(target.roll,-target.a,target.pitch,'YZX');
      }
      // Shorten the trail as the toes approach the predicted contact.
      const n=path?Math.min(dots.length,Math.floor(Math.hypot(
        p.x-target.x,p.y-target.y,p.z-target.z)/.103)):0;
      for(let j=0;j<dots.length;j++){
        dots[j].visible=j<n;
        if(j>=n)continue;
        const q=path.at((j+1)/(n+1));
        dots[j].position.set(q.x,q.y+.12,q.z);
      }
    };
  });
  const {skin}=animal,material=skin.material;
  const initial={opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite};
  const order=skin.renderOrder;
  function show(value){
    if(overlay.visible===value)return;
    overlay.visible=value;
    Object.assign(material,value?{opacity:.39,transparent:true,depthWrite:false}:initial);
    material.needsUpdate=true;
    skin.renderOrder=value?1:order;
  }
  function update(state){
    if(!overlay.visible)return;
    displays.forEach((draw,i)=>draw(state.legs[i],state.paths?.[i]));
  }
  return {show,update};
}
