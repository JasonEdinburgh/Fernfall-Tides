// Compare the real tree shaders with the T. rex screen cutout on and off.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const browser=await chromium.launch({executablePath:process.env.FERNFALL_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--disable-backgrounding-occluded-windows']});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  page.on('pageerror',m=>errors.push(String(m)));
  await page.addInitScript(()=>{
    const timer=window.setTimeout;
    window.setTimeout=function(fn,...args){
      if(args[0]===70&&typeof myGame==='function'&&!window.captured){
        window.captured=true;
        const start=myGame;
        myGame=options=>{window.opts=options;return start(options);};
      }
      return timer(fn,...args);
    };
  });
  await page.goto(pathToFileURL(resolve(process.env.FERNFALL_GAME||'Fernfall-Alices-Wilds.html')).href);
  await page.locator('#loading').waitFor({state:'hidden',timeout:45000});
  await page.click('#menu');
  const result=await page.evaluate(()=>{
    const {THREE:T,flora}=opts,N=320;
    const r=new T.WebGLRenderer({alpha:true,antialias:false});
    const gl=r.getContext(),pixels=new Uint8Array(N*N*4);
    const scene=new T.Scene(),eye=new T.PerspectiveCamera(47,1,.08,500);
    const rex=new T.Vector3(0,0,31);
    const source=flora.group.getObjectByName('canopy');
    const tree=new T.InstancedMesh(source.geometry,source.material,1);
    tree.frustumCulled=false;
    tree.setColorAt(0,new T.Color());
    scene.add(tree,new T.AmbientLight(0xffffff));
    r.setSize(N,N);r.setClearColor(0,0);
    function count(active){
      flora.focusRex(active?rex:null,Math.PI*.5);
      flora.update(0,eye);
      r.render(scene,eye);
      gl.readPixels(0,0,N,N,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let n=0;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i])n++;
      return n;
    }
    function compare(x,z){
      tree.setMatrixAt(0,new T.Matrix4().makeScale(.32,.32,.32).setPosition(x,0,z+rex.z));
      tree.instanceMatrix.needsUpdate=true;
      return [count(false),count(true)];
    }
    try{
      eye.position.set(0,5.75,rex.z+12);
      eye.lookAt(0,2.2,rex.z-2.35);eye.updateMatrixWorld();
      const ahead=compare(0,-.3),beside=compare(1.6,0),blocking=compare(0,4);
      // The same root becomes a foreground obstruction as the user orbits.
      eye.position.set(12,5.75,rex.z);
      eye.lookAt(0,2.2,rex.z);eye.updateMatrixWorld();
      return {ahead,beside,blocking,orbit:compare(1.6,0)};
    }finally{tree.dispose();r.dispose();}
  });
  console.log('Tree pixel counts [Explorer, T. rex]',result);
  assert.deepEqual(errors,[]);
  for(const [name,[before,after]] of Object.entries(result)){
    assert(before>300,'Empty tree '+name);
    if(name==='ahead'||name==='beside')assert.equal(after,before,'Lost sight of tree '+name);
    else assert(after<before*.4,'Tree should clear the view '+name);
  }
}finally{await browser.close();}
