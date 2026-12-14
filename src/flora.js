import {createCrown} from './crowns.js';
import {drawBark} from './bark.js';
import {profile} from './quality.js';
import * as THREE from 'three';
import {createField} from './field.js';
import {landUniforms,landWeather} from './canopy.js';

// Each species shares one mesh. A small leaf atlas is drawn once at startup.
const TAU = Math.PI * 2;
const { sin, cos, pow, max, min, abs } = Math;
function rng(seed) {
  let state = seed | 0;
  return () => {
    state = Math.imul(1664525, state) + 1013904223 | 0;
    return (state >>> 0) / 4294967296;
  };
}
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const offset = (a, r, h) => v(cos(a)*r, h, sin(a)*r);
const tint = (color,k) => new THREE.Color(color).multiplyScalar(k);

function atlas() {
  const R = rng(716);
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const c = canvas.getContext('2d');
  c.save();
  const grey = k => 'rgb('+k+','+k+','+k+')';
  function cell(id) {
    c.restore(); c.save();
    c.setTransform(1,0,0,1,(id%4)*512,Math.floor(id/4)*512);
    c.beginPath(); c.rect(0,0,512,512); c.clip();
  }
  function line(x,y,X,Y,w,color) {
    c.lineWidth=w; c.strokeStyle=color;
    c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.stroke();
  }
  function leaf(x,y,X,Y,w,bright) {
    const dx=X-x, dy=Y-y, q=w/Math.hypot(dx,dy);
    c.beginPath(); c.moveTo(x,y);
    c.quadraticCurveTo(x+.35*dx-q*dy,y+.35*dy+q*dx,X,Y);
    c.quadraticCurveTo(x+.5*dx+q*dy,y+.5*dy-q*dx,x,y);
    c.fillStyle=grey(bright*.79); c.fill();
    c.beginPath(); c.moveTo(x,y);
    c.quadraticCurveTo(x+.35*dx-q*dy,y+.35*dy+q*dx,X,Y);
    c.fillStyle=grey(bright); c.fill();
  }
  cell(0); c.fillStyle='white'; c.fillRect(0,0,512,512);
  for (const id of [1,2]) {
    cell(id);
    const fern = id===2;
    for (let side of [-1,1]) {
      for (let i=0; i<36; i++) {
        const t=(i+R()*.38)/36, y=459-t*414;
        const width=pow(sin(Math.PI*pow(.015+.982*t,.78)),.55)*(177+66*R());
        const X=256+side*width;
        const Y=max(15,y-(fern?.27:.49)*width-18*R());
        if (R()>.05) leaf(256,y,X,Y,fern?22:14+R()*11,180+75*R());
      }
    }
    leaf(256,84,256,7,23,240);
    line(256,503,256,43,9,'#dbdbca');
    line(255,502,255,42,3,'#fffff8');
  }
  cell(3);
  for(let side of [-1,1]) {
    for(let i=0; i<86; i++) {
      const t=i/86, y=417-378*t;
      const width=side*pow(sin(Math.PI*(.005+t*.981)),.47)*(211+13*R());
      const tip=y-abs(width)*.36;
      const k=side===1?184:211;
      c.fillStyle=grey(k+R()*38);
      c.beginPath(); c.moveTo(256,y+2);
      c.lineTo(256+width,tip+2);
      c.lineTo(256+width,tip-(R()<.09?0:8));
      c.lineTo(256,y-6); c.fill();
      if(i%3===0) line(256,y,256+width,tip,1,grey(k-15));
    }
  }
  line(256,503,256,45,10,'#f8f7cf');
  cell(4); // A spray of small, overlapping, backlit leaves
  for(let j=0; j<7; j++) {
    const dx=(j-3)*60, dy=-442+.51*abs(dx);
    line(256,496,256+dx,496+dy,6,'#a2a094');
    for(let i=0; i<16; i++) {
      const t=.28+.64*i/16, x=256+dx*t, y=496+dy*t;
      const k=(i%2===0?-1:1);
      const X=x+k*(38+50*R())+dx*.07, Y=y-32-66*R();
      leaf(x,y,min(502,max(10,X)),max(Y,10),38+R()*29,155+R()*100);
    }
  }
  cell(5); // Grass stems
  for(let i=0; i<63; i++) {
    const x=85+R()*340, y=36+R()*330, a=(x-256)*.36+(R()-.5)*95;
    const w=2+5*R();
    c.fillStyle=grey(152+103*R());
    c.beginPath(); c.moveTo(x-w,508);
    c.quadraticCurveTo(x-w,150+y*.72,x+a,y);
    c.quadraticCurveTo(x+w,145+y*.72,x+w,508); c.fill();
  }
  cell(6); // Heliconia
  for(let i=0;i<3;i++){
    const x=256+(i-1)*114, y=16+R()*106;
    const slant=(i-1)*.31;
    c.save();c.translate(x,250);c.rotate(slant);c.translate(-x,-250);
    line(x+.2*(256-x),504,x,y+80,7,'#88a147');
    for(let j=5;j>=0;j--){
      const k=j%2===0?1:-1, w=(.6+j*.11)*42*k;
      c.beginPath(); c.moveTo(x-3*k,y+j*24+9);
      c.quadraticCurveTo(x+w,y+j*24+30,x+w*1.35,y+j*24-23);
      c.quadraticCurveTo(x+w*.6,y+j*24-19,x-5*k,y+j*24-9);
      const gradient=c.createLinearGradient(x,y+j*24,x+w*1.35,y+j*24-23);
      gradient.addColorStop(0,['#f19117','#de430c','#bd1604','#b40904','#ae0909','#9b0a0a'][j]);
      gradient.addColorStop(.72,['#fff37c','#ffb43b','#ff692b','#fc4024','#eb261a','#c2251c'][j]);
      gradient.addColorStop(1,'#fffaae');c.fillStyle=gradient;c.fill();
    }
    c.restore();
  }
  cell(7); c.fillStyle='#dedede'; c.fillRect(0,0,512,512);
  for(let i=0; i<1400;i++){
    const x=R()*512,y=R()*512;
    line(x,y,x+12*(R()-.5),y+R()*50,2+R()*4,grey(130+R()*125));
  }
  for(let i=0;i<14;i++){
    const y=30+33*i+12*R();
    line(0,y,512,y+4,7,'#747474'); line(0,y+5,512,y+9,3,'#fdfdfd');
  }
  // Lower half of atlas: fine pine needles, wildflowers, and distant
  // silhouettes. These are all generated locally, using the same fixed seed.
  cell(8);
  for(let i=0;i<29;i++){
    const t=i/29, y=445-t*409;
    const spread=(198+R()*38)*pow(1-t,.56);
    for(const side of [-1,1]){
      const x=256+side*spread,Y=y-77*R()-34;
      line(256,y,x,Y,5,grey(143+R()*59));
      for(let j=0;j<20;j++){
        const X=256+(x-256)*j/20, Z=y+(Y-y)*j/20;
        line(X,Z,X+side*(4+24*R()),Z+32*R()-27,7,grey(130+R()*125));
      }
    }
  }
  line(256,499,256,31,9,'#92998c');
  cell(9);
  for(let i=0;i<13;i++){
    const x=56+R()*400,y=47+R()*230;
    line(x,y,210+R()*100,507,4,'#748e45');
    for(let j=0;j<7;j++){
      const a=j*TAU/7;
      leaf(x,y,x+cos(a)*34,y+sin(a)*29,18,221+R()*34);
    }
    c.fillStyle='#ffae19';c.beginPath();c.arc(x,y,8,0,TAU);c.fill();
  }
  function tuft(x,y,rx,ry,rgb){
    for(let i=0;i<45;i++){
      const a=R()*TAU,k=Math.sqrt(R()),q=1-.17*R()-.16*k*sin(a);
      c.fillStyle='rgb('+rgb.map(s=>s*q).join(',')+')';
      c.beginPath();c.ellipse(x+rx*k*cos(a),y+ry*k*sin(a),rx*(.15+.16*R()),ry*(.23+.085*R()),R()*.3,0,TAU);c.fill();
    }
  }
  // 10: leafy crown from above. 11: broadleaf. 12: pine. 13: bark.
  // 14: acacia. 15: cherry. Foliage and bark have separate colours.
  cell(10);
  for(let i=0;i<9;i++){
    const a=TAU*i/9;
    tuft(256+108*cos(a),256+108*sin(a),76+R()*35,60+R()*45,[177,196,164]);
  }
  tuft(256,256,108,119,[221,238,216]);
  const bark='#695445';
  for(const id of [11,14,15]){
    cell(id);
    line(256,509,256,186,id===14?24:29,bark);
    const color=id===11?[61,99,45]:id===14?[108,117,43]:[238,145,180];
    for(let i=0;i<7;i++){
      const x=256+147*sin(i*2.39),y=195+(id===14?35:89)*cos(i*2.39);
      line(256,326,x,y,15,bark);
      tuft(x,y,78,id===14?46:76,color);
    }
  }
  cell(12);
  line(256,504,256,28,21,bark);
  for(let i=0;i<22;i++){
    const t=i/22,w=211*pow(1-t,.72),y=383-361*t;
    for(const side of [-1,1]){
      const spread=w*(.58+.49*R()), sag=spread*(.16+.19*R());
      const tone=k=>'rgb('+[30,72,49].map(ch=>ch*k).join(',')+')';
      line(256,y,256+side*spread,y+sag,5,tone(.88));
      for(let j=0;j<21;j++){
        const k=j/21,x=256+k*side*spread,dy=y+sag*k;
        const size=(.45+.49*R())*(1.-k*.62)*(.5+.5*(1.-t));
        line(x,dy-13*size,x+side*size*34,dy+55*size,9*size+4,tone(.7+.4*t+.45*R()));
      }
    }
  }
  cell(13);drawBark(c);
  c.restore();
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=2;
  return texture;
}

class Plant {
  xyz=[]; uv=[]; rgb=[]; normals=[]; indices=[]; wind=[];
  point(p,n,c,cell,u,t,w=0) {
    this.xyz.push(p.x,p.y,p.z);
    this.normals.push(n.x,n.y,n.z);
    this.rgb.push(c.r,c.g,c.b);
    this.uv.push((cell%4+.013+.974*u)*.25,1-(Math.floor(cell/4)+.99-.98*t)*.25);
    this.wind.push(w);
    return this.wind.length-1;
  }
  geometry() {
    const g=new THREE.BufferGeometry();
    for(const [key,data,size] of [
      ['position',this.xyz,3],['normal',this.normals,3],['color',this.rgb,3],
      ['uv',this.uv,2],['sway',this.wind,1]
    ]) g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
    g.setIndex(this.indices);
    return g;
  }
  branch(path,base,tip,color,n=6,tex=13) {
    const count=path.length-1;
    let ref=v(1,0,0);
    path.forEach((p,i)=>{
      const t=i/count;
      const d=path[min(count,i+1)].clone().sub(path[max(i-1,0)]).normalize();
      if(abs(ref.dot(d))>.99) ref=v(0,0,1);
      const a=d.clone().cross(ref).normalize();
      ref=a.clone().cross(d).normalize();
      const r=base*(1-t)+tip*t;
      const colorAt=tint(color,.57+.43*Math.sqrt(t));
      for(let j=0;j<=n;j++){
        const angle=TAU*j/n;
        const normal=ref.clone().multiplyScalar(cos(angle)).addScaledVector(a,sin(angle));
        const k=this.point(p.clone().addScaledVector(normal,r),normal,colorAt,tex,j/n,t);
        if(i>0&&j>0) this.indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
      }
    });
  }
  // A leaf follows a curving spine. The two sides fold away from the midrib.
  frond(origin,angle,length,rise,sag,width,color,tex,segments,fold=.16,wind=.08) {
    const dir=offset(angle,1,0), right=offset(angle+TAU/4,1,0);
    const rows=fold?3:2;
    for(let i=0; i<=segments; i++){
      const t=i/segments;
      const center=origin.clone().addScaledVector(dir,t*length);
      center.y+=t*(rise-sag*t);
      const n=dir.clone().multiplyScalar(2*t*sag-rise);
      n.y=max(.34,length); n.normalize();
      for(let j=0;j<rows;j++){
        const side=j/(rows-1)*2-1;
        const p=center.clone().addScaledVector(right,side*width*.5);
        p.y-=abs(side)*fold*width*sin(Math.PI*t);
        const normal=n.clone().addScaledVector(right,fold*side*1.6);
        normal.y+=.32;
        const k=this.point(p,normal.normalize(),tint(color,.49+.57*t+.03*side),tex,(side+1)*.5,t,t*wind);
        if(i>0&&j>0) this.indices.push(k-rows-1,k-1,k,k-rows-1,k,k-rows);
      }
    }
  }
}

function palm(R,fern=false,mobile=false) {
  const p=new Plant(), path=[];
  for(let i=0;i<11;i+=mobile?2:1){
    const t=i*.1;
    path.push(v(fern?t*.4:2.55*sin(t*1.73),-.7+8.5*t, .23*sin(t*4)));
  }
  p.branch(path,.29,.145,fern?0x62492b:0xaf8758,mobile?6:8,7);
  const top=path.at(-1);
  p.branch([top.clone().add(v(0,-.8,0)),top,top.clone().add(v(0,.27,0))],.215,.32,0x897040);
  const colors=fern?[0x426522,0x608530,0x8bae32,0xb5c63a]:[0x346631,0x599735,0x8fb536,0xb1cf48];
  const count=mobile?16:20;
  for(let i=0;i<count;i++){
    const t=i/count, angle=i*2.4+R()*.38, length=3.6+R()*1.25;
    const reach=length*(1.0-.54*t*t), rise=length*(.05+t*1.37), sag=length*(.68-.23*t);
    const c=colors[Math.floor(t*4)];
    p.frond(top,angle,reach,rise,sag,length*(fern?.36:.41),tint(c,.87+R()*.28),fern?2:1,mobile?3:5,.175,.185);
  }
  return p.geometry();
}

function tree(R,mobile,blossom=false) {
  const p=new Plant(), junction=v(.35,5,.4);
  p.branch([v(0,-1,0),v(.12,1,0),v(-.18,3.8,.26),junction,v(.8,8,.2)],.55,.14,0x685034,7);
  for(let i=0;i<5;i++){
    const angle=i*2.4, tip=offset(angle,i===4?.65:2.7+R(),6.2+R()*1.6+i*.63);
    const bend=junction.clone().lerp(tip,.55);
    bend.y-=.5;
    p.branch([junction,bend,tip],.25,.1,0x60472c,5);
    if(!mobile){
      // The secondary twigs break up the perimeter of each bough.
      for(const side of [-1,1]){
        const a=angle+side*1.14;
        const bud=tip.clone().add(offset(a,1.58,.44+side*.4));
        p.branch([bend,bud],.10,.027,0x665339,3);
        for(let j=0;j<4;j++)p.frond(bud,a+j*1.75,1.25+.21*j,.75+.37*j,1.05,1.45,
          blossom?0xe796b5:j>1?0x81ae3d:0x538339,4,2,.11,.15);
      }
    }
    const count=mobile?8:12;
    for(let j=0;j<count;j++){
      const t=j/count;
      const k=tint((blossom?[0xba5279,0xe783a2,0xffa7bc,0xffd9d4]:[0x286037,0x407827,0x559135,0x82aa35])[Math.floor(t*4)],.79+.5*R()+min(i,3)*.06);
      p.frond(tip,j*2.4,2.1+R()*1.3,1+2.7*t,2.4-.9*t,2.2+R()*.9,k,4,2,0,.1);
    }
  }
  for(let i=0;i<(mobile?2:5);i++){
    p.branch([offset(i*2.4,1.8,-.4),offset(i*2.4,.64,.42),v(0,1.8,0)],.41,.2,0x63543b,4);
  }
  return p.geometry();
}

function shrub(R,isBanana) {
  const p=new Plant();
  for(let i=0;i<12;i++){
    const t=i/12, color=[0x287543,0x529e38,0x8bbb36,0xb4cd39][Math.floor(t*4)];
    const base=offset(i*2.4,.07,-.12);
    const reach=1.1*(1.0-t*t*.66)+R()*.22;
    p.frond(base,i*2.4,reach,1.12+t*.9,.84-t*.28,.53+R()*.3,
      tint(color,.78+R()*.32),isBanana?3:2,3,isBanana?.14:0,.052);
  }
  return p.geometry();
}

function flowers(R) {
  const p=new Plant();
  for(let i=0;i<7;i++)
    p.frond(v(0,-.08,0),i*2.4,.46,.74+R()*.5,.57,.42,0x579627,3,2,0,.038);
  for(let i=0;i<3;i++)
    p.frond(v(0,-.06,0),i*2.4,.27,.83+R()*.37,0,.56,0xfffceb,6,1,0,.047);
  return p.geometry();
}
function grass(){
  const p=new Plant();
  for(let i=0;i<3;i++)
    p.frond(v(0,-.06,0),i*TAU/3,.1,.59,0,1.18,0xaedc4d,5,1,0,.05);
  return p.geometry();
}
function boulder(R) {
  const g=new THREE.IcosahedronGeometry(1,1);
  const pos=g.attributes.position;
  const p=new Plant();
  for(let i=0;i<pos.count;i+=3){
    const points=[0,1,2].map(j=>{
      const q=v().fromBufferAttribute(pos,i+j);
      q.multiplyScalar(.94+.1*sin(q.x*14+q.y*9-q.z*2));
      q.y=q.y*.78-.2; q.x*=1.33;
      return q;
    });
    const n=v().subVectors(points[1],points[0]).cross(v().subVectors(points[2],points[0])).normalize();
    const gray=tint(0x70685a,.68+R()*.3);
    for(const point of points){
      const c=gray.clone().lerp(new THREE.Color(0x82923d),max(0,min(1,(point.y+n.y-.82)*2)));
      p.indices.push(p.point(point,n,c,0,.5,.5));
    }
  }
  g.dispose();
  return p.geometry();
}


// Needle branches droop towards the ground. Near cold ridges, small clusters
// of snow sit on their upper surfaces.
function conifer(R,mobile,snowCovered=false){
  const p=new Plant();
  p.branch([v(0,-1.2,0),v(0,6,0),v(.06,12.6,0)],.41,.045,0x76513d,7);
  const count=mobile?23:36;
  for(let i=0;i<count;i++){
    const t=i/count, a=i*2.399+R()*.38, length=(3.07+R()*.52)*pow(1-t,.66);
    const k=R();
    const col=snowCovered&&k<.52?0xd4e8e9:[0x1d483c,0x225d49,0x387a57,0x599366][Math.floor(t*4)];
    p.frond(v(.06*t,3+9.76*t,0),a,length,-.21+.75*t,length*.47,length*.79,
      tint(col,.82+.42*R()),8,2,.22,.085);
    if(!mobile){
      const start=v(.06*t,3+9.76*t,0);
      if(i%2===0)p.branch([start,start.clone().add(offset(a,.74*length,-.21*length))],.078*(1.-t)+.01,.012,0x725440,3);
      for(const side of [-1,1]){
        const base=start.clone().add(offset(a,length*.44,-.088*length));
        p.frond(base,a+side*.63,.53*length,.09+.4*t,.35*length,.46*length,
          tint(col,1.05+.19*side),8,2,0,.136);
      }
    }
  }
  for(let i=0;i<7;i++)
    p.frond(v(.06,11.73+.1*i,0),i*2.4,.72,.95,.49,.59,
      snowCovered?0xc1dbce:0x589859,8,2,0,.08);
  return p.geometry();
}

function umbrella(R,mobile,mangrove=false){
  const p=new Plant(), hub=v(.56,3.8,.06);
  p.branch([v(0,-1.6,0),v(-.22,1.7,-.15),hub],.55,.29,0x624638);
  if(mangrove) for(let j=0;j<10;j++){
    const a=2.4*j;
    p.branch([offset(a,2.1,-1.5),offset(a,1.74,1),offset(a,.63,2.1),v(-.17,2.4,.08)],.13,.21,0x69402b,5);
  }
  for(let i=0;i<6;i++){
    const a=i*2.4, tip=offset(a,i===0?.8:(2.05+R()*1.29),5.25+R()*.82+(i===0?1:0));
    const arm=hub.clone().lerp(tip,.59);arm.y-=.6;
    p.branch([hub,arm,tip],.226,.07,0x694631,5);
    for(let j=0;j<(mobile?6:9);j++){
      const color=mangrove?[0x275842,0x508131,0x88af39]:[0x64672b,0x929839,0xc0c852];
      p.frond(tip,j*2.4,1.55+R()*1.22,.71+.23*j,(mangrove?1.75:1)+R()*.36,2.49,
        tint(color[Math.floor(j/3)],.83+R()*.38),4,2,0,.09);
    }
  }
  return p.geometry();
}

function cactus(){
  const p=new Plant();
  p.branch([v(0,-.44,0),v(0,2.2,0),v(0,3.27,0),v(0,3.46,0)],.265,.135,0x73a655,9,0);
  for(const s of [-1,1]){
    const h=s>0?1.08:1.55;
    p.branch([v(0,h,0),v(s*.54,h,.09),v(s*.74,h+.18,.13),v(s*.78,h+1.23,.12),v(s*.78,h+1.33,.12)],.19,.125,0x7dab55,8,0);
  }
  return p.geometry();
}

function stems(flowers) {
  const p=new Plant();
  for(let i=0;i<3;i++)
    p.frond(v(0,-.09,0),i*2.4,flowers?.19:.33,flowers?.78:1.73,.14,flowers?1.05:1.53,
      flowers?0xfff8ef:0x9dab48,flowers?9:5,1,0,.07);
  return p.geometry();
}

// Project a tapered corridor from the camera to the dinosaur. Each point
// stores view-plane XY, depth and clearance in metres. Only the player's
// view clips foreground plants. Their shadows and reflections stay intact.
const sightline=`
  uniform vec3 viewer;
  uniform vec4 rexHip,rexHead,rexTail;
  float coverRex(vec3 p,vec4 a,vec4 b){
    vec2 span=b.xy-a.xy;
    float along=clamp(dot(p.xy/p.z-a.xy,span)/max(.00001,dot(span,span)),0.,1.);
    vec4 aim=mix(a,b,along);
    float before=1.-smoothstep(aim.z-.25,aim.z+.15,p.z);
    float radius=mix(1.18,aim.w,min(1.,p.z/aim.z));
    return before*(1.-smoothstep(.82*radius,1.35*radius,length(p.xy-aim.xy*p.z)));
  }`;

// Keep both trees at their actual size. The two versions share an anchor,
// transition window and random offset. Blend AFTER cutting out leaf shapes,
// so partially faded leaves are never clipped by the texture threshold.
function foliageMaterial(map,clock,view,ranges,wx,focus,depth=false){
  const tree=ranges.x>=-2;
  const props={map,alphaTest:.40,side:THREE.DoubleSide};
  const mat=depth?new THREE.MeshDepthMaterial({...props,depthPacking:THREE.RGBADepthPacking}):
    new THREE.MeshLambertMaterial({...props,vertexColors:true,transparent:tree,depthWrite:true});
  mat.forceSinglePass=true;
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,landUniforms(wx));
    shader.uniforms.breeze=clock;
    shader.uniforms.viewer=view;
    shader.uniforms.fadeRanges={value:ranges};
    shader.vertexShader=`
      uniform vec3 viewer;
      uniform vec4 fadeRanges;
      uniform vec2 wxWindDir;
      uniform float wxSpeed;
      varying vec2 plantXZ;
      varying float modelOpacity;
      uniform float breeze; attribute float sway;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      float jitter=fract(dot(anchor.xz,vec2(.35267,.14803)));
      float d=distance(viewer.xz,anchor.xz);
      float depthWeight=1.+.21*jitter;
      float fall=1.-smoothstep(fadeRanges.z,fadeRanges.w,d*depthWeight);
      vec3 field=(instanceMatrix * vec4(position,1.)).xyz;
      plantXZ=field.xz;
      float ripple=sin(breeze*1.68 + dot(field.xz,vec2(.34,.48)))
                  + .38 * sin(breeze*3.1 + field.z*1.55);
      // Each instance has a random yaw. Turn the wind into its local frame
      // so neighbouring trees and their shadows sway in the same direction.
      vec2 localWind=vec2(dot(wxWindDir,instanceMatrix[0].xz),dot(wxWindDir,instanceMatrix[2].xz));
      localWind/=max(.001,length(localWind));
      ripple*=clamp(.54+.115*wxSpeed,.54,2.4);
      transformed.xz += .75*localWind*sway*ripple;
      transformed.y += .24*sway*ripple;
      if(fadeRanges.x < -2.5) {
        // The small ground plants have no second mesh.
        transformed*=fall;
        transformed.y-=.40*(1.-fall);
        modelOpacity=fall>.002?1.:0.;
      }else if(fadeRanges.x<0.){
        modelOpacity=fall;
      }else{
        float middle=smoothstep(fadeRanges.x,fadeRanges.y,d*depthWeight);
        float horizon=1.-smoothstep(fadeRanges.z,fadeRanges.w,d*(1.+.055*jitter));
        modelOpacity=middle*horizon;
      }
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      // Resolve the coarse crown behind the detailed leaves during the
      // blend, without moving the projected silhouette by a single pixel.
      if(fadeRanges.x>0. && modelOpacity<1. && d<fadeRanges.y && gl_Position.w>0. && projectionMatrix[1].z==0.){
        float shift=12.*(1.-smoothstep(.76*fadeRanges.y,fadeRanges.y,d*depthWeight));
        gl_Position.z+=projectionMatrix[3].z*(-shift)/(gl_Position.w+shift);
      }
      if(modelOpacity<.001)gl_Position=vec4(3.,3.,3.,1.);
    `);
    shader.fragmentShader='varying float modelOpacity;\n'+shader.fragmentShader;
    if(depth){
      // A cutout shadow map stores one depth only. Reduce its coverage
      // gradually while the matching detailed foliage fades away.
      shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        if(modelOpacity<1. && modelOpacity<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))))discard;`);
    }else{
      Object.assign(shader.uniforms,focus);
      shader.fragmentShader=landWeather+sightline+'\nvarying vec2 plantXZ;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        if(rexHip.z>0. && vViewPosition.z<rexHip.z+7.5 && abs(cameraPosition.y-viewer.y)<.01){
          vec3 point=vec3(-vViewPosition.xy,vViewPosition.z);
          float clear=max(coverRex(point,rexHip,rexHead),coverRex(point,rexHip,rexTail));
          // Use one stable pattern for all the overlapping leaves in a pixel.
          if(clear>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))))discard;
        }`).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        if(!gl_FrontFacing) normal *= -1.;`).replace('#include <opaque_fragment>',`
        float rain=stormAt(plantXZ);
        float transmitted=mix(.035,1.,wxDay)*(1.-.56*rain);
        if(vMapUv.y < .75 && vMapUv.y > .5 && vMapUv.x > .5 && vMapUv.x < .75) outgoingLight += diffuseColor.rgb*.31*transmitted;
        if(vMapUv.y < .5 && vMapUv.y > .25 && vMapUv.x > .25 && vMapUv.x < .5) outgoingLight += diffuseColor.rgb*.48*transmitted;
        outgoingLight*=landLight(plantXZ,rain)*(1.-.14*rain);
        diffuseColor.a=modelOpacity;
        #include <opaque_fragment>`);
    }
  };
  return mat;
}

// A pool per species keeps draw calls independent of the number of cells.
// Swap the last plant into a vacated slot when its cell falls behind.
class Plants {
  constructor(parent,name,model,leaf,shadow,casts) {
    Object.assign(this,{parent,name,model,leaf,shadow,casts});
    this.members=[];
    this.lo=Infinity;this.hi=0;this.tintDirty=false;
  }
  grow(){
    const prev=this.mesh;
    const capacity=prev?prev.instanceMatrix.count*2:128;
    const m=this.mesh=new THREE.InstancedMesh(this.model,this.leaf,capacity);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0,new THREE.Color());
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled=false;
    if(this.leaf.transparent)m.renderOrder=this.casts?4:3;
    m.name=this.name;
    m.castShadow=this.casts;m.customDepthMaterial=this.shadow;
    m.receiveShadow=true;
    m.count=this.members.length;
    this.parent.add(m);
    if(prev){
      m.instanceMatrix.array.set(prev.instanceMatrix.array);
      m.instanceColor.array.set(prev.instanceColor.array);
      this.parent.remove(prev);prev.dispose();
    }
  }
  add(item,entries){
    if(!this.mesh||this.members.length===this.mesh.instanceMatrix.count)this.grow();
    const ref={item,batch:this,i:this.members.length};
    this.members.push(ref);entries.push(ref);
    this.mesh.count++;
    this.mesh.setColorAt(ref.i,item.tintColor);
    this.tintDirty=true;
    this.pose(ref);
  }
  pose({item,i}){
    const {x,y,z,angle,size}=item;
    const scale=y>item.minY?size:.00001;
    const a=cos(angle)*scale,b=sin(angle)*scale;
    const matrix=this.mesh.instanceMatrix.array, j=i*16;
    matrix[j]=a;matrix[j+2]=-b;matrix[j+5]=scale;matrix[j+8]=b;matrix[j+10]=a;
    matrix[j+12]=x;matrix[j+13]=y;matrix[j+14]=z;matrix[j+15]=1;
    this.lo=min(this.lo,i);this.hi=max(this.hi,i+1);
  }
  remove(i){
    const last=this.members.pop();
    this.mesh.count--;
    if(i===last.i)return;
    const copy=(a,n)=>a.copyWithin(n*i,n*last.i,n*last.i+n);
    copy(this.mesh.instanceMatrix.array,16);
    copy(this.mesh.instanceColor.array,3);
    this.tintDirty=true;
    last.i=i;this.members[i]=last;
    this.lo=min(this.lo,i);this.hi=max(this.hi,i+1);
  }
  flush(){
    if(this.lo===Infinity)return;
    for(const attr of this.tintDirty?[this.mesh.instanceMatrix,this.mesh.instanceColor]:[this.mesh.instanceMatrix]){
      attr.addUpdateRange(this.lo*attr.itemSize,(this.hi-this.lo)*attr.itemSize);
      attr.needsUpdate=true;
    }
    this.lo=Infinity;this.hi=0;this.tintDirty=false;
  }
}

function areaSeed(seed,x,z){
  let a=(seed|0)^Math.imul(x,0x1f123bb5)^Math.imul(z,0x5f356495);
  a=Math.imul(a^(a>>>16),0x7feb352d);a=Math.imul(a^(a>>>15),0x846ca68b);
  return a^(a>>>16);
}

export function createFlora(scene, terrain, {seed=7321,gentleRivers=terrain.gentleRivers,mobile=false,detail:quality=profile(mobile),wx}={}) {
  const group=new THREE.Group(), clock={value:0}, view={value:new THREE.Vector3()};
  const focus={rexHip:{value:new THREE.Vector4()},rexHead:{value:new THREE.Vector4()},rexTail:{value:new THREE.Vector4()}};
  let rex=null,heading=0;
  function focusRex(position,rotationY=0){
    rex=position;heading=-rotationY;
    if(!rex)focus.rexHip.value.z=0;
  }
  const local=new THREE.Vector3();
  function projectRex(camera){
    const dx=cos(heading),dz=sin(heading);
    function point(target,offset,h,radius){
      local.set(rex.x+dx*offset,rex.y+h,rex.z+dz*offset).applyMatrix4(camera.matrixWorldInverse);
      const depth=max(.1,-local.z);
      target.value.set(local.x/depth,local.y/depth,depth,radius);
    }
    point(focus.rexHip,0,2.25,2.57);
    // The snout view looks away from the animal.
    if(focus.rexHip.value.z<.5){focus.rexHip.value.z=0;return;}
    point(focus.rexHead,3.54,3.47,1.54);
    point(focus.rexTail,-6.2,2.14,.91);
  }
  group.name='World vegetation';scene.add(group);
  const map=atlas(), models=rng(529487);
  let {trees:far,near,low,density=1,treeDensity=100}=quality;
  const meshSets={}, distant={};
  function pair(a,b,c,d){
    const ranges=new THREE.Vector4(a,b,c,d);
    const both=[foliageMaterial(map,clock,view,ranges,wx,focus),foliageMaterial(map,clock,view,ranges,wx,focus,true)];
    both.ranges=ranges;
    return both;
  }
  const hi=pair(-2,-1,.64*near,near), lo=pair(.64*near,near,far*.71,far);
  const shrubMat=pair(-3,-1,.69*low,low), grassMat=pair(-3,-1,.63*low,.92*low);
  const rockMat=pair(-3,-1,.76*low,low);
  const ledges=pair(-3,-1,118,166);
  function woody(key,model){
    const proxy=createCrown(key,Plant);
    meshSets[key]=new Plants(group,key,model,...hi,true);
    distant[key]=new Plants(group,key+' crown',proxy,...lo,false);
  }
  woody('palm',palm(models,false,mobile));
  woody('cycad',palm(models,true,mobile));
  woody('canopy',tree(models,mobile));
  const models1=rng(60848);
  woody('pine',conifer(models1,mobile));
  woody('spruce',conifer(models1,mobile,true));
  woody('blossom',tree(models1,mobile,true));
  woody('acacia',umbrella(models1,mobile));
  woody('mangrove',umbrella(models1,mobile,true));
  const detail={
    banana:shrub(models,true), fern:shrub(models,false), blooms:flowers(models),
    rock:boulder(models),grass:grass(),reed:stems(false),wildflower:stems(true),cactus:cactus()
  };
  for(const [name,geometry] of Object.entries(detail)){
    const short=name==='grass'||name==='wildflower',big=name==='rock'||name==='cactus';
    const materials=big?rockMat:short?grassMat:shrubMat;
    meshSets[name]=new Plants(group,name,geometry,...materials,!short&&(big||!mobile));
  }
  meshSets.scrub=new Plants(group,'Cliff ferns',detail.fern,...ledges,!mobile);
  meshSets.stone=new Plants(group,'Mossy ledges',detail.rock,...ledges,!mobile);
  const all=[...Object.values(meshSets),...Object.values(distant)];
  const canopies=new Map();
  const minimum={rock:-.86,mangrove:-1.35,reed:-.55};
  const SIDE=32, HALF=SIDE*.5;
  // The natural arch can have two floors above the same (x,z). Its original
  // roof determines species placement even when the edited roof moves.
  const natural=createField(seed,gentleRivers);
  function ground(x,z,h){
    if((abs(x-17)<23&&abs(z+30)<12)||terrain.hasEdits?.(x,z))return terrain.height(x,z);
    return h;
  }
  function clearing(x,z) {
    return z>8&&z<38&&x>-26&&x<3.6 || z>=38&&z<48&&abs(x)<9 ||
      z>24&&z<42&&x>=3.6&&x<.58*(43-z) || abs(x+19)<5.4&&z<-23&&z>-36;
  }
  // Keep the published seed's wildflower valley open all the way from
  // the lookout to the glade. Vary its edge to avoid a circular clearing.
  function glade(x,z){
    if(seed!==7321||abs(x+906)>53||abs(z-367)>53)return 0;
    const r=Math.hypot(x+906,z-367)+2.9*sin(.29*x)+2.7*cos(.35*z);
    return max(0,min(1,(43-r)*.073));
  }
  function candidate(x,z){
    const q=terrain.sample(x,z);
    const h=(abs(x-17)<23&&abs(z+30)<12)?natural.height(x,z):q.h;
    return {q,h};
  }
  function steepness(x,z,h){
    const u=terrain.sample(x+.85,z).h,w=terrain.sample(x,z+.85).h;
    if(abs(x-17)<23&&abs(z+30)<12)
      return max(abs(natural.height(x+.85,z)-h),abs(natural.height(x,z+.85)-h));
    return max(abs(u-h),abs(w-h));
  }
  function itemAt(R,name,x,z,size,h,angle=R()*TAU,color=0xffffff,sink=0) {
    const k=R();
    const tintColor=new THREE.Color(color);
    tintColor.r*=.81+k*.32;tintColor.g*=.94+R()*.16;tintColor.b*=.98-k*.22;
    tintColor.multiplyScalar(.84+.38*R());
    const minY=minimum[name]??.22;
    const y=ground(x,z,h)+sink;
    return {name,x,y,z,size,angle,tintColor,sink,minY};
  }
  function generateTrees(cx,cz){
    const list=[],salt=areaSeed(seed,cx,cz);
    // Each candidate has its own stream. Rejecting a tree on one cliff
    // cannot alter another tree's position after an edit or a return trip.
    for(let i=0;i<(mobile?30:37);i++){
      const R=rng(areaSeed(salt,i,31));
      const x=SIDE*(cx+R()),z=SIDE*(cz+R());
      if(clearing(x,z))continue;
      // Leave space for the rex's circuit and the view from the beach.
      if(Math.hypot((x-27)/12,(z-35.8)/10.5)<1||(x>19&&x<31&&z>42&&z<53))continue;
      const {q,h}=candidate(x,z);
      if(h<-1.2)continue;
      const {temp,dry,ash,high,snow,swamp,pink}=q;
      const local=.69+.23*sin(x*.203+z*.13)+.18*cos(z*.31-x*.095)+.1*cos(x*.7);
      const forest=q.home*local+(1-q.home)*q.forest;
      const mangrove=swamp>.29&&h<2.5&&R()<swamp+.15;
      if(!mangrove&&h<.67)continue;
      const chance=mangrove?.62:forest*(1-.79*snow)*(1-.9*ash)*(1-.8*dry);
      if(R()>chance*(1.-glade(x,z)))continue;
      const slope=steepness(x,z,h);
      if(slope>1.47)continue;
      let name='canopy', color=0xffffff;
      let size=(.71+.56*R())*(1-.49*high)*(1-.19*snow)*max(.58,1-.013*h*q.home);
      if(mangrove)name='mangrove';
      else if(temp<.32+R()*.085||high>.4){
        name=snow>.23&&R()<snow*1.25?'spruce':'pine';
        size*=1.09;
      }else if(dry>.27+.22*R()){
        name='acacia';size*=.86;
      }else if(R()<pink*.98){
        name='blossom';size*=.9;
      }else if(q.home>.6||temp>.645+R()*.08){
        name=(h<3.6||R()<.21)?'palm':R()<.3?'cycad':'canopy';
        if(name==='cycad')size*=.68;
      }else{
        color=R()<.17?0xffbe6f:0xe9ffcd;
        size*=1.13;
      }
      list.push(itemAt(R,name,x,z,size,h,R()*TAU,color));
    }
    // Pockets of smaller trees and wind-shaped crowns above the lagoon.
    if(abs(cx+.5)<2&&cz>=-2&&cz<0){
      const R=rng(salt^35808);
      for(let i=0;i<(mobile?39:64);i++){
        const x=SIDE*(cx+R()),z=SIDE*(cz+R());
        if(clearing(x,z)||z>-12||abs(x+19)<4.4&&z>-27)continue;
        const h=natural.height(x,z);
        if(h<5.2||steepness(x,z,h)>2.94)continue;
        const type=R()<.52?'canopy':'cycad';
        list.push(itemAt(R,type,x,z,.27+.33*R(),h,R()*TAU,0xeaffca,-.38));
      }
    }
    if(cx===0&&cz===1){
      const R=rng(479);
      for(const [name,x,z,size,angle] of [
        ['palm',-10.35,35,1.32,.34],['palm',11.25,33.3,1.4,2.61],
        ['palm',14,29,.87,3.8],['cycad',-10.9,34,.72,.24],['cycad',7.9,36,.57,1.4]
      ])list.push(itemAt(R,name,x,z,size,terrain.sample(x,z).h,angle));
    }
    // Independent ranks leave the planting streams untouched, including the
    // hand-placed palms and the extra trees on the cliffs above the lagoon.
    for(const item of list)item.rank=(areaSeed(seed^0x9e3779b9,Math.floor(item.x*16),Math.floor(item.z*16))>>>0)%100;
    const cell={list,farEntries:[]};
    plantTrees(cell);
    return cell;
  }
  function plantTrees({list,farEntries,nearEntries}){
    for(const item of list){
      if(item.rank>=treeDensity)continue;
      distant[item.name].add(item,farEntries);
      if(nearEntries)meshSets[item.name].add(item,nearEntries);
    }
  }

  function cliffGarden(cx,cz,list){
    const R=rng(areaSeed(seed^13878,cx,cz));
    for(let i=0;i<(mobile?75:157);i++){
      const x=SIDE*(cx+R()),z=SIDE*(cz+R());
      if(z>-9||clearing(x,z)||abs(x+19)<4&&z>-28&&z<-18)continue;
      const h=natural.height(x,z);
      if(h<3)continue;
      const stone=R()<.39;
      const name=stone?'stone':'scrub';
      const size=(stone?.67:.85)+R()*(stone?1.67:1.55);
      meshSets[name].add(itemAt(R,name,x,z,size,h,R()*TAU,0xffffff,stone?-.34:-.17),list);
    }
  }

  function generateUndergrowth(cx,cz,entries){
    const R=rng(areaSeed(seed^0x7f4914cf,cx,cz));
    const plant=(name,x,z,size,h,color=0xffffff,angle=R()*TAU,sink=0)=>
      meshSets[name].add(itemAt(R,name,x,z,size,h,angle,color,sink),entries);
    for(let i=0;i<(mobile?57:104);i++){
      const x=SIDE*(cx+R()),z=SIDE*(cz+R());
      if(clearing(x,z))continue;
      const {q,h}=candidate(x,z);
      if(h<-.76)continue;
      const k=R(),size=.51+.85*R();
      if(q.swamp>.29&&h<1.6&&R()<q.swamp){
        plant('reed',x,z,.69+.57*R(),h);
        continue;
      }
      if(q.dry>.58&&h>1.8&&k<.063*q.dry) {
        plant('cactus',x,z,size,h);
        continue;
      }
      if(h<1.8||q.ash>.41||q.snow>.43||k<.13||q.dry>.55){
        if(R()<.46){
          const color=q.snow>.43?0xffffff:q.ash>.41?0x968991:q.dry>.5?0xffa688:0xefefde;
          plant('rock',x,z,.24+pow(R(),2)*1.8,h,color);
        }
        continue;
      }
      if(R()>(q.forest+.26)*(1.-.94*glade(x,z)))continue;
      const name=q.temp>.65&&q.dry<.29?(k<.35?'banana':k<.5?'blooms':'fern'):'fern';
      plant(name,x,z,(name==='banana'?1.5:.85)*size,h,q.dry>.27?0xffce81:0xf7ffdf);
    }
    const blades=mobile?212:436;
    for(let i=0;i<blades;i++){
      const x=SIDE*(cx+R()),z=SIDE*(cz+R());
      const {q,h}=candidate(x,z);
      if(h<.84||R()<max(q.ash,q.snow,q.dry*.78))continue;
      const wild=q.temp<.7&&q.dry<.43&&R()<.24*(1.04-q.forest);
      const color=wild?[0xffe256,0xff85cb,0xe3bcff,0xffffff][Math.floor(R()*4)]:
        q.dry>.25?0xffb274:q.temp<.33?0xb7d4cb:0xf3ffd9;
      plant(wild?'wildflower':'grass',x,z,.53+.66*R(),h,color);
    }
    // Sow drifts of matching flowers and taller grasses amongst the ferns.
    const verge=glade(cx*SIDE+HALF,cz*SIDE+HALF)>0||abs(cx*SIDE+HALF+906)<61&&abs(cz*SIDE+HALF-367)<61;
    if(verge||cx===-1&&cz===0){
      const U=rng(areaSeed(seed^28771,cx,cz));
      const colors=[0xffd030,0xff579f,0xa48aff,0xffefcf,0xff9261,0xf5c1f3];
      for(let i=0;i<(mobile?100:198);i++){
        const x=SIDE*(cx+U()),z=SIDE*(cz+U());
        const strength=verge?glade(x,z):x>-25&&z>12?1:0;
        if(U()>strength)continue;
        const color=colors[Math.floor(U()*colors.length)];
        for(let j=0;j<7;j++){
          const dx=x+(U()-.5)*4, dz=z+(U()-.5)*4,h=terrain.sample(dx,dz).h;
          if(h<.62)continue;
          const flower=verge?j<3:j===0;
          plant(flower?'wildflower':'grass',dx,dz,flower?(verge?1.03:.55)+.51*U():.66+.85*U(),h,
            flower?color:0xf7ffcb);
        }
      }
    }
    if(cx===0&&cz===1){
      const U=rng(413);
      const place=(name,x,z,size)=>plant(name,x,z,size,terrain.sample(x,z).h,0xffffff,U()*TAU);
      // The original overlook has planted borders and an open view of the calf.
      for(const side of [-1,1]){
        for(let i=0;i<38;i++){
          const dx=U()*5.2+1.67, dz=U()*6.9+1.1;
          if(dx<.53*dz)continue;
          const name=i%7===1?'rock':i%4===0?'blooms':i%3===0?'banana':'fern';
          place(name,side*dx,43-dz,(name==='rock'?.56:name==='banana'?1.19:.82)*(.64+U()*.73));
        }
        place('blooms',side*2.16,40.65,1.78);
        place('banana',side*3.47,39.53,1.19);
        place('fern',side*1.56,40.24,.81);
      }
      for(let i=0;i<640;i++){
        const x=U()*30-17,z=27+U()*19;
        if(terrain.sample(x,z).h>1.35)place('grass',x,z,.35+.72*U());
      }
    }
    if(cx===-1&&cz===-1){
      for(let i=0;i<60;i++){
        const t=i/60,side=i%2?1:-1;
        const x=-19+.65*sin(4.5*t)+side*(2.25-.27*t+.29*sin(5.2*t)+R()*.38);
        const z=-27.5-6.4*t;
        plant(i%4===0?'fern':'rock',x,z,.24+R()*.48,terrain.sample(x,z).h);
      }
    }
  }

  // Extra ground cover uses independent streams so increasing the density
  // leaves the original forest, and each earlier layer, exactly in place.
  const petals=[0xffe083,0xf4ccff,0xfff9df,0xff9696];
  function driftLayer(cx,cz,layer,entries){
    const R=rng(areaSeed(seed^(layer?0x54f6bc27:0x36d5f711),cx,cz));
    for(let i=0;i<(mobile?18:36);i++){
      const x=SIDE*(cx+R()),z=SIDE*(cz+R());
      if(clearing(x,z)||glade(x,z)>.25)continue;
      const {q,h}=candidate(x,z);
      if(h<-.5||steepness(x,z,h)>1.05)continue;
      const marsh=q.swamp>.3&&h<1.6;
      const stony=!marsh&&(q.snow>.4||q.ash>.41||q.dry>.58||h<1.3);
      if(stony&&R()>.32)continue;
      const fern=!stony&&!marsh&&R()<.52*q.forest;
      const flowering=!fern&&q.dry<.33&&R()<.36*(1.-q.forest)+.18*q.pink;
      const bloom=petals[Math.floor(R()*petals.length)];
      const stone=q.snow>.4?0xffffff:q.ash>.41?0x968991:q.dry>.5?0xffae82:0xefefde;
      const grass=q.dry>.25?0xffbd83:q.temp<.33?0xb7d4cb:0xf3ffd9;
      // Vary the length and bearing of each little drift. Let the tips
      // cross cell boundaries so the 32 m placement lattice stays hidden.
      const angle=TAU*R(),u=cos(angle),v=sin(angle),length=1.1+R()*1.6;
      const count=stony?3:marsh?5:6+Math.floor(R()*5);
      for(let j=0;j<count;j++){
        const a=(R()-.5)*2*length,b=(R()-.5)*1.6;
        const X=x+a*u-b*v,Z=z+a*v+b*u;
        if(clearing(X,Z)||glade(X,Z)>.25)continue;
        const y=candidate(X,Z).h;
        if(abs(y-h)>1.35||y<(marsh?-.47:stony?-.25:.84))continue;
        let name='grass',size=.41+.55*R(),color=grass;
        if(stony){name='rock';size=.12+R()*.33;color=stone;}
        else if(marsh){name='reed';size=.45+R()*.49;color=0xe6f2bc;}
        else if(fern&&j<2){name='fern';size=.27+R()*.32;color=0xc9f0cf;}
        else if(flowering&&j<3){name='wildflower';size=.68+R()*.45;color=bloom;}
        meshSets[name].add(itemAt(R,name,X,Z,size,y,R()*TAU,color),entries);
      }
    }
  }
  function adjustDrifts(cell){
    const entries=cell.lowEntries,starts=cell.driftStarts;
    const layers=max(0,min(2,Math.round((density-1)*2)));
    while(starts.length>layers){
      const start=starts.pop();
      while(entries.length>start){
        const ref=entries.pop();
        ref.batch.remove(ref.i);
      }
    }
    while(starts.length<layers){
      const layer=starts.length;
      starts.push(entries.length);
      driftLayer(Math.floor(cell.x/SIDE),Math.floor(cell.z/SIDE),layer,entries);
    }
  }

  // Cells control scheduling only. Model detail uses the distance from
  // each individual plant to the camera, with generous padding before release.
  const pad=SIDE*.71+13;
  const inGarden=(cx,cz,d)=>d<166+pad&&abs(cx+.5)<2&&cz>=-2&&cz<0;
  let lastX=Infinity,lastZ=Infinity,queue=[],ready=false;
  function drop(entries){
    for(const ref of entries)ref.batch.remove(ref.i);
  }
  function load({cx,cz,d,key}){
    let cell=canopies.get(key);
    if(!cell){
      cell=generateTrees(cx,cz);
      cell.x=cx*SIDE+HALF;cell.z=cz*SIDE+HALF;
      canopies.set(key,cell);
    }
    if(d<=near+pad&&!cell.nearEntries){
      cell.nearEntries=[];
      for(const {item} of cell.farEntries)meshSets[item.name].add(item,cell.nearEntries);
    }
    if(inGarden(cx,cz,d)&&!cell.cliffs){
      cell.cliffs=[];
      cliffGarden(cx,cz,cell.cliffs);
    }
    if(d<=low+pad&&!cell.lowEntries){
      cell.lowEntries=[];cell.driftStarts=[];
      generateUndergrowth(cx,cz,cell.lowEntries);
      adjustDrifts(cell);
    }
  }
  function refill(x,z){
    const instant=!ready||Math.hypot(lastX-x,lastZ-z)>80;
    lastX=x;lastZ=z;
    for(const [key,c] of canopies) {
      const d=Math.hypot(x-c.x,z-c.z);
      if(c.lowEntries&&d>low+pad+10){drop(c.lowEntries);c.lowEntries=c.driftStarts=null;}
      else if(c.lowEntries)adjustDrifts(c);
      if(c.nearEntries&&d>near+pad+10){drop(c.nearEntries);c.nearEntries=null;}
      if(c.cliffs&&d>166+pad+10){drop(c.cliffs);c.cliffs=null;}
      if(d>far+pad+10){drop(c.farEntries);canopies.delete(key);}
    }
    queue=[];
    const extent=far+pad;
    for(let cx=Math.floor((x-extent)/SIDE);cx<=Math.floor((x+extent)/SIDE);cx++)
      for(let cz=Math.floor((z-extent)/SIDE);cz<=Math.floor((z+extent)/SIDE);cz++){
        const d=Math.hypot(cx*SIDE+HALF-x,cz*SIDE+HALF-z);
        if(d>extent)continue;
        const key=cx+','+cz, c=canopies.get(key);
        if(!c||(!c.nearEntries&&d<=near+pad)||(!c.lowEntries&&d<=low+pad)||(!c.cliffs&&inGarden(cx,cz,d)))
          queue.push({cx,cz,d,key});
      }
    queue.sort((a,b)=>b.d-a.d);
    // Initial placement and fast travel populate all cells before the frame.
    if(instant)while(queue.length)load(queue.pop());
    ready=true;
  }
  // A distant ridge can sit several metres below the full-resolution height
  // field. Plant the tree silhouettes on the triangles actually being drawn.
  // The finest patches, including edited volumes, keep the original roots.
  const crowns=[...Object.values(distant),...Object.keys(distant).map(name=>meshSets[name])];
  const tiles=[];
  let rootX=Infinity,rootZ=Infinity;
  function vertexY(p,t,i){
    if(!t[i])return p[i+1];
    // Same parent interpolation as coarsen() in surface.js.
    const d=Math.sqrt((p[i]-rootX)**2+(p[i+2]-rootZ)**2)*t[i+1];
    const s=min(1,max(0,(d-77)/19));
    return p[i+1]+t[i]*min(t[i+2],s*s*(3-2*s));
  }
  function refitCrowns(x,z){
    if(!terrain.group)return;
    rootX=x;rootZ=z;
    // Include the furthest active trees even when a custom range exceeds High.
    const stride=2*Math.ceil((far+112)/16);
    tiles.length=stride*stride;
    const ox=Math.floor(x/16)-stride/2,oz=Math.floor(z/16)-stride/2;
    tiles.fill(null);
    for(const mesh of terrain.group.children){
      const step=mesh.userData.step;
      if(step<1||mesh.geometry.userData.solid)continue;
      const a=mesh.geometry.attributes,p=a.position.array;
      const u=p[0]/16-ox,v=p[2]/16-oz;
      if(u>=stride||v>=stride||u+step<=0||v+step<=0)continue;
      for(let j=max(0,v);j<min(stride,v+step);j++)
        tiles.fill(a,j*stride+max(0,u),j*stride+min(stride,u+step));
    }
    for(const b of crowns){
      if(!b.members.length)continue;
      const matrices=b.mesh.instanceMatrix.array;
      for(let i=0;i<b.members.length;i++){
        const item=b.members[i].item;
        const a=tiles[(Math.floor(item.z/16)-oz)*stride+Math.floor(item.x/16)-ox];
        let y=item.y;
        if(a){
          const p=a.position.array,t=a.target.array;
          const u=(item.x-p[0])*t[1],v=(item.z-p[2])*t[1];
          const ix=Math.floor(u),iz=Math.floor(v),fx=u-ix,fz=v-iz;
          // Each 16 x 16 tile has 17 vertices per row and a NW-SE diagonal.
          const k=(iz*17+ix)*3;
          y=(1-max(fx,fz))*vertexY(p,t,k)+min(fx,fz)*vertexY(p,t,k+54)
            +abs(fx-fz)*vertexY(p,t,k+(fx>fz?3:51))+item.sink;
        }
        if(abs(matrices[i*16+13]-y)>.02){
          matrices[i*16+13]=y;
          b.lo=min(b.lo,i);b.hi=max(b.hi,i+1);
        }
      }
    }
  }
  function setDetail(q){
    near=q.near;far=q.trees;low=q.low;density=q.density??1;
    if(treeDensity!==(q.treeDensity??100)){
      treeDensity=q.treeDensity??100;
      for(const cell of canopies.values()){
        drop(cell.farEntries);cell.farEntries.length=0;
        if(cell.nearEntries){drop(cell.nearEntries);cell.nearEntries.length=0;}
        plantTrees(cell);
      }
    }
    hi.ranges.set(-2,-1,.64*near,near);
    lo.ranges.set(.64*near,near,far*.71,far);
    shrubMat.ranges.set(-3,-1,.69*low,low);
    grassMat.ranges.set(-3,-1,.63*low,.92*low);
    rockMat.ranges.set(-3,-1,.76*low,low);
    rootX=lastX=Infinity;
  }
  function update(time,camera){
    clock.value=time;view.value.copy(camera.position);
    if(rex)projectRex(camera);
    const {x,z}=camera.position;
    if((x-lastX)**2+(z-lastZ)**2>8*8)refill(x,z);
    const loading=queue.length>0;
    if(loading){
      const end=performance.now()+1.25;
      do {load(queue.pop());}while(queue.length&&performance.now()<end);
    }
    if((x-rootX)**2+(z-rootZ)**2>9||loading&&!queue.length)refitCrowns(x,z);
    for(const b of all)b.flush();
  }
  function refresh(x,z,radius) {
    rootX=Infinity;
    // All versions of each tree share one placement. Refit both versions
    // without re-rolling the vegetation when digging or undoing an edit.
    const r2=(radius+2)**2;
    for(const c of canopies.values()){
      if(Math.hypot(c.x-x,c.z-z)>radius+58)continue;
      // Refit even the hidden roots so raising the slider after a sculpt
      // or undo brings them back on the new ground.
      for(const item of c.list)if((item.x-x)**2+(item.z-z)**2<=r2)
        item.y=terrain.height(item.x,item.z)+item.sink;
      for(const entries of [c.farEntries,c.nearEntries,c.lowEntries,c.cliffs]){
        if(!entries)continue;
        for(const ref of entries){
          const item=ref.item;
          if((item.x-x)**2+(item.z-z)**2>r2)continue;
          if(entries===c.lowEntries||entries===c.cliffs)item.y=terrain.height(item.x,item.z)+item.sink;
          ref.batch.pose(ref);
        }
      }
    }
    for(const b of all)b.flush();
  }
  return {update,refresh,group,setDetail,focusRex};
}
