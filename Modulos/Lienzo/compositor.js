// GLTCompositor v1: modelo matemático y auditoría visual no invasiva.
// No modifica GLTPainter ni transmite paquetes WebSocket.
(()=>{'use strict';
const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
const rgb=s=>/^#[0-9a-f]{6}$/i.test(s||'')?[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)):null;
const over=(under,source,opacity)=>under.map((v,i)=>Math.round(v*(1-clamp(opacity))+source[i]*clamp(opacity)));
const MAX_SAMPLES=12000;
function inspect(change){
 if(!change?.before?.data||!change?.after?.data)return null;
 const {before,after}=change,w=before.width,h=before.height;
 if(w!==after.width||h!==after.height||w*h*4!==before.data.length)return null;
 const total=w*h,step=Math.max(1,Math.ceil(total/MAX_SAMPLES));
 let examined=0,changed=0,r=0,g=0,b=0,delta=0,alphaTouched=0;
 let minX=w,minY=h,maxX=-1,maxY=-1;
 for(let p=0;p<total;p+=step){const i=p*4;examined++;
  const dr=after.data[i]-before.data[i],dg=after.data[i+1]-before.data[i+1],db=after.data[i+2]-before.data[i+2];
  if(dr||dg||db||after.data[i+3]!==before.data[i+3]){
   changed++;r+=after.data[i];g+=after.data[i+1];b+=after.data[i+2];delta+=(Math.abs(dr)+Math.abs(dg)+Math.abs(db))/3;
   if(after.data[i+3]!==before.data[i+3])alphaTouched++;
   const x=p%w,y=Math.floor(p/w);minX=Math.min(x,minX);minY=Math.min(y,minY);maxX=Math.max(x,maxX);maxY=Math.max(y,maxY);
  }
 }
 return {schema:'glt-compositor-v1',sampleStep:step,examined,changed,estimatedChanged:Math.min(total,changed*step),meanChangedColor:changed?[Math.round(r/changed),Math.round(g/changed),Math.round(b/changed)]:null,
  meanChannelDelta:changed?Math.round(delta/changed*100)/100:0,alphaTouched,approxBounds:changed?{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1}:null};
}
// Comprueba mezcla en los pixeles cambiados; solamente es una estimación porque
// la cobertura antialiasada de cada herramienta se calcula independientemente.
function assess(change,op){const color=rgb(op?.color),opacity=Number(op?.opacity);
 if(!color||!Number.isFinite(opacity)||!change?.before?.data||!change?.after?.data)return null;
 const a=change.before.data,b=change.after.data,total=change.before.width*change.before.height,step=Math.max(1,Math.ceil(total/MAX_SAMPLES));
 let compared=0,error=0,max=0;
 for(let p=0;p<total;p+=step){const i=p*4;
  if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2])continue;
  const expected=over([a[i],a[i+1],a[i+2]],color,opacity);
  const e=(Math.abs(expected[0]-b[i])+Math.abs(expected[1]-b[i+1])+Math.abs(expected[2]-b[i+2]))/3;
  compared++;error+=e;max=Math.max(max,e);
 }
 return {color:op.color,opacity:clamp(opacity),samples:compared,meanAbsoluteError:compared?Math.round(error/compared*100)/100:0,maxAbsoluteError:Math.round(max*100)/100,warning:'Comparación aproximada: cobertura de bordes y pincel no modelada'};
}
window.GLTCompositor=Object.freeze({over,rgb,inspect,assess});
})();
