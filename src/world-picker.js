import {createField} from './field.js';
import {relief} from './atlas.js';

const $=id=>document.getElementById(id);
const urlFor=html=>URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));

// Both exports start from the original standalone page. Never replay a
// sculpture or a reservoir at the same coordinates on different terrain.
export function createWorldPicker(pristine,island){
  const dialog=$('worldPicker'),seedInput=$('seedInput'),banks=$('riverBanks');
  const open=$('openWorld'),download=$('downloadWorld'),map=$('worldMap');
  function page(edits,water,broken=[]){
    return pristine.replace(/waterLevels:\s*[^\n]*/,()=> 'waterLevels: '+JSON.stringify(water)+',')
      .replace(/brokenPlants:\s*[^\n]*/,()=> 'brokenPlants: '+JSON.stringify(broken)+',')
      .replace(/edits:\s*\[[^\n]*/,()=> 'edits: '+JSON.stringify(edits));
  }
  function filename(seed,gentle){
    return island.title+' - Tides Wilds - Alice - '+seed+(gentle?' - Gentle':'')+'.html';
  }
  function save(edits,water,broken){
    const link=document.createElement('a');
    link.href=urlFor(page(edits,water,broken));
    link.download=filename(island.seed,island.gentleRivers);
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  let pending,url;
  function refresh(){
    clearTimeout(pending);
    const text=seedInput.value.trim(),seed=Number(text);
    const valid=/^-?\d+$/.test(text)&&seed>=-2147483648&&seed<=4294967295;
    $('seedError').hidden=valid;
    seedInput.setAttribute('aria-invalid',String(!valid));
    if(!valid){
      for(const a of [open,download])a.removeAttribute('href');
      map.replaceChildren();
      return;
    }
    const gentle=banks.value==='gentle';
    const html=page([],[]).replace(/^(\s*seed:\s*)-?\d+,/m,(_,key)=>key+seed+',')
      .replace(/^(\s*gentleRivers:\s*)(true|false),/m,(_,key)=>key+gentle+',');
    if(url)URL.revokeObjectURL(url);
    open.href=download.href=url=urlFor(html);
    download.download=filename(seed,gentle);
    const image=relief(createField(seed,gentle),300,300,0,0,2200/300);
    image.setAttribute('aria-label','Seed '+seed+' with '+banks.value+' riverbanks, north up');
    map.replaceChildren(image);
  }
  $('currentSeed').textContent='Seed '+island.seed+(island.gentleRivers?' · Gentler':'');
  seedInput.value=island.seed;
  banks.value=island.gentleRivers?'gentle':'original';
  $('newWorld').onclick=()=>{dialog.showModal();refresh();};
  $('worldClose').onclick=()=>dialog.close();
  seedInput.oninput=()=>{
    clearTimeout(pending);
    for(const a of [open,download])a.removeAttribute('href');
    pending=setTimeout(refresh,160);
  };
  seedInput.onchange=banks.onchange=refresh;
  $('randomSeed').onclick=()=>{
    let n;
    do{n=Math.floor(Math.random()*2147483648);}while(n===Number(seedInput.value));
    seedInput.value=n;refresh();
  };
  return {save};
}
