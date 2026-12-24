const Tiff = (() => {
  function unpackBits(input){
    const out=[];
    for(let i=0;i<input.length;){
      const n=(input[i++]<<24)>>24;
      if(n>=0){for(let k=0;k<=n&&i<input.length;k++)out.push(input[i++])}
      else if(n!==-128&&i<input.length){const v=input[i++];for(let k=0;k<1-n;k++)out.push(v)}
    }
    return Uint8Array.from(out);
  }
  function lzw(input,limit){
    let bit=0,width=9,next=258,prev=null,dict=[],out=new Uint8Array(limit),n=0;
    const reset=()=>{dict=Array.from({length:256},(_,i)=>[i]);width=9;next=258;prev=null};
    const read=()=>{if(bit+width>input.length*8)return -1;let v=0;for(let i=0;i<width;i++,bit++)v=(v<<1)|((input[bit>>3]>>(7-(bit&7)))&1);return v};
    reset();
    for(let code;(code=read())>=0&&n<limit;){
      if(code===256){reset();continue}if(code===257)break;
      const seq=dict[code]||(code===next&&prev?[...prev,prev[0]]:null);
      if(!seq)throw Error('TIFF 压缩数据无法读取。');
      for(const b of seq){if(n>=limit)break;out[n++]=b}
      if(prev&&next<4096){dict[next++]=[...prev,seq[0]];if(next===(1<<width)-1&&width<12)width++}
      prev=seq;
    }
    return out.subarray(0,n);
  }
  async function preview(file){
    const raw=await file.arrayBuffer(),v=new DataView(raw);
    if(v.byteLength<8)throw Error('TIFF 文件不完整。');
    const le=v.getUint16(0,false)===0x4949;
    const u16=o=>v.getUint16(o,le),u32=o=>v.getUint32(o,le);
    if(u16(2)!==42)throw Error('暂不支持此 TIFF 格式。');
    const ifd=u32(4);if(ifd+2>raw.byteLength)throw Error('TIFF 目录损坏。');
    const tags={};
    for(let i=0,count=u16(ifd);i<count;i++){
      const o=ifd+2+12*i;if(o+12>raw.byteLength)throw Error('TIFF 目录损坏。');
      const tag=u16(o),type=u16(o+2),n=u32(o+4),size=({1:1,3:2,4:4})[type];
      if(!size||n>1000000)continue;
      const start=n*size<=4?o+8:u32(o+8);if(start+n*size>raw.byteLength)continue;
      const a=[];for(let j=0;j<n;j++)a.push(size===1?v.getUint8(start+j):size===2?u16(start+j*2):u32(start+j*4));
      tags[tag]=a;
    }
    const val=(k,d)=>tags[k]?.[0]??d,w=val(256,0),h=val(257,0),bits=val(258,1),samples=val(277,1),comp=val(259,1),photo=val(262,1);
    if(!w||!h||w*h>32000000||![1,4,8].includes(bits)||val(284,1)!==1||!tags[273]||!tags[279]||![0,1,2,3].includes(photo)||samples>4)
      throw Error('此 TIFF 需要先转换为 PNG 或 JPEG。');
    const rows=val(278,h),stride=Math.ceil(w*samples*bits/8),pixels=new Uint8ClampedArray(w*h*4),palette=tags[320];
    for(let s=0;s<tags[273].length;s++){
      const off=tags[273][s],len=tags[279][s],rowStart=s*rows,nrows=Math.min(rows,h-rowStart);
      if(nrows<=0||off+len>raw.byteLength)break;
      let data=new Uint8Array(raw,off,len);
      if(comp===32773)data=unpackBits(data);
      else if(comp===5)data=lzw(data,stride*nrows);
      else if(comp===8||comp===32946){
        if(!('DecompressionStream' in window))throw Error('请将此 TIFF 转换为 PNG。');
        data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
      }else if(comp!==1)throw Error('此 TIFF 压缩方式需要先转换为 PNG。');
      if(data.length<stride*nrows)throw Error('TIFF 图像数据不完整。');
      if(val(317,1)===2&&bits===8){
        data=data.slice();for(let y=0;y<nrows;y++)for(let x=samples;x<stride;x++){const j=y*stride+x;data[j]=(data[j]+data[j-samples])&255}
      }
      for(let y=0;y<nrows;y++)for(let x=0;x<w;x++){
        const dst=((rowStart+y)*w+x)*4,base=y*stride+Math.floor(x*samples*bits/8);
        const value=bits===8?data[base]:(data[base]>>(8-bits-(x*samples*bits)%8))&((1<<bits)-1);
        if(photo===2&&bits===8&&samples>=3){pixels[dst]=data[base];pixels[dst+1]=data[base+1];pixels[dst+2]=data[base+2];pixels[dst+3]=samples===4?data[base+3]:255}
        else if(photo===3&&palette){const n=1<<bits;pixels[dst]=palette[value]>>8;pixels[dst+1]=palette[value+n]>>8;pixels[dst+2]=palette[value+2*n]>>8;pixels[dst+3]=255}
        else{const gray=Math.round(value*255/((1<<bits)-1));pixels[dst]=pixels[dst+1]=pixels[dst+2]=photo===0?255-gray:gray;pixels[dst+3]=bits===8&&samples===2?data[base+1]:255}
      }
    }
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.getContext('2d').putImageData(new ImageData(pixels,w,h),0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('无法生成 TIFF 预览。');
    return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.preview.png',{type:'image/png'});
  }
  return {preview};
})();
