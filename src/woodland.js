// The same eight-metre square owns a stand at every viewing distance. The
// horizon draws its first tree. Closer in, extra trees can fill the stand.
// The coordinates, species and density rank never depend on the viewer.
const {abs, floor, imul, min, max} = Math;
export const spacing = 8;
export function areaSeed(seed,x,z){
  let a=(seed|0)^imul(x,0x1f123bb5)^imul(z,0x5f356495);
  a=imul(a^(a>>>16),0x7feb352d);a=imul(a^(a>>>15),0x846ca68b);
  return a^(a>>>16);
}
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export const grassPhase=seed=>(areaSeed(seed,59,19)>>>0)/4294967296*Math.PI*2;
function noise(seed,x,z){
  const i=floor(x),j=floor(z),u=smooth(x-i),v=smooth(z-j);
  const a=areaSeed(seed,i,j)*(1-u)+areaSeed(seed,i+1,j)*u;
  const b=areaSeed(seed,i,j+1)*(1-u)+areaSeed(seed,i+1,j+1)*u;
  return (a*(1-v)+b*v)/2147483648;
}

export function clearing(x,z){
  return z>8&&z<38&&x>-26&&x<3.6 || z>=38&&z<48&&abs(x)<9 ||
    z>24&&z<42&&x>=3.6&&x<.58*(43-z) || abs(x+19)<5.4&&z<-23&&z>-36;
}
export function flowerGlade(seed,x,z){
  if(seed!==7321||abs(x+906)>53||abs(z-367)>53)return 0;
  const r=Math.hypot(x+906,z-367)+2.9*Math.sin(.29*x)+2.7*Math.cos(.35*z);
  return max(0,min(1,(43-r)*.073));
}

export function woodland(field,seed){
  const q={},slope={};
  // Two rotated scales give groves a broken shoreline and leave broad
  // stretches of consecutive open ground even in the wettest regions.
  return function treeAt(X,Z,slot=0){
    let state=areaSeed(seed^imul(slot+1,0x72a36a57),X/spacing,Z/spacing);
    const R=()=>{state=imul(state,1664525)+1013904223|0;return (state>>>0)/4294967296;};
    const x=X+.12+R()*7.76,z=Z+.12+R()*7.76;
    if(clearing(x,z)||((x-27)/12)**2+((z-35.8)/10.5)**2<1||
       (x>19&&x<31&&z>42&&z<53))return;
    const stand=noise(seed^1430,(.8*x+.6*z)/61,(.8*z-.6*x)/61)+
            .46*noise(seed^104390,(.92*x-.39*z)/21,(.92*z+.39*x)/21);
    if(stand<=-.2)return;
    const {forest,home,temp,dry,ash,high,snow,swamp,pink}=field.sample(x,z,q);
    const h=abs(x-17)<23&&abs(z+30)<12?field.height(x,z):q.h;
    if(h<-1.2)return;
    const mangrove=swamp>.29&&h<2.5&&R()<swamp+.15;
    if(!mangrove&&h<.67)return;
    const density=smooth((stand+.32*forest-.12)/.42);
    const cover=mangrove?.86:min(1,1.35*forest)*(1-.79*snow)*(1-.9*ash)*(1-.8*dry);
    if(R()>=density*cover*(1-flowerGlade(seed,x,z)))return;
    const dx=field.sample(x+.85,z,slope).h-h,dz=field.sample(x,z+.85,slope).h-h;
    if(dx*dx+dz*dz>(home>.75?2.16:.79))return;
    let name='canopy',color=0xffffff;
    let size=(.82+.45*R())*(1-.49*high)*(1-.19*snow)*max(.58,1-.013*h*home);
    if(mangrove)name='mangrove';
    else if(temp<.32+R()*.085||high>.4){
      name=snow>.23&&R()<snow*1.25?'spruce':'pine';
      size*=1.09;
    }else if(dry>.27+.22*R()){
      name='acacia';size*=.86;
    }else if(R()<pink*.98){
      name='blossom';size*=.96;
    }else if(home>.6||temp>.645+R()*.08){
      name=(h<3.6||R()<.21)?'palm':R()<.3?'cycad':'canopy';
      if(name==='cycad')size*=.68;
    }else{
      color=R()<.17?0xffbe6f:0xe9ffcd;
      size*=1.13;
    }
    return {x,z,h,name,size,color,angle:R()*Math.PI*2,rank:floor(R()*100),tintSeed:state};
  };
}
