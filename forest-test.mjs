// Run with node forest-test.mjs after building. Exercises desktop and touch.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const url=pathToFileURL(resolve('Fernfall-Alices-Wilds.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  for(const mobile of [false,true]){
    const errors=[];
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},
      hasTouch:mobile,isMobile:mobile});
    p.setDefaultTimeout(20000);
    p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())});
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(req.url().startsWith('http'))errors.push('external request')});
    await p.addInitScript(()=>{
      const set=window.setTimeout;
      window.setTimeout=function(fn,...args){
        if(args[0]===70&&typeof myGame==='function'&&!window.chosen){
          const orig=myGame;window.chosen=true;
          myGame=function(opts){window.opts=opts;return orig(opts);};
        }
        return set(fn,...args);
      };
    });
    const press=selector=>mobile?p.tap(selector):p.click(selector);
    const fps=p.locator('#fps'),toggle=p.locator('#showFps');
    async function readFps(){
      await fps.waitFor({state:'visible'});
      // Allow a new sampling interval after a pause or fast travel.
      const start=await p.evaluate(()=>performance.now());
      await p.waitForFunction(t=>performance.now()-t>1200&&
        Number(document.querySelector('#fps').textContent.match(/\d+(?:\.\d+)?/)?.[0])>0,start);
      return fps.innerText();
    }
    async function range(){
      return p.evaluate(()=>{
        const {camera,scene,terrain}=opts;
        const reach={land:0,trees:0};
        scene.traverseVisible(mesh=>{
          if(!mesh.isMesh||!mesh.material.visible||mesh.count===0||mesh.geometry.instanceCount===0)return;
          const layer=mesh.name==='Forest canopy'?'trees':mesh.parent===terrain.group?'land':null;
          if(!layer)return;
          const sphere=mesh.boundingSphere||mesh.geometry.boundingSphere;
          if(!sphere)return;
          const c=sphere.center.clone().applyMatrix4(mesh.matrixWorld);
          reach[layer]=Math.max(reach[layer],Math.hypot(c.x-camera.position.x,c.z-camera.position.z));
        });
        return reach;
      });
    }
    await p.goto(url);
    await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
    assert.equal(p.url(),url);assert.equal(await p.title(),'Fernfall Tides · Alice’s Wilds');
    assert(await p.locator('#world').isVisible());
    const initial=await readFps();
    if(!mobile){
      await p.keyboard.press('F3');await fps.waitFor({state:'hidden'});
      assert(!await toggle.isChecked());
    }
    await press('#menu');
    if(mobile){await press('#showFps');assert(!await toggle.isChecked());}
    await press('#showFps');assert(await toggle.isChecked());
    await p.selectOption('#quality','fine');assert.equal(await p.inputValue('#quality'),'fine');
    assert.equal(await p.locator('#reach').textContent(),mobile?'2.05 km':'3.20 km');
    if(!mobile)await p.screenshot({path:'forest-settings.png'});
    await press('#resume');
    if(mobile)await p.setViewportSize({width:844,height:390});
    await press('#openAtlas');
    const pine=p.locator('#atlas nav button').nth(5);
    assert.match(await pine.innerText(),/Pine valley/i);
    if(mobile)await pine.tap();else await pine.click();
    await p.locator('#atlas').waitFor({state:'hidden'});
    assert(await p.evaluate(()=>opts.camera.position.x>200));
    const high=await readFps(),distance=await range();
    console.log({mobile,initial,high,distance});
    if(!mobile){
      // Render both real pine models against transparency. Freeze camera,
      // instance, and breeze, varying only the shader's distance input.
      const fades=await p.evaluate(()=>{
        const {THREE:T,scene}=opts,N=256;
        const r=new T.WebGLRenderer({alpha:true,antialias:false});
        r.setSize(N*3,N*2);r.setClearColor(0,0);r.autoClear=false;r.clear();
        try{
          const eye=new T.Vector3(),cam=new T.OrthographicCamera(-8,8,15,-1,.1,100);
          cam.position.z=20;
          const gl=r.getContext();
          for(const [row,key] of ['pine','pine crown'].entries()){
            const src=scene.getObjectByName(key),s=new T.Scene();
            const mat=src.material.clone();
            mat.onBeforeCompile=shader=>{
              src.material.onBeforeCompile(shader);
              shader.uniforms.viewer={value:eye};shader.uniforms.breeze={value:0};
            };
            const probe=new T.InstancedMesh(src.geometry,mat,1);
            probe.setMatrixAt(0,new T.Matrix4());probe.setColorAt(0,new T.Color());
            s.add(probe,new T.AmbientLight(0xffffff));
            for(const [column,d] of [70,142,200].entries()){
              eye.set(d,0,0);r.setViewport(column*N,row*N,N,N);r.render(s,cam);
            }
            probe.dispose();mat.dispose();
          }
          const rgba=new Uint8Array(N*N*6*4);
          gl.readPixels(0,0,3*N,2*N,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          return [0,1].map(row=>[0,1,2].map(col=>{
            let count=0,total=0,mask=0;
            for(let i=0;i<N*N;i++){
              const a=rgba[((row*N+Math.floor(i/N))*3*N+col*N+i%N)*4+3];
              if(a){count++;total+=a;mask=Math.imul(mask^i,16777619);}
            }
            return {count,mask,alpha:total/(count||1)};
          }));
        }finally{r.dispose();}
      });
      console.log('Pine opacity samples at 70, 142, 200 m',fades);
      for(const [i,samples] of fades.entries()){
        const [full,blend,hidden]=i?samples.slice().reverse():samples;
        assert(full.count>100&&hidden.count===0);
        assert.equal(blend.count,full.count);assert.equal(blend.mask,full.mask);
        assert(blend.alpha>0&&blend.alpha<full.alpha);
      }
    }
    assert(distance.land>0&&distance.trees>0);
    if(!mobile)assert(distance.land>=2750&&distance.trees>=1800,'High should reach distant forest tiles');
    await press('#menu');await p.selectOption('#quality','eco');await press('#resume');
    assert.equal(await p.inputValue('#quality'),'eco');
    const performanceFps=await readFps(),reduced=await range();
    console.log({mobile,performanceFps,reduced});
    assert(reduced.land>0&&reduced.land<distance.land,'Performance should reduce terrain distance');
    assert.deepEqual(errors,[]);
    await p.close();
  }
  console.log('Forest and frame counter checks passed.');
}finally{await browser.close()}
