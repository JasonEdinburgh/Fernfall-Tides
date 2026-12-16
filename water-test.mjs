// Compare two levels of depth precision with controlled ground and water surfaces.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const url=pathToFileURL(resolve('Fernfall-Alices-Wilds.html')).href;
const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  headless:true,args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try {
  { const mobile=false;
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
          myGame=function(opts){window.opts=opts;const update=opts.terrain.update;
            opts.terrain.update=function(pos,...rest){
              if(window.view){
                pos.set(view.x,view.y,view.z);opts.camera.rotation.set(view.angle,0,0,'YXZ');opts.camera.updateMatrixWorld();
              }
              return update(pos,...rest);
            };return orig(opts);};
        }
        return set(fn,...args);
      };
    });
    await p.goto(url);await p.locator('#loading').waitFor({state:'hidden',timeout:45000});
    const near=await p.evaluate(()=>opts.camera.near);
    await p.evaluate(()=>window.view={x:30,y:321.75,z:52,angle:-1.545});
    await p.waitForFunction(()=>opts.camera.near>4);
    const stats=await p.evaluate(groundNear=>{
      const {THREE:T,camera}=opts,topNear=camera.near;
      const r=new T.WebGLRenderer({antialias:false});
      const N=32;r.setSize(N*8,16);r.autoClear=false;r.clear();
      try{
        const gl=r.getContext();
        const scene=new T.Scene(),cam=camera.clone();
        cam.rotation.set(-Math.PI/2,0,0,'YXZ');cam.aspect=1;
        const quad=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
        // Flat terrain on either side of sea level. As in the game, water
        // draws last with depth testing on and depth writes off.
        const red=new T.MeshBasicMaterial({color:0xff0000});
        for(const sign of [-1,1]){
          const ground=new T.Mesh(quad,red);
          ground.position.set(130*sign,.02*sign,0);
          ground.scale.set(260,1,550);scene.add(ground);
        }
        const sea=new T.Mesh(quad,new T.MeshBasicMaterial({color:0x0000ff,transparent:true,depthWrite:false}));
        sea.scale.set(8500,1,8500);scene.add(sea);
        const samples=[groundNear,topNear];
        samples.forEach((value,row)=>{
          cam.near=value;cam.updateProjectionMatrix();
          for(let i=0;i<N;i++){
            cam.position.set(0,321.75-.125*i,0);r.setViewport(8*i,8*row,8,8);
            r.render(scene,cam);
          }
        });
        const pixels=new Uint8Array(N*8*16*4);
        gl.readPixels(0,0,N*8,16,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return samples.map((value,row)=>{
          let dryFailures=0,wetFailures=0;
          for(let i=0;i<N;i++){
            const start=4*((row*8+4)*8*N+8*i);
            if(pixels[start+4*6]<250)dryFailures++;
            if(pixels[start+4*1+2]<250)wetFailures++;
          }
          return {near:value,dryFailures,wetFailures,checks:N*2};
        });
      }finally{r.dispose();}
    },near);
    console.log('2 cm above / below sea level',stats);
    assert.equal(stats[1].dryFailures+stats[1].wetFailures,0);
    await p.evaluate(()=>window.view={x:0,y:8.41,z:43,angle:-.05});
    await p.waitForFunction(y=>opts.camera.near===y,near);
    assert.deepEqual(errors,[]);await p.close();
  }
}finally{await browser.close()}
