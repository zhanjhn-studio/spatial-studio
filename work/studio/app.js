(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=(name,small=false)=>'<svg class="icon'+(small?' small':'')+'" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const uid=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const angle=n=>((n%360)+360)%360;
  const signed=n=>((n+540)%360)-180;
  const rad=n=>n*Math.PI/180;
  const clone=v=>JSON.parse(JSON.stringify(v));
  const demoPlan=()=>({
    id:'plan-demo',name:'住宅平面图',kind:'sample',width:1000,height:650,
    metersPerUnit:12.6/760,wallHeight:2.8,
    walls:Sample.segments.map(([x,y,X,Y],i)=>({id:'wall-demo-'+i,a:{x,y},b:{x:X,y:Y},thickness:12*12.6/760})),
    annotations:[
      {id:'photo-demo-1',code:'P01',type:'photo',name:'客厅全景',position:{x:260,y:475},yaw:323,fov:58,range:145,angleDescription:'从沙发旁朝向客厅中央，平视拍摄。',notes:'可看到客厅与餐厅的连接。',sample:'room'},
      {id:'video-demo-1',code:'V01',type:'video',name:'公区漫游',points:[{x:442,y:326},{x:507,y:330},{x:605,y:329},{x:714,y:328},{x:789,y:336}],notes:'从餐厅经过过道，向卧室方向移动。',sample:true},
      {id:'photo-demo-2',code:'P02',type:'photo',name:'主卧入口',position:{x:571,y:260},yaw:308,fov:52,range:93,angleDescription:'从门口朝向床头，略微俯视。',notes:'留意床头与窗户位置。',sample:'room'}
    ]
  });
  const blankPlan=()=>({id:uid(),name:'空白平面图',kind:'blank',width:1000,height:650,metersPerUnit:.01,wallHeight:2.8,walls:[],annotations:[]});
  let state={id:uid(),name:'住宅空间示例',activePlanId:'plan-demo',plans:[demoPlan()]},assets={};
  let selectedId='photo-demo-1',selectedIds=new Set(['photo-demo-1']),view='2d',mode='select',zoom=1,pan={x:0,y:0},drag=null,pending=null,draft=[],hover=null,replaceId=null,candidates=[];
  let history=[],inspectorEditSnapshot=false;
  let db=null,saveTimer=0,toastTimer=0,saveSequence=0,sessionRecords=new Map(),clearing=false;
  const urls=new Map(),textureUrls=new Map();
  const plan=()=>state.plans.find(p=>p.id===state.activePlanId)||state.plans[0];
  const annotation=()=>plan().annotations.find(a=>a.id===selectedId);
  const wall=()=>plan().walls.find(w=>w.id===selectedId);
  const isSelected=id=>selectedIds.has(id);
  function setSelection(ids,primary){selectedIds=new Set(ids);selectedId=primary??ids[0]??null}
  const unit=()=>Math.max(plan().width,plan().height)/1000;
  const fitBox=()=>plan().kind==='sample'?Sample.fit:{x:-28,y:-28,w:plan().width+56,h:plan().height+56};
  function pushHistory(){
    history.push({state:clone(state),assets:{...assets}});
    if(history.length>20)history.shift();
  }
  function applySnapshot(snap){
    for(const url of urls.values())URL.revokeObjectURL(url);
    for(const url of textureUrls.values())URL.revokeObjectURL(url);
    urls.clear();textureUrls.clear();
    state=snap.state;assets=snap.assets;
    pending=null;draft=[];hover=null;candidates=[];drag=null;replaceId=null;
    if(!['select','pan'].includes(mode))mode='select';
    const first=plan().annotations[0]?.id;setSelection(first?[first]:[]);
    scene.reset();renderAll();
    if(view==='3d')scene.render();
    scheduleSave();
  }
  function undo(){
    const snap=history.pop();
    if(!snap){toast('没有可撤销的操作。');return}
    applySnapshot(snap);toast('已撤销上一步操作。');
  }
  function toast(message){
    $('toast').textContent=message;$('toast').classList.add('visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3000);
  }
  function assetUrl(id){
    if(!id||!assets[id])return '';
    if(!urls.has(id))urls.set(id,URL.createObjectURL(assets[id].blob));
    return urls.get(id);
  }
  function svgDocument(markup,w,h){
    return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+markup+'</svg>';
  }
  function cadMarkup(p){
    // 兼容旧项目里按 CAD 图层原色保存的图纸：统一为单一配色，避免高倍缩放下变成彩色色块
    return (p.cadMarkup||'').replace(/(stroke|fill)="#[0-9a-fA-F]{6}"/g,(m,attr)=>attr==='stroke'?'stroke="#55665a"':'fill="#5f6f66"');
  }
  function planSvg(p){
    if(p.kind==='sample')return svgDocument(Sample.architectureFor(p)+Sample.dimensions,p.width,p.height);
    if(p.kind==='cad')return svgDocument(cadMarkup(p),p.width,p.height);
    return svgDocument('',p.width,p.height);
  }
  function textureUrl(p){
    if(p.kind==='image')return assetUrl(p.previewAssetId||p.assetId);
    if(!textureUrls.has(p.id))textureUrls.set(p.id,URL.createObjectURL(new Blob([planSvg(p)],{type:'image/svg+xml'})));
    return textureUrls.get(p.id);
  }
  function addAsset(file){
    const id=uid();assets[id]={name:file.name||'素材',type:file.type||'application/octet-stream',blob:file};return id;
  }
  function pruneAssets(){
    const used=new Set();
    for(const p of state.plans){
      if(p.assetId)used.add(p.assetId);if(p.previewAssetId)used.add(p.previewAssetId);
      for(const a of p.annotations){if(a.assetId)used.add(a.assetId);if(a.displayAssetId)used.add(a.displayAssetId)}
    }
    for(const id of Object.keys(assets))if(!used.has(id)){
      if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.delete(id);delete assets[id];
    }
  }
  function dbOpen(){
    return new Promise((resolve,reject)=>{
      if(!('indexedDB' in window)){reject(Error('无法使用本机存储'));return}
      const req=indexedDB.open('spatial-studio-local',1);
      req.onupgradeneeded=()=>{req.result.createObjectStore('projects',{keyPath:'id'});req.result.createObjectStore('settings')};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(Error('本机存储被占用'));
    });
  }
  function dbGet(store,key){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readonly'),s=tx.objectStore(store),r=key===undefined?s.getAll():s.get(key);
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
  }
  function dbDelete(store,key){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite');tx.objectStore(store).delete(key);
      tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  }
  function status(text,ok=true){
    $('save-status').innerHTML='<span class="status-dot" style="background:'+(ok?'#349468':'#b98246')+'"></span>'+esc(text);
  }
  async function saveNow(){
    clearTimeout(saveTimer);const serial=++saveSequence;
    if(clearing)return;
    const record={id:state.id,name:state.name,updatedAt:Date.now(),state:clone(state),assets:{...assets}};
    sessionRecords.set(record.id,record);
    if(!db){status('仅保存在当前会话',false);return}
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(['projects','settings'],'readwrite');
        tx.objectStore('projects').put(record);tx.objectStore('settings').put(record.id,'active');
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
      });
      if(serial===saveSequence)status('已保存到本机');
    }catch(e){status('本机保存失败',false);toast('本机空间不足或存储不可用，请导出空间包。')}
  }
  function scheduleSave(){
    status('正在保存');clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,350);
  }
  function installRecord(record){
    history=[];
    for(const url of urls.values())URL.revokeObjectURL(url);
    for(const url of textureUrls.values())URL.revokeObjectURL(url);
    urls.clear();textureUrls.clear();state=record.state;assets=record.assets||{};
    setSelection(plan().annotations[0]?.id?[plan().annotations[0].id]:[]);pending=null;draft=[];mode='select';view='2d';zoom=1;pan={x:0,y:0};
  }
  const scene=createScene($('scene-canvas'),plan,textureUrl,id=>{
    setSelection([id]);renderSide();scheduleSave();
  },z=>{zoom=z;updateZoomLabel()});
  function updateZoomLabel(){$('zoom-value').textContent=Math.round(zoom*100)+'%'}
  function updateWorld(){
    const b=fitBox(),cx=b.x+b.w/2,cy=b.y+b.h/2;
    $('plan-svg').setAttribute('viewBox',[b.x,b.y,b.w,b.h].join(' '));
    $('world').setAttribute('transform','translate('+pan.x+' '+pan.y+') translate('+cx+' '+cy+') scale('+zoom+') translate('+(-cx)+' '+(-cy)+')');
    updateZoomLabel();
  }
  function renderPlan(){
    const p=plan();$('plan-content').innerHTML='';
    if(p.kind==='sample'&&textureUrls.has(p.id)){URL.revokeObjectURL(textureUrls.get(p.id));textureUrls.delete(p.id)}
    if(p.kind==='sample')$('plan-content').innerHTML=Sample.architectureFor(p)+Sample.dimensions;
    else if(p.kind==='cad')$('plan-content').innerHTML=cadMarkup(p);
    else if(p.kind==='image'){
      const image=document.createElementNS('http://www.w3.org/2000/svg','image');
      image.setAttribute('href',assetUrl(p.previewAssetId||p.assetId));image.setAttribute('width',p.width);image.setAttribute('height',p.height);
      image.setAttribute('preserveAspectRatio','none');$('plan-content').append(image);
    }else{
      $('plan-content').innerHTML='<rect x="1" y="1" width="'+(p.width-2)+'" height="'+(p.height-2)+'" fill="#fbfcf6" stroke="#bdcbbd" stroke-width="2" stroke-dasharray="8 6"/><text x="'+(p.width/2)+'" y="'+(p.height/2)+'" text-anchor="middle" fill="#8a998a" font-size="20">导入平面图或绘制墙体</text>';
    }
    updateWorld();renderOverlay();
  }
  function cameraGeometry(a){
    const t=rad(a.yaw),r=a.range||100,half=r*Math.tan(rad((a.fov||60)/2));
    const dir={x:Math.cos(t),y:Math.sin(t)},side={x:-dir.y,y:dir.x},p=a.position;
    const center={x:p.x+dir.x*r,y:p.y+dir.y*r};
    const near={x:p.x+dir.x*r*.24,y:p.y+dir.y*r*.24};
    return {center,left:{x:center.x+side.x*half,y:center.y+side.y*half},right:{x:center.x-side.x*half,y:center.y-side.y*half},
      nearLeft:{x:near.x+side.x*half*.24,y:near.y+side.y*half*.24},nearRight:{x:near.x-side.x*half*.24,y:near.y-side.y*half*.24}};
  }
  const pointStr=pts=>pts.map(p=>p.x+','+p.y).join(' ');
  function badge(x,y,code,color,u){
    const w=38*u,h=21*u;
    return '<g transform="translate('+x+' '+y+')" pointer-events="none"><rect width="'+w+'" height="'+h+'" rx="'+(5*u)+'" fill="#fff" stroke="'+color+'" stroke-width="'+(1.3*u)+'"/><text x="'+(w/2)+'" y="'+(14.5*u)+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+(10.5*u)+'" font-weight="700" fill="'+color+'">'+esc(code)+'</text></g>';
  }
  function photoMarkup(a,active,u){
    const p=a.position,g=cameraGeometry(a),c='#247753',r=12*u;
    let h='<g data-ann="'+esc(a.id)+'">';
    h+='<polygon points="'+pointStr([p,g.left,g.right])+'" fill="#459568" fill-opacity="'+(active?.17:.085)+'" stroke="'+c+'" stroke-opacity="'+(active?.85:.48)+'" stroke-width="'+((active?1.8:1.2)*u)+'"'+(active?' data-handle="move"':'')+'/>';
    if(active){
      h+='<polygon data-handle="move" points="'+pointStr([g.nearLeft,g.left,g.right,g.nearRight])+'" fill="#459568" fill-opacity=".08" stroke="'+c+'" stroke-width="'+(1.5*u)+'" stroke-dasharray="'+(5*u)+' '+(4*u)+'"/>';
      h+='<line x1="'+g.left.x+'" y1="'+g.left.y+'" x2="'+g.right.x+'" y2="'+g.right.y+'" stroke="'+c+'" stroke-width="'+(2*u)+'" stroke-dasharray="'+(5*u)+' '+(4*u)+'"/>';
      h+='<circle data-handle="aim" cx="'+g.center.x+'" cy="'+g.center.y+'" r="'+(5*u)+'" fill="#fff" stroke="'+c+'" stroke-width="'+(2*u)+'"/>';
      h+='<rect data-handle="fov" x="'+(g.left.x-5*u)+'" y="'+(g.left.y-5*u)+'" width="'+(10*u)+'" height="'+(10*u)+'" rx="'+(2*u)+'" fill="#fff" stroke="'+c+'" stroke-width="'+(2*u)+'"/>';
      h+='<circle cx="'+g.right.x+'" cy="'+g.right.y+'" r="'+(3*u)+'" fill="#fff" stroke="'+c+'" stroke-width="'+(1.5*u)+'"/>';
    }
    h+='<circle data-handle="move" cx="'+p.x+'" cy="'+p.y+'" r="'+r+'" fill="'+c+'" stroke="#fff" stroke-width="'+(2.8*u)+'"/>';
    h+='<g transform="translate('+p.x+' '+p.y+') scale('+u+')" pointer-events="none" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"><path d="M-6-3h3l1.5-2h4L4-3h2v8H-6z"/><circle cy="1" r="2.5"/></g>';
    h+=badge(p.x+14*u,p.y+6*u,a.code,c,u)+'</g>';return h;
  }
  function videoMarkup(a,active,u){
    if(!a.points.length)return '';
    const c='#b56432',pts=a.points,first=pts[0],last=pts[pts.length-1];
    let h='<g data-ann="'+esc(a.id)+'"><polyline points="'+pointStr(pts)+'" fill="none" stroke="#fff" stroke-width="'+(7*u)+'" stroke-linejoin="round" stroke-linecap="round"/>';
    h+='<polyline data-handle="move" points="'+pointStr(pts)+'" fill="none" stroke="'+c+'" stroke-width="'+((active?3.8:3)*u)+'" stroke-linejoin="round" stroke-linecap="round"/>';
    pts.forEach((p,i)=>{
      if(active||i===0||i===pts.length-1)h+='<circle '+(active?'data-handle="vertex" data-index="'+i+'"':'')+' cx="'+p.x+'" cy="'+p.y+'" r="'+((i===0||i===pts.length-1?6:4)*u)+'" fill="'+(i===0?c:'#fff')+'" stroke="'+c+'" stroke-width="'+(2*u)+'"/>';
    });
    h+=badge(first.x-17*u,first.y+11*u,a.code,c,u)+'</g>';return h;
  }
  function renderOverlay(){
    const p=plan(),u=unit(),selectedWall=wall();
    $('wall-overlay').innerHTML=p.walls.map(w=>{
      const active=isSelected(w.id),primary=w.id===selectedId,th=(w.thickness||.16)/p.metersPerUnit;
      const visible=active||mode==='wall'||p.kind!=='sample'||!w.id.startsWith('wall-demo-');
      const line='<line data-wall="'+esc(w.id)+'" x1="'+w.a.x+'" y1="'+w.a.y+'" x2="'+w.b.x+'" y2="'+w.b.y+'" stroke="'+(active?'#2b8057':visible?'#718a73':'transparent')+'" stroke-opacity="'+(active?.8:visible?.45:1)+'" stroke-width="'+(visible?Math.max(th,3*u):Math.max(th,8*u))+'" stroke-linecap="butt" pointer-events="stroke"/>';
      if(!primary)return line;
      const handles=['a','b'].map(k=>'<circle data-wall="'+esc(w.id)+'" data-wall-handle="'+k+'" cx="'+w[k].x+'" cy="'+w[k].y+'" r="'+(5*u)+'" fill="white" stroke="#247753" stroke-width="'+(2*u)+'"/>').join('');
      const mx=(w.a.x+w.b.x)/2,my=(w.a.y+w.b.y)/2,dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,len=Math.hypot(dx,dy)||1;
      const off=Math.max(th/2,6*u)+11*u,nx=-dy/len,ny=dx/len,delX=mx+nx*off,delY=my+ny*off;
      const del='<g data-wall-delete="'+esc(w.id)+'" transform="translate('+delX+' '+delY+')" style="cursor:pointer"><circle r="'+(8*u)+'" fill="#b3443b" stroke="#fff" stroke-width="'+(1.5*u)+'"/><path d="M'+(-3*u)+' '+(-3*u)+'L'+(3*u)+' '+(3*u)+'M'+(3*u)+' '+(-3*u)+'L'+(-3*u)+' '+(3*u)+'" fill="none" stroke="#fff" stroke-width="'+(1.6*u)+'" stroke-linecap="round"/></g>';
      return line+handles+del;
    }).join('');
    const ordered=p.annotations.filter(a=>!isSelected(a.id)).concat(p.annotations.filter(a=>isSelected(a.id)));
    $('annotation-overlay').innerHTML=ordered.map(a=>a.type==='photo'?photoMarkup(a,isSelected(a.id),u):videoMarkup(a,isSelected(a.id),u)).join('');
    renderDraft();
  }
  function renderDraft(){
    if(drag?.type==='marquee'){
      const u=unit(),s=drag.start,c=drag.current||s,x=Math.min(s.x,c.x),y=Math.min(s.y,c.y),w=Math.abs(c.x-s.x),h=Math.abs(c.y-s.y);
      $('draft-overlay').innerHTML='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#247753" fill-opacity=".08" stroke="#247753" stroke-width="'+(1.5*u)+'" stroke-dasharray="'+(6*u)+' '+(4*u)+'" pointer-events="none"/>';
      return;
    }
    if(mode==='detect'){
      const u=unit();
      $('draft-overlay').innerHTML=candidates.map((c,i)=>
        '<line data-candidate="'+i+'" x1="'+c.a.x+'" y1="'+c.a.y+'" x2="'+c.b.x+'" y2="'+c.b.y+'" stroke="'+(c.enabled?'#25805a':'#9da89e')+'" stroke-width="'+(8*u)+'" stroke-opacity="'+(c.enabled ? .8 : .4)+'" stroke-dasharray="'+(7*u)+' '+(3*u)+'" stroke-linecap="round" pointer-events="stroke"/>'
      ).join('');
      return;
    }
    const u=unit(),pts=draft.slice();
    if(hover&&pts.length&&['wall','video','reroute','calibrate'].includes(mode))pts.push(hover);
    let html='';
    if(pts.length){
      html='<polyline points="'+pointStr(pts)+'" fill="none" stroke="'+(mode==='video'||mode==='reroute'?'#b56432':'#247753')+'" stroke-width="'+(3*u)+'" stroke-dasharray="'+(6*u)+' '+(4*u)+'" stroke-linejoin="round"/>';
      for(const p of draft)html+='<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(5*u)+'" fill="#fff" stroke="#247753" stroke-width="'+(2*u)+'"/>';
    }
    $('draft-overlay').innerHTML=html;
  }
  function updateSelectionBar(){
    const bar=$('selection-bar'),n=selectedIds.size;
    const show=n>0&&['select','pan'].includes(mode);
    bar.hidden=!show;
    if(show)$('selection-count').textContent='已选择 '+n+' 项';
  }
  function renderSide(){
    const p=plan();$('project-name').textContent=state.name;$('surface-name').textContent=view==='3d'?'三维模型':p.name;
    $('plan-count').textContent=state.plans.length;$('annotation-count').textContent=p.annotations.length;
    $('plan-list').innerHTML=state.plans.map(q=>{
      let thumb=q.kind==='sample'?'<svg viewBox="110 95 780 510">'+Sample.architectureFor(q)+'</svg>':
        q.kind==='cad'?'<svg viewBox="0 0 '+q.width+' '+q.height+'">'+cadMarkup(q)+'</svg>':
        q.kind==='image'?'<img alt="" src="'+esc(assetUrl(q.previewAssetId||q.assetId))+'">':icon('layers');
      const detail=q.kind==='sample'?'示例图纸 · 2D':q.kind==='cad'?(q.sourceFormat==='DWG'?'DWG · 矢量图':'DXF · 矢量图'):q.kind==='image'?(q.sourceFormat==='PDF'?'PDF 平面图':'图片平面图'):'空白画布';
      return '<button class="plan-row '+(q.id===p.id?'selected':'')+'" data-plan="'+esc(q.id)+'"><span class="plan-thumb">'+thumb+'</span><span class="row-copy"><strong>'+esc(q.name)+'</strong><small>'+detail+'</small></span>'+(q.id===p.id?'<span class="active-badge">使用中</span>':'')+'</button>';
    }).join('');
    $('annotation-list').innerHTML=p.annotations.length?p.annotations.map(a=>{
      const picture=a.type==='photo'&&(a.assetId||a.sample)&&isSelected(a.id);
      const thumb=picture?(a.assetId?'<img alt="" src="'+esc(assetUrl(a.displayAssetId||a.assetId))+'">':Sample.roomArt)+icon('camera') : icon(a.type==='photo'?'camera':'video');
      return '<button class="annotation-row '+(isSelected(a.id)?'selected':'')+'" data-select="'+esc(a.id)+'"><span class="type-icon '+a.type+(picture?' has-image':'')+'">'+thumb+'</span><span class="row-copy"><strong>'+esc(a.name)+'</strong><small>'+(a.type==='photo'?'照片 · 视角标注':'视频 · 拍摄轨迹')+'</small></span><span class="row-code">'+esc(a.code)+'</span></button>';
    }).join(''):'<div class="empty">添加照片或视频后，在平面图上标注拍摄位置。</div>';
    updateHint();
    renderInspector();
    updateSelectionBar();
  }
  function field(label,prop,value,kind='text',extra=''){
    const control=kind==='textarea'?'<textarea data-prop="'+prop+'" '+extra+'>'+esc(value)+'</textarea>':
      '<input data-prop="'+prop+'" type="'+kind+'" value="'+esc(value)+'" '+extra+'>';
    return '<div class="field"><label>'+esc(label)+'</label>'+control+'</div>';
  }
  function slider(label,prop,value,min,max,unitText){
    return '<div class="field"><div class="range-head"><label>'+label+'</label><output id="out-'+prop+'">'+Math.round(value)+unitText+'</output></div><input type="range" data-prop="'+prop+'" min="'+min+'" max="'+max+'" step="1" value="'+Math.round(value)+'"></div>';
  }
  function renderInspector(){
    const a=annotation(),w=wall(),root=$('inspector');
    if(selectedIds.size>1){
      const walls=plan().walls.filter(x=>selectedIds.has(x.id)).length,ann=plan().annotations.filter(x=>selectedIds.has(x.id)).length;
      root.innerHTML='<div class="inspector-title"><span>'+icon('edit',true)+'已选择 '+selectedIds.size+' 项</span></div>'+
        '<p class="empty">墙体 '+walls+' 项 · 标注 '+ann+' 项。可按 Delete 或点击下方按钮删除选中项。</p>'+
        '<div class="inspector-actions"><button class="text-button" data-action="clear-selection">取消选择</button><button class="text-button danger" data-action="remove">'+icon('trash',true)+'删除选中项</button></div>';
      return;
    }
    if(w){
      root.innerHTML='<div class="inspector-title"><span>'+icon('wall',true)+'墙体设置</span></div>'+
        field('墙厚（米）','thickness',w.thickness||.16,'number','min="0.03" max="3" step="0.01"')+
        field('墙高（米）','height',w.height||plan().wallHeight,'number','min="0.1" max="30" step="0.1"')+
        '<div class="inspector-actions"><button class="text-button danger" data-action="remove">'+icon('trash',true)+'删除墙体</button></div>';
      return;
    }
    if(!a){root.innerHTML='<div class="inspector-title"><span>'+icon('edit',true)+'标注详情</span></div><p class="empty">选择图上的标注或墙体进行编辑。</p>';return}
    let preview='';
    if(a.assetId){
      preview=a.type==='photo'?'<img alt="关联照片" src="'+esc(assetUrl(a.displayAssetId||a.assetId))+'"><button data-action="preview">查看照片</button>':
        '<span class="preview-empty">'+icon('video')+'已关联视频</span><button data-action="preview">播放视频</button>';
    }else if(a.type==='photo'&&a.sample){
      preview=Sample.roomArt+'<button data-action="preview">查看示意图</button>';
    }else{
      preview='<span class="preview-empty">'+icon(a.type==='video'?'video':'camera')+(a.sample?'示例轨迹':'尚未关联素材')+'</span>';
    }
    let h='<div class="inspector-title"><span>'+icon(a.type==='photo'?'camera':'route',true)+(a.type==='photo'?'视角设置':'轨迹设置')+'</span><span class="row-code">'+esc(a.code)+'</span></div>'+
      '<div class="preview">'+preview+'</div>'+
      field('标注名称','name',a.name,'text','maxlength="60"');
    if(a.type==='photo'){
      h+=slider('拍摄方向','yaw',angle(a.yaw),0,359,'°')+slider('水平视野','fov',a.fov,15,150,'°')+
        field('范围距离（米）','rangeMeters',Number((a.range*plan().metersPerUnit).toFixed(2)),'number','min="0.05" step="0.05"')+
        field('角度描述','angleDescription',a.angleDescription||'','textarea','placeholder="描述拍摄方向、俯仰或构图"');
    }else{
      h+='<p class="empty">轨迹共 '+a.points.length+' 个点，可在图上拖动节点。</p>'+
        '<div class="inspector-actions"><button class="text-button" data-action="reroute">'+icon('route',true)+'重绘轨迹</button></div>';
    }
    h+=field('备注','notes',a.notes||'','textarea','placeholder="填写空间细节或补充说明"')+
      '<div class="inspector-actions"><button class="text-button" data-action="attach">'+icon('image',true)+(a.assetId?'替换素材':'关联素材')+'</button><button class="text-button danger" data-action="remove">'+icon('trash',true)+'删除标注</button></div>';
    root.innerHTML=h;
  }
  function deleteSelectionNow(){
    const ids=new Set(selectedIds);
    if(!ids.size)return 0;
    pushHistory();
    const total=plan().walls.length+plan().annotations.length;
    plan().walls=plan().walls.filter(x=>!ids.has(x.id));
    plan().annotations=plan().annotations.filter(x=>!ids.has(x.id));
    const removed=total-plan().walls.length-plan().annotations.length;
    setSelection([]);pruneAssets();renderAll();scheduleSave();
    if(removed)toast('已删除 '+removed+' 个对象。');
    return removed;
  }
  function removeSelection(){
    const ids=new Set(selectedIds);
    const walls=plan().walls.filter(x=>ids.has(x.id)),annotations=plan().annotations.filter(x=>ids.has(x.id));
    if(!walls.length&&!annotations.length)return;
    const multi=ids.size>1;
    const title=multi?'删除选中项':(walls.length?'删除墙体':'删除标注');
    const message=multi?'<p>删除选中的 '+ids.size+' 个对象？</p>':'<p>删除选中的'+(walls.length?'墙体':'标注及其关联素材')+'？</p>';
    showModal(title,message+modalActions('删除'),()=>{
      bindModalActions(()=>{
        pushHistory();
        plan().walls=plan().walls.filter(x=>!ids.has(x.id));
        plan().annotations=plan().annotations.filter(x=>!ids.has(x.id));
        setSelection([]);pruneAssets();closeModal();renderAll();scheduleSave();
      });
    });
  }
  function renderMode(){
    const svg=$('plan-svg'),drawing=!['select','pan'].includes(mode);
    svg.classList.toggle('pan-mode',mode==='pan');svg.classList.toggle('draw-mode',drawing);
    document.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('active',b.dataset.tool===mode);b.disabled=view==='3d'});
    document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
    $('find-walls').disabled=mode==='detect';
    $('view-title').textContent=view==='3d'?'三维预览':'平面视图';
    $('plan-svg').toggleAttribute('hidden',view==='3d');$('scene-canvas').hidden=view!=='3d';
    $('mode-banner').hidden=!drawing;
    if(drawing){
      const messages={
        photo:'点击平面图，放置照片拍摄点',
        video:'逐点点击绘制视频轨迹，至少两点',
        reroute:'逐点重绘轨迹，至少两点',
        wall:'逐点绘制墙体，至少两点；点击已有墙体可移动，Delete 可删除',
        calibrate:'点击两个已知距离的点',
        detect:'已选 '+candidates.filter(c=>c.enabled).length+' 条墙线，点击线条可取消'
      };
      $('mode-text').textContent=messages[mode]||'';
      $('mode-undo').hidden=mode==='photo'||mode==='detect'||!draft.length;
      $('mode-finish').hidden=!['video','reroute','wall','detect'].includes(mode);
      $('mode-finish').textContent=mode==='detect'?'采用墙线':'完成';
      $('mode-finish').disabled=mode==='detect'?!candidates.some(c=>c.enabled):draft.length<2;
    }
    $('surface-name').textContent=view==='3d'?'三维模型':plan().name;
    updateHint();
    updateSelectionBar();
    $('scale-label').textContent='比例与墙高';
  }
  function updateHint(){
    const a=annotation(),w=wall();
    $('hint-text').textContent=view==='3d'?'拖动旋转 · 右键拖动平移 · 滚轮缩放':mode==='pan'?'拖动平移平面图 · 右键拖动同样可平移':
      mode==='select'?(w?'拖动墙体移动 · 拖动端点调整 · Delete 删除':a?.type==='photo'?'拖动范围框调整视角 · 滚轮缩放':a?.type==='video'?'拖动节点调整轨迹':'选择标注或墙体进行编辑 · 右键拖动平移 · Ctrl+左键框选'):
      mode==='wall'?'点击图纸添加墙体节点 · 点击已有墙体可移动或删除':'点击图纸添加节点';
  }
  function renderAll(){
    renderMode();renderPlan();renderSide();if(view==='3d')scene.render();
  }
  function changeMode(next){
    mode=next;draft=[];hover=null;drag=null;
    if(next!=='detect')candidates=[];
    if(!['photo','video','reroute'].includes(next))pending=null;
    if(view!=='2d'&&next!=='select'){view='2d';zoom=1;pan={x:0,y:0};updateWorld()}
    renderMode();renderOverlay();
  }
  function selectItem(id,show2d=false){
    setSelection([id]);
    if(show2d&&view==='3d'){view='2d';zoom=1;pan={x:0,y:0};scene.reset();updateWorld()}
    changeMode('select');renderSide();if(view==='3d')scene.render();
  }
  function changeView(next){
    if(next===view)return;
    mode='select';pending=null;draft=[];candidates=[];hover=null;drag=null;view=next;zoom=1;pan={x:0,y:0};scene.reset();
    renderAll();
  }
  function showModal(title,html,setup){
    $('modal-title').textContent=title;$('modal-body').innerHTML=html;
    if(!$('modal').open)$('modal').showModal();
    if(setup)setup();
  }
  const closeModal=()=>$('modal').close();
  const modalActions=(label='保存')=>'<div class="modal-actions"><button class="button quiet" id="modal-cancel">取消</button><button class="button primary" id="modal-confirm">'+label+'</button></div>';
  function bindModalActions(fn){
    $('modal-cancel').onclick=closeModal;$('modal-confirm').onclick=fn;
  }
  function previewMedia(a){
    showModal(a.name,'<div id="media-content"></div>',()=>{
      const target=$('media-content');
      if(a.assetId){
        const media=document.createElement(a.type==='photo'?'img':'video');media.className='modal-media';
        if(a.type==='video')media.controls=true;else media.alt=a.name;
        media.src=assetUrl(a.displayAssetId||a.assetId);target.append(media);
      }else if(a.type==='photo'&&a.sample)target.innerHTML=Sample.roomArt;
      else target.innerHTML='<p>此标注尚未关联素材，可在详情中关联。</p>';
    });
  }
  $('modal-close').onclick=closeModal;
  $('help').onclick=()=>{
    showModal('使用指南','<ol class="guide-list">'+
      '<li><strong>导入图纸</strong><br>在右侧导入 DXF、PDF 或图片，也可以拖入侧边栏。PDF 会渲染第一页作为平面图。DWG 可直接导入，解析失败时可提供备用 DXF、PDF 或图片。</li>'+
      '<li><strong>标注照片</strong><br>添加照片后点击拍摄位置。拖动范围框移动视角，拖动圆形和方形手柄调整方向、距离与视野。</li>'+
      '<li><strong>标注视频</strong><br>添加视频后沿拍摄路线逐点点击，点击完成。选中轨迹后可拖动节点。</li>'+
      '<li><strong>建立三维空间</strong><br>使用画墙工具沿墙体点击，完成后切换到 3D。选中墙体后可拖动墙体移动、拖动端点调整位置，点击墙体旁的红色 × 或按 Delete 键可删除。按住 Ctrl 再用左键拖动可框选多个墙体或标注，按 Delete 或 Backspace（退格键）批量删除，也可点击画布上方的删除按钮。滚轮缩放视图，右键拖动平移；3D 视图中拖动旋转、右键拖动平移。可在比例与墙高中校准实际距离和墙高。DXF 中名称含 wall 或墙的图层会尝试生成墙体。</li>'+
      '<li><strong>保存与导出</strong><br>项目自动保存在当前浏览器。按 Ctrl+Z 可撤销上一步操作（最多 20 步），例如移动墙体、删除对象或修改标注。在“打开项目”中可删除本机保存的项目。导出空间包可保留素材并继续编辑，也可单独导出模型或 AI 空间数据。</li>'+
      '</ol><div class="modal-actions"><button class="button quiet" id="guide-license">组件许可</button><button class="button primary" id="guide-done">开始使用</button></div>',()=>{$('guide-done').onclick=closeModal;$('guide-license').onclick=()=>showModal('组件许可','<p>DWG 解析使用 LibreDWG，按 GPL-3.0 发布。</p><pre class="license-text">'+esc(globalThis.SpatialDwgLicense||'')+'</pre>')});
  };
  $('modal').addEventListener('close',()=>{
    const v=$('modal-body').querySelector('video');if(v){v.pause();v.removeAttribute('src')}
  });
  $('plan-list').addEventListener('click',e=>{
    const b=e.target.closest('[data-plan]');if(!b||b.dataset.plan===plan().id)return;
    history=[];
    state.activePlanId=b.dataset.plan;setSelection(plan().annotations[0]?.id?[plan().annotations[0].id]:[]);
    view='2d';zoom=1;pan={x:0,y:0};mode='select';pending=null;draft=[];hover=null;scene.reset();renderAll();scheduleSave();
  });
  $('annotation-list').addEventListener('click',e=>{
    const b=e.target.closest('[data-select]');if(b)selectItem(b.dataset.select,true);
  });
  $('inspector').addEventListener('focusin',e=>{if(e.target.matches('input,textarea,select'))inspectorEditSnapshot=true});
  $('inspector').addEventListener('input',e=>{
    const prop=e.target.dataset.prop;if(!prop)return;
    if(inspectorEditSnapshot){pushHistory();inspectorEditSnapshot=false}
    const a=annotation(),w=wall(),v=e.target.value;
    if(a){
      if(prop==='yaw'||prop==='fov'){a[prop]=Number(v);$('out-'+prop).textContent=Math.round(Number(v))+'°'}
      else if(prop==='rangeMeters'){
        const n=Number(v);if(!n||n<.05)return;
        a.range=clamp(n/plan().metersPerUnit,5*unit(),Math.max(plan().width,plan().height)*.8);
      }else if(['name','angleDescription','notes'].includes(prop))a[prop]=v;
      if(prop==='name'){
        const row=[...$('annotation-list').querySelectorAll('[data-select]')].find(b=>b.dataset.select===a.id);
        if(row)row.querySelector('strong').textContent=v||'未命名标注';
      }
    }else if(w&&['thickness','height'].includes(prop)){
      const n=Number(v);if(!Number.isFinite(n)||n<=0)return;w[prop]=clamp(n,.03,30);
    }
    if(w&&plan().kind==='sample'&&w.id.startsWith('wall-demo-'))renderPlan();else renderOverlay();
    if(view==='3d')scene.render();scheduleSave();
  });
  $('inspector').addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');if(!b)return;
    const a=annotation(),w=wall(),action=b.dataset.action;
    if(action==='preview'&&a)previewMedia(a);
    if(action==='attach'&&a){replaceId=a.id;$(a.type+'-input').click()}
    if(action==='reroute'&&a){
      pending={type:'reroute',id:a.id};changeMode('reroute');toast('在平面图上逐点绘制新轨迹。');
    }
    if(action==='clear-selection'){setSelection([]);renderOverlay();renderSide();return}
    if(action==='remove')removeSelection();
  });
  document.querySelectorAll('[data-tool]').forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.tool==='wall')toast('逐点点击绘制墙体，完成后点击完成；点击已有墙体可拖动或删除。');
    changeMode(b.dataset.tool);
  }));
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>changeView(b.dataset.view)));
  function coordinate(el,e){
    const p=$('plan-svg').createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    const q=p.matrixTransform(el.getScreenCTM().inverse());return {x:q.x,y:q.y};
  }
  const within=q=>q.x>=0&&q.y>=0&&q.x<=plan().width&&q.y<=plan().height;
  const bound=q=>({x:clamp(q.x,0,plan().width),y:clamp(q.y,0,plan().height)});
  function nextCode(type){
    const prefix=type==='photo'?'P':'V';
    const n=Math.max(0,...plan().annotations.filter(a=>a.type===type).map(a=>Number(a.code.slice(1))||0))+1;
    return prefix+String(n).padStart(2,'0');
  }
  function placePhoto(q){
    pushHistory();
    const p=plan(),code=nextCode('photo'),file=pending.file;
    const a={id:uid(),code,type:'photo',name:file.name.replace(/\.[^.]+$/,'')||code,assetId:addAsset(file),
      position:q,yaw:315,fov:60,range:Math.max(p.width,p.height)*.14,angleDescription:'',notes:''};
    if(pending.displayFile&&pending.displayFile!==file)a.displayAssetId=addAsset(pending.displayFile);
    p.annotations.push(a);setSelection([a.id]);changeMode('select');renderSide();scheduleSave();toast('照片已标注，可拖动范围框调整视角 · 滚轮缩放。');
  }
  function finishDraft(){
    if(draft.length<2)return;
    pushHistory();
    const p=plan();
    if(mode==='wall'){
      let last=null;
      for(let i=1;i<draft.length;i++){
        if(Math.hypot(draft[i].x-draft[i-1].x,draft[i].y-draft[i-1].y)<1)continue;
        last={id:uid(),a:draft[i-1],b:draft[i],thickness:.16};p.walls.push(last);
      }
      if(last)setSelection([last.id]);
      changeMode('select');renderSide();scheduleSave();toast('墙体已添加，可在三维预览中查看。');return;
    }
    if(mode==='reroute'){
      const a=p.annotations.find(x=>x.id===pending.id);if(a)a.points=draft.slice();
      changeMode('select');renderSide();scheduleSave();toast('轨迹已更新。');return;
    }
    if(mode==='video'){
      const file=pending.file,code=nextCode('video');
      const a={id:uid(),code,type:'video',name:file.name.replace(/\.[^.]+$/,'')||code,assetId:addAsset(file),points:draft.slice(),notes:''};
      p.annotations.push(a);setSelection([a.id]);changeMode('select');renderSide();scheduleSave();toast('视频轨迹已保存。');
    }
  }
  function calibrate(points){
    const length=Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y);
    changeMode('select');
    if(length<1){toast('请选择两个不同的点。');return}
    showModal('校准平面比例','<p>输入刚才两点之间的实际距离。</p><div class="modal-field"><label for="known-distance">实际距离（米）</label><input id="known-distance" type="number" min="0.01" step="any" value="'+Number((length*plan().metersPerUnit).toFixed(3))+'"></div>'+modalActions('校准'),()=>{
      bindModalActions(()=>{
        const n=Number($('known-distance').value);if(!Number.isFinite(n)||n<=0){$('known-distance').focus();return}
        pushHistory();
        plan().metersPerUnit=n/length;closeModal();renderAll();scheduleSave();toast('空间比例已校准。');
      });
    });
  }
  const svg=$('plan-svg');
  svg.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.button!==1&&e.button!==2)return;
    if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur?.();
    if(mode==='detect'&&e.button===0){
      const hit=e.target.closest('[data-candidate]');
      if(hit){const c=candidates[Number(hit.dataset.candidate)];if(c)c.enabled=!c.enabled;renderMode();renderDraft()}
      return;
    }
    const q=coordinate($('world'),e);
    if(e.button===0&&(e.ctrlKey||e.metaKey)&&!['photo','video','reroute','calibrate','detect'].includes(mode)&&(mode!=='wall'||!draft.length)){
      e.preventDefault();setSelection([]);
      drag={type:'marquee',start:bound(q),current:bound(q)};
      svg.setPointerCapture(e.pointerId);renderOverlay();return;
    }
    if(mode==='pan'||e.button===1||e.button===2){
      e.preventDefault();drag={type:'pan',start:coordinate(svg,e),pan:{...pan}};svg.setPointerCapture(e.pointerId);return;
    }
    const wallDelete=e.target.closest('[data-wall-delete]');
    if(wallDelete&&(mode==='select'||mode==='wall')){
      e.preventDefault();
      const target=plan().walls.find(x=>x.id===wallDelete.dataset.wallDelete);
      if(target){setSelection([target.id]);renderOverlay();renderSide();removeSelection()}
      return;
    }
    const wallHit=e.target.closest('[data-wall]');
    const wallEditing=!!wallHit&&(mode==='select'||(mode==='wall'&&!draft.length));
    if(!['select','pan'].includes(mode)&&!wallEditing){
      if(!within(q)||e.button!==0)return;
      e.preventDefault();
      if(mode==='photo'&&pending){placePhoto(bound(q));return}
      if(draft.length&&Math.hypot(q.x-draft[draft.length-1].x,q.y-draft[draft.length-1].y)<4*unit())return;
      draft.push(bound(q));hover=null;
      if(mode==='calibrate'&&draft.length===2){calibrate(draft.slice());return}
      renderMode();renderDraft();return;
    }
    const hit=e.target.closest('[data-ann]'),wh=wallHit;
    if(!hit&&!wh){setSelection([]);renderOverlay();renderSide();return}
    e.preventDefault();
    const id=hit?hit.dataset.ann:wh.dataset.wall;
    const handle=e.target.closest('[data-handle]'),whandle=e.target.closest('[data-wall-handle]');
    if(mode==='wall'){setSelection([id]);renderOverlay();renderSide()}
    else selectItem(id);
    const item=annotation()||wall();if(!item)return;
    drag={type:hit?(handle?.dataset.handle||'move'):(whandle?.dataset.wallHandle||'wall-move'),
      index:handle?Number(handle.dataset.index):0,start:q,base:clone(item),id};
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove',e=>{
    if(drag?.type==='pan'){
      const q=coordinate(svg,e);pan={x:drag.pan.x+q.x-drag.start.x,y:drag.pan.y+q.y-drag.start.y};updateWorld();return;
    }
    const q=coordinate($('world'),e);
    if(drag?.type==='marquee'){drag.current=bound(q);renderDraft();return}
    if(drag){
      const dx=q.x-drag.start.x,dy=q.y-drag.start.y,b=drag.base,a=annotation(),w=wall();
      if(!drag.historyPushed&&((a&&a.id===drag.id)||(w&&w.id===drag.id))){pushHistory();drag.historyPushed=true}
      if(a&&a.id===drag.id){
        if(drag.type==='aim'){
          a.yaw=angle(Math.atan2(q.y-a.position.y,q.x-a.position.x)*180/Math.PI);
          a.range=clamp(Math.hypot(q.x-a.position.x,q.y-a.position.y),25*unit(),Math.max(plan().width,plan().height)*.8);
        }else if(drag.type==='fov'){
          const t=Math.atan2(q.y-a.position.y,q.x-a.position.x)*180/Math.PI;
          a.fov=clamp(Math.abs(signed(t-a.yaw))*2,15,150);
        }else if(drag.type==='vertex'){
          a.points[drag.index]=bound(q);
        }else if(a.type==='photo')a.position=bound({x:b.position.x+dx,y:b.position.y+dy});
        else{
          const xs=b.points.map(p=>p.x),ys=b.points.map(p=>p.y);
          const mx=clamp(dx,-Math.min(...xs),plan().width-Math.max(...xs)),my=clamp(dy,-Math.min(...ys),plan().height-Math.max(...ys));
          a.points=b.points.map(p=>({x:p.x+mx,y:p.y+my}));
        }
      }else if(w&&w.id===drag.id){
        if(drag.type==='a'||drag.type==='b')w[drag.type]=bound(q);
        else{
          const mx=clamp(dx,-Math.min(b.a.x,b.b.x),plan().width-Math.max(b.a.x,b.b.x));
          const my=clamp(dy,-Math.min(b.a.y,b.b.y),plan().height-Math.max(b.a.y,b.b.y));
          w.a={x:b.a.x+mx,y:b.a.y+my};w.b={x:b.b.x+mx,y:b.b.y+my};
        }
      }
      if(w&&w.id===drag.id&&plan().kind==='sample'&&w.id.startsWith('wall-demo-'))renderPlan();else renderOverlay();
      return;
    }
    if(draft.length){hover=bound(q);renderDraft()}
  });
  function segmentHitsRect(a,b,r){
    let t0=0,t1=1;const dx=b.x-a.x,dy=b.y-a.y;
    const p=[-dx,dx,-dy,dy],q=[a.x-r.x,r.x+r.w-a.x,a.y-r.y,r.y+r.h-a.y];
    for(let i=0;i<4;i++){
      if(p[i]===0){if(q[i]<0)return false}
      else{
        const t=q[i]/p[i];
        if(p[i]<0){if(t>t1)return false;if(t>t0)t0=t}
        else{if(t<t0)return false;if(t<t1)t1=t}
      }
    }
    return true;
  }
  function finishMarquee(){
    const s=drag.start,c=drag.current||drag.start;
    const r={x:Math.min(s.x,c.x),y:Math.min(s.y,c.y),w:Math.abs(c.x-s.x),h:Math.abs(c.y-s.y)};
    const p=plan(),ids=[],inside=q=>q.x>=r.x&&q.x<=r.x+r.w&&q.y>=r.y&&q.y<=r.y+r.h;
    const boxed=r.w>2*unit()||r.h>2*unit();
    if(boxed){
      for(const w of p.walls)if(segmentHitsRect(w.a,w.b,r))ids.push(w.id);
      for(const a of p.annotations){
        if(a.type==='photo'){if(a.position&&inside(a.position))ids.push(a.id)}
        else if(a.points?.length&&(a.points.some(inside)||a.points.some((q,i)=>i&&segmentHitsRect(a.points[i-1],q,r))))ids.push(a.id);
      }
    }
    if(mode!=='select')changeMode('select');
    setSelection(ids);
    if(ids.length)toast('已框选 '+ids.length+' 个对象。');
    else if(boxed)toast('框选范围内没有对象。');
  }
  function endDrag(e){
    if(drag?.type==='marquee'){
      if(e?.type==='pointerup')finishMarquee();
      drag=null;renderOverlay();renderSide();
      return;
    }
    if(drag&&drag.type!=='pan'){renderInspector();scheduleSave()}
    drag=null;
  }
  svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag);
  svg.addEventListener('dblclick',e=>{
    if(['video','reroute','wall'].includes(mode)&&draft.length>=2){e.preventDefault();finishDraft()}
  });
  $('mode-undo').onclick=()=>{draft.pop();hover=null;renderMode();renderDraft()};
  $('mode-finish').onclick=()=>{
    if(mode==='detect'){
      if(candidates.some(c=>c.enabled))pushHistory();
      let last=null;
      for(const c of candidates)if(c.enabled){last={id:uid(),a:c.a,b:c.b,thickness:c.thickness};plan().walls.push(last)}
      if(last)setSelection([last.id]);
      changeMode('select');renderSide();scheduleSave();toast('选中的墙线已加入模型。');
    }else finishDraft();
  };
  $('mode-cancel').onclick=()=>{changeMode('select');renderSide()};
  function setZoom(next,anchor){
    next=clamp(next,.35,view==='3d'?5:200);
    if(view==='3d'){zoom=next;scene.setZoom(next);updateZoomLabel();return}
    if(anchor){
      const b=fitBox(),cx=b.x+b.w/2,cy=b.y+b.h/2;
      pan={x:anchor.x-cx-(anchor.x-cx-pan.x)/zoom*next,y:anchor.y-cy-(anchor.y-cy-pan.y)/zoom*next};
    }
    zoom=next;updateWorld();
  }
  svg.addEventListener('wheel',e=>{
    e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.001),coordinate(svg,e));
  },{passive:false});
  svg.addEventListener('contextmenu',e=>e.preventDefault());
  $('zoom-in').onclick=()=>setZoom(zoom*1.22);
  $('zoom-out').onclick=()=>setZoom(zoom/1.22);
  $('fit-view').onclick=()=>{zoom=1;pan={x:0,y:0};updateWorld();if(view==='3d')scene.reset()};
  $('scale-settings').onclick=()=>{
    const p=plan();
    showModal('比例与墙高',
      '<p>设置平面图的实际比例与默认墙高。已有墙体可在选中后单独调整。</p>'+
      '<div class="modal-field"><label for="mm-unit">每个图纸坐标单位对应的毫米数</label><input id="mm-unit" type="number" min="0.00001" step="any" value="'+Number((p.metersPerUnit*1000).toFixed(6))+'"></div>'+
      '<div class="modal-field"><label for="wall-height">默认墙高（米）</label><input id="wall-height" type="number" min="0.1" max="30" step="0.1" value="'+p.wallHeight+'"></div>'+
      '<button id="calibrate" class="mini-button">'+icon('ruler',true)+'用图上两点校准</button>'+modalActions(),()=>{
        $('calibrate').onclick=()=>{closeModal();changeMode('calibrate')};
        bindModalActions(()=>{
          const mm=Number($('mm-unit').value),h=Number($('wall-height').value);
          if(!Number.isFinite(mm)||mm<=0||!Number.isFinite(h)||h<.1||h>30)return;
          pushHistory();
          p.metersPerUnit=mm/1000;p.wallHeight=h;closeModal();renderAll();scheduleSave();
        });
      });
  };
  function overlapsWall(line,existing,p){
    const dx=line.b.x-line.a.x,dy=line.b.y-line.a.y,len=Math.hypot(dx,dy);
    const ex=existing.b.x-existing.a.x,ey=existing.b.y-existing.a.y,elen=Math.hypot(ex,ey);
    if(!len||!elen||Math.abs(dx*ey-dy*ex)/(len*elen)>.1)return false;
    const mx=(line.a.x+line.b.x)/2-existing.a.x,my=(line.a.y+line.b.y)/2-existing.a.y;
    const t=(mx*ex+my*ey)/(elen*elen),distance=Math.abs(mx*ey-my*ex)/elen;
    return t>=-.1&&t<=1.1&&distance<Math.max(4*unit(),(existing.thickness||.16)/p.metersPerUnit);
  }
  $('find-walls').onclick=()=>{
    const p=plan();
    showModal('从平面图提取墙线','<p>提取横向和纵向长线。预览中可以点击线条取消选择，再将选中的线加入三维模型。</p>'+
      '<div class="modal-field"><label for="min-line">最短线长占图纸宽或高的比例 <output id="min-line-value">12%</output></label>'+
      '<input id="min-line" type="range" min="5" max="30" value="12"></div>'+modalActions('提取'),()=>{
        $('min-line').oninput=e=>{$('min-line-value').textContent=e.target.value+'%'};
        bindModalActions(async()=>{
          const b=$('modal-confirm');b.disabled=true;b.textContent='正在提取';
          try{
            const lines=await WallFinder.find(textureUrl(p),p.width,p.height,p.metersPerUnit,Number($('min-line').value));
            if(!$('modal').open||plan().id!==p.id)return;
            const fresh=lines.filter(l=>!p.walls.some(w=>overlapsWall(l,w,p)));
            if(!fresh.length){b.disabled=false;b.textContent='提取';toast('没有发现新的长线，可降低最短线长或手动画墙。');return}
            closeModal();changeView('2d');candidates=fresh.map(l=>({...l,enabled:true}));changeMode('detect');renderDraft();
          }catch(err){toast(err.message||'无法提取墙线。');b.disabled=false;b.textContent='提取'}
        });
      });
  };
  document.addEventListener('keydown',e=>{
    if($('modal').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return}
    if(e.key==='Escape'){changeMode('select');renderSide()}
    if(e.key==='Enter'&&['video','reroute','wall'].includes(mode)){e.preventDefault();finishDraft()}
    if((e.key==='Delete'||e.key==='Backspace')&&(mode==='select'||(mode==='wall'&&!draft.length))&&selectedIds.size){e.preventDefault();deleteSelectionNow()}
  });
  const extension=name=>(name.split('.').pop()||'').toLowerCase();
  async function prepareImage(file){
    let display=file;
    if(['tif','tiff'].includes(extension(file.name)))display=await Tiff.preview(file);
    const url=URL.createObjectURL(display);
    try{
      const size=await new Promise((resolve,reject)=>{
        const img=new Image();img.onload=()=>resolve({width:img.naturalWidth,height:img.naturalHeight});
        img.onerror=()=>reject(Error('浏览器无法读取此图片，请转换为 PNG、JPEG 或 WebP。'));img.src=url;
      });
      if(!size.width||!size.height)throw Error('图片尺寸无效。');
      return {display,...size};
    }finally{URL.revokeObjectURL(url)}
  }
  let pdfWorkerUrl=null;
  async function preparePdf(file){
    const lib=globalThis.pdfjsLib;
    if(!lib)throw Error('PDF 解析器未加载。');
    if(!pdfWorkerUrl&&globalThis.SpatialPdfWorkerSource){
      pdfWorkerUrl=URL.createObjectURL(new Blob([globalThis.SpatialPdfWorkerSource],{type:'text/javascript'}));
      lib.GlobalWorkerOptions.workerSrc=pdfWorkerUrl;
    }
    const pdf=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    try{
      const page=await pdf.getPage(1);
      const base=page.getViewport({scale:1});
      const scale=Math.min(3,2400/Math.max(base.width,base.height));
      const viewport=page.getViewport({scale});
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(viewport.width));canvas.height=Math.max(1,Math.round(viewport.height));
      const ctx=canvas.getContext('2d',{alpha:false});
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
      await page.render({canvasContext:ctx,viewport,background:'#ffffff'}).promise;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('PDF 页面渲染失败。');
      const out=new File([blob],file.name.replace(/\.pdf$/i,'')+'.png',{type:'image/png'});
      out.__pdfPages=pdf.numPages;
      return out;
    }finally{try{await pdf.destroy()}catch(e){}}
  }
  async function readCad(file){
    const raw=await file.arrayBuffer();let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw)}
    catch(e){text=new TextDecoder('gb18030').decode(raw)}
    return Cad.parse(text);
  }
  async function convertDwg(file){
    const data=await file.arrayBuffer();
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([globalThis.SpatialDwgWorkerSource],{type:'text/javascript'}));
      let worker;
      try{worker=new Worker(url)}catch(error){URL.revokeObjectURL(url);reject(Error('无法启动 DWG 解析，请使用备用 DXF 或图片。'));return}
      const cleanup=()=>{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url)};
      const timer=setTimeout(()=>{cleanup();reject(Error('DWG 解析超时，请使用备用 DXF 或图片。'))},120000);
      worker.onmessage=event=>{
        cleanup();
        if(!event.data.ok){reject(Error('此 DWG 无法解析，请选择备用 DXF 或图片。'));return}
        resolve(new File([event.data.data],file.name.replace(/\.dwg$/i,'')+'.dxf',{type:'application/dxf'}));
      };
      worker.onerror=()=>{cleanup();reject(Error('DWG 解析失败，请选择备用 DXF 或图片。'))};
      worker.postMessage(data,[data]);
    });
  }
  function openImport(first){
    let source=first||null,preview=null;
    showModal('导入平面图',
      '<p>支持 DXF 矢量图、PDF 与常见图片。DWG 在本机解析，也可选择备用预览。</p>'+
      '<div id="drop-zone" class="drop-zone">'+icon('image')+'<strong id="source-label">选择或拖入平面图</strong><small>DXF、DWG、PDF、PNG、JPEG、WebP、SVG、TIFF 等</small><button class="mini-button" id="choose-source">选择文件</button></div>'+
      '<input id="source-file" type="file" accept=".dxf,.dwg,.pdf,application/pdf,image/*,.tif,.tiff,.heic,.heif" hidden>'+
      '<div id="preview-field" class="modal-field" hidden><label>备用预览（可选）</label><button class="mini-button" id="choose-preview">选择 DXF、PDF 或图片</button><input id="preview-file" type="file" accept=".dxf,.pdf,application/pdf,image/*,.tif,.tiff" hidden><small id="preview-label"></small></div>'+
      modalActions('导入'),()=>{
        const update=()=>{
          $('source-label').textContent=source?source.name:'选择或拖入平面图';
          $('preview-field').hidden=!source||extension(source.name)!=='dwg';
          $('preview-label').textContent=preview?preview.name:'';
          $('modal-confirm').disabled=!source;
        };
        const select=f=>{source=f;preview=null;update()};
        $('choose-source').onclick=()=>$('source-file').click();
        $('source-file').onchange=e=>{if(e.target.files[0])select(e.target.files[0])};
        $('choose-preview').onclick=()=>$('preview-file').click();
        $('preview-file').onchange=e=>{preview=e.target.files[0]||null;update()};
        const zone=$('drop-zone');
        zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag-over')};
        zone.ondragleave=()=>zone.classList.remove('drag-over');
        zone.ondrop=e=>{e.preventDefault();zone.classList.remove('drag-over');if(e.dataTransfer.files[0])select(e.dataTransfer.files[0])};
        bindModalActions(async()=>{
          if(!source)return;
          const button=$('modal-confirm');button.disabled=true;button.textContent='正在导入';
          try{
            let visual=source,pdfPages=0;
            if(extension(source.name)==='dwg')visual=preview||await convertDwg(source);
            if(extension(visual.name)==='pdf'){visual=await preparePdf(visual);pdfPages=visual.__pdfPages||1;}
            
            const ext=extension(visual.name),isCad=ext==='dxf',p={
              id:uid(),name:source.name.replace(/\.[^.]+$/,''),kind:isCad?'cad':'image',sourceFormat:extension(source.name).toUpperCase(),
              metersPerUnit:.01,wallHeight:2.8,walls:[],annotations:[]
            };
            if(isCad){
              const cad=await readCad(visual);p.width=cad.width;p.height=cad.height;p.cadMarkup=cad.markup;
              if(cad.metersPerUnit)p.metersPerUnit=cad.metersPerUnit;
              p.walls=cad.walls.map(w=>({...w,id:uid(),thickness:.16}));
            }else{
              const img=await prepareImage(visual),s=1000/Math.max(img.width,img.height);
              p.width=Math.max(1,Math.round(img.width*s));p.height=Math.max(1,Math.round(img.height*s));
              p._display=img.display;
            }
            p.assetId=addAsset(source);
            if(visual!==source)p.previewAssetId=addAsset(visual);
            if(p._display&&p._display!==visual)p.previewAssetId=addAsset(p._display);
            delete p._display;
            pushHistory();
            state.plans.push(p);state.activePlanId=p.id;setSelection([]);view='2d';mode='select';pending=null;draft=[];zoom=1;pan={x:0,y:0};
            scene.reset();closeModal();renderAll();scheduleSave();
            toast(pdfPages?(pdfPages>1?'PDF 已导入第 1 页（共 '+pdfPages+' 页），可在平面图中继续标注。':'PDF 已导入，可在平面图中继续标注。'):(isCad&&p.walls.length?'图纸与墙体已导入。':'图纸已导入，可在比例设置中校准。'));
          }catch(err){
            toast(err.message||'无法导入此文件。');button.disabled=false;button.textContent='导入';
          }
        });
        update();
      });
  }
  $('import-plan').onclick=()=>openImport();
  const side=document.querySelector('.sidebar');
  side.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});
  side.addEventListener('drop',e=>{
    if(e.dataTransfer.files.length){e.preventDefault();openImport(e.dataTransfer.files[0])}
  });
  $('add-photo').onclick=()=>{replaceId=null;$('photo-input').click()};
  $('add-video').onclick=()=>{replaceId=null;$('video-input').click()};
  async function mediaInput(type,file,replace){
    if(!file)return;
    try{
      const display=type==='photo'?(await prepareImage(file)).display:file;
      if(replace){
        const a=plan().annotations.find(x=>x.id===replace);
        if(!a)return;
        pushHistory();
        a.assetId=addAsset(file);delete a.displayAssetId;delete a.sample;
        if(display!==file)a.displayAssetId=addAsset(display);
        pruneAssets();renderInspector();scheduleSave();toast('素材已更新。');return;
      }
      changeView('2d');pending={type,file,displayFile:display};changeMode(type);
    }catch(err){toast(err.message||'无法读取素材。')}
  }
  for(const type of ['photo','video']){
    $(type+'-input').addEventListener('change',e=>{
      const file=e.target.files[0],replace=replaceId;e.target.value='';replaceId=null;
      mediaInput(type,file,replace);
    });
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  const safeName=s=>(String(s||'空间项目').replace(/[\\/:*?"<>|]/g,'_').trim().slice(0,70)||'空间项目');
  function pathsForAssets(){
    const paths={};
    for(const [id,a] of Object.entries(assets)){
      const ext=extension(a.name);paths[id]='assets/'+id+'.'+(/^[a-z0-9]{1,10}$/.test(ext)?ext:'bin');
    }
    return paths;
  }
  function contextData(p,paths){
    const u=p.metersPerUnit,metric=q=>({x:Number((q.x*u).toFixed(5)),z:Number((q.y*u).toFixed(5))});
    const image=p.kind==='image'?paths[p.previewAssetId||p.assetId]:p.kind==='blank'?null:'plans/'+p.id+'.svg';
    return {
      schema:'spatial-studio/context',version:1,project:state.name,plan:{name:p.name,image,source:paths[p.assetId]||null,previewSource:paths[p.previewAssetId]||null},
      coordinates:{unit:'meter',origin:'top-left of plan image',x:'right',y:'up in 3D',z:'down on plan',yaw:'clockwise from +x in plan view'},
      model:'model.glb',wallHeightMeters:p.wallHeight,
      walls:p.walls.map(w=>({start:metric(w.a),end:metric(w.b),thicknessMeters:w.thickness||.16,heightMeters:w.height||p.wallHeight})),
      annotations:p.annotations.map(a=>{
        const media=paths[a.assetId]||(a.sample&&a.type==='photo'?'media/示例场景.svg':null);
        const common={id:a.code,type:a.type,name:a.name,notes:a.notes||'',media};
        return a.type==='photo'?{...common,position:metric(a.position),yawDegrees:angle(a.yaw),horizontalFovDegrees:a.fov,rangeMeters:Number((a.range*u).toFixed(4)),angleDescription:a.angleDescription||''}:
          {...common,trajectory:a.points.map(metric)};
      })
    };
  }
  async function exportBundle(){
    const paths=pathsForAssets(),project=clone(state);
    for(const p of project.plans)delete p.cadMarkup;
    const manifest={format:'spatial-studio',version:1,project,assets:Object.entries(assets).map(([id,a])=>({id,name:a.name,type:a.type,path:paths[id]}))};
    const entries=[['project.json',JSON.stringify(manifest,null,2)],['spatial-context.json',JSON.stringify(contextData(plan(),paths),null,2)],['model.glb',Model.glb(plan())]];
    for(const [id,a] of Object.entries(assets))entries.push([paths[id],a.blob]);
    for(const p of state.plans)if(p.kind==='sample'||p.kind==='cad')entries.push(['plans/'+p.id+'.svg',planSvg(p)]);
    if(state.plans.some(p=>p.annotations.some(a=>a.type==='photo'&&a.sample&&!a.assetId)))entries.push(['media/示例场景.svg',Sample.roomArt]);
    return Archive.pack(entries);
  }
  $('export-project').onclick=()=>{
    showModal('导出空间资料',
      '<p>空间包包含所有图纸和素材，以及当前平面图的三维模型与 AI 空间数据。</p>'+
      '<button class="modal-option" id="export-bundle">'+icon('folder')+'<span><strong>完整空间包</strong><small>.spatial · 可重新打开，包含素材、模型和标注</small></span></button>'+
      '<button class="modal-option" id="export-glb">'+icon('cube')+'<span><strong>三维模型</strong><small>.glb · 当前平面图的墙体与地面</small></span></button>'+
      '<button class="modal-option" id="export-json">'+icon('layers')+'<span><strong>AI 空间数据</strong><small>.json · 坐标、视角、轨迹与备注</small></span></button>',()=>{
        $('export-bundle').onclick=async()=>{
          const b=$('export-bundle');b.disabled=true;b.querySelector('strong').textContent='正在打包空间资料';
          try{const blob=await exportBundle();download(blob,safeName(state.name)+'.spatial');closeModal();toast('空间包已导出。')}
          catch(e){toast(e.message||'导出失败。');b.disabled=false;b.querySelector('strong').textContent='完整空间包'}
        };
        $('export-glb').onclick=()=>{download(Model.glb(plan()),safeName(plan().name)+'.glb');closeModal();toast('三维模型已导出。')};
        $('export-json').onclick=()=>{
          download(new Blob([JSON.stringify(contextData(plan(),pathsForAssets()),null,2)],{type:'application/json'}),safeName(plan().name)+'-空间数据.json');
          closeModal();toast('空间数据已导出。');
        };
      });
  };
  const finite=(v,f,min,max)=>Number.isFinite(Number(v))?clamp(Number(v),min,max):f;
  async function readProject(file){
    const files=await Archive.unpack(file),json=files.get('project.json');
    if(!json)throw Error('空间包中缺少项目文件。');
    const m=JSON.parse(await json.text());
    if(m.format!=='spatial-studio'||m.version!==1||!Array.isArray(m.project?.plans)||!m.project.plans.length)throw Error('无法识别此空间项目。');
    const nextAssets={},idMap=new Map();
    for(const d of (m.assets||[]).slice(0,10000)){
      const raw=files.get(d.path);if(!raw)continue;
      const id=uid(),type=String(d.type||'application/octet-stream');
      nextAssets[id]={name:String(d.name||'素材'),type,blob:new Blob([raw],{type})};idMap.set(d.id,id);
    }
    const newPlans=[];let active=null;
    for(const src of m.project.plans.slice(0,500)){
      if(!['sample','cad','image','blank'].includes(src.kind))continue;
      const p={id:uid(),name:String(src.name||'平面图').slice(0,100),kind:src.kind,sourceFormat:String(src.sourceFormat||''),
        width:finite(src.width,1000,1,100000),height:finite(src.height,650,1,100000),
        metersPerUnit:finite(src.metersPerUnit,.01,.0000001,10000),wallHeight:finite(src.wallHeight,2.8,.1,30),
        assetId:idMap.get(src.assetId),previewAssetId:idMap.get(src.previewAssetId),walls:[],annotations:[]};
      if(p.kind==='sample'){p.width=1000;p.height=650}
      if(p.kind==='cad'){
        const source=nextAssets[p.previewAssetId||p.assetId];if(!source)throw Error('空间包缺少 CAD 图纸。');
        const cad=await readCad(source.blob);p.cadMarkup=cad.markup;p.width=cad.width;p.height=cad.height;
      }
      if(p.kind==='image'&&!nextAssets[p.previewAssetId||p.assetId])throw Error('空间包缺少图片。');
      const point=q=>({x:finite(q?.x,0,0,p.width),y:finite(q?.y,0,0,p.height)});
      for(const w of (Array.isArray(src.walls)?src.walls:[]).slice(0,10000)){
        p.walls.push({id:p.kind==='sample'&&/^wall-demo-\d+$/.test(w.id)?w.id:uid(),a:point(w.a),b:point(w.b),thickness:finite(w.thickness,.16,.03,3),height:finite(w.height,p.wallHeight,.1,30)});
      }
      for(const a of (Array.isArray(src.annotations)?src.annotations:[]).slice(0,10000)){
        if(!['photo','video'].includes(a.type))continue;
        const item={id:uid(),type:a.type,code:/^[PV]\d{1,8}$/.test(a.code)?a.code:(a.type==='photo'?'P01':'V01'),
          name:String(a.name||'标注').slice(0,100),notes:String(a.notes||''),assetId:idMap.get(a.assetId),displayAssetId:idMap.get(a.displayAssetId)};
        if(a.sample)item.sample=a.type==='photo'?'room':true;
        if(a.type==='photo'){
          item.position=point(a.position);item.yaw=angle(finite(a.yaw,0,-36000,36000));item.fov=finite(a.fov,60,15,150);
          item.range=finite(a.range,100,1,Math.max(p.width,p.height)*.8);item.angleDescription=String(a.angleDescription||'');
        }else{
          item.points=(Array.isArray(a.points)?a.points:[]).slice(0,10000).map(point);if(item.points.length<2)continue;
        }
        p.annotations.push(item);
      }
      newPlans.push(p);if(src.id===m.project.activePlanId)active=p.id;
    }
    if(!newPlans.length)throw Error('空间包没有可用的平面图。');
    return {state:{id:uid(),name:String(m.project.name||'导入项目').slice(0,100),activePlanId:active||newPlans[0].id,plans:newPlans},assets:nextAssets};
  }
  async function switchRecord(record){
    await saveNow();installRecord(record);scene.reset();renderAll();await saveNow();
  }
  async function deleteProjectRecord(record){
    const current=record.id===state.id;
    if(current)clearTimeout(saveTimer);
    if(db)await dbDelete('projects',record.id);
    sessionRecords.delete(record.id);
    if(!current)return false;
    let next=null;
    if(db){
      try{
        const remaining=(await dbGet('projects')||[]).filter(r=>r.id!==record.id);
        remaining.sort((a,b)=>b.updatedAt-a.updatedAt);next=remaining[0]||null;
      }catch(e){}
    }
    if(!next)next=[...sessionRecords.values()].sort((a,b)=>b.updatedAt-a.updatedAt)[0]||null;
    if(!next){
      const p=blankPlan();
      next={id:uid(),name:'未命名项目',updatedAt:Date.now(),state:{id:uid(),name:'未命名项目',activePlanId:p.id,plans:[p]},assets:{}};
    }
    installRecord(next);scene.reset();renderAll();
    await saveNow();
    return true;
  }
  function confirmDeleteProject(record){
    const current=record.id===state.id;
    showModal('删除项目','<p>确定删除项目“'+esc(record.name)+'”？'+(current?'这是当前项目，删除后将打开其他项目或新建空白项目。':'项目中的图纸、墙体、标注和素材将一并删除。')+'</p><p class="empty">删除后无法恢复。</p>'+modalActions('删除'),()=>{
      bindModalActions(async()=>{
        const b=$('modal-confirm');b.disabled=true;b.textContent='正在删除';
        try{
          const switched=await deleteProjectRecord(record);
          closeModal();toast(switched?'当前项目已删除，已切换到其他项目。':'项目已删除。');
          if(!switched)await openProjectDialog();
        }catch(err){b.disabled=false;b.textContent='删除';toast(err.message||'删除失败。')}
      });
      $('modal-cancel').onclick=()=>openProjectDialog();
    });
  }
  async function openProjectDialog(){
    let records=[...sessionRecords.values()];
    if(db){try{records=await dbGet('projects')}catch(e){}}
    records.sort((a,b)=>b.updatedAt-a.updatedAt);
    showModal('打开项目','<p>选择本机项目，或打开之前导出的空间包。</p>'+
      '<div id="local-projects"></div><div class="modal-actions"><button class="button quiet danger" id="clear-local-data">'+icon('trash',true)+'清除本机数据</button><button class="button quiet" id="new-project">'+icon('plus',true)+'新建项目</button><button class="button primary" id="open-bundle">'+icon('folder',true)+'打开空间包</button></div>',()=>{
        $('local-projects').innerHTML=records.length?records.map(r=>
          '<div class="project-row"><button class="modal-option" data-local="'+esc(r.id)+'">'+icon('folder')+'<span><strong>'+esc(r.name)+'</strong><small>'+esc(new Date(r.updatedAt).toLocaleString())+(r.id===state.id?' · 当前项目':'')+'</small></span></button>'+
          '<button class="icon-button project-delete" data-delete-local="'+esc(r.id)+'" title="删除项目" aria-label="删除项目">'+icon('trash')+'</button></div>'
        ).join(''):'<p class="empty">暂无本机项目。</p>';
        $('local-projects').onclick=async e=>{
          const del=e.target.closest('[data-delete-local]');
          if(del){
            const r=records.find(x=>x.id===del.dataset.deleteLocal);if(r)confirmDeleteProject(r);
            return;
          }
          const b=e.target.closest('[data-local]');if(!b)return;
          const r=records.find(x=>x.id===b.dataset.local);if(!r)return;
          closeModal();if(r.id!==state.id)await switchRecord(r);toast('项目已打开。');
        };
        $('open-bundle').onclick=()=>$('project-input').click();
        $('clear-local-data').onclick=()=>{
          showModal('清除本机数据','<p>将删除当前浏览器中保存的<b>全部项目</b>（图纸、墙体、标注和素材），删除后无法恢复。</p><p class="empty">已导出的空间包文件不受影响。</p>'+modalActions('清除'),()=>{
            bindModalActions(async()=>{
              const b=$('modal-confirm');if(b){b.disabled=true;b.textContent='正在清除'}
              clearing=true;
              try{
                if(db){
                  await new Promise((resolve,reject)=>{
                    const tx=db.transaction(['projects','settings'],'readwrite');
                    tx.objectStore('projects').clear();tx.objectStore('settings').clear();
                    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
                  });
                }
                sessionRecords.clear();
                for(const url of urls.values())URL.revokeObjectURL(url);
                for(const url of textureUrls.values())URL.revokeObjectURL(url);
                urls.clear();textureUrls.clear();
                location.reload();
              }catch(e){clearing=false;if(b){b.disabled=false;b.textContent='清除'}toast('清除失败：'+(e.message||e))}
            });
          });
        };
        $('new-project').onclick=()=>showModal('新建项目','<div class="modal-field"><label for="new-name">项目名称</label><input id="new-name" maxlength="100" value="未命名项目"></div>'+modalActions('创建'),()=>{
          bindModalActions(async()=>{
            const name=$('new-name').value.trim()||'未命名项目',p=blankPlan();
            const record={state:{id:uid(),name,activePlanId:p.id,plans:[p]},assets:{}};
            closeModal();await switchRecord(record);toast('新项目已创建。');
          });
        });
      });
  }
  $('open-project').onclick=()=>openProjectDialog();
  $('project-input').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{const record=await readProject(file);closeModal();await switchRecord(record);toast('空间项目已打开。')}
    catch(err){toast(err.message||'无法打开空间包。')}
  };
  $('rename-project').onclick=()=>{
    showModal('重命名项目','<div class="modal-field"><label for="project-title">项目名称</label><input id="project-title" maxlength="100" value="'+esc(state.name)+'"></div>'+modalActions(),()=>{
      bindModalActions(()=>{const v=$('project-title').value.trim();if(!v)return;pushHistory();state.name=v;closeModal();renderSide();scheduleSave()});
    });
  };
  function toggleCanvas(force){
    const stage=document.querySelector('.stage'),on=force??!stage.classList.contains('is-expanded');
    stage.classList.toggle('is-expanded',on);document.body.classList.toggle('canvas-expanded',on);
    $('expand-canvas').setAttribute('aria-pressed',String(on));
    $('expand-canvas').title=on?'收起画布':'展开画布';
    $('expand-canvas').setAttribute('aria-label',on?'收起画布':'展开画布');
    if(view==='3d')scene.render();
  }
  $('expand-canvas').onclick=()=>toggleCanvas();
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open&&document.querySelector('.stage').classList.contains('is-expanded'))toggleCanvas(false)});
  $('manage-plan').onclick=()=>{
    const p=plan();
    showModal('管理平面图','<div class="modal-field"><label for="plan-title">平面图名称</label><input id="plan-title" maxlength="100" value="'+esc(p.name)+'"></div>'+
      '<button class="text-button danger" id="delete-plan">'+icon('trash',true)+'删除当前平面图</button>'+modalActions(),()=>{
        bindModalActions(()=>{
          const name=$('plan-title').value.trim();if(!name)return;
          pushHistory();
          p.name=name;closeModal();renderAll();scheduleSave();
        });
        $('delete-plan').onclick=()=>showModal('删除平面图','<p>删除此平面图及其墙体、标注和关联素材？</p>'+modalActions('删除'),()=>{
          bindModalActions(()=>{
            pushHistory();
            state.plans=state.plans.filter(q=>q.id!==p.id);
            if(!state.plans.length)state.plans.push(blankPlan());
            state.activePlanId=state.plans[0].id;setSelection(plan().annotations[0]?.id?[plan().annotations[0].id]:[]);
            if(textureUrls.has(p.id)){URL.revokeObjectURL(textureUrls.get(p.id));textureUrls.delete(p.id)}
            pruneAssets();view='2d';mode='select';pending=null;draft=[];zoom=1;pan={x:0,y:0};
            scene.reset();closeModal();renderAll();scheduleSave();toast('平面图已删除。');
          });
        });
      });
  };
  $('selection-delete').onclick=deleteSelectionNow;
  $('selection-clear').onclick=()=>{setSelection([]);renderOverlay();renderSide()};
  let sidebarCollapsed=false;
  try{sidebarCollapsed=localStorage.getItem('spatial-studio-sidebar')==='collapsed'}catch(e){}
  function applySidebar(){
    document.querySelector('.workspace').classList.toggle('sidebar-collapsed',sidebarCollapsed);
    const b=$('toggle-sidebar'),label=sidebarCollapsed?'展开空间资料':'收起空间资料';
    b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-expanded',String(!sidebarCollapsed));
    if(view==='3d')scene.render();
  }
  $('toggle-sidebar').onclick=()=>{
    sidebarCollapsed=!sidebarCollapsed;
    try{localStorage.setItem('spatial-studio-sidebar',sidebarCollapsed?'collapsed':'expanded')}catch(e){}
    applySidebar();
  };
  applySidebar();
  renderAll();
  (async()=>{
    status('正在打开本机项目');
    try{
      db=await dbOpen();
      const active=await dbGet('settings','active'),record=active?await dbGet('projects',active):null;
      if(record?.state?.plans?.length){installRecord(record);scene.reset();renderAll()}
      await saveNow();
    }catch(e){db=null;status('仅保存在当前会话',false);sessionRecords.set(state.id,{id:state.id,name:state.name,updatedAt:Date.now(),state:clone(state),assets:{...assets}})}
  })();
  window.addEventListener('pagehide',()=>{if(db)saveNow()});
})();
