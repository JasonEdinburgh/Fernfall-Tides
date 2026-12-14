import * as T from 'three';

// The first splash arrives on the click. Add all the water to the solver
// at once so a save during the spray contains the entire pour.
export function createPour(scene,terrain,hydro){
  const bursts=[],pose=new T.Object3D();
  const bead=new T.SphereGeometry(1,6,5);
  const liquid=new T.MeshLambertMaterial({transparent:true,opacity:.76,depthWrite:false});
  const blue=new T.Color(0x4abde9),foam=new T.Color(0xdfffff);
  function pour(x,y,z,radius){
    const top=terrain.height(x,z);
    if(top>y+.6&&terrain.density(x,y+.45,z)<-.05)return 0;
    const amount=hydro.pour(x,z,radius);
    if(!amount)return 0;
    const count=Math.ceil(90+radius*28);
    const mesh=new T.InstancedMesh(bead,liquid,count);
    mesh.name='Pour · falling water';
    mesh.position.set(x,top,z);
    mesh.frustumCulled=false;mesh.renderOrder=3;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const drops=[];
    for(let i=0;i<count;i++){
      const a=i*2.39996323,r=Math.sqrt((i+.5)/count);
      const u=Math.cos(a)*r,v=Math.sin(a)*r;
      const px=x+u*radius,pz=z+v*radius;
      const h=terrain.height(px,pz);
      const first=hydro.waterAt(px,h+.3,pz);
      const base=Math.max(h,first?.level??h)-top;
      const seed=i*.61803399%1;
      drops.push({u,v,base,arrival:.92*seed,kick:2.6+1.9*(i*.3191%1)});
      mesh.setColorAt(i,blue.clone().lerp(foam,1-seed));
    }
    const burst={mesh,drops,radius,t:0};
    bursts.push(burst);animate(burst);scene.add(mesh);
    return amount;
  }
  function animate({mesh,drops,radius,t}){
    let n=0;
    for(const {u,v,base,arrival,kick} of drops){
      const age=t-arrival;
      if(age>=kick/4.905)continue;
      const falling=age<0;
      const range=radius+(falling?0:age*(3+radius*.65));
      const rise=age*((falling?-22:kick)-4.905*age);
      const size=falling?.045+radius*.064:(.052+radius*.028)*(1-age*4.905/kick);
      pose.position.set(u*range,base+rise,v*range);
      pose.scale.set(size,falling?size*5:size*1.25,size);
      pose.updateMatrix();
      mesh.setMatrixAt(n++,pose.matrix);
    }
    mesh.count=n;
    mesh.instanceMatrix.needsUpdate=true;
  }
  pour.update=dt=>{
    for(let i=bursts.length-1;i>=0;i--){
      const b=bursts[i];b.t+=dt;
      animate(b);
      if(!b.mesh.count){
        scene.remove(b.mesh);b.mesh.dispose();bursts.splice(i,1);
      }
    }
  };
  return pour;
}
