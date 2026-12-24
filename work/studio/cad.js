const Cad = (() => {
  const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const units = {1:.0254,2:.3048,3:1609.344,4:.001,5:.01,6:1,7:1000,8:2.54e-8,9:2.54e-5,10:.9144,14:.1,15:10,16:100,21:1200/3937};
  const get = (r,c,d='') => r.find(p=>p[0]===c)?.[1] ?? d;
  const num = (r,c,d=0) => {const n=Number(get(r,c,d));return Number.isFinite(n)?n:d};
  const pointList = r => {
    const pts=[]; let p=null;
    for (const [c,v] of r) {
      if(c===10){p={x:Number(v),y:0,b:0};pts.push(p)}
      else if(c===20&&p)p.y=Number(v);
      else if(c===42&&p)p.b=Number(v);
    }
    return pts.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
  };
  const bulge = (a,b,k) => {
    if(!Number.isFinite(k)||Math.abs(k)<1e-6)return [a,b];
    const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy);
    if(!dist)return [a,b];
    const cx=(a.x+b.x)/2-dy*(1-k*k)/(4*k),cy=(a.y+b.y)/2+dx*(1-k*k)/(4*k);
    const start=Math.atan2(a.y-cy,a.x-cx),sweep=4*Math.atan(k),rad=Math.hypot(a.x-cx,a.y-cy);
    const n=Math.max(3,Math.ceil(Math.abs(sweep)*8)),out=[];
    for(let i=0;i<=n;i++){let t=start+sweep*i/n;out.push({x:cx+rad*Math.cos(t),y:cy+rad*Math.sin(t)})}
    return out;
  };
  const poly = (pts,closed) => {
    if(pts.length<2)return [];
    const out=[];
    for(let i=0;i<pts.length-(closed?0:1);i++){
      const s=bulge(pts[i],pts[(i+1)%pts.length],pts[i].b||0);
      out.push(...(i?s.slice(1):s));
    }
    return out;
  };
  const identity=[1,0,0,1,0,0];
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const transform=(m,p)=>({x:m[0]*p.x+m[2]*p.y+m[4],y:m[1]*p.x+m[3]*p.y+m[5]});
  const arc=(x,y,rx,ry,start,end)=>{
    while(end<=start)end+=Math.PI*2;
    const n=Math.min(160,Math.max(12,Math.ceil((end-start)*12))),out=[];
    for(let i=0;i<=n;i++){const t=start+(end-start)*i/n;out.push({x:x+rx*Math.cos(t),y:y+ry*Math.sin(t)})}
    return out;
  };
  const CATEGORIES=[
    {key:'door',label:'门',color:'#b86a2e',test:/door|门|門/i},
    {key:'window',label:'窗 / 幕墙',color:'#2f76a8',test:/window|wind|窗|glass|幕墙|幕牆|curtain|curtwall/i},
    {key:'wall',label:'墙体',color:'#2e5a43',test:/wall|墙|牆|墻/i},
    {key:'stair',label:'楼梯',color:'#7b5aa6',test:/stair|楼梯|樓梯|梯/i},
    {key:'column',label:'柱',color:'#b04a4a',test:/column|\\bcol\\b|柱/i},
    {key:'furniture',label:'家具 / 栏杆',color:'#94784a',test:/furn|家具|equip|设备|設備|洁具|潔具|toilet|plant|配景|rail|栏杆|欄杆|chair|table/i},
    {key:'grid',label:'轴网',color:'#8b98a5',test:/axis|grid|轴|軸|dote|定位|center|中心线|中心線/i},
    {key:'hatch',label:'填充',color:'#a9b3a5',test:/hatch|填充/i},
    {key:'annotation',label:'标注 / 文字',color:'#5f6f66',test:/dim|anno|text|标注|標注|文字|symbol|title|说明|說明|pub_text|leader/i},
    {key:'other',label:'其他',color:'#55665a'},
  ];
  const categoryFor=layer=>{
    const name=String(layer||'');
    for(const c of CATEGORIES)if(c.test&&c.test.test(name))return c.key;
    return 'other';
  };
  function parse(raw){
    if(raw.startsWith('AutoCAD Binary DXF'))throw Error('请将二进制 DXF 另存为 ASCII DXF。');
    const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/),pairs=[];
    for(let i=0;i+1<lines.length;i+=2){const c=Number(lines[i].trim());if(Number.isInteger(c))pairs.push([c,lines[i+1].trim()])}
    let unitCode=0;
    for(let i=0;i<pairs.length-1;i++)if(pairs[i][0]===9&&pairs[i][1]==='$INSUNITS'){unitCode=Number(pairs[i+1][1]);break}
    const records=[];let r=null;
    for(const p of pairs){if(p[0]===0){r=[p];records.push(r)}else if(r)r.push(p)}
    const entities=[],blocks=new Map();let section='',block=null;
    for(const rec of records){
      const type=rec[0][1];
      if(type==='SECTION'){section=get(rec,2);continue}
      if(type==='ENDSEC'){section='';block=null;continue}
      if(section==='BLOCKS'){
        if(type==='BLOCK'){block={base:{x:num(rec,10),y:num(rec,20)},records:[]};blocks.set(get(rec,2),block)}
        else if(type==='ENDBLK')block=null;
        else if(block)block.records.push(rec);
      }else if(section==='ENTITIES')entities.push(rec);
    }
    const paths=[],labels=[];
    const emit=(pts,layer,m)=>{
      if(pts.length<2||paths.length>=50000)return;
      const out=pts.map(p=>transform(m,p)).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e12&&Math.abs(p.y)<1e12);
      if(out.length>=2)paths.push({pts:out,layer});
    };
    const visit=(recs,m,depth=0,parentLayer='0')=>{
      if(depth>6)return;
      for(let i=0;i<recs.length;i++){
        const rec=recs[i],type=rec[0][1];let layer=get(rec,8,'0');if(layer==='0')layer=parentLayer;
        const p={x:num(rec,10),y:num(rec,20)};
        if(type==='LINE')emit([p,{x:num(rec,11),y:num(rec,21)}],layer,m);
        else if(type==='LWPOLYLINE')emit(poly(pointList(rec),!!(num(rec,70)&1)),layer,m);
        else if(type==='POLYLINE'){
          const pts=[];
          while(i+1<recs.length&&recs[i+1][0][1]==='VERTEX'){const v=recs[++i];pts.push({x:num(v,10),y:num(v,20),b:num(v,42)})}
          if(recs[i+1]?.[0][1]==='SEQEND')i++;
          emit(poly(pts,!!(num(rec,70)&1)),layer,m);
        }else if(type==='CIRCLE'||type==='ARC'){
          const a=type==='CIRCLE'?0:num(rec,50)*Math.PI/180,b=type==='CIRCLE'?Math.PI*2:num(rec,51)*Math.PI/180;
          emit(arc(p.x,p.y,num(rec,40),num(rec,40),a,b),layer,m);
        }else if(type==='ELLIPSE'){
          const mx=num(rec,11),my=num(rec,21),ratio=num(rec,40,1),a=num(rec,41,0),b=num(rec,42,Math.PI*2);
          const pts=arc(0,0,1,1,a,b).map(q=>({x:p.x+mx*q.x-my*ratio*q.y,y:p.y+my*q.x+mx*ratio*q.y}));
          emit(pts,layer,m);
        }else if(type==='SPLINE'){
          const pts=pointList(rec);if(pts.length>1)emit(pts,layer,m);
        }else if(type==='TEXT'||type==='MTEXT'){
          const q=transform(m,p),value=rec.filter(a=>a[0]===1||a[0]===3).map(a=>a[1]).join('').replace(/\\P/g,' ').replace(/\{[^}]*\}/g,'').slice(0,150);
          const size=num(rec,40,1)*Math.hypot(m[0],m[1]);
          if(value&&!value.includes('\uFFFD')&&size>0)labels.push({p:q,text:value,size,layer});
        }else if(type==='INSERT'){
          const b=blocks.get(get(rec,2));if(!b)continue;
          const a=num(rec,50)*Math.PI/180,sx=num(rec,41,1),sy=num(rec,42,1),c=Math.cos(a),s=Math.sin(a);
          const t=[c*sx,s*sx,-s*sy,c*sy,p.x-c*sx*b.base.x+s*sy*b.base.y,p.y-s*sx*b.base.x-c*sy*b.base.y];
          visit(b.records,mul(m,t),depth+1,layer);
        }
      }
    };
    visit(entities,identity);
    if(!paths.length)throw Error('未找到可显示的线段或多段线，请导出包含二维线条的 ASCII DXF。');
    const xs=[],ys=[];
    for(const path of paths)for(const p of path.pts){xs.push(p.x);ys.push(p.y)}
    const axisBounds=values=>{
      const a=values.slice().sort((m,n)=>m-n);
      let lo=0,hi=a.length-1;
      for(;;){
        const range=a[hi]-a[lo];
        if(!(range>0))break;
        let gap=0,cut=-1;
        for(let i=lo;i<hi;i++){
          const next=a[i+1]-a[i];
          if(next>gap){gap=next;cut=i}
        }
        if(cut<0||gap<=range*.05)break;
        if(cut-lo+1>=hi-cut)hi=cut;else lo=cut+1;
      }
      return [a[lo],a[hi]];
    };
    const [minX,maxX]=axisBounds(xs),[minY,maxY]=axisBounds(ys);
    const rw=Math.max(1e-6,maxX-minX),rh=Math.max(1e-6,maxY-minY),scale=Math.min(920/rw,600/rh),pad=35;
    const cv=p=>({x:(p.x-minX)*scale+pad,y:(maxY-p.y)*scale+pad});
    const fmt=n=>Number(n.toFixed(3));
    let walls=[],markup='';
    const groups={};
    for(const c of CATEGORIES)groups[c.key]={paths:[],labels:[]};
    for(const path of paths){
      const pts=path.pts.map(cv);
      const d=pts.map((p,i)=>`${i?'L':'M'}${fmt(p.x)} ${fmt(p.y)}`).join(' ');
      groups[categoryFor(path.layer)].paths.push(`<path d="${d}"/>`);
      if(/wall|墙|牆|墻/i.test(path.layer)&&pts.length<=100){
        for(let i=1;i<pts.length&&walls.length<1500;i++)if(Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y)>3)walls.push({a:pts[i-1],b:pts[i]});
      }
    }
    for(const l of labels){
      const p=cv(l.p),size=Math.max(.01,l.size*scale);
      groups[categoryFor(l.layer)].labels.push(`<text x="${fmt(p.x)}" y="${fmt(p.y)}" font-size="${fmt(size)}">${esc(l.text)}</text>`);
    }
    const categories=[];
    for(const c of CATEGORIES){
      const g=groups[c.key];const count=g.paths.length+g.labels.length;if(!count)continue;
      categories.push({key:c.key,label:c.label,color:c.color,count});
      markup+=`<g class="cad-cat" data-cat="${c.key}">`;
      if(g.paths.length)markup+=`<g fill="none" stroke="${c.color}" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${g.paths.join('')}</g>`;
      if(g.labels.length)markup+=`<g fill="${c.color}" stroke="none" font-family="Arial,Microsoft YaHei,sans-serif">${g.labels.join('')}</g>`;
      markup+='</g>';
    }
    return {width:Math.ceil(rw*scale+pad*2),height:Math.ceil(rh*scale+pad*2),scale,metersPerUnit:units[unitCode]?units[unitCode]/scale:null,walls,categories,markup};
  }
  return {parse};
})();
