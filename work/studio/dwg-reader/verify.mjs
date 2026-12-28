import {Worker} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {makeDwgWorkerSource} from './build.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const setup=await makeDwgWorkerSource();
const fixture=await readFile(join(root,'fixtures','example_2000.dwg'));
const source=await readFile(join(root,'..','cad.js'),'utf8');
const parser=await readFile(join(root,'..','vendor','dxf-parser.js'),'utf8');
const data=fixture.buffer.slice(fixture.byteOffset,fixture.byteOffset+fixture.byteLength);
const bootstrap=[
  "const {parentPort,workerData}=require('node:worker_threads');",
  "globalThis.self=globalThis;globalThis.WorkerGlobalScope=function(){};",
  "globalThis.postMessage=(message,transfer)=>parentPort.postMessage(message,transfer);",
  "globalThis.process=undefined;",
  "new Function(workerData.setup)();new Function(globalThis.SpatialDwgWorkerSource)();",
  "self.onmessage({data:workerData.data});"
].join('\n');
const worker=new Worker(bootstrap,{eval:true,workerData:{setup,data}});
const result=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('DWG conversion timed out')),120000);
  worker.once('message',message=>{clearTimeout(timer);resolve(message)});
  worker.once('error',error=>{clearTimeout(timer);reject(error)});
});
await worker.terminate();
if(!result.ok)throw Error(result.error);
const dxf=new TextDecoder().decode(result.data);
const cad=runInNewContext(parser+'\n'+source+'\nCad.parse(raw)',{raw:dxf,Map,Math,Number,Infinity,Error,String});
if(!cad.markup||!cad.width||!cad.height)throw Error('DXF geometry is empty');
console.log('DWG 导入验证成功',JSON.stringify({width:cad.width,height:cad.height,walls:cad.walls.length,dxfBytes:result.data.byteLength}));
