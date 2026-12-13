import {Color,Vector3} from 'three';

// Mid-distance trees keep the local coordinates, azimuths and branch heights
// of the full models. At this scale a leaf spray can stand in for a whole limb.
const v=(x,y,z)=>new Vector3(x,y,z);
const radial=(a,r,y)=>v(r*Math.cos(a),y,r*Math.sin(a));
const paint=(colour,light)=>new Color(colour).multiplyScalar(light);

// A pair of twig profiles preserves the little gaps between branches from
// the side. The individual sprays below give each crown depth from above.
function branches(p,cell,width,base,height) {
  for(const a of [.28,1.85]){
    const start=p.wind.length;
    for(let i=0;i<4;i++){
      const side=i%2?1:-1,t=i>>1;
      p.point(radial(a,width*side*.5,base+height*t),
        radial(a,.67*side,.78).normalize(),paint(0xffffff,.49+.44*t),
        cell,i%2,t,.072*t);
    }
    p.indices.push(start,start+1,start+2,start+2,start+1,start+3);
  }
}

// Each spray slopes across its own branch tip. Its normals curve outwards
// so the sun catches one edge and the underside stays dark.
function spray(p,tip,a,span,slope,colour){
  const start=p.wind.length;
  for(let i=0;i<4;i++){
    const side=i%2?1:-1,t=i>>1,end=t*2-1;
    const dir=radial(a,end,0).add(radial(a+Math.PI/2,side,0));
    const pos=tip.clone().addScaledVector(dir,span*.5);
    pos.y+=end*slope;
    dir.y=1.14+.43*end;
    p.point(pos,dir.normalize(),paint(colour,t?1.18:.57),10,i%2,t,.078);
  }
  p.indices.push(start,start+1,start+2,start+2,start+1,start+3);
}

function spreading(p,name) {
  const pink=name==='blossom', roots=name==='mangrove', flat=roots||name==='acacia';
  const heights=pink?[7.5,7.1,9,8.5,10]:flat?[6.6,5.4,5.8,6,5.6,5.4]:[6.7,8,7.5,9.3,9.6];
  const hues=pink?[0xda7593,0xffa6b0,0xffd0c3]:
    roots?[0x34662e,0x598830,0x90ae42]:
    flat?[0x79762d,0x97a039,0xc4c655]:[0x306132,0x49832c,0x85a937];
  branches(p,pink?15:flat?14:11,flat?9.8:10.4,flat?-1.6:-1,flat?10.9:12.45);
  for(let i=0;i<heights.length;i++){
    const a=2.4*i, r=flat?(i===0?.8:2.6):(i===4?.65:3.1);
    const tip=radial(a,r,heights[i]+(roots?-.29:.18));
    const span=flat?4.8:5.7;
    spray(p,tip,a+.37,span,flat?.94:1.55,hues[0]);
    tip.y+=flat?.42:.51;
    spray(p,tip,a+2.52,span*.94,flat?.74:1.12,hues[2]);
    if(!flat||i===0||i===4) {
      tip.y-=.33;
      spray(p,tip,a-1.6,span*.91,flat?.87:1.52,hues[1]);
    }
  }
  if(roots){
    for(let i=0;i<4;i++)
      p.frond(v(0,2.52,0),i*1.57,2.24,-3.88,0,.42,0x72452b,13,1,0,0);
  }
}

function evergreen(p,snow){
  p.branch([v(0,-1.2,0),v(.06,12.6,0)],.41,.054,0x76513d,3);
  branches(p,12,4.1,-.8,13.7);
  for(let i=0;i<30;i++){
    const t=i/30,l=(3.43+.19*Math.sin(i*9))*Math.pow(1-t,.66);
    const c=snow&&i%2===0?0xd4e8e9:[0x1d483c,0x225d49,0x387a57,0x599366][Math.floor(t*4)];
    p.frond(v(.06*t,3+9.76*t,0),2.399*i+.23,l,-.21+.75*t,l*.47,l*.91,c,8,1,0,.085);
  }
}

function palm(p,fern){
  const top=v(fern?.4:2.52,7.8,-.17);
  p.branch([v(0,-.7,0),v(fern?.2:1.93,3.55,.21),top],.32,.19,fern?0x62492b:0xaf8758,3,7);
  const tones=fern?[0x426522,0x608530,0x8bae32,0xb5c63a]:[0x346631,0x599735,0x8fb536,0xb1cf48];
  for(let i=0;i<10;i++){
    const t=i/10,l=4.37+.28*Math.sin(i*2.9);
    p.frond(top,2.4*i+.16,l*(1-.54*t*t),l*(.05+t*1.39),l*(.68-.23*t),
      l*(fern?.51:.56),tones[Math.floor(t*4)],fern?2:1,i<4?2:1,0,.16);
  }
}

export function createCrown(name,Plant){
  const p=new Plant();
  if(name==='palm'||name==='cycad')palm(p,name==='cycad');
  else if(name==='pine'||name==='spruce')evergreen(p,name==='spruce');
  else spreading(p,name);
  return p.geometry();
}
