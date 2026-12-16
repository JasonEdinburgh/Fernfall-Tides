// Camera position followed by the point of interest, in world metres.
// The published seed has hand-framed views. Other seeds survey their regions.
const sights=[
  ['Glacier peaks', 38,163,-179, 100,140,-260, s=>s.snow],
  ['Mangrove maze', -154,10,-211, -185,2,-170, s=>s.swamp],
  ['Red mesas', -141,91,254, -200,80,310, s=>s.dry*rise(s.h,22,47)],
  ['Cherry grove', 332,37,-360, 375,18,-328, s=>s.pink],
  ['Pine valley', 255,40,124, 280,25,70, s=>s.forest*rise(s.temp,.42,.26)],
  ['Rainforest', 537,36,698, 570,20,660, s=>s.forest*rise(s.temp,.63,.77)*rise(s.wet,.44,.6)*(1-s.swamp)],
  ['Broadleaf woods', -277,30,68, -310,14,30, s=>s.forest*rise(Math.abs(s.temp-.5),.18,.06)*(1-s.swamp)*(1-s.pink)],
  ['Flower meadow', -917,24,381, -900,19,360, s=>(1-s.forest)*(1-s.dry)*(1-s.high)*rise(Math.abs(s.temp-.5),.24,.11)],
  ['Volcanic ridge', -215,108,481, -193,90,453, s=>s.ash],
  ['Savanna', 670,43,443, 690,35,420, s=>rise(Math.abs(s.dry-.5),.17,.06)*(1-s.high)],
  ['Desert valley', -153,43,216, -180,38,230, s=>s.dry*rise(s.h,38,19)]
];
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const rise=(x,a,b)=>clamp((x-a)/(b-a),0,1);
function survey(terrain){
  if(terrain.seed===7321||terrain.seed==null)return sights;
  const found=sights.map(()=>({score:.4})),s={};
  for(let z=-975;z<976;z+=26)for(let x=-975;x<976;x+=26){
    const r=Math.hypot(x,z);
    if(r<185||r>1010)continue;
    terrain.sample(x,z,s);
    for(let i=0;i<sights.length;i++){
      if(s.h<(i===1?-.7:2))continue;
      const score=sights[i][7](s)-r*.00017;
      if(score>found[i].score)found[i]={score,x,z,h:s.h};
    }
  }
  return found.flatMap(({x,z,h},i)=>x==null?[]:
    [[sights[i][0],x-19,Math.max(h+19,terrain.height(x-19,z+32)+16),z+32,x,h+3,z]]);
}

// Use the very same height and vegetation fields the 3D world consumes.
// The relief light comes from the north-west. Close contour lines indicate
// steep ground. Cold rock, mangroves and shallow water have separate hues.
export function relief(terrain,w,h,cx,cz,unit){
  const paper=document.createElement('canvas');
  paper.width=w;paper.height=h;
  const g=paper.getContext('2d'),img=g.createImageData(w,h),pixels=img.data;
  const samples=new Float32Array(w*h),s={};
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
    const x=cx+(i+.5-w/2)*unit,z=cz+(j+.5-h/2)*unit;
    terrain.sample(x,z,s);
    const complex=terrain.history?.length!==0||Math.abs(x-17)<22&&Math.abs(z+30)<11;
    const y=samples[k]=complex&&terrain.hasEdits?.(x,z)?terrain.height(x,z):s.h;
    let r,g,b;
    if(y<0){
      const q=1/(1-y*.26);
      r=14+43*q;g=64+115*q;b=92+96*q;
    }else{
      const wood=s.forest, sand=rise(y,2.4,.15)*(1-s.swamp);
      r=179-125*wood;g=195-83*wood;b=109-29*wood;
      const cold=rise(s.temp,.46,.21);
      r+=(74-r)*cold;g+=(132-g)*cold;b+=(110-b)*cold;
      r+=(82-r)*s.swamp;g+=(151-g)*s.swamp;b+=(106-b)*s.swamp;
      const blossom=s.pink*.93;
      r+=(235-r)*blossom;g+=(158-g)*blossom;b+=(166-b)*blossom;
      const drought=s.dry, plateau=rise(y,13,39);
      r+=(236-31*plateau-r)*drought;g+=(191-86*plateau-g)*drought;
      b+=(87-24*plateau-b)*drought;
      const stone=s.high*(1-.79*drought);
      r+=(160-r)*stone;g+=(150-g)*stone;b+=(129-b)*stone;
      r+=(75-r)*s.ash;g+=(67-g)*s.ash;b+=(73-b)*s.ash;
      r+=(246-r)*s.snow;g+=(249-g)*s.snow;b+=(255-b)*s.snow;
      r+=(241-r)*sand;g+=(217-g)*sand;b+=(151-b)*sand;
    }
    pixels[4*k]=r;pixels[4*k+1]=g;pixels[4*k+2]=b;pixels[4*k+3]=255;
  }
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const k=j*w+i,y=samples[k],dx=(samples[k+1]-samples[k-1])/unit,dz=(samples[k+w]-samples[k-w])/unit;
    const light=(.95+dx*.53+dz*.66)/Math.sqrt(1.35+dx*dx+dz*dz);
    const contour=y>7?rise(Math.abs(y-15*Math.round(y/15)),1.28,.05):0;
    const factor=y<0?1:.74+.42*light-.073*contour;
    for(let c=0;c<3;c++)pixels[k*4+c]*=factor;
  }
  g.putImageData(img,0,0);
  return paper;
}

const style=`
#atlas{padding:22px;width:min(940px,94vw);max-width:94vw;background:#102e28f5;overflow:auto}
#atlas header,#atlas footer{display:flex;align-items:center;gap:14px}
#atlas header{margin:0 0 17px}
#atlas h2{flex:1;margin:0;font:italic 700 42px/1 Ferns,serif;letter-spacing:-.04em;white-space:nowrap}
#atlas output{color:#cae2d6;font-variant-numeric:tabular-nums;font-size:14px;text-align:right}
#atlas header .disc{width:37px}
#atlas .spread{display:grid;grid-template-columns:1fr clamp(210px,25vw,250px);gap:20px;height:clamp(298px,min(56vw,100dvh - 264px),555px)}
#atlas #nearby{display:flex;gap:7px;margin:0 0 12px}
#nearby button{margin:0;flex:1;background:#95e7d51a;border:1px solid #acece13b;color:#e3fff7;font-size:clamp(11px,3vw,15px);border-radius:11px;padding:8px 1px}
#nearby button:hover{background:#acece138}
#nearby [data-site="run"]{background:#e6fbbd;color:#163423}
#nearby [data-site="run"]:hover{background:#f4ffd8}
@media(max-width:540px){#atlas #nearby{display:grid;grid-template-columns:repeat(2,1fr);gap:4px}#nearby button{font-size:13px;padding:5px}}
#atlas .sheet{position:relative;overflow:hidden;border-radius:14px;border:1px solid #fff4;background:#255353;min-width:0}
#atlas canvas{display:block;width:100%;height:100%;position:absolute;inset:0;cursor:crosshair;touch-action:none}
#atlas nav{display:flex;flex-direction:column;justify-content:space-between;overflow:auto;scrollbar-color:#95b9a2 #ffffff08;scrollbar-width:thin}
#atlas nav button{margin:0;text-align:left;background:none;border:0;border-bottom:1px solid #ffffff17;border-radius:0;display:flex;align-items:center;gap:12px;padding:4px 8px;flex:1;min-height:36px;font-size:15px}
#atlas nav button:last-child{border-bottom:0}
#atlas nav button:hover,#atlas nav button:focus-visible,#atlas nav button.lit{background:#d6ffad19;color:#efffc6;border-radius:9px}
#atlas nav button:first-child{color:#e7ffbd}
#atlas nav b{width:22px;height:22px;display:grid;place-items:center;border:1px solid #fff6;border-radius:50%;font-weight:400;font-size:12px;line-height:1}
#atlas nav b svg{width:14px;height:14px}
#atlas nav button::after{content:'↗';margin-left:auto;color:#f0ffda99}
#atlas footer{margin-top:14px;color:#c5dace;font-size:14px}
#atlas footer span{flex:1}
#atlas footer button{background:#ffffff0b;width:36px;height:36px;font-size:23px}
#atlas footer button:hover{background:#ffffff23}
@media(max-height:560px) and (orientation:landscape){
#atlas{padding:10px 15px}
#atlas h2{font-size:30px}
#atlas header{margin-bottom:7px}
#atlas .spread{height:max(155px,100dvh - 188px);grid-template-columns:1fr 200px;gap:10px}
#atlas footer{margin-top:6px;font-size:13px;gap:10px}
#atlas nav button{font-size:14px}
}
@media(max-width:680px) and (orientation:portrait){
#atlas{padding:14px;border-radius:18px}
#atlas h2{font-size:31px}#atlas header{gap:9px;margin-bottom:12px}
#atlas output{font-size:11px;text-wrap:balance}
#atlas .spread{height:auto;grid-template-columns:100%;grid-template-rows:min(86vw,45dvh) min(252px,max(122px,44dvh - 124px));gap:9px}
#atlas nav{display:grid;grid-template-columns:repeat(2,1fr);align-content:start;column-gap:4px}
#atlas nav button{font-size:clamp(12px,3.54vw,15px);gap:6px;min-height:41px;padding:4px 2px}
#atlas nav button::after{display:none}
#atlas footer{font-size:12px;gap:8px;margin-top:8px}
}
@media(max-width:680px) and (max-height:680px) and (orientation:portrait){
#atlas .spread{grid-template-rows:min(86vw,43dvh) max(86px,46dvh - 163px)}
}`;

export function createAtlas({terrain,camera,visit,home,focusSite,hasRex}){
  const dialog=document.createElement('dialog');
  dialog.id='atlas';dialog.setAttribute('aria-labelledby','atlasTitle');
  dialog.innerHTML=`<style>${style}</style>
    <header><h2 id="atlasTitle">World atlas</h2><output></output>
      <button class="disc" aria-label="Close atlas" autofocus>×</button></header>
    <div id="nearby">
      <button data-site="reef">Lagoon reef</button>
      <button data-site="water">Waterworks</button>
      <button data-site="rex">T. rex beach</button>
      <button data-site="run" title="Charge through saplings and scatter the grazing herd as a T. rex">Meadow run</button>
    </div>
    <div class="spread">
      <div class="sheet"><canvas aria-label="Local terrain. North is up. Choose a location to fly there."></canvas></div>
      <nav aria-label="Travel to a viewpoint"><button><b><svg viewBox="0 0 20 20"><path d="M2 9 10 2 18 9V18H12V12H8V18H2Z"/></svg></b>Home lagoon</button></nav>
    </div>
    <footer><span>Choose a lookout or tap the map to fly there.</span>
      <button class="disc" aria-label="Zoom out">−</button><button class="disc" aria-label="Zoom in">+</button>
    </footer>`;
  document.body.append(dialog);
  const root=dialog.querySelector('nav'),canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d');
  const [less,more]=dialog.querySelectorAll('footer button'),buttons=[];
  dialog.querySelector('header button').onclick=()=>dialog.close();
  root.firstElementChild.onclick=()=>{dialog.close();home();};
  for(const button of dialog.querySelectorAll('[data-site]')){
    const site=button.dataset.site;
    if(site==='rex'&&!hasRex)button.hidden=true;
    if(site==='run'&&(!hasRex||terrain.seed!==7321))button.hidden=true;
    button.onclick=()=>{dialog.close();focusSite(site);};
  }
  const stops=survey(terrain);
  let cx=0,cz=0,span=2200,active=-1,base,markers=[],w=0,h=0,unit=1,request=0;
  function fly(i){
    const [label,x,y,z,tx,ty,tz]=stops[i],height=Math.max(terrain.height(x,z)+10,y);
    dialog.close();
    visit(x,height,z,Math.atan2(x-tx,z-tz),Math.atan2(ty-height,Math.hypot(x-tx,z-tz)),label);
  }
  function focus(i){
    if(i===active)return;
    buttons[active]?.classList.remove('lit');active=i;
    buttons[active]?.classList.add('lit');paint();
  }
  stops.forEach(([label],i)=>{
    const button=document.createElement('button');
    button.innerHTML='<b>'+(i+1)+'</b>'+label;
    button.onpointerenter=button.onfocus=()=>focus(i);
    button.onpointerleave=button.onblur=()=>focus(-1);
    button.onclick=()=>fly(i);
    buttons.push(button);root.append(button);
  });
  function paint(){
    if(!base||!dialog.open)return;
    ctx.drawImage(base,0,0,w,h);
    const px=x=>(x-cx)/unit+w/2,pz=z=>(z-cz)/unit+h/2;
    const ax=px(camera.position.x),az=pz(camera.position.z);
    ctx.lineWidth=1;ctx.font='12px Trail, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    const radius=w<380||h<290?9:11;
    markers=[];
    for(let i=0;i<stops.length;i++){
      const x=px(stops[i][4]),z=pz(stops[i][6]);
      if(x<0||x>w||z<0||z>h)continue;
      let a=x,b=z;
      for(let j=0;j<90;j++){
        a=clamp(x+3.8*Math.sqrt(j)*Math.cos(2.4*j),radius+2,w-radius-2);
        b=clamp(z+3.8*Math.sqrt(j)*Math.sin(2.4*j),radius+2,h-radius-2);
        if(Math.hypot(a-ax,b-az)>radius+14&&markers.every(m=>Math.hypot(a-m.a,b-m.b)>2*radius+2))break;
      }
      markers.push({a,b,i});
      ctx.strokeStyle='#10231d';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(a,b);ctx.stroke();
      ctx.beginPath();ctx.arc(a,b,radius,0,Math.PI*2);
      ctx.fillStyle=i===active?'#e4ffb1':'#102e25ee';ctx.fill();
      ctx.strokeStyle='#f9ffdf';ctx.stroke();
      ctx.fillStyle=i===active?'#0c3025':'#fff';ctx.fillText(String(i+1),a,b+.5);
    }
    ctx.save();ctx.translate(ax,az);ctx.rotate(-camera.rotation.y);
    ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(9,10);ctx.lineTo(0,6);ctx.lineTo(-9,10);ctx.closePath();
    ctx.fillStyle='#edff8e';ctx.strokeStyle='#0a3223';ctx.lineWidth=2;ctx.fill();ctx.stroke();
    ctx.restore();
    ctx.font='bold 13px Trail, sans-serif';ctx.shadowColor='#081d16';ctx.shadowBlur=4;
    ctx.fillStyle=ctx.strokeStyle='#fff';ctx.fillText('N',20,17);
    ctx.beginPath();ctx.moveTo(20,25);ctx.lineTo(14,39);ctx.lineTo(20,36);ctx.lineTo(26,39);ctx.closePath();ctx.fill();
    const measure=[1000,500,250,100,50,25,10,5].find(n=>n/unit<w*.24)||1;
    ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(15,h-18);ctx.lineTo(15,h-13);ctx.lineTo(15+measure/unit,h-13);ctx.lineTo(15+measure/unit,h-18);ctx.stroke();
    ctx.textAlign='left';ctx.fillText(measure+' m',15,h-27);ctx.shadowBlur=0;
  }
  function refresh(){
    if(!dialog.open)return;
    cancelAnimationFrame(request);
    request=requestAnimationFrame(()=>{
      if(!dialog.open)return;
      w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
      const dpr=Math.min(devicePixelRatio,2);
      canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
      unit=span/Math.min(w,h);
      const k=Math.min(1.25,486/Math.max(w,h));
      base=relief(terrain,Math.round(w*k),Math.round(h*k),cx,cz,unit/k);
      less.disabled=span>=4400;more.disabled=span<=137.5;
      paint();
    });
  }
  less.onclick=()=>{span*=2;refresh();};
  more.onclick=()=>{span/=2;refresh();};
  const nearest=e=>markers.find(m=>Math.hypot(e.offsetX-m.a,e.offsetY-m.b)<14)?.i??-1;
  canvas.onpointermove=e=>focus(nearest(e));
  canvas.onpointerleave=()=>focus(-1);
  canvas.onclick=e=>{
    const i=nearest(e);
    if(i>=0)return fly(i);
    const x=cx+(e.offsetX-w/2)*unit,z=cz+(e.offsetY-h/2)*unit;
    dialog.close();
    visit(x,Math.max(0,terrain.height(x,z))+28,z,camera.rotation.y,-.58,'Atlas flight');
  };
  new ResizeObserver(refresh).observe(canvas);
  new MutationObserver(()=>{
    if(!dialog.open)return;
    cx=camera.position.x;cz=camera.position.z;span=2200;
    root.scrollTop=dialog.scrollTop=0;
    dialog.querySelector('output').textContent='Seed '+terrain.seed+(terrain.gentleRivers?' · Gentler':'')+
      ' · X '+Math.round(cx)+' · Z '+Math.round(cz);
    buttons[active]?.classList.remove('lit');active=-1;
    refresh();
  }).observe(dialog,{attributes:true,attributeFilter:['open']});
  return dialog;
}
