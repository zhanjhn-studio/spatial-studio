import {LibreDwg,createModule} from '@mlightcad/libredwg-web';
self.onmessage=async event=>{
  try{
    const encoded=self.SpatialDwgBase64, binary=atob(encoded), bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    const wasm=await createModule({wasmBinary:bytes,locateFile:()=> 'libredwg-web.wasm',print:()=>{},printErr:()=>{}});
    const reader=LibreDwg.createByWasmInstance(wasm);
    const converted=reader.dwg_write_dxf(event.data);
    if(!converted||!converted.length)throw Error('无法转换此 DWG');
    const result=converted.slice().buffer;
    self.postMessage({ok:true,data:result},[result]);
  }catch(error){self.postMessage({ok:false,error:String(error?.message||error)})}
};
