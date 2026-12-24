const Archive = (() => {
  const enc=new TextEncoder(),dec=new TextDecoder();
  const table=new Uint32Array(256);
  for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0}
  async function crc(blob){
    let c=0xffffffff;
    for(let off=0;off<blob.size;off+=1048576){
      const data=new Uint8Array(await blob.slice(off,off+1048576).arrayBuffer());
      for(const b of data)c=table[(c^b)&255]^(c>>>8);
    }
    return (c^0xffffffff)>>>0;
  }
  const header=n=>{const a=new Uint8Array(n);return [a,new DataView(a.buffer)]};
  async function pack(entries){
    const parts=[],central=[];let offset=0,centralSize=0;
    if(entries.length>65535)throw Error('文件数量超过空间包限制。');
    for(const [name,value] of entries){
      const blob=value instanceof Blob?value:new Blob([value]),filename=enc.encode(name),sum=await crc(blob);
      if(blob.size>0xffffffff||offset+blob.size>0xffffffff)throw Error('空间包超过 4 GB，请分项目导出。');
      const [a,v]=header(30);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);
      v.setUint32(14,sum,true);v.setUint32(18,blob.size,true);v.setUint32(22,blob.size,true);v.setUint16(26,filename.length,true);
      const [b,w]=header(46);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);
      w.setUint32(16,sum,true);w.setUint32(20,blob.size,true);w.setUint32(24,blob.size,true);w.setUint16(28,filename.length,true);w.setUint32(42,offset,true);
      parts.push(a,filename,blob);central.push(b,filename);centralSize+=46+filename.length;offset+=30+filename.length+blob.size;
    }
    const [end,e]=header(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
    return new Blob([...parts,...central,end],{type:'application/zip'});
  }
  async function unpack(blob){
    const tail=new Uint8Array(await blob.slice(Math.max(0,blob.size-65557)).arrayBuffer()),v=new DataView(tail.buffer);
    let end=-1;for(let i=tail.length-22;i>=0;i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===tail.length){end=i;break}
    if(end<0)throw Error('文件不是可识别的空间包。');
    const count=v.getUint16(end+10,true),offset=v.getUint32(end+16,true),size=v.getUint32(end+12,true);
    if(offset+size>blob.size)throw Error('空间包目录损坏。');
    const bytes=new Uint8Array(await blob.slice(offset,offset+size).arrayBuffer()),d=new DataView(bytes.buffer),files=new Map();let p=0;
    for(let i=0;i<count;i++){
      if(p+46>bytes.length||d.getUint32(p,true)!==0x02014b50)throw Error('空间包目录损坏。');
      const method=d.getUint16(p+10,true),length=d.getUint32(p+20,true),n=d.getUint16(p+28,true),extra=d.getUint16(p+30,true),comment=d.getUint16(p+32,true),local=d.getUint32(p+42,true);
      if(method!==0)throw Error('请使用本工具导出的空间包。');
      const name=dec.decode(bytes.slice(p+46,p+46+n));
      const h=new DataView(await blob.slice(local,local+30).arrayBuffer());
      if(h.byteLength<30||h.getUint32(0,true)!==0x04034b50)throw Error('空间包文件损坏。');
      const start=local+30+h.getUint16(26,true)+h.getUint16(28,true);
      if(start+length>blob.size)throw Error('空间包文件不完整。');
      files.set(name,blob.slice(start,start+length));p+=46+n+extra+comment;
    }
    return files;
  }
  return {pack,unpack};
})();
