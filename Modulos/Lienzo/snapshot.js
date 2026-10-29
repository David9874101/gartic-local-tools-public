// One raster codec shared by the lab, MAIN world and regression tests.
(()=>{'use strict';
const W=758,H=424,MAX_PACKETS=2048;
const hex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
function build(image,maxColors=128){
 if(image.width!==800||image.height!==480||image.data.length!==800*480*4)throw Error('El lienzo debe medir 800 × 480');
 const rgb=new Uint8Array(W*H*3),hist=new Map();
 // Area resampling: thin source rows contribute even when no cell centre hits them.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const x0=x*800/W,x1=(x+1)*800/W,y0=y*480/H,y1=(y+1)*480/H,s=[0,0,0];
  for(let sy=Math.floor(y0);sy<Math.ceil(y1);sy++)for(let sx=Math.floor(x0);sx<Math.ceil(x1);sx++){
   const weight=(Math.min(x1,sx+1)-Math.max(x0,sx))*(Math.min(y1,sy+1)-Math.max(y0,sy)),i=(sy*800+sx)*4,a=image.data[i+3]/255;
   for(let c=0;c<3;c++)s[c]+=(image.data[i+c]*a+255*(1-a))*weight;
  }
  const c=s.map(v=>Math.round(v/((x1-x0)*(y1-y0)))),i=(y*W+x)*3;rgb.set(c,i);
  const key=(c[0]<<16)|(c[1]<<8)|c[2];let b=hist.get(key);if(!b)hist.set(key,b={c,n:0});b.n++;
 }
 let boxes=[[...hist.values()]];
 // Weighted median-cut, instead of discarding all but 12 frequent colour bins.
 while(boxes.length<maxColors){
  let index=-1,axis=0,best=0;
  boxes.forEach((box,j)=>{if(box.length<2)return;for(let k=0;k<3;k++){let lo=255,hi=0,n=0;for(const b of box){lo=Math.min(lo,b.c[k]);hi=Math.max(hi,b.c[k]);n+=b.n;}const score=(hi-lo)*Math.sqrt(n);if(score>best){best=score;index=j;axis=k;}}});
  if(index<0)break;const b=boxes[index].sort((a,b)=>a.c[axis]-b.c[axis]),half=b.reduce((n,b)=>n+b.n,0)/2;let n=0,cut=0;while(cut<b.length-1&&n<half)n+=b[cut++].n;
  boxes.splice(index,1,b.slice(0,cut),b.slice(cut));
 }
 const palette=boxes.map(box=>{let n=0,s=[0,0,0];for(const b of box){n+=b.n;for(let k=0;k<3;k++)s[k]+=b.c[k]*b.n;}return s.map(v=>Math.round(v/n));});
 const map=new Map();let error=0,maxError=0;
 for(const [key,b] of hist){let best=Infinity,id=0;palette.forEach((p,k)=>{const d=p.reduce((s,v,c)=>s+(v-b.c[c])**2,0);if(d<best){best=d;id=k;}});map.set(key,id);error+=best*b.n;maxError=Math.max(maxError,Math.sqrt(best/3));}
 const cells=Array.from({length:W*H},(_,i)=>map.get((rgb[i*3]<<16)|(rgb[i*3+1]<<8)|rgb[i*3+2]));
 const result={schema:'glt-raster-v1',width:800,height:480,gridWidth:W,gridHeight:H,palette:palette.map(hex),cells,paletteSize:palette.length,rmse:Math.sqrt(error/(W*H*3)),maxError};
 try{plan(result);}catch(error){if(maxColors>2&&String(error.message).includes('2048 paquetes'))return build(image,maxColors/2);throw error;}
 result.qualityWarning=result.rmse>4?`La cuantización pierde detalle (RMSE ${result.rmse.toFixed(2)}). Revisa la vista previa antes de enviar.`:null;
 return result;
}
function plan(s){
 if(!s||s.schema!=='glt-raster-v1'||s.width!==800||s.height!==480||s.gridWidth!==W||s.gridHeight!==H||!Array.isArray(s.palette)||!s.palette.length||s.palette.length>128||s.palette.some(c=>!/^#[0-9a-f]{6}$/i.test(c))||!Array.isArray(s.cells)||s.cells.length!==W*H||s.cells.some(c=>!Number.isInteger(c)||c<0||c>=s.palette.length))throw Error('Imagen final inválida');
 const counts=new Uint32Array(s.palette.length);for(const c of s.cells)counts[c]++;let bg=0;for(let i=1;i<counts.length;i++)if(counts[i]>counts[bg])bg=i;
 const packets=[{color:s.palette[bg],rects:[[0,0,1516,848,0]]}];
 const luminance=hex=>{const c=hex.match(/[0-9a-f]{2}/ig).map(v=>parseInt(v,16));return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
 const order=s.palette.map((_,i)=>i).filter(i=>i!==bg&&counts[i]).sort((a,b)=>luminance(s.palette[a])-luminance(s.palette[b]));
 const rank=new Int16Array(s.palette.length).fill(-1);order.forEach((c,i)=>rank[c]=i);
 // Cumulative opaque masks: later colours cover earlier ones. This joins adjacent
 // tone bands without bridges outside the final artwork, preserving final cells.
 for(let layer=0;layer<order.length;layer++){
 const nodes=[],rows=[];
 for(let y=0;y<H;y++){const row=[];for(let x=0;x<W;){if(rank[s.cells[y*W+x]]<layer){x++;continue;}const start=x;while(x<W&&rank[s.cells[y*W+x]]>=layer)x++;const r={x:start,y,w:x-start,adj:[]};row.push(nodes.length);nodes.push(r);}rows.push(row);}
 for(let y=1;y<H;y++){const a=rows[y-1],b=rows[y];let j=0;for(const bi of b){const r=nodes[bi];while(j<a.length&&nodes[a[j]].x+nodes[a[j]].w<=r.x)j++;for(let k=j;k<a.length&&nodes[a[k]].x<r.x+r.w;k++){const ai=a[k];r.adj.push(ai);nodes[ai].adj.push(bi);}}}
 const visited=new Uint8Array(nodes.length);
 for(let root=0;root<nodes.length;root++){if(visited[root])continue;const todo=[[root,-1]],rects=[];
  while(todo.length&&rects.length<6000){const [id,parent]=todo.pop();if(visited[id])continue;visited[id]=1;const r=nodes[id],at=rects.length;rects.push([r.x*2,r.y*2,r.w*2,2,parent<0?0:parent*5]);for(const adj of r.adj)if(!visited[adj])todo.push([adj,at]);}
  packets.push({color:s.palette[order[layer]],rects});if(packets.length>MAX_PACKETS)throw Error('Dibujo demasiado complejo: supera 2048 paquetes. No se envió nada.');
 }
 }
 return {packets,total:packets.length,estimatedSeconds:Math.ceil(packets.length*.135)};
}
window.GLTSnapshot=Object.freeze({build,plan,W,H,MAX_PACKETS});
})();
