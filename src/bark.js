// This square wraps around an entire trunk. Its height stretches several
// times more than its width, so even the knots are broad, short marks here.
export function drawBark(c){
  let seed=528907;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const grey=v=>'rgb('+v+','+v+','+v+')';
  const {sin,cos}=Math;
  c.save();
  c.fillStyle=grey(228);
  c.fillRect(0,0,512,512);
  c.lineCap=c.lineJoin='round';
  // Repeat marks near the join, accounting for the inset UVs in Plant.point.
  function wrap(x,r,draw){
    draw(x);
    if(x<r+7)draw(x+499);
    if(x>505-r)draw(x-499);
  }
  function stain(x,y,w,h,tone,opacity){
    c.globalAlpha=opacity;
    c.fillStyle=grey(tone);
    wrap(x,w,X=>{
      c.beginPath();c.ellipse(X,y,w,h,0,0,2*Math.PI);c.fill();
    });
  }
  // Overlapping washes of damp wood and lichen, darker at the root.
  for(let i=0;i<490;i++){
    const y=rand()*525;
    stain(7+rand()*499,y,4+31*rand(),3+18*rand(),rand()<.44+y*.00042?108:255,.03+rand()*.07);
  }
  // Broken ridges share a broad twist but diverge into smaller fissures.
  function ridge(x,y,len,w,deep){
    const phase=x*(Math.PI*6/499),bend=rand()*6.28;
    const pts=[];
    for(let i=0;i<=7;i++){
      const z=y+i*len/7;
      const drift=4*sin(phase+z*.064)+2.5*sin(bend+z*.19);
      pts.push([drift+(rand()-.5)*Math.min(3,w),z]);
    }
    const dark=deep?75:124;
    wrap(x,13+w,X=>{
      const stroke=(offset,width,tone,opacity,n)=>{
        c.globalAlpha=opacity;c.strokeStyle=grey(tone);c.lineWidth=width;
        c.beginPath();
        for(let i=n;i<8-n;i++)c.lineTo(X+pts[i][0]+offset,pts[i][1]);
        c.stroke();
      };
      if(deep){
        stroke(0,w*1.72,97,.19,0);
        stroke(-w*.68,w*.69,255,.52,1);
      }
      stroke(0,w*.61,dark,deep?.53:.34,1);
      stroke(.23*w,w*.29,dark,deep?.67:.31,2);
    });
  }
  for(let i=0;i<780;i++)ridge(7+499*rand(),rand()*558-46,8+32*rand(),1.6+rand()*5.4,true);
  for(let i=0;i<940;i++)ridge(7+499*rand(),rand()*530-18,3+13*rand(),.7+1.6*rand(),false);
  for(let i=0;i<14;i++){
    const x=32+450*rand(),y=20+466*rand(),w=6+rand()*11;
    stain(x-2,y+1,w*1.2,w*.55,255,.28);
    stain(x,y,w,w*.52,98,.32);
    stain(x+1,y,w*.72,w*.36,245,.56);
    stain(x-1,y-.5,w*.56,w*.23,71,.72);
    ridge(x,y-2,7+rand()*7,2.1,true);
  }
  for(let i=0;i<1750;i++){
    stain(7+499*rand(),rand()*512,.3+rand()*1.8,.26+rand()*.84,rand()<.5?102:255,.14+rand()*.38);
  }
  c.restore();
}
