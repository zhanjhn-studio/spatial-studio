const Model = (() => {
  const floorRects = p => p.kind==='sample'?[[120,100,760,440],[120,540,370,62]]:
    p.kind==='cad'?[[35,35,Math.max(1,p.width-70),Math.max(1,p.height-70)]]:[[0,0,p.width,p.height]];
  const normal=(a,b,c)=>{
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
    return n.map(x=>x/l);
  };
  const xyz=p=>[p.x,p.z,p.y];
  function faces(p){
    const result=[],u=p.metersPerUnit||.01;
    const add=(pts,type)=>result.push({pts,type});
    const prism=(corners,low,high,type)=>{
      let area=0;for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4];area+=a.x*b.y-b.x*a.y}
      if(area<0)corners=corners.slice().reverse();
      const bottom=corners.map(q=>({x:q.x,y:q.y,z:low})),top=corners.map(q=>({x:q.x,y:q.y,z:high}));
      add(top.slice().reverse(),type);add(bottom,type);
      for(let i=0;i<4;i++){const j=(i+1)%4;add([bottom[j],bottom[i],top[i],top[j]],type)}
    };
    for(const [x,y,w,h] of floorRects(p))prism([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],-.07/u,0,'floor');
    for(const wall of p.walls||[]){
      const a=wall.a,b=wall.b,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      if(len<.001)continue;
      const half=(wall.thickness||.16)/u/2,nx=-dy/len*half,ny=dx/len*half;
      prism([{x:a.x+nx,y:a.y+ny},{x:b.x+nx,y:b.y+ny},{x:b.x-nx,y:b.y-ny},{x:a.x-nx,y:a.y-ny}],0,(wall.height||p.wallHeight||2.8)/u,'wall');
    }
    return result;
  }
  function glb(p){
    const all=faces(p),u=p.metersPerUnit||.01,segments=[],views=[],accessors=[],primitives=[];let offset=0;
    const append=(arr,target)=>{
      const bytes=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),pad=(4-offset%4)%4;
      if(pad){segments.push(new Uint8Array(pad));offset+=pad}
      const index=views.length;views.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target});segments.push(bytes);offset+=bytes.length;return index;
    };
    for(const [type,material] of [['floor',0],['wall',1]]){
      const pos=[],norm=[],idx=[];let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(const face of all.filter(f=>f.type===type)){
        const pts=face.pts.map(q=>xyz(q).map(v=>v*u)),n=normal(pts[0],pts[1],pts[2]),base=pos.length/3;
        for(const q of pts){pos.push(...q);norm.push(...n);for(let j=0;j<3;j++){min[j]=Math.min(min[j],q[j]);max[j]=Math.max(max[j],q[j])}}
        idx.push(base,base+1,base+2,base,base+2,base+3);
      }
      if(!idx.length)continue;
      const pv=append(new Float32Array(pos),34962),nv=append(new Float32Array(norm),34962),iv=append(new Uint32Array(idx),34963);
      const pi=accessors.length;accessors.push({bufferView:pv,componentType:5126,count:pos.length/3,type:'VEC3',min,max});
      const ni=accessors.length;accessors.push({bufferView:nv,componentType:5126,count:norm.length/3,type:'VEC3'});
      const ii=accessors.length;accessors.push({bufferView:iv,componentType:5125,count:idx.length,type:'SCALAR'});
      primitives.push({attributes:{POSITION:pi,NORMAL:ni},indices:ii,material});
    }
    const pad=(4-offset%4)%4;if(pad){segments.push(new Uint8Array(pad));offset+=pad}
    const json={asset:{version:'2.0',generator:'Spatial Studio'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:p.name}],meshes:[{primitives}],
      materials:[{name:'Floor',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.73,.69,.55,1],metallicFactor:0,roughnessFactor:.9}},
        {name:'Walls',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.78,.85,.76,1],metallicFactor:0,roughnessFactor:.9}}],
      buffers:[{byteLength:offset}],bufferViews:views,accessors};
    const raw=new TextEncoder().encode(JSON.stringify(json)),jp=(4-raw.length%4)%4,head=new ArrayBuffer(12),h=new DataView(head);
    h.setUint32(0,0x46546c67,true);h.setUint32(4,2,true);h.setUint32(8,12+8+raw.length+jp+8+offset,true);
    const chunk=(len,type)=>{const b=new ArrayBuffer(8),v=new DataView(b);v.setUint32(0,len,true);v.setUint32(4,type,true);return b};
    return new Blob([head,chunk(raw.length+jp,0x4e4f534a),raw,new Uint8Array(jp).fill(32),chunk(offset,0x004e4942),...segments],{type:'model/gltf-binary'});
  }
  return {floorRects,faces,glb,normal,xyz};
})();

function createScene(canvas,getPlan,getTexture,onSelect,onZoom){
  const ctx=canvas.getContext('2d');
  let az=-.48,el=.78,zoom=1,panX=0,panY=0,frame=0,drag=null,texture=null,textureKey='',hits=[];
  const request=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})};
  const loadTexture=()=>{
    const p=getPlan(),key=p.id+'|'+p.kind;
    if(key===textureKey)return;
    textureKey=key;texture=null;const url=getTexture(p);if(!url)return;
    const img=new Image();img.onload=()=>{if(textureKey===key){texture=img;request()}};img.src=url;
  };
  function draw(){
    const p=getPlan(),rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
    if(w<1||h<1)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);loadTexture();
    const rects=Model.floorRects(p),corners=rects.flatMap(([x,y,a,b])=>[{x,y},{x:x+a,y},{x:x+a,y:y+b},{x,y:y+b}]);
    const minX=Math.min(...corners.map(q=>q.x)),maxX=Math.max(...corners.map(q=>q.x)),minY=Math.min(...corners.map(q=>q.y)),maxY=Math.max(...corners.map(q=>q.y));
    const ox=(minX+maxX)/2,oy=(minY+maxY)/2,co=Math.cos(az),si=Math.sin(az),se=Math.sin(el),ce=Math.cos(el);
    const raw=q=>{const dx=q.x-ox,dy=q.y-oy,a=dx*co-dy*si,b=dx*si+dy*co,z=q.z||0;return {x:a,y:b*se-z*ce,d:b*ce+z*se}};
    const maxZ=(p.wallHeight||2.8)/(p.metersPerUnit||.01);
    const bounds=corners.flatMap(q=>[raw(q),raw({...q,z:maxZ})]);
    const lx=Math.min(...bounds.map(q=>q.x)),rx=Math.max(...bounds.map(q=>q.x)),ty=Math.min(...bounds.map(q=>q.y)),by=Math.max(...bounds.map(q=>q.y));
    const scale=Math.min(w*.82/Math.max(1,rx-lx),h*.74/Math.max(1,by-ty))*zoom;
    const cx=w/2+panX-(lx+rx)/2*scale,cy=h/2+panY-(ty+by)/2*scale;
    const project=q=>{const r=raw(q);return {x:cx+r.x*scale,y:cy+r.y*scale,d:r.d}};
    const path=pts=>{ctx.beginPath();pts.forEach((q,i)=>{const s=project(q);i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y)});ctx.closePath()};
    for(const [x,y,a,b] of rects){
      path([{x,y},{x:x+a,y},{x:x+a,y:y+b},{x,y:y+b}]);ctx.fillStyle='#e0d7bb';ctx.fill();
    }
    if(texture){
      ctx.save();ctx.beginPath();
      for(const [x,y,a,b] of rects){
        const pts=[{x,y},{x:x+a,y},{x:x+a,y:y+b},{x,y:y+b}].map(project);
        pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();
      }
      ctx.clip();const a=project({x:0,y:0}),b=project({x:p.width,y:0}),c=project({x:0,y:p.height});
      ctx.transform((b.x-a.x)/p.width,(b.y-a.y)/p.width,(c.x-a.x)/p.height,(c.y-a.y)/p.height,a.x,a.y);
      ctx.drawImage(texture,0,0,p.width,p.height);ctx.restore();
    }
    const faces=Model.faces(p).filter(f=>f.type==='wall').map(f=>{
      const pts=f.pts.map(project),depth=pts.reduce((s,q)=>s+q.d,0)/pts.length;
      const n=Model.normal(...f.pts.slice(0,3).map(Model.xyz)),light=Math.max(.6,Math.min(1,.78+n[1]*.18+n[0]*.08-n[2]*.05));
      return {f,depth,light};
    }).sort((a,b)=>a.depth-b.depth);
    for(const {f,light} of faces){
      path(f.pts);ctx.fillStyle=`rgb(${Math.round(211*light)},${Math.round(224*light)},${Math.round(207*light)})`;ctx.fill();
      ctx.strokeStyle='#718374';ctx.lineWidth=.7;ctx.stroke();
    }
    hits=[];
    for(const ann of p.annotations||[]){
      const color=ann.type==='photo'?'#207451':'#b96231';
      if(ann.type==='video'&&ann.points?.length){
        const pts=ann.points.map(q=>project({...q,z:0}));ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));
        ctx.strokeStyle=color;ctx.lineWidth=3;ctx.lineJoin='round';ctx.stroke();
        for(const q of [pts[0],pts[pts.length-1]]){ctx.beginPath();ctx.arc(q.x,q.y,5,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();hits.push({...q,id:ann.id})}
      }else if(ann.position){
        const q=project({...ann.position,z:0});ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();hits.push({...q,id:ann.id});
      }
    }
  }
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,pan:e.shiftKey||e.button===1||e.button===2};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(drag.pan){panX+=dx;panY+=dy}else{az+=dx*.009;el=Math.max(.22,Math.min(1.37,el+dy*.007))}
    drag.x=e.clientX;drag.y=e.clientY;request();
  });
  canvas.addEventListener('pointerup',e=>{
    if(!drag)return;
    if(e.button===0&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<4){
      const r=canvas.getBoundingClientRect(),hit=hits.find(q=>Math.hypot(q.x-(e.clientX-r.left),q.y-(e.clientY-r.top))<14);
      if(hit)onSelect(hit.id);
    }
    drag=null;
  });
  canvas.addEventListener('pointercancel',()=>{drag=null});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.35,Math.min(5,zoom*Math.exp(-e.deltaY*.001)));onZoom(zoom);request()},{passive:false});
  new ResizeObserver(request).observe(canvas);
  return {render:request,setZoom:z=>{zoom=z;request()},reset:()=>{az=-.48;el=.78;zoom=1;panX=0;panY=0;request()}};
}
