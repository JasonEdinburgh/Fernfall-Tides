import {relief} from './atlas.js';

const $=id=>document.getElementById(id);

// Use the atlas colours and contours, with north up. The clipped viewport
// shows 160 pixels of a 256 pixel sheet. Slide the sheet under the arrow
// between tile boundaries, so turning and small steps need no terrain work.
export function createMinimap(terrain,openAtlas){
  const root=$('minimap'),face=$('mapFace'),paper=face.querySelector('canvas');
  const arrow=$('mapArrow'),less=$('mapOut'),more=$('mapIn'),scale=$('mapScale');
  const ctx=paper.getContext('2d',{alpha:false});
  const tile=32,size=paper.width,view=160;
  let unit,cx,cz,lastEdit,lastX,lastZ,lastAngle;
  const pending=[];
  function zoom(metres){
    unit=metres/view;
    scale.textContent=metres/4+' m';
    less.disabled=metres>=3200;
    more.disabled=metres<=100;
    cx=undefined;
  }
  less.onclick=()=>zoom(unit*view*2);
  more.onclick=()=>zoom(unit*view/2);
  face.onclick=openAtlas;
  $('showMap').onchange=()=>{root.hidden=!$('showMap').checked;};
  zoom(400);
  function key(e){
    if(root.hidden)return false;
    if(e.key==='+'||e.key==='='||e.code==='NumpadAdd')more.click();
    else if(e.key==='-'||e.code==='NumpadSubtract')less.click();
    else return false;
    e.preventDefault();return true;
  }
  function shift(x,z,edit){
    const dx=cx-x,dz=cz-z;
    if(cx===undefined||lastEdit!==edit||Math.max(Math.abs(dx),Math.abs(dz))>tile){
      // Show a whole, coarse map immediately after travel, zoom or editing.
      // Refine from the middle out, one small patch per frame.
      ctx.drawImage(relief(terrain,64,64,x*unit,z*unit,unit*4),0,0,size,size);
      pending.length=0;
      for(let j=0;j<size;j+=tile)for(let i=0;i<size;i+=tile)pending.push({i,j});
    }else{
      // Scroll existing pixels. Carry unfinished patches along, including
      // when the player starts running immediately after a teleport.
      ctx.drawImage(paper,dx,dz);
      // Fill the exposed strips at low resolution so even a fast flight
      // on a slower device can't reveal old pixels from the opposite bank.
      function strip(i,j,w,h){
        const u=(x+i+(w-size)/2)*unit,v=(z+j+(h-size)/2)*unit;
        ctx.drawImage(relief(terrain,w/4,h/4,u,v,unit*4),i,j,w,h);
      }
      if(dx)strip(dx>0?0:size-tile,0,tile,size);
      if(dz)strip(0,dz>0?0:size-tile,size,tile);
      for(let k=pending.length-1;k>=0;k--){
        const p=pending[k];p.i+=dx;p.j+=dz;
        if(p.i<0||p.j<0||p.i>=size||p.j>=size)pending.splice(k,1);
      }
      for(let j=0;j<size;j+=tile)for(let i=0;i<size;i+=tile){
        if(i-dx<0||i-dx>=size||j-dz<0||j-dz>=size)pending.push({i,j});
      }
    }
    const distance=p=>(p.i+tile/2-size/2)**2+(p.j+tile/2-size/2)**2;
    pending.sort((a,b)=>distance(b)-distance(a));
    cx=x;cz=z;lastEdit=edit;
    lastX=undefined;
  }
  function update({x,z},angle){
    if(root.hidden)return;
    const px=x/unit,pz=z/unit;
    const a=tile*Math.round(px/tile),b=tile*Math.round(pz/tile);
    // terrain.revision also changes on regular movement. Only a change
    // to the actual brush history needs a fresh sheet.
    const edit=terrain.history.at(-1);
    if(a!==cx||b!==cz||lastEdit!==edit)shift(a,b,edit);
    if(pending.length){
      const {i,j}=pending.pop(),u=cx+i+(tile-size)/2,v=cz+j+(tile-size)/2;
      // One extra sample on every side keeps the relief shading seamless.
      const patch=relief(terrain,tile+2,tile+2,u*unit,v*unit,unit);
      ctx.drawImage(patch,1,1,tile,tile,i,j,tile,tile);
    }
    if(px!==lastX||pz!==lastZ){
      paper.style.transform='translate('+((cx-px)*100/size)+'%,'+((cz-pz)*100/size)+'%)';
      lastX=px;lastZ=pz;
    }
    if(angle!==lastAngle){
      arrow.style.transform='rotate('+angle+'rad)';
      lastAngle=angle;
    }
  }
  return {update,key};
}
