import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {buildSync} from 'esbuild';
const src=read('view.js','utf8').replace('__SCENE_BYTES__',read('scene.wasm').toString('base64'));
const result=buildSync({stdin:{contents:src,resolveDir:process.cwd()},bundle:true,format:'iife',minify:true,write:false,target:'es2020',legalComments:'none'});
const js='/* '+read('THREE-LICENSE.txt','utf8')+' */\n'+result.outputFiles[0].text;
let html=read('template.html','utf8').replace('@@script@@',()=>js);
for(const key of ['wide','tall','square'])html=html.replace('@@'+key+'@@',read(key+'.webp').toString('base64'));
write('index.html',html);

