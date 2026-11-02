// GLTDocument v2: ledger de acciones y metadatos de cambios locales.
// OBSERVADOR: no ejecuta undo remoto ni modifica el canvas o los paquetes WebSocket.
(()=>{'use strict';
const clone=v=>JSON.parse(JSON.stringify(v));
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
class DocumentLedger {
 constructor(){this.reset();}
 reset(){this.actions=[];this.cursor=0;this.pending=new Map();this.staged=[];/* nextId es monotónico: los actionId agrupan el historial remoto en MAIN hasta el cambio de turno */this.nextId=this.nextId||0;this.errors=[];this.seq=0;this.undoCount=0;this.redoCount=0;this.remoteEvents=[];this.remoteDivergences=[];this.remoteOrphans=[];this.discarded=[];this.lastHistoryEvent=null;this.historyAcks=[];}
 error(message){if(this.errors.length<100)this.errors.push(String(message));}
 stagePixelChange(change){
  if(change?.empty){this.staged.push({empty:true});return true;}
  if(!change||!Number.isInteger(change.x)||!Number.isInteger(change.y)||!change.before||!change.after){this.error('Cambio de píxeles inválido');return false;}
  const w=change.before.width,h=change.before.height;
  if(w!==change.after.width||h!==change.after.height){this.error('Dimensiones before/after no coinciden');return false;}
  // Hash FNV-1a reproducible para comprobar la identidad de las dos regiones.
  const hash=im=>{let value=2166136261;const d=im.data;for(let i=0;i<d.length;i++){value=Math.imul(value^d[i],16777619);}return (value>>>0).toString(16).padStart(8,'0');};
  this.staged.push({bounds:{x:change.x,y:change.y,width:w,height:h},beforeHash:hash(change.before),afterHash:hash(change.after),compositor:window.GLTCompositor?.inspect?.(change)||null,compositorSource:change});
  if(this.staged.length>4)this.error('Demasiados cambios sin asociar');
  return true;
 }
 consume(){return this.staged.shift()||null;}
 observe(op){if(!op||typeof op.type!=='string')return;
  if(Number.isFinite(op.sequence)){if(op.sequence<=this.seq)this.error('Secuencia no monótona: '+op.sequence);this.seq=op.sequence;}
  const type=op.type;
  if(type==='stroke:start'){
   if(this.pending.has(op.strokeId))this.error('Inicio duplicado: '+op.strokeId);
   if(!validPoint(op.point))this.error('Punto inicial inválido: '+op.strokeId);
   this.pending.set(op.strokeId,{tool:op.tool,color:op.color,opacity:op.opacity,size:op.size,device:op.device,points:[op.point],sourceStrokeId:op.strokeId});return;
  }
  if(type==='stroke:move'){
   const stroke=this.pending.get(op.strokeId);if(!stroke){this.error('Movimiento sin inicio: '+op.strokeId);return;}
   if(Array.isArray(op.points)){for(const pt of op.points){if(validPoint(pt))stroke.points.push(pt);else this.error('Punto inválido: '+op.strokeId);}}return;
  }
  if(type==='stroke:end'||type==='stroke:cancel'){
   const stroke=this.pending.get(op.strokeId);if(!stroke){this.error('Fin sin inicio: '+op.strokeId);return;}
   this.pending.delete(op.strokeId);
   if(type==='stroke:end')this.append('stroke',stroke,op.sequence);
   else if(this.staged.length)this.error('Trazo cancelado con cambio pendiente');
   return;
  }
  if(type==='undo'){this.undoCount++;this.lastHistoryEvent=null;if(this.cursor>0){const target=this.actions[this.cursor-1];this.cursor--;this.lastHistoryEvent={kind:'undo',actionId:target.id,sourceStrokeId:target.kind==='stroke'?target.data.sourceStrokeId:null};}else this.error('Undo sin acción');return;}
  if(type==='redo'){this.redoCount++;this.lastHistoryEvent=null;if(this.cursor<this.actions.length){const target=this.actions[this.cursor];this.cursor++;this.lastHistoryEvent={kind:'redo',actionId:target.id,sourceStrokeId:target.kind==='stroke'?target.data.sourceStrokeId:null};}else this.error('Redo sin acción');return;}
  if(['lasso','fill','clear','shape'].includes(type))this.append(type,op,op.sequence);
 }
 append(type,data,sequence){
  if(this.cursor<this.actions.length){const abandoned=this.actions.splice(this.cursor);for(const old of abandoned){old.discarded=true;this.discarded.push(old);}if(this.discarded.length>500)this.discarded.splice(0,this.discarded.length-500);}
  const pixels=this.consume();if(!pixels)this.error('Acción sin parche local: '+type);
  if(pixels){const source=pixels.compositorSource;delete pixels.compositorSource;pixels.blendAudit=source?window.GLTCompositor?.assess?.(source,data)||null:null;pixels.complexity=source?window.GLTComplexity?.inspect?.(source)||null:null;}
  const action={id:++this.nextId,kind:type,sequence:sequence??null,data:clone(data),pixels,encoder:data?.encoder||null,remote:{state:'untracked',packetIds:[]}};
  this.actions.push(action);this.cursor=this.actions.length;this.resolveOrphans(action);return action.id;
 }
 diverge(reason,action){this.remoteDivergences.push({reason,actionId:action.id,kind:action.kind,packetIds:[...action.remote.packetIds]});if(this.remoteDivergences.length>200)this.remoteDivergences.shift();}
 remote(event){if(!event||!['scheduled','written','cancelled','error','coalesced'].includes(event.stage)||!Number.isInteger(event.packetId))return false;
  const record={stage:event.stage,packetId:event.packetId,tool:event.tool,d:event.d,sourceStrokeId:event.sourceStrokeId??null,actionId:event.actionId??null};
  this.remoteEvents.push(record);if(this.remoteEvents.length>600)this.remoteEvents.shift();
  const target=[...this.actions,...this.discarded].find(a=>Number.isInteger(record.actionId)&&a.id===record.actionId || (record.sourceStrokeId!==null&&a.kind==='stroke'&&a.data.sourceStrokeId===record.sourceStrokeId));
  if(!target){this.remoteOrphans.push(record);if(this.remoteOrphans.length>600)this.remoteOrphans.shift();return false;}
  this.attachRemote(target,record);return true;}
 attachRemote(action,event){const r=action.remote;if(event.stage==='scheduled')r.open=(r.open||0)+1;else r.open=Math.max(0,(r.open||0)-1);
  if(event.stage==='written'){if(event.d===1||r.lost)r.lost=false;r.wrote=true;}else if(event.stage==='cancelled'||event.stage==='error')r.lost=true;
  if(event.stage==='coalesced')return;
  if(!action.remote.packetIds.includes(event.packetId))action.remote.packetIds.push(event.packetId);
  if(event.stage==='written')action.remote.state='socket-written';else if(event.stage==='scheduled'&&action.remote.state==='untracked')action.remote.state='queued';else if(event.stage==='error'||event.stage==='cancelled')action.remote.state=event.stage;
  if(!action.remote.packetStages)action.remote.packetStages={};action.remote.packetStages[event.packetId]=event.stage;}
 historyAck(event){
  if(!event||event.stage!=='written'||!['undo','redo'].includes(event.kind)||!Number.isInteger(event.packetId))return false;
  const action=[...this.actions,...this.discarded].find(a=>(Number.isInteger(event.actionId)&&a.id===event.actionId)||(Number.isInteger(event.sourceStrokeId)&&a.kind==='stroke'&&a.data.sourceStrokeId===event.sourceStrokeId));
  if(!action)return false;
  if(!action.remote.historyStates)action.remote.historyStates={};
  action.remote.historyStates[event.packetId]=event.kind==='undo'?'undone':'present';
  this.historyAcks.push({kind:event.kind,actionId:action.id,packetId:event.packetId});
  if(this.historyAcks.length>300)this.historyAcks.shift();return true;
 }
 syncAnalysis(){
  let divergences=0,unconfirmed=0,reconciled=0;
  for(const action of [...this.actions,...this.discarded]){
   const wanted=!action.discarded&&this.actions.indexOf(action)<this.cursor&&this.actions.includes(action);
   const stages=action.remote.packetStages||{},history=action.remote.historyStates||{};
   for(const [id,stage] of Object.entries(stages)){
    if(stage!=='written')continue;
    const remotePresent=history[id]!=='undone';
    if(remotePresent!==wanted)divergences++;
    else if(history[id])reconciled++;
   }
  }
  return {divergences,reconciled,unconfirmed};
 }
 // Estado de envío de las acciones visibles. «enviado» = escrito en el socket: el servidor no confirma trazos durante la ronda.
 // Una acción cuyo inicio salió y cuyo final se descartó cuenta como no enviada y parcial. Marcas de mark(): (desde, hasta].
 mark(){return this.nextId;}
 delivery(from=0,to=Infinity){const out={total:0,local:0,pendiente:0,enviado:0,noEnviado:0,parcial:0};
  for(const a of this.actions.slice(0,this.cursor)){if(a.id<=from||a.id>to||a.kind==='clear')continue;const r=a.remote;out.total++;
   if(r.open>0)out.pendiente++;else if(r.lost){out.noEnviado++;if(r.wrote)out.parcial++;}else if(r.wrote)out.enviado++;else out.local++;}
  return out;}
 resolveOrphans(action){const pending=[];for(const e of this.remoteOrphans){if((e.actionId!==null&&e.actionId===action.id)||(e.sourceStrokeId!==null&&action.kind==='stroke'&&action.data.sourceStrokeId===e.sourceStrokeId))this.attachRemote(action,e);else pending.push(e);}this.remoteOrphans=pending;}
 historyEvent(){const item=this.lastHistoryEvent;if(!item)return null;const action=[...this.actions,...this.discarded].find(a=>a.id===item.actionId);const writes=Object.values(action?.remote?.packetStages||{}).filter(v=>v==='written').length;return {...item,expectedWritten:writes};}
 lastActionId(){return this.cursor===this.actions.length&&this.actions.length?this.actions[this.actions.length-1].id:null;}
 visible(){return this.actions.slice(0,this.cursor).map(a=>({id:a.id,kind:a.kind}));}
 status(){return {schema:'glt-document-v2',total:this.actions.length,visible:this.cursor,undone:this.actions.length-this.cursor,pendingStrokes:this.pending.size,unmatchedPixelChanges:this.staged.length,undoCount:this.undoCount,redoCount:this.redoCount,withPixels:this.actions.filter(a=>!!a.pixels).length,remoteTracked:this.actions.filter(a=>a.remote.state!=='untracked').length,remoteWrites:this.remoteEvents.filter(e=>e.stage==='written').length,remoteDivergences:this.syncAnalysis().divergences,remoteHistoryReconciled:this.syncAnalysis().reconciled,remoteHistoryAcks:this.historyAcks.length,remoteOrphans:this.remoteOrphans.length,discardedActions:this.discarded.length,remoteSync:'native-history-local-write-observed-server-not-acknowledged',compositorAnalyzed:this.actions.filter(a=>!!a.pixels?.compositor).length,blendAudited:this.actions.filter(a=>!!a.pixels?.blendAudit).length,complexityAnalyzed:this.actions.filter(a=>!!a.pixels?.complexity).length,gradientCandidates:this.actions.filter(a=>!!a.pixels?.complexity?.gradientCandidate).length,encoderAnalyzed:this.actions.filter(a=>!!a.encoder).length,encoderWarnings:this.actions.filter(a=>!!a.encoder?.warning).length,errors:[...this.errors]};}
 export(){return {schema:'glt-document-v2',width:800,height:480,cursor:this.cursor,actions:clone(this.actions),errors:[...this.errors],remoteEvents:clone(this.remoteEvents),discarded:clone(this.discarded),remoteDivergences:clone(this.remoteDivergences),historyAcks:clone(this.historyAcks),syncAnalysis:this.syncAnalysis()};}
}
window.GLTDocument=Object.freeze({create:()=>new DocumentLedger()});
})();
