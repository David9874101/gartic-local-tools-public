// GLTHybrid v1: reconstruct visible vector actions, verify against actual painter pixels.
// Never transmit an unverified reconstruction; the visible canvas is authoritative.
(()=>{'use strict';
const W=800,H=480;
function canvas(){const c=document.createElement('canvas');c.width=W;c.height=H;return c;}
function render(actions){
 const c=canvas(),ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,W,H);
 const brush=canvas(),bc=brush.getContext('2d');let vectorActions=0,brushActions=0;
 for(const a of actions){const d=a.data||{};
  if(a.kind==='lasso'){
   const pts=d.points;if(!Array.isArray(pts)||pts.length<3)throw Error('Lazo incompleto');
   if(!/^#[0-9a-f]{6}$/i.test(d.color)||!Number.isFinite(d.opacity))throw Error('Lazo inválido');
   ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,d.opacity));ctx.fillStyle=d.color;
   ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();ctx.fill();ctx.restore();vectorActions++;
  }else if(a.kind==='stroke'){
   if(!Array.isArray(d.points)||!d.points.length||!Number.isFinite(d.size))throw Error('Trazo incompleto');
   bc.clearRect(0,0,W,H);bc.save();bc.strokeStyle=d.tool==='eraser'?'#FFFFFF':d.color;bc.fillStyle=bc.strokeStyle;
   bc.lineWidth=d.size;bc.lineCap='round';bc.lineJoin='round';bc.beginPath();
   const p=d.points;bc.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)bc.lineTo(p[i][0],p[i][1]);
   if(p.length===1){bc.arc(p[0][0],p[0][1],Math.max(.1,d.size/2),0,Math.PI*2);bc.fill();}else bc.stroke();bc.restore();
   ctx.save();ctx.globalAlpha=d.tool==='eraser'?1:Math.max(0,Math.min(1,d.opacity));ctx.drawImage(brush,0,0);ctx.restore();brushActions++;
  }else if(a.kind==='clear'){ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,W,H);}else throw Error('Acción no vectorial: '+a.kind);
 }
 return {image:ctx.getImageData(0,0,W,H),vectorActions,brushActions};
}
function compare(reference,candidate){const a=reference.data,b=candidate.data;if(a.length!==b.length)throw Error('Dimensiones distintas');
 let error=0,different=0,max=0;for(let i=0;i<a.length;i+=4){const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));error+=delta*delta;if(delta>5)different++;if(delta>max)max=delta;}
 return {rmse:Number(Math.sqrt(error/(W*H)).toFixed(3)),differentPixels:different,differentPercent:Number((100*different/(W*H)).toFixed(3)),maxChannelError:max};
}
function prepare(original,documentState){const metrics={mode:'raster',reason:'',vectorActions:0,brushActions:0,comparison:null,baselinePackets:null,vectorPackets:null};
 const baseline=window.GLTSnapshot.build(original),basePlan=window.GLTSnapshot.plan(baseline);metrics.baselinePackets=basePlan.total;
 if(!documentState||documentState.schema!=='glt-document-v2'||!Array.isArray(documentState.actions)){metrics.reason='Historial vectorial no disponible';return {snap:baseline,plan:basePlan,metrics};}
 const active=documentState.actions.slice(0,documentState.cursor);if(!active.length){metrics.reason='Lienzo sin acciones';return {snap:baseline,plan:basePlan,metrics};}
 try{const candidate=render(active);metrics.vectorActions=candidate.vectorActions;metrics.brushActions=candidate.brushActions;
  const audit=compare(original,candidate.image);metrics.comparison=audit;
  // A tiny antialias difference is tolerated, but unrepresented pixels cannot be replaced.
  if(audit.rmse>1.0||audit.differentPercent>0.15||audit.maxChannelError>48){metrics.reason='Reconstrucción vectorial diferente al lienzo visible';return {snap:baseline,plan:basePlan,metrics};}
  const snap=window.GLTSnapshot.build(candidate.image),plan=window.GLTSnapshot.plan(snap);metrics.vectorPackets=plan.total;
  if(plan.total>=basePlan.total){metrics.reason='Vector no reduce paquetes';return {snap:baseline,plan:basePlan,metrics};}
  metrics.mode='vector-verified';metrics.reason='Reconstrucción vectorial validada contra píxeles visibles';return {snap,plan,metrics};
 }catch(e){metrics.reason=String(e?.message||e);return {snap:baseline,plan:basePlan,metrics};}
}
window.GLTHybrid=Object.freeze({prepare,render,compare});
})();
