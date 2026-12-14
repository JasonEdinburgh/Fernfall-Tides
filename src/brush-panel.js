// The toolbar only describes the brush. The world owns picking, preview,
// committing an edit, cancelling a gesture and restoring the undo stack.
const tools=[
  ['dig','Dig','Dig a round hole','M4 20h5l4 5h6l4-5h5M16 4v13m-5-5 5 5 5-5'],
  ['build','Build','Make a round mound','M3 25h4a9 9 0 0 1 18 0h4M16 13V3m-5 5 5-5 5 5'],
  ['wall','Wall','Raise a wall between two points','M4 15 23 5l5 3v10L9 28l-5-3zM4 15l5 3 19-10M9 18v10m0-5 19-10M16 14v5m6-3v5'],
  ['rim','Enclose','Raise walls around an open courtyard','M2 12 16 5l14 7v7l-14 7-14-7zM2 12l14 7 14-7M16 19v7M9 12l7-3.5 7 3.5-7 3.5zM16 9v6'],
  ['raise','Raise','Lift the land with a round brush or rectangle','M3 16l13 6 13-6v6l-13 6-13-6zM3 16l7-3m12 0 7 3M16 22v6M16 15V3m-5 5 5-5 5 5'],
  ['lower','Lower','Lower the land with a round brush or rectangle','M3 16l13 6 13-6v6l-13 6-13-6zM3 16l7-3m12 0 7 3M16 22v6M16 3v12m-5-5 5 5 5-5'],
  ['level','Flatten','Level the ground to the height of the first point','M3 19l13 6 13-6-13-6zM3 24l13 6 13-6M5 10 2 7l3-3M2 7h28m-3-3 3 3-3 3'],
  ['smooth','Smooth','Soften peaks and dips with a round brush','M3 25c6 0 7-7 13-7s7 7 13 7M3 18l6-8 3 4 5-9 5 8 3-3 4 8'],
  ['pour','Pour','Drop water from the sky','M16 3C14 7 8 12 8 17a8 8 0 0 0 16 0c0-5-6-10-8-14zm-4 14q0 4 4 4M6 22c-7 2-4 7 10 7s17-5 10-7']
];
const icon=d=>'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+d+'"/></svg>';
const button=([id,text,title,path])=>'<button type="button" id="'+id+'" title="'+title+'" aria-label="'+text+'">'+icon(path)+'<span>'+text+'</span></button>';
function slider(id,label,output,start,min,max,aria,step=.5){
  return '<label id="'+id+'Adjust"><span>'+label+'</span><span id="'+output+'">'+start+' m</span>'+
    '<input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+start+'" aria-label="'+aria+'"></label>';
}

export function createBrushPanel(onChange){
  const $=id=>document.getElementById(id);
  const panel=$('brush');
  panel.setAttribute('role','group');
  panel.setAttribute('aria-label','Sculpt the land');
  panel.innerHTML=
    '<div class="earthTools">'+tools.map(button).join('')+'</div>'+
    '<div class="earthActions">'+
      button(['undo','Undo','Undo the last land edit (Ctrl Z)','M12 5 4 13l8 8M5 13h15a7 7 0 0 1 0 14h-5'])+
      button(['done','Done','Finish sculpting (E)','M5 16l7 7L27 8'])+
    '</div>'+
    '<div class="earthSettings">'+
      '<div id="brushShape" role="group" aria-label="Brush shape">'+
        button(['round','Round','Tap to sculpt a circle','M28 16a12 12 0 1 1-24 0 12 12 0 1 1 24 0'])+
        button(['rectangle','Rectangle','Drag or choose two opposite corners','M3 6h26v20H3z'])+
      '</div>'+
      slider('brushRadius','Radius','brushRadiusValue',12,2,32,'Round brush radius in metres')+
      slider('brushStep','Step','brushStepValue',1,.25,4,'Height change per stroke in metres',.25)+
      slider('radius','Radius','size',2,.5,9,'Brush radius')+
      slider('height','Height','heightValue',3,.5,12,'Height in metres')+
      slider('width','Width','widthValue',2,1,8,'Wall width in metres')+
    '</div>'+
    '<div class="earthGuide"><span id="brushHint"></span><button type="button" id="cancelArea" hidden>Cancel</button></div>';
  const labels={radius:'size',height:'heightValue',width:'widthValue',brushRadius:'brushRadiusValue',brushStep:'brushStepValue'};
  let tool='dig',preferRound=true;
  const canChoose=()=>tool==='raise'||tool==='lower'||tool==='level';
  const isRound=()=>tool==='smooth'||(canChoose()&&preferRound);
  function read(id){
    const text=$(id).value+' m';
    $(labels[id]).textContent=text;
    $(id).setAttribute('aria-valuetext',text);
    if(tool==='pour'||id==='brushStep'&&isRound())feedback();
  }
  for(const id of Object.keys(labels)){
    read(id);
    $(id).addEventListener('input',()=>read(id));
  }
  function feedback(text=''){
    const touch=document.body.classList.contains('mobile')||matchMedia('(pointer:coarse)').matches;
    const hint=$('brushHint');
    const tap=touch?'Tap':'Click';
    const sphere=tool==='dig'||tool==='build';
    const gesture=sphere?tap+' the ground to '+tool:
      tool==='wall'?'Drag or tap both ends':
      tool==='level'?'Drag or tap two corners. The first sets the level.':
      'Drag or tap opposite corners';
    const look=touch?(sphere?'Swipe to look':''):(sphere?'Drag to look':'Right-drag to look');
    const volume=4*Math.PI*(+$('radius').value)**3/3;
    const drop=tap+' to pour '+volume.toFixed(volume<10?1:0)+' m³ · Undo affects land only';
    const circle=tool==='smooth'?tap+' repeatedly to soften peaks and dips':
      tool==='level'?tap+' to level land at the centre height':
      tap+' to '+tool+' '+$('brushStep').value+' m at a time';
    const message=text||(isRound()?circle:tool==='pour'?drop:gesture+(look&&tool!=='level'?' · '+look:''));
    if(hint.textContent!==message)hint.textContent=message;
  }
  function display(next){
    tool=tools.some(t=>t[0]===next)?next:'dig';
    const round=isRound(),shift=tool==='raise'||tool==='lower',line=tool==='wall'||tool==='rim';
    panel.dataset.tool=tool;
    panel.dataset.round=String(round);
    $('brushShape').hidden=!canChoose();
    $('round').setAttribute('aria-pressed',String(preferRound));
    $('rectangle').setAttribute('aria-pressed',String(!preferRound));
    $('brushRadiusAdjust').hidden=!round;
    $('brushStepAdjust').hidden=!round||!shift;
    for(const [id] of tools)$(id).setAttribute('aria-pressed',String(tool===id));
    $('radiusAdjust').hidden=tool!=='dig'&&tool!=='build'&&tool!=='pour';
    $('heightAdjust').hidden=!line&&!(shift&&!round);
    const measure=tool==='lower'?'Depth':'Height';
    $('heightAdjust').querySelector('span').textContent=measure;
    $('height').setAttribute('aria-label',measure+' in metres');
    $('widthAdjust').hidden=!line;
    feedback();
  }
  function select(next){
    display(next);
    onChange(tool);
  }
  for(const [name] of tools)$(name).onclick=()=>select(name);
  $('round').onclick=()=>{preferRound=true;select(tool);};
  $('rectangle').onclick=()=>{preferRound=false;select(tool);};
  display(tool);
  return {
    select,feedback,
    get tool(){return tool},
    get round(){return isRound()},
    get brushRadius(){return +$('brushRadius').value},
    get brushStep(){return +$('brushStep').value},
    get height(){return +$('height').value},
    get width(){return +$('width').value},
    snapshot(){
      const state={tool,round:preferRound};
      for(const id of Object.keys(labels))state[id]=+$(id).value;
      return state;
    },
    restore(state){
      preferRound=state?.round!==false;
      for(const id of Object.keys(labels)){
        if(Number.isFinite(state?.[id]))$(id).value=state[id];
        read(id);
      }
      select(state?.tool);
    }
  };
}
