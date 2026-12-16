import { build } from 'esbuild';
import { readFileSync as read, writeFileSync as write } from 'node:fs';
const bundle = await build({entryPoints:['src/game.js'],write:false,bundle:true,format:'iife',minify:true,loader:{'.png':'dataurl'},target:'es2020'});
const enc=s=>read(s).toString('base64');
const licenses=['three','@fontsource/dm-sans','@fontsource/cormorant-garamond'].map(p=>read('node_modules/'+p+'/LICENSE','utf8')).join('\n');
const html=read('src/index.html','utf8')
  .replace('@config',()=>read('src/island.js','utf8'))
  .replace('@css',()=>['style','brush','play'].map(name=>read('src/'+name+'.css','utf8')).join('\n'))
  .replace('@titleFont',enc('node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-italic.woff2'))
  .replace('@bodyFont',enc('node_modules/@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff2'))
  .replace('@js',()=>bundle.outputFiles[0].text.replaceAll('</script','<\\/script'))
  .replace('@license',()=>licenses+'\n\nWeather Study · https://github.com/Ahmet-Dedeler/weather-study\n'+read('src/weather-study/LICENSE','utf8'));
write('Fernfall-Alices-Wilds.html',html);
console.log('Built Fernfall-Alices-Wilds.html — '+(html.length/1e6).toFixed(2)+' MB.');
