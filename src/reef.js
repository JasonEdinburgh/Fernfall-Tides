import * as T from 'three';

const {sin,cos,PI,min,max,abs,floor}=Math;
const tau=2*PI;
const color=c=>new T.Color(c);
function stream(seed){
  let s=seed|0;
  return ()=>((s=(Math.imul(s,1664525)+1013904223)|0)>>>0)/4294967296;
}

// Local geometry is shared across the entire reef. A ring can follow a
// curved axis, close down to a point or fold back into a hollow sponge.
function model(){
  const p=[],rgb=[],index=[];
  function vertex(x,y,z,c,k=1){
    p.push(x,y,z);rgb.push(c.r*k,c.g*k,c.b*k);
    return p.length/3-1;
  }
  function strip(a,b,n,closed=true){
    for(let i=0;i<n-(closed?0:1);i++){
      const j=(i+1)%n;
      index.push(a+i,b+i,a+j, a+j,b+i,b+j);
    }
  }
  function sweep(rows,n){
    let prev=null;
    for(const [x,y,z,rx,rz,c,k] of rows){
      const start=p.length/3;
      for(let j=0;j<n;j++){
        const a=tau*j/n;
        vertex(x+rx*cos(a),y,z+rz*sin(a),c,k);
      }
      if(prev!==null)strip(prev,start,n);
      prev=start;
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(index);g.computeVertexNormals();
    return g;
  }
  return {vertex,strip,sweep,finish};
}

function leaves(tall){
  const m=model(),r=stream(tall?771:501);
  const dark=color(tall?0x095150:0x155345),mid=color(tall?0x37a15b:0x62b143);
  const tip=color(tall?0xb7e459:0xd9ec6e);
  // A central crease catches light as a blade twists. The pale margins
  // on the kelp ripple independently of the broad bend in the frond.
  for(let i=0;i<(tall?7:11);i++){
    const a=2.4*i+r()*.4,f=i/(tall?7:11);
    const h=i===0?1:(.94-.47*f)*(.81+.22*r());
    const reach=(tall?.09:.19)+f*(tall?.25:.45);
    const width=tall?.044+r()*.032:.028+r()*.039;
    const sections=tall?14:5,bend=r()*2.2;
    let prev;
    for(let j=0;j<=sections;j++){
      const t=j/sections,w=width*(.03+.97*sin(PI*t**1.25)**.57);
      const turn=a+t*(tall?1.95:.84)*sin(a*8);
      const d=(.065+t**1.4)*reach+sin(t*6+bend)*.065*t;
      const x=d*cos(a)+t*t*.085,y=h*(t-.055)-.022*f,z=d*sin(a);
      const c=dark.clone().lerp(mid,min(1,t*1.6)).lerp(tip,t**3*.9);
      let start;
      for(let side=-1;side<=1;side++){
        const wave=side&&tall?sin(24*t+bend+side)*.012*t:0;
        const id=m.vertex(x-side*w*sin(turn)+(wave-.18*w*abs(side))*cos(turn),
          y+wave,z+side*w*cos(turn)+(wave-.18*w*abs(side))*sin(turn),
          c,side===0?1.2:side===1?.93:.74);
        if(side===-1)start=id;
      }
      if(j)m.strip(prev,start,3,false);
      prev=start;
    }
  }
  return m.finish();
}

function antlers(){
  const m=model(),r=stream(97122),red=color(0xe43442),pink=color(0xff6364),tip=color(0xffdeb0);
  // Flattened fan of branching staghorn coral.
  function branch(x,y,z,a,h,w,depth){
    const dx=Math.sin(a)*h,dz=(r()-.5)*h*.55;
    const X=x+dx,Y=y+h*Math.cos(a),Z=z+dz;
    const c=red.clone().lerp(pink,depth===2?.2:.8);
    m.sweep([
      [x,y-w*.62,z,w,w,c,.65],[x+dx*.6,y+(Y-y)*.44,z+dz*.4,w*.78,w*.76,c,.93],
      [X,Y,Z,w*.52,w*.52,depth?pink:tip,1.3],[X,Y+w*.49,Z,.001,.001,tip,1.2]
    ],6);
    if(depth>0){
      branch(X,Y,Z,a*.51-.22-r()*.62,h*(.63+.2*r()),w*.74,depth-1);
      branch(X,Y,Z,a*.51+.22+r()*.62,h*(.63+.2*r()),w*.74,depth-1);
    }
  }
  for(const a of [-1.12,-.57,.02,.57,1.12])branch(a*.05,-.055,r()*.12,a,.41-.1*abs(a),.067,2);
  return m.finish();
}

function chimneys(){
  const m=model(),r=stream(3566),root=color(0x653677),lip=color(0xffbc8b),wall=color(0xdf72b8);
  for(let i=0;i<7;i++){
    const a=i*2.4,d=i===0?0:.26+.05*r(),x=cos(a)*d,z=sin(a)*d;
    const h=i===0?.97:.32+.49*r(),w=.079+r()*.06;
    m.sweep([
      [x*.3,-.08,z*.3,w*.73,w*.9,root,.5],[x*.86,h*.43,z*.86,w*.86,w*.94,wall,.77],
      [x,h-.055,z,w,w,wall,1],[x,h,z,w*1.1,w*1.1,lip,1.4],
      [x,h,z,w*.76,w*.76,lip,1.1],[x,h-.08,z,w*.59,w*.59,root,.55],
      [x,h*.5,z,0,0,root,.09]
    ],9);
  }
  return m.finish();
}

function ledge(){
  const g=new T.DodecahedronGeometry(1,1),p=g.getAttribute('position');
  const rgb=[],c=color(0x6a8181),moss=color(0x859d57);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=1+.13*sin(8*x-6*z+y*3);
    p.setXYZ(i,x*k,.78*y+.09*sin(4*z+2*x),.76*z*k);
    const tint=c.clone().lerp(moss,max(0,y-.27)).multiplyScalar(.64+.36*y+.18*k);
    rgb.push(tint.r,tint.g,tint.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  return g;
}

// The fish mesh looks down +X. Dark and gold bars follow its profile.
function fish(){
  const m=model(),black=color(0x132339),gold=color(0xffbf22),white=color(0xfffce0),blue=color(0x4cbec5);
  const rows=[[-.34,.04,gold],[-.27,.09,black],[-.22,.13,black],[-.18,.15,blue],
    [-.09,.186,white],[-.065,.194,black],[.012,.192,black],[.035,.188,gold],
    [.15,.14,gold],[.17,.115,black],[.2,.106,black],[.231,.08,white],[.304,.008,gold]];
  let prev;
  for(const [x,h,c] of rows){
    const start=m.vertex(x,h,0,c,.83);
    for(let i=1;i<12;i++){
      const a=i*tau/12;
      m.vertex(x,h*cos(a),.43*h*sin(a),c,1.08+.18*cos(a));
    }
    if(prev!==undefined)m.strip(prev,start,12);
    prev=start;
  }
  m.sweep([[-.452,-.145,0,.019,.01,gold,1],[-.392,-.032,0,.107,.014,gold,1],
    [-.39,.032,0,.107,.014,gold,1],[-.455,.145,0,.018,.01,gold,1]],5);
  m.sweep([[-.035,.124,0,.15,.02,gold,.78],[-.109,.205,0,.085,.012,gold,1.3],
    [-.214,.292,0,.005,.002,white,1]],6);
  for(const side of [-1,1]){
    const z=.045*side;
    m.sweep([[.184,.011,z,.001,.001,black,1],[.184,.043,z,.031,.015,black,.7],
      [.184,.071,z,.001,.001,black,1]],7);
    m.sweep([[.195,.044,z*1.27,.001,.001,white,1],[.195,.054,z*1.27,.008,.006,white,2],
      [.195,.062,z*1.27,.001,.001,white,1]],5);
  }
  return m.finish();
}

// A single draw per species. Only kelp, ribbon grass and tail fins move.
// Work in mesh space so the holdfast stays attached to the floor.
function batch(group,name,g,capacity,clock,motion=0){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  // Extra places cover the two planted outcrops at the dive point.
  const m=new T.InstancedMesh(g,mat,capacity+8);
  m.name=name;m.frustumCulled=false;m.count=0;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.setColorAt(0,color(0xffffff));
  m.instanceColor.setUsage(T.DynamicDrawUsage);
  group.add(m);
  mat.customProgramCacheKey=()=>name;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.reefTime=clock;
    shader.vertexShader='uniform float reefTime;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 root=instanceMatrix[3].xyz;
        float phase=dot(root.xz,vec2(.51,.28));
        ${motion===2?`
        float tail=1.-smoothstep(-.46,.08,position.x);
        transformed.z+=.124*tail*sin(reefTime*11.+3.*position.x+phase);
        `:`
        float f=max(0.,position.y);
        ${motion?`
        float wave=reefTime*1.35+phase-1.6*f;
        transformed.x+=.094*sin(wave)*f*f+.018*sin(6.6*f+wave*1.5)*f;
        transformed.z+=.047*cos(wave*1.3+.6)*f;
        `:''}
        // Sink the outer ring into the sand before retiring a tile.
        transformed.y-=1.5*smoothstep(${clock.far-5}.,${clock.far}.,distance(root.xz,cameraPosition.xz));
        `}
      `
    );
  };
  return m;
}

export function createReef(scene,terrain,{seed=7321,mobile=false,hydro}){
  const reef=new T.Group();
  reef.name='Lagoon reef';reef.visible=false;scene.add(reef);
  const cell=4,radius=mobile?4:6,size=(2*radius+1)**2,clock={value:0,far:radius*cell};
  const rocks=batch(reef,'Basalt outcrops',ledge(),size*3,clock);
  const meadow=batch(reef,'Ribbon grass',leaves(false),size*6,clock,1);
  const kelp=batch(reef,'Kelp',leaves(true),size*2,clock,1);
  const fans=batch(reef,'Antler coral',antlers(),size,clock);
  const tubes=batch(reef,'Tube sponges',chimneys(),size,clock);
  const fishMesh=batch(reef,'Bannerfish',fish(),24,clock,2);
  const still=[rocks,meadow,kelp,fans,tubes],tidal=[];
  const pose=new T.Object3D(),white=color(0xffffff);
  const rockTone=[0xbababd,0xc3ac98,0xfffcf6,0xc8d7ce];
  const coralTone=[0xff873c,0xffb7e9,0xffe6bc,0xf5bdff];
  const greenTone=[0xfffcd3,0xceffff,0xcffff6,0xffbc46];
  const spongeTone=[0xffc7cf,0xff9362,0xb0a6ff,0xd7e9ff];
  const choose=(set,n)=>set[Math.floor(n*set.length)];
  let cx=NaN,cz=NaN,dirty=false;
  function place(mesh,x,y,z,yaw,w,h,d,tint,k=1){
    const i=mesh.count++;
    pose.position.set(x,y,z);
    pose.scale.set(w,h,d);
    pose.rotation.set(0,yaw,0);
    pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
    mesh.setColorAt(i,white.setHex(tint).multiplyScalar(k));
  }
  function publish(mesh){
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
    mesh.visible=mesh.count>0;
  }

  function anchor(mesh,x,z,width,height,yaw,tint,spread=width,lift=0){
    const col=terrain.column(x,z);
    // Reefs grow on the original seabed. A brush clears the affected
    // growth with some room for swaying. Undo restores the original site.
    if(col.complex||col.h>-.4)return;
    const h=min(height,-.25-col.h-lift);
    if(h<.16)return;
    place(mesh,x,col.h+lift,z,yaw,width,h,spread,tint);
    // Only a plant in a simulated patch can end up in a draining pool.
    // Keep its root fixed and check the water above it when the level moves.
    if(mesh!==rocks&&hydro.patches?.some(p=>p.spans(x,z).length))
      tidal.push({mesh,index:mesh.count-1,x,y:col.h+lift,z,h});
  }
  // Two outcrops flank the entry to the home lagoon. Leave a strip of
  // clear sand between them so the swimmer can see the shoals beyond.
  function entry(){
    anchor(rocks,2.18,10.6,.89,.73,.6,0xc3ac98);
    anchor(fans,2.18,10.6,.88,.94,-.4,0xffd5a4,.8,.44);
    anchor(tubes,2.7,11.38,.64,.71,-.2,0xdfb2ff);
    anchor(kelp,1.63,10.26,1.8,2.01,-.4,0xffe6af);
    anchor(meadow,2.44,11.84,.49,.59,.56,0xccfffd);
    anchor(rocks,7.63,10.99,1.19,1.03,-.74,0xfffcf6);
    anchor(tubes,7.63,10.99,1.29,1.18,.85,0xf5c5fc,1.11,.63);
    anchor(kelp,8.35,10.6,2.75,3.55,.7,0xdeffc6);
    anchor(kelp,7.61,9.21,2.02,2.6,1.48,0xbfffea);
    anchor(rocks,6.94,11.96,.72,.72,1.2,0xc8d7ce);
    anchor(fans,6.94,11.96,.79,.84,.61,0xffad5b,.74,.43);
    for(let i=0;i<5;i++)anchor(meadow,6.33+.36*i,11.89+.4*sin(i*2),.55,.63,i,0xd4e97f);
  }
  // Species share a patchy habitat, with sandy gaps between lush beds.
  // Position streams are independent per cell, so digging on one side of
  // a channel cannot move the plants on the other side.
  function colony(i,j){
    const r=stream(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(seed,39901));
    const x=(i+.13+.74*r())*cell,z=(j+.13+.74*r())*cell;
    const floorY=terrain.sample(x,z).h;
    if(floorY>-.44||floorY< -43)return;
    const field=.48+.22*sin(.45*x+.13*z)+.27*cos(.34*z-.2*x)+.22*r();
    if(field<.23)return;
    const a=tau*r(),s=.42+.52*r();
    if(field>.58||r()<.32){
      const h=min(s*.82,-floorY-.42);
      anchor(rocks,x,z,s*1.36,h,a,choose(rockTone,r()),s*1.05);
      const shell=r();
      if(h>.15&&shell<.76){
        const fan=shell<.44;
        const tint=choose(fan?coralTone:spongeTone,r());
        const size=.49+s*r()*.87;
        anchor(fan?fans:tubes,x,z,size,size*.89,a+.57,tint,size,h*.61);
      }
      for(let k=0;k<2;k++){
        const angle=a+2.35+k*1.6,b=.18+.49*r();
        anchor(rocks,x+s*cos(angle),z+s*sin(angle),b,b*.74,a+r(),choose(rockTone,r()));
      }
    }
    if(field>.48){
      const length=min(2.94,-floorY-.37)*(.54+.45*r());
      for(let k=0;k<(field>.81?2:1);k++){
        const ang=a+.57+k*1.31,R=1.2+r()*.6;
        const h=length*(1-k*.19);
        anchor(kelp,x+R*cos(ang),z+R*sin(ang),h*.84,h,ang+r(),choose(greenTone,r()));
      }
    }
    const q=field>.72?6:3;
    for(let k=0;k<q;k++){
      const ang=a+k*2.39,R=.73+1.53*r(),h=.18+r()*.53;
      anchor(meadow,x+cos(ang)*R,z+sin(ang)*R,h,h,r()*tau,choose(greenTone,r()));
    }
  }

  function checkDepth(){
    for(const {mesh,index,x,y,z,h} of tidal){
      const w=hydro.waterAt(x,y+.2,z);
      const height=w?min(h,w.level-y-.12):0;
      const data=mesh.instanceMatrix,slot=index*16;
      const next=Math.fround(max(.001,height));
      if(data.array[slot+5]===next)continue;
      // Local axes have yaw but no pitch. The middle diagonal controls
      // vertical growth. Sink the base if the site has dried completely.
      data.array[slot+5]=next;
      data.array[slot+13]=height<.001?y-1:y;
      data.needsUpdate=true;
    }
  }

  // Short schools circle through clear water above the sand. Recheck
  // the entire route when the player sculpts a bank or builds a wall.
  const schools=[
    {x:4,z:6,y:-1.55,rx:5.1,rz:2.9,dir:1,offset:0},
    {x:8.8,z:-6,y:-1.28,rx:6.5,rz:3.3,dir:-1,offset:.81},
    {x:6.6,z:15.8,y:-.88,rx:4.7,rz:2.4,dir:-1,offset:1.75}
  ];
  function checkSchool(s){
    for(let n=0;n<40;n++){
      const a=n*tau/40;
      const x=s.x+s.rx*sin(a),z=s.z+s.rz*cos(a);
      const c=terrain.column(x,z);
      if(c.complex||c.h>s.y-.75)return false;
    }
    return true;
  }
  function shoals(time){
    fishMesh.count=0;
    for(const s of schools){
      if(!s.open)continue;
      for(let k=0;k<(mobile?4:7);k++){
        const a=s.dir*(time*.26-.125*k)+s.offset;
        const extra=.41*sin(4.01*k+.46*time);
        const x=s.x+(s.rx+extra)*sin(a),z=s.z+(s.rz+extra)*cos(a);
        const y=s.y+.26*sin(k*2.39+time*.64)+.055*sin(time*2.4+k);
        if(hydro.patches?.length){
          const w=hydro.waterAt(x,y,z);
          if(!w||w.level<y+.31||w.floor>y-.22)continue;
        }
        const yaw=Math.atan2(s.dir*s.rz*sin(a),s.dir*s.rx*cos(a));
        const l=.68+.22*cos(2.51*k);
        place(fishMesh,x,y,z,yaw,l,l,l,k%3?0xfffcce:0xff9d55,1.3);
      }
    }
    publish(fishMesh);
  }

  function refresh(x,z,r){
    if(abs(x-(cx+.5)*cell)<(radius+1)*cell+r+2&&abs(z-(cz+.5)*cell)<(radius+1)*cell+r+2)dirty=true;
  }
  function update(time,camera,underwater){
    const p=camera.position;
    reef.visible=!!underwater||p.y<3;
    if(!reef.visible)return;
    const i=floor(p.x/cell),j=floor(p.z/cell);
    if(i!==cx||j!==cz||dirty){
      cx=i;cz=j;dirty=false;
      tidal.length=0;
      for(const m of still)m.count=0;
      for(let a=i-radius;a<=i+radius;a++)
        for(let b=j-radius;b<=j+radius;b++)colony(a,b);
      if(seed===7321&&abs(i-1)<=radius+1&&abs(j-2)<=radius+1)entry();
      for(const m of still)publish(m);
      for(const s of schools)s.open=abs(s.x-p.x)<radius*cell+9&&abs(s.z-p.z)<radius*cell+9&&checkSchool(s);
    }
    checkDepth();
    clock.value=time;shoals(time);
  }
  return {update,refresh};
}
