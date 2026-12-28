const Cad = (() => {
  const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const units = {1:.0254,2:.3048,3:1609.344,4:.001,5:.01,6:1,7:1000,8:2.54e-8,9:2.54e-5,10:.9144,14:.1,15:10,16:100,21:1200/3937};
  const identity=[1,0,0,1,0,0];
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const transform=(m,p)=>({x:m[0]*p.x+m[2]*p.y+m[4],y:m[1]*p.x+m[3]*p.y+m[5]});
  const bulge=(a,b,k)=>{
    if(!Number.isFinite(k)||Math.abs(k)<1e-6)return [a,b];
    const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy);
    if(!dist)return [a,b];
    const cx=(a.x+b.x)/2-dy*(1-k*k)/(4*k),cy=(a.y+b.y)/2+dx*(1-k*k)/(4*k);
    const start=Math.atan2(a.y-cy,a.x-cx),sweep=4*Math.atan(k),rad=Math.hypot(a.x-cx,a.y-cy);
    const n=Math.max(3,Math.ceil(Math.abs(sweep)*8)),out=[];
    for(let i=0;i<=n;i++){const t=start+sweep*i/n;out.push({x:cx+rad*Math.cos(t),y:cy+rad*Math.sin(t)})}
    return out;
  };
  const tessellate=(pts,closed)=>{
    const out=[];const n=pts.length;if(!n)return out;
    const count=closed?n:n-1;
    for(let i=0;i<count;i++){
      const a=pts[i],b=pts[(i+1)%n],seg=bulge(a,b,a.bulge||0);
      for(let j=0;j<seg.length;j++)if(!(i>0&&j===0))out.push(seg[j]);
    }
    return out;
  };
  const arc=(x,y,rx,ry,start,end)=>{
    while(end<=start)end+=Math.PI*2;
    const n=Math.min(160,Math.max(12,Math.ceil((end-start)*12))),out=[];
    for(let i=0;i<=n;i++){const t=start+(end-start)*i/n;out.push({x:x+rx*Math.cos(t),y:y+ry*Math.sin(t)})}
    return out;
  };
  const ellipsePts=(center,major,ratio,start,end)=>{
    const rx=Math.hypot(major.x,major.y)||1,ry=rx*ratio,base=Math.atan2(major.y,major.x);
    while(end<=start)end+=Math.PI*2;
    const n=Math.min(160,Math.max(12,Math.ceil((end-start)*12))),out=[];
    for(let i=0;i<=n;i++){
      const t=start+(end-start)*i/n,c=Math.cos(t),s=Math.sin(t);
      const lx=rx*c,ly=ry*s;
      out.push({x:center.x+lx*Math.cos(base)-ly*Math.sin(base),y:center.y+lx*Math.sin(base)+ly*Math.cos(base)});
    }
    return out;
  };
  function parse(raw){
    if(raw.startsWith('AutoCAD Binary DXF'))throw Error('请将二进制 DXF 另存为 ASCII DXF。');
    const Parser=globalThis.DxfParser;
    if(!Parser)throw Error('缺少 DXF 解析器');
    const doc=new Parser().parse(raw);
    if(!doc||!Array.isArray(doc.entities))throw Error('未找到可显示的线段或多段线，请导出包含二维线条的 ASCII DXF。');
    const blocks=doc.blocks||{};
    const layerTable=(doc.tables&&doc.tables.layer&&doc.tables.layer.layers)||{};
    const layerColor=name=>{
      const l=layerTable[name];
      if(!l||!Number.isInteger(l.color))return null;
      const r=(l.color>>16)&255,g=(l.color>>8)&255,b=l.color&255;
      return '#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
    };
    const layerHidden=name=>{
      const l=layerTable[name];
      return !!l&&(l.frozen===true||l.visible===false);
    };
    const paths=[],labels=[],wallRaw=[];
    const WALL_RE=/wall|墙|牆|墻/i;
    const emit=(pts,layer)=>{
      const out=pts.filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e12&&Math.abs(p.y)<1e12);
      if(out.length<2)return;
      if(WALL_RE.test(layer)){
        for(let i=1;i<out.length&&wallRaw.length<30000;i++)wallRaw.push({a:out[i-1],b:out[i]});
      }
      if(paths.length<50000)paths.push({pts:out,layer});
    };
    const visit=(ent,layer,m)=>{
      const type=ent.type;
      const L=ent.layer==='0'?layer:(ent.layer||layer);
      if(layerHidden(L))return;
      const xf=p=>transform(m,p);
      if(type==='LINE'||type==='3DFACE'||type==='SOLID'){
        const vs=(type==='SOLID'?ent.points:ent.vertices)||[];
        emit(vs.map(p=>xf(p)),L);
      }else if(type==='LWPOLYLINE'||type==='POLYLINE'){
        const pts=(ent.vertices||[]).map(p=>{const q=xf(p);return {x:q.x,y:q.y,bulge:p.bulge||0}});
        emit(tessellate(pts,!!ent.shape),L);
      }else if(type==='ARC'||type==='CIRCLE'){
        const c=ent.center;if(!c||!ent.radius)return;
        const a=type==='CIRCLE'?0:(ent.startAngle||0),b=type==='CIRCLE'?Math.PI*2:(ent.endAngle??(a+Math.PI*2));
        emit(arc(c.x,c.y,ent.radius,ent.radius,a,b).map(xf),L);
      }else if(type==='ELLIPSE'){
        if(!ent.center||!ent.majorAxisEndPoint)return;
        emit(ellipsePts(ent.center,ent.majorAxisEndPoint,ent.axisRatio||1,ent.startAngle||0,ent.endAngle||(Math.PI*2)).map(xf),L);
      }else if(type==='SPLINE'){
        const pts=(Array.isArray(ent.fitPoints)&&ent.fitPoints.length?ent.fitPoints:ent.controlPoints)||[];
        if(pts.length>1)emit(pts.map(xf),L);
      }else if(type==='TEXT'||type==='MTEXT'||type==='ATTDEF'){
        const p=type==='MTEXT'?ent.position:ent.startPoint;
        const h=type==='TEXT'||type==='ATTDEF'?(ent.textHeight||0):(ent.height||ent.textHeight||0);
        const value=(ent.text||'').replace(/\\P/g,' ').replace(/\{[^}]*\}/g,'').slice(0,150);
        if(p&&value&&!value.includes('\uFFFD')&&h>0)labels.push({p:xf(p),text:value,size:h,layer:L});
      }else if(type==='DIMENSION'){
        const b=blocks[ent.block];if(!b)return;
        const pos=ent.anchorPoint||{x:0,y:0},base=(b.position)||{x:0,y:0};
        const t=[1,0,0,1,pos.x-base.x,pos.y-base.y];
        const next=mul(m,t);
        for(const child of b.entities||[])visit(child,L,next);
      }else if(type==='INSERT'){
        const b=blocks[ent.name];if(!b)return;
        const pos=ent.position||{x:0,y:0},base=b.position||{x:0,y:0};
        const sx=ent.xScale||1,sy=ent.yScale||1,rot=ent.rotation||0,c=Math.cos(rot),s=Math.sin(rot);
        const t=[c*sx,s*sx,-s*sy,c*sy,pos.x-c*sx*base.x+s*sy*base.y,pos.y-s*sx*base.x-c*sy*base.y];
        const next=mul(m,t);
        for(const child of b.entities||[])visit(child,L,next);
      }
    };
    for(const ent of doc.entities)visit(ent,ent.layer||'0',identity);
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
        for(let i=lo;i<hi;i++){const next=a[i+1]-a[i];if(next>gap){gap=next;cut=i}}
        if(cut<0||gap<=range*.05)break;
        const left=cut-lo+1,right=hi-cut;
        if(left>=right){if(left<2)break;hi=cut}else{if(right<2)break;lo=cut+1}
      }
      return [a[lo],a[hi]];
    };
    const [minX,maxX]=axisBounds(xs),[minY,maxY]=axisBounds(ys);
    const rw=Math.max(1e-6,maxX-minX),rh=Math.max(1e-6,maxY-minY),scale=Math.min(920/rw,600/rh),pad=35;
    const cv=p=>({x:(p.x-minX)*scale+pad,y:(maxY-p.y)*scale+pad});
    const fmt=n=>Number(n.toFixed(3));
    const colorGroups={};
    const groupFor=color=>{if(!colorGroups[color])colorGroups[color]={paths:[],labels:[]};return colorGroups[color]};
    for(const path of paths){
      const pts=path.pts.map(cv);
      const d=pts.map((p,i)=>`${i?'L':'M'}${fmt(p.x)} ${fmt(p.y)}`).join(' ');
      groupFor(layerColor(path.layer)||'#55665a').paths.push(`<path d="${d}"/>`);
    }
    for(const l of labels){
      const p=cv(l.p),size=Math.max(.01,l.size*scale);
      groupFor(layerColor(l.layer)||'#5f6f66').labels.push(`<text x="${fmt(p.x)}" y="${fmt(p.y)}" font-size="${fmt(size)}">${esc(l.text)}</text>`);
    }
    let walls=[];
    for(const s of wallRaw){
      if(walls.length>=1500)break;
      const a=cv(s.a),b=cv(s.b);
      if(Math.hypot(b.x-a.x,b.y-a.y)>1)walls.push({a,b});
    }
    let markup='';
    for(const color in colorGroups){
      const g=colorGroups[color];
      if(g.paths.length)markup+=`<g fill="none" stroke="${color}" stroke-width="1.15" stroke-linejoin="round" stroke-linecap="round">${g.paths.join('')}</g>`;
      if(g.labels.length)markup+=`<g fill="${color}" stroke="none" font-family="Arial,Microsoft YaHei,sans-serif">${g.labels.join('')}</g>`;
    }
    const header=doc.header||{},unitCode=Number(header['$INSUNITS']);
    const metersPerUnit=units[unitCode]?units[unitCode]/scale:null;
    return {width:Math.ceil(rw*scale+pad*2),height:Math.ceil(rh*scale+pad*2),scale,metersPerUnit,walls,markup};
  }
  return {parse};
})();
