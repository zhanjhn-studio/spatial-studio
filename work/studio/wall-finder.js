const WallFinder = (() => {
  async function find(url,planWidth,planHeight,metersPerUnit,minPercent){
    const image=await new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('无法读取平面图。'));img.src=url;
    });
    const scale=Math.min(1,1200/Math.max(planWidth,planHeight));
    const w=Math.max(1,Math.round(planWidth*scale)),h=Math.max(1,Math.round(planHeight*scale));
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
    const rgba=ctx.getImageData(0,0,w,h).data,dark=new Uint8Array(w*h);
    for(let i=0;i<dark.length;i++){const j=i*4;dark[i]=(rgba[j]*.299+rgba[j+1]*.587+rgba[j+2]*.114)<145?1:0}
    const scan=horizontal=>{
      const rows=horizontal?h:w,cols=horizontal?w:h,min=Math.max(24,cols*minPercent/100),groups=[];
      const at=(row,col)=>horizontal?dark[row*w+col]:dark[col*w+row];
      for(let row=0;row<rows;row++){
        let start=-1,last=-1;
        const finish=()=>{
          if(start<0||last-start<min){start=-1;return}
          const lo=start,hi=last;
          let group=null;
          for(let j=groups.length-1;j>=0;j--){
            const g=groups[j];if(row-g.lastRow>2)continue;
            const overlap=Math.min(hi,g.hi)-Math.max(lo,g.lo),len=Math.max(hi-lo,g.hi-g.lo);
            if(overlap/len>.86&&Math.abs(lo-g.lo)<Math.max(7,len*.07)&&Math.abs(hi-g.hi)<Math.max(7,len*.07)){group=g;break}
          }
          if(group){group.lo=(group.lo*group.n+lo)/(group.n+1);group.hi=(group.hi*group.n+hi)/(group.n+1);group.lastRow=row;group.n++}
          else groups.push({lo,hi,firstRow:row,lastRow:row,n:1});
          start=-1;
        };
        for(let col=0;col<cols;col++){
          if(at(row,col)){if(start<0)start=col;last=col}
          else if(start>=0&&col-last>2)finish();
        }
        if(start>=0)finish();
      }
      const used=new Set(),lines=[];
      for(let i=0;i<groups.length;i++){
        if(used.has(i))continue;
        const a=groups[i],mid=(a.firstRow+a.lastRow)/2;let partner=-1,dist=Infinity;
        for(let j=i+1;j<groups.length;j++){
          if(used.has(j))continue;
          const b=groups[j],d=(b.firstRow+b.lastRow)/2-mid;
          if(d>22)break;if(d<3)continue;
          const overlap=Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo),len=Math.max(a.hi-a.lo,b.hi-b.lo);
          if(overlap/len>.82&&d<dist){partner=j;dist=d}
        }
        let axis=mid,lo=a.lo,hi=a.hi,thick=Math.max(a.n,2);
        if(partner>=0){
          const b=groups[partner];used.add(partner);axis=(mid+(b.firstRow+b.lastRow)/2)/2;
          lo=Math.max(lo,b.lo);hi=Math.min(hi,b.hi);thick=dist;
        }
        lines.push({horizontal,axis,lo,hi,thick});
      }
      return lines;
    };
    const sx=planWidth/w,sy=planHeight/h;
    return [...scan(true),...scan(false)].sort((a,b)=>(b.hi-b.lo)-(a.hi-a.lo)).slice(0,160).map(l=>{
      const a=l.horizontal?{x:l.lo*sx,y:l.axis*sy}:{x:l.axis*sx,y:l.lo*sy};
      const b=l.horizontal?{x:l.hi*sx,y:l.axis*sy}:{x:l.axis*sx,y:l.hi*sy};
      const thickness=Math.max(.06,Math.min(.5,l.thick*(l.horizontal?sy:sx)*metersPerUnit));
      return {a,b,thickness};
    });
  }
  return {find};
})();
