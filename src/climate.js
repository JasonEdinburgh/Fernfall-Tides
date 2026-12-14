// Generated land is a pure function of the world seed and horizontal position.
// No world-sized array and no wrapping noise texture. Sampling a neighbour
// always gives the same answer, independent of travel or mesh resolution.
const {abs, floor, imul, max, min, sqrt} = Math;
const clamp = x => max(0, min(1, x));
const lerp = (a,b,t) => a+(b-a)*t;
function ease(start,end,x) {
  const t=clamp((x-start)/(end-start));
  return t*t*(3-2*t);
}
function hash(q) {
  q=imul(q^(q>>>16),0x7feb352d);
  q=imul(q^(q>>>15),0x846ca68b);
  return (q^(q>>>16))/2147483648;
}

export function createClimate(seed=7321,gentleRivers=false) {
  // Distinct rotations at adjacent scales break the grid's cardinal axes.
  const key=imul((seed|0)+37,0x27d4eb2d);
  function noise(x,z,channel) {
    const i=floor(x),j=floor(z);
    let a=x-i,b=z-j;
    a*=a*(3-2*a);
    b*=b*(3-2*b);
    const X=0x9e3779b1,Z=0x6a09e667;
    const p=(imul(i,X)+imul(j,Z)+key+imul(channel,0x632be5ab))|0;
    return lerp(lerp(hash(p),hash(p+X),a),lerp(hash(p+Z),hash(p+X+Z),a),b);
  }
  // A reusable output object avoids per-point allocations for maps and meshes.
  return function sample(x,z,out={}) {
    const r2=x*x+z*z;
    const offshore=ease(126*126,218*218,r2);
    const dx=.8*x+.6*z,dz=.8*z-.6*x;
    const bend=noise(dx/123,dz/123,1), turn=noise(dx/140,dz/140,2);
    const cut=noise(x/42,z/42,3), fold=noise(x/36,z/36,4);
    const small=noise(dx/13,dz/13,5), chip=noise(x/5,z/5,6);
    const u=x+54*bend+14*cut+3.1*small+.7*chip;
    const v=z+52*turn+13*fold-2.7*small+.55*chip;
    const a=.923*u-.385*v,b=.385*u+.923*v;

    // Ocean basins and uplifts are independent of temperature. A winding
    // drainage network can cut through a forest, a meadow or a dry plateau.
    const plate=noise(a/304+.34,b/304+.76,7);
    const coast=noise(u/109,v/109,8);
    const interior=plate+.38*coast+.105*cut+.044*small+.008*chip+.29;
    const base=interior*19;
    const land=ease(-.11,.40,interior);
    const drainage=abs(noise(a/161,b/161,9)+.14*cut+.026*small);
    const valley=ease(.01,.165,drainage);
    const erosion=noise(u/213+.61,v/213+.23,10);
    const ridge=noise(a/110,b/110,11);
    const spur=noise(u/61,v/61,12);
    const split=noise(a/26,b/26,13);
    const uplift=land*ease(.08,.81,erosion+.27*ridge+.13*plate);

    // Drier lowlands have benches and steep walls. Wet uplands are ribbed
    // by branching rock spurs with relief decreasing across octaves.
    const heat=clamp(.53+.64*noise(u/283+.53,v/283+.64,14)+.13*coast+.055*turn);
    const rain=clamp(.53+.62*noise(a/249+.91,b/249+.36,15)+.15*ridge+.07*bend);
    const arid=ease(.51,.095,rain)*ease(.31,.67,heat);
    const peak=1-abs(ridge+.19*spur);
    const relief=.52*peak+.23*(1-abs(spur+.2*split))+.15*(1-abs(split))+.1*small;
    const mountain=168*max(.06,relief-.19)+19*plate+5*chip;
    const bench=.48+.43*ridge+.19*spur+.042*small;
    const mesa=7+9*bench+19*ease(.22,.31,bench)+28*ease(.5,.58,bench)+
      21*ease(.79,.88,bench)+3*split+small;
    const rough=noise((.6*x-.8*z)/1.9,(.8*x+.6*z)/1.9,16);
    const rolling=3.7*spur+1.5*split+.66*small+.23*chip+.067*rough;
    const hills=land*(rolling+(.46+.44*valley)*uplift*lerp(mountain,mesa,arid));
    const bed=min(-2.2,base-1),channel=ease(.96,.43,uplift);
    let h=lerp(base+hills,bed,ease(.16,.015,drainage)*channel);
    if(gentleRivers&&r2>132*132){
      // The same winding centreline and bed, with more room to climb out.
      // Round the bottom, then let the bank steepen gradually inland. A
      // tall plateau needs a wider cut than a low meadow to reach the river.
      const d=sqrt(drainage*drainage+.0001)-.01;
      const bank=bed+42*d+54*d*d;
      const valleyFloor=lerp(base+hills,min(base+hills,bank),channel*ease(.50,.26,drainage));
      // Leave the entire starting island (including wetland planting)
      // untouched, blending in over the channel to the outer coast.
      h=r2>=218*218?valleyFloor:lerp(h,valleyFloor,ease(132*132,218*218,r2));
    }
    const shallow=ease(-4,1,h)*ease(26,3,h);
    const swamp=shallow*ease(.55,.79,rain)*ease(.34,.58,heat);
    h=lerp(h,.31+fold*.89+split*.44+small*.41+chip*.23+.08*rough,swamp);
    // A sheltered channel around the original island acts as its coastline.
    h=lerp(-8.1+2*cut+small,h,offshore);

    // Use smoothly varying weights for both material and plant selection.
    // Display labels should never drive a hard change of colour or elevation.
    const temp=lerp(.83,clamp(heat-.0034*max(0,h-8)),offshore);
    const wet=lerp(.77,clamp(rain+.15*(1-valley)+.08*swamp),offshore);
    const high=ease(38,97,h);
    const snow=ease(85,128,h+7*split+4*small+3*chip+22*(1-heat))*ease(1,.51,heat);
    const ash=high*ease(.54,.82,heat)*ease(.31,.64,rain)*(1-snow);
    const dry=arid*(1-.55*snow)*offshore;
    const pink=ease(.30,.46,temp)*ease(.72,.58,temp)*ease(.39,.60,wet)*
      ease(.24,.62,coast+.3*turn)*(1-high)*ease(1,6,h);
    const open=noise(a/87,b/87,17);
    const forest=clamp(.30+.56*wet+.48*open+.19*fold+.09*small-
      .68*dry+.46*pink+.18*swamp)*(1-.74*high)*(1-snow)*(1-ash);
    out.h=h;out.temp=temp;out.wet=wet;out.high=high;out.dry=dry;
    out.swamp=swamp*offshore;out.snow=snow;out.pink=pink;out.ash=ash;
    out.forest=forest;out.home=0;
    return out;
  };
}
