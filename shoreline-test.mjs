// Render the actual sea over a flat bank. Move the eye by a few centimetres
// per frame and test the same ground point, including a coplanar shoreline.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  // All module requests are fulfilled from this source kit, without a server.
  await page.route('http://localhost/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({contentType:'text/html',body:
      '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>'});
    if(!/^\/(src|node_modules\/three\/build)\/[\w.-]+\.js$/.test(path))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile('.'+path)});
  });
  await page.goto('http://localhost/');
  const measurements=await page.evaluate(async()=>{
    const T=await import('three'),{ocean}=await import('./src/world.js');
    const count=16,width=9,height=9,rows=[];
    for(const mobile of [false,true]){
      const renderer=new T.WebGLRenderer({antialias:!mobile}),gl=renderer.getContext();
      // A 9-pixel crop near the centre of a 54-degree, 900-pixel frame.
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(.58,1,.085,6700);
      scene.fog=new T.FogExp2(0xceddef,.0004);
      const bed=new T.Mesh(new T.PlaneGeometry(2000,2000,128,128).rotateX(-Math.PI/2),
        new T.MeshBasicMaterial({color:0,fog:false}));
      scene.add(bed);
      const terrain={hasEdits:()=>false,sample:()=>({h:bed.position.y})};
      const water=ocean(scene,terrain,renderer,mobile,{horizon:1200},{underwater:false},{patches:[]});
      const cases=[[.085,0,20],[.032,0,30],[.087,.04,35],[.085,-.04,30],[.032,-.12,35],
        [.085,.02,180],[.085,-.04,180],[.085,.02,420],[.085,-.12,420]];
      renderer.setSize(count*width,cases.length*height);renderer.autoClear=false;renderer.clear();
      for(const [row,[near,y,range]] of cases.entries()){
        camera.near=near;camera.updateProjectionMatrix();bed.position.y=y;
        water.refresh(0,0,12);
        for(let i=0;i<count;i++){
          camera.position.set(.03*i,4+.014*i,range+.05*i);
          camera.lookAt(0,0,0);
          water.update(.25,camera,'eco');
          renderer.setViewport(i*width,row*height,width,height);
          renderer.render(scene,camera);
        }
      }
      const bytes=new Uint8Array(count*width*height*cases.length*4);
      gl.readPixels(0,0,count*width,height*cases.length,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      for(const [row,[near,y,range]] of cases.entries()){
        const green=Array.from({length:count},(_,i)=>bytes[4*((row*height+4)*count*width+i*width+4)+1]);
        rows.push({mobile,near,y,range,low:Math.min(...green),high:Math.max(...green)});
      }
      renderer.dispose();
    }
    return rows;
  });
  console.table(measurements);
  assert.deepEqual(errors,[]);
  for(const sample of measurements){
    if(sample.y>=0)assert(sample.high<3,'Water flickered over a dry bank');
    else assert(sample.low>12,'Wet surface disappeared');
    if(sample.y===-.04&&sample.range<40)assert(sample.high<135,'Abrupt foam edge');
  }
}finally{await browser.close();}
