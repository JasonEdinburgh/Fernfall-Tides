// The gait, collision solver and tail test thousands of points per frame.
// Cache only the ground, never the water, which can move between footsteps.
const {floor,max,min,abs,sin,cos,PI}=Math;
export const clamp=(a,b,x)=>max(a,min(b,x));
export function ease(a,b,x){const t=clamp(0,1,(x-a)/(b-a));return t*t*(3-2*t)}
// Vertical distance from the floating waterline to the virtual foot plane.
// The rig places the centre of the pelvis 3.12 m above that plane.
export const draft=3.05;

export function walkingGround(terrain,hydro){
  const n=64*64,xx=new Float64Array(n),zz=new Float64Array(n),h=new Float64Array(n);
  let reference=Infinity;
  function invalidate(){xx.fill(NaN)}
  function follow(y){
    if(y===reference||abs(y-reference)<1)return;
    reference=y;invalidate();
  }
  invalidate();

  // Match the half-metre triangles directly beneath the player. A circular
  // grid moves with the animal, retaining samples where the views overlap.
  function sample(i,j){
    const k=(i&63)+64*(j&63);
    if(xx[k]!==i||zz[k]!==j){
      xx[k]=i;zz[k]=j;
      const x=i*.5,z=j*.5;
      const top=terrain.height(x,z);
      // Only select the floor under an arch if the body and head both
      // have room below it. A solid wall must stay a collision surface.
      if(top>reference+5.25&&terrain.hasEdits(x,z)&&
        terrain.density(x,reference+5.25,z)<0&&terrain.density(x,reference+3,z)<0&&
        terrain.density(x,reference+1.25,z)<0){
        h[k]=terrain.ground(x,z,reference+5.25);
      }else h[k]=top;
    }
    return h[k];
  }
  function floorAt(x,z){
    const i=floor(x*2),j=floor(z*2),u=x*2-i,v=z*2-j;
    const a=sample(i,j),b=sample(i+1,j+1);
    return u>v?a*(1-u)+b*v+sample(i+1,j)*(u-v):
               a*(1-v)+b*u+sample(i,j+1)*(v-u);
  }
  function waterAt(x,z,y=floorAt(x,z)){
    // Ask about the opening containing the toes. A reservoir beneath a
    // bridge should neither block the bridge nor turn its prints to spray.
    return hydro?.waterAt(x,y+.17,z)??null;
  }
  function depth(x,z,y=floorAt(x,z)){
    const water=waterAt(x,z,y);
    return water?max(0,water.level-y):0;
  }
  function material(x,z){
    const y=floorAt(x,z);
    if(depth(x,z,y)>.03)return 'water';
    const sample=terrain.sample(x,z);
    if(y<1.6||sample.dry>.53)return 'sand';
    return sample.high>.64||sample.ash>.32?'rock':'grass';
  }
  function startAt(x,z,a){
    follow(Infinity);
    // At sea, check the surface we float on rather than cliffs far below.
    function support(x,z){
      const y=floorAt(x,z);
      return y+max(0,depth(x,z,y)-draft);
    }
    function clear(x,z){
      const y=support(x,z);
      if(!Number.isFinite(y))return false;
      for(let k=0;k<8;k++){
        if(abs(support(x+cos(k*PI/4),z+sin(k*PI/4))-y)>1.05)return false;
      }
      return true;
    }
    if(clear(x,z))return [x,z,a];
    for(let r=1;r<=48;r+=max(1,r*.24)){
      for(let i=0;i<20;i++){
        const angle=i*PI/10;
        const u=x+r*cos(angle),v=z+r*sin(angle);
        if(clear(u,v))return [u,v,a];
      }
    }
    return null;
  }
  return {floorAt,waterAt,depth,material,startAt,invalidate,follow,obstacles:[]};
}
