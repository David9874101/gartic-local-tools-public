// GLTEncoder v1 — análisis determinista de la fidelidad de máscaras.
// Nunca transmite WebSocket ni sustituye el protocolo Tool 8 validado.
(()=>{'use strict';
const LW=800,LH=480,GW=1516,GH=848,STEP=2;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
function scanPolygon(points,w,h){
 const out=new Uint8Array(w*h),scaled=points.map(([x,y])=>[x*w/LW,y*h/LH]);
 for(let y=0;y<h;y++){
  const crossing=[],cy=y+.5;
  for(let i=0;i<scaled.length;i++){
   const a=scaled[i],b=scaled[(i+1)%scaled.length];
   if((a[1]<=cy&&b[1]>cy)||(b[1]<=cy&&a[1]>cy))crossing.push(a[0]+(cy-a[1])*(b[0]-a[0])/(b[1]-a[1]));
  }
  crossing.sort((a,b)=>a-b);
  for(let k=0;k+1<crossing.length;k+=2){const from=Math.max(0,Math.ceil(crossing[k]-.5)),to=Math.min(w,Math.ceil(crossing[k+1]-.5));for(let x=from;x<to;x++)out[y*w+x]=1;}
 }
 return out;
}
function makeLocal(op){
 if(op.type==='lasso')return scanPolygon(op.points,LW,LH);
 const arr=new Uint8Array(LW*LH);for(const [y,x0,x1] of op.runs){const row=y*LW;for(let x=x0;x<x1;x++)arr[row+x]=1;}return arr;
}
// Replica las reglas de muestreo de connectedFill del proxy (no presupone render final del servidor).
function makeGameMask(op){
 const W=GW/STEP,H=GH/STEP,m=new Uint8Array(W*H);
 if(op.type==='lasso'){
  const poly=op.points.map(([x,y])=>[Math.round(x*GW/LW),Math.round(y*GH/LH)]);
  for(let y=0;y<H;y++){
   const yy=y*STEP+1,cross=[];
   for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    if((a[1]<=yy&&b[1]>yy)||(b[1]<=yy&&a[1]>yy))cross.push(a[0]+(yy-a[1])*(b[0]-a[0])/(b[1]-a[1]));
   }
   cross.sort((a,b)=>a-b);
   for(let k=0;k+1<cross.length;k+=2){const x0=Math.max(0,Math.ceil(cross[k]/STEP)),x1=Math.min(W,Math.floor(cross[k+1]/STEP));for(let x=x0;x<x1;x++)m[y*W+x]=1;}
  }
 }else{
  const rows=new Map();for(const [y,x0,x1] of op.runs){if(!rows.has(y))rows.set(y,[]);rows.get(y).push([x0,x1]);}
  for(let y=0;y<H;y++){const yy=Math.floor((y*STEP+1)*LH/GH),runs=rows.get(yy);if(!runs)continue;
   for(let x=0;x<W;x++){const xx=(x*STEP+1)*LW/GW;if(runs.some(([a,b])=>xx>=a&&xx<b))m[y*W+x]=1;}
  }
 }
 return m;
}
function analyze(op){
 if(!op||!['lasso','fill'].includes(op.type))return null;
 const isLasso=op.type==='lasso';const input=isLasso?op.points:op.runs;
 if(!Array.isArray(input)||!input.length||input.length>500000)return {valid:false,reason:'Longitud de máscara inválida'};
 if(isLasso&&(input.length<3||input.length>8000||input.some(p=>!Array.isArray(p)||p.length!==2||!p.every(finite)||p[0]<0||p[0]>LW||p[1]<0||p[1]>LH)))return {valid:false,reason:'Polígono fuera de rango'};
 if(!isLasso&&input.some(r=>!Array.isArray(r)||r.length!==3||!r.every(Number.isInteger)||r[0]<0||r[0]>=LH||r[1]<0||r[2]>LW||r[1]>=r[2]))return {valid:false,reason:'Tramos de cubeta inválidos'};
 const original=makeLocal(op),game=makeGameMask(op),W=GW/STEP;
 let expected=0,predicted=0,intersect=0,missed=0,extra=0;
 for(let y=0;y<LH;y++)for(let x=0;x<LW;x++){
  const expectedPixel=original[y*LW+x]===1;
  const gx=Math.min(W-1,Math.floor((x+.5)*GW/LW/STEP));
  const gy=Math.min(GH/STEP-1,Math.floor((y+.5)*GH/LH/STEP));
  const result=game[gy*W+gx]===1;
  if(expectedPixel)expected++;if(result)predicted++;if(result&&expectedPixel)intersect++;
  if(expectedPixel&&!result)missed++;if(result&&!expectedPixel)extra++;
 }
 const union=expected+predicted-intersect;
 // Regla orientativa: NO bloquear dibujos por una simulación cuya fidelidad real no está confirmada.
 const iou=union?intersect/union:1;
 return {schema:'glt-encoder-v1',valid:true,tool:8,mode:'simulation-only',expectedPixels:expected,predictedPixels:predicted,missingPixels:missed,extraPixels:extra,intersectionOverUnion:Number(iou.toFixed(5)),differencePercent:union?Number(((missed+extra)/union*100).toFixed(3)):0,warning:iou<.98?'Diferencia geométrica estimada: revisar bordes y regiones delgadas':null,limitations:'Muestreo aproximado. No confirma la composición final, el antialias ni la aceptación del servidor.'};
}
window.GLTEncoder=Object.freeze({analyze});
})();
