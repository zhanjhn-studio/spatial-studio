import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {makeDwgWorkerSource} from './dwg-reader/build.mjs';
import {dirname,join,resolve} from 'node:path';

const root=dirname(fileURLToPath(import.meta.url));
const read=name=>readFile(join(root,name),'utf8');
const [shell,styles,...modules]=await Promise.all([
  read('index.html'),read('styles.css'),...['sample.js','vendor/dxf-parser.js','vendor/pdfjs/pdf.min.js','cad.js','tiff.js','archive.js','model.js','wall-finder.js','app.js'].map(read)
]);
const output=resolve(root,'../../outputs');
const app=modules.pop();
const license=await read('dwg-reader/COPYING-GPL-3.0.txt');
const pdfWorker=await read('vendor/pdfjs/pdf.worker.min.js');
const dwgWorker='globalThis.SpatialDwgLicense='+JSON.stringify(license)+';\n'
  +'globalThis.SpatialPdfWorkerSource='+JSON.stringify(pdfWorker)+';\n'
  +await makeDwgWorkerSource();
const html=shell
  .replace('/* STYLES */',()=>styles)
  .replace('/* SAMPLE */',()=>(dwgWorker+'\n'+modules.join('\n\n')).replace(/<\/script/gi,'<\\/script'))
  .replace('/* APP */',()=>app.replace(/<\/script/gi,'<\\/script'));
await mkdir(output,{recursive:true});
await writeFile(join(output,'空间智绘.html'),html,'utf8');
process.stdout.write('空间智绘.html 已生成\n');
