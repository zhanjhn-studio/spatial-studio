import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
export async function makeDwgWorkerSource(){
  const result=await build({
    entryPoints:[join(root,'entry.js')],bundle:true,write:false,format:'iife',
    platform:'browser',target:'es2022',external:['node:*'],
    plugins:[{name:'inline-wasm-location',setup(build){
      build.onLoad({filter:/libredwg-web\.js$/},async args=>{
        if(!args.path.includes('wasm'))return;
        const source=await readFile(args.path,'utf8');
        return {contents:source.replaceAll('import.meta.url','"https://localhost/"'),loader:'js'};
      });
    }}]
  });
  const wasm=await readFile(join(root,'node_modules','@mlightcad','libredwg-web','wasm','libredwg-web.wasm'));
  const worker='globalThis.SpatialDwgBase64='+JSON.stringify(wasm.toString('base64'))+';\n'+result.outputFiles[0].text;
  return 'globalThis.SpatialDwgWorkerSource='+JSON.stringify(worker)+';\n';
}
