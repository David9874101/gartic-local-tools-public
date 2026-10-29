// Etapa 6: planificación determinista de gradientes y auditoría de superficies complejas.
// Funciona sin WebSocket; no añade herramientas ni modifica el protocolo validado.
(()=>{'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hex=s=>/^#[0-9a-f]{6}$/i.test(s||'')?[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)):null;
const color=a=>'#'+a.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('').toUpperCase();
function gradient(spec){
 const width=spec?.width,height=spec?.height,steps=spec?.steps??32;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>800*480||!Number.isInteger(steps)||steps<2||steps>128)throw Error('Dimensiones o tonos inválidos');
 const start=hex(spec.from),end=hex(spec.to),direction=spec.direction??'horizontal';
 if(!start||!end||!['horizontal','vertical','radial'].includes(direction))throw Error('Color o dirección inválidos');
 const cols=Array.from({length:steps},(_,j)=>color(start.map((v,i)=>v+(end[i]-v)*j/(steps-1))));
 const index=new Uint8Array(width*height),cx=(width-1)/2,cy=(height-1)/2,maxR=Math.max(1,Math.hypot(cx,cy));
 let transitions=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const t=direction==='horizontal'?x/Math.max(1,width-1):direction==='vertical'?y/Math.max(1,height-1):Math.hypot(x-cx,y-cy)/maxR;
  const q=clamp(Math.round(t*(steps-1)),0,steps-1);index[y*width+x]=q;
  if(x>0&&index[y*width+x-1]!==q)transitions++;
 }
 // RLE por color; los tramos pueden convertirse a máscaras Tool 8 mediante la ruta ya validada.
 const groups=new Map();let runs=0;
 for(let y=0;y<height;y++){for(let x=0;x<width;){const tone=index[y*width+x],begin=x++;while(x<width&&index[y*width+x]===tone)x++;const key=cols[tone];if(!groups.has(key))groups.set(key,[]);groups.get(key).push([y,begin,x]);runs++;}}
 return {schema:'glt-gradient-plan-v1',mode:'planning-only',width,height,direction,steps,colors:cols,groups:[...groups].map(([color,runs])=>({color,runs})),runs,transitions,limitations:'No envía ni prueba aceptación de paquetes Tool 8. Los límites de color y la cuantización pueden causar bandas.'};
}
function inspect(change){
 const before=change?.before,after=change?.after;if(!before?.data||!after?.data||before.width!==after.width||before.height!==after.height)return null;
 const total=after.width*after.height;if(!total||total>800*480)return null;
 const step=Math.max(1,Math.ceil(total/20000)),hist=new Map();let changed=0,partial=0,edges=0,neighbor=0;
 for(let p=0;p<total;p+=step){const i=p*4,d=after.data,b=before.data;
  if(d[i]===b[i]&&d[i+1]===b[i+1]&&d[i+2]===b[i+2]&&d[i+3]===b[i+3])continue;
  changed++;const key=((d[i]>>4)<<8)|((d[i+1]>>4)<<4)|(d[i+2]>>4);hist.set(key,(hist.get(key)||0)+1);
  if(d[i+3]!==255)partial++;
  if(p%after.width+1<after.width){const j=i+4;const delta=Math.max(Math.abs(d[i]-d[j]),Math.abs(d[i+1]-d[j+1]),Math.abs(d[i+2]-d[j+2]));neighbor++;if(delta>24)edges++;}
 }
 const ranked=[...hist.entries()].sort((a,b)=>b[1]-a[1]);
 return {schema:'glt-complexity-v1',sampleStep:step,changedSamples:changed,quantizedColorBins:hist.size,dominantBins:ranked.slice(0,8).map(([bin,count])=>({bin,count})),partialAlphaSamples:partial,highContrastNeighborRatio:neighbor?Number((edges/neighbor).toFixed(4)):0,gradientCandidate:changed>80&&hist.size>16,warning:hist.size>64?'Superficie multicolor: una única operación Tool 8 no conserva todos los tonos':null,limitations:'Análisis de diversidad cromática de un parche; no evalúa el resultado final en Gartic.'};
}
window.GLTComplexity=Object.freeze({gradient,inspect});
})();
