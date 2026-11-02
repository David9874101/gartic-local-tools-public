// GLT demo: un único emisor WebSocket (DrawBot-live) + registro local.
(()=>{'use strict';
const entries=[],subscribers=new Set(),statusSubscribers=new Set();const encoderStats={analyzed:0,warnings:0,errors:0,last:null};let sequence=0,strokeSequence=0,enabled=false,armed=false;const pendingOps=[];let pendingDropped=0,pendingInvalidated=false,activating=false;const MAX_PENDING=12000;let remoteDirty=false,remoteDirtyReason="";const liveStats={mirrored:0,cancelled:0,remoteUndoPending:0};const SAFETY_FILL_RATIO=.80;const safety={blockedHugeFills:0,blockedHugePixels:0,lastBlocked:null};
const now=()=>Math.round(performance.now()*1000)/1000;
const documentLedger=window.GLTDocument?.create?.()||null;
window.GLTProtocolChannel?.on('dispatch',d=>{documentLedger?.remote?.(d);});
window.GLTProtocolChannel?.on('history',d=>{documentLedger?.historyAck?.(d);});
function status(){const protocol=window.GLTStrokeProtocol?.status?.()||{};return {phase:enabled?'ready':armed?'pending':'idle',message:enabled?(remoteDirty?'En vivo · historial nativo experimental: '+remoteDirtyReason:'Proxy EN VIVO · Ctrl+Z remoto sólo cancela paquetes pendientes'):armed?`Esperando evento nativo de Gartic · ${pendingOps.length} eventos locales pendientes${pendingInvalidated?' (historial modificado: no se reproducirán)':''}`:'Proxy desactivado',enabled,connected:enabled&&!!protocol.observed,protocol,lastError:protocol.lastError||''};}
function publish(){const s=status();for(const fn of statusSubscribers){try{fn(s)}catch{}}}
function record(op){if(!op||typeof op.type!=='string')return false;const item={...op,sequence:++sequence,timeMs:now()};entries.push(item);if(item.type==='lasso'||item.type==='fill'){try{item.encoder=window.GLTEncoder?.analyze?.(item)||null;encoderStats.analyzed++;encoderStats.last=item.encoder;if(!item.encoder?.valid)encoderStats.errors++;else if(item.encoder.warning)encoderStats.warnings++;}catch(error){encoderStats.errors++;encoderStats.last={valid:false,reason:String(error)};}}documentLedger?.observe(item);
// Las cubetas casi completas (rellenar el fondo) se transmiten como en el juego nativo, que también las envía
// (REA_FINDINGS: Tool 8 blancas de miles de rectángulos). Ya se pueden deshacer en remoto con d:2; solo se contabilizan.
if(item.type==='fill'&&Array.isArray(item.runs)){
 const rows=new Map();for(const r of item.runs){if(!Array.isArray(r)||r.length!==3||!r.every(Number.isFinite))continue;const [y,a,b]=r;if(y<0||y>=480||a<0||b>800||b<=a)continue;let seg=rows.get(y);if(!seg)rows.set(y,seg=[]);seg.push([a,b]);}
 let area=0;for(const seg of rows.values()){seg.sort((a,b)=>a[0]-b[0]);let lo=-1,hi=-1;for(const [a,b] of seg){if(a>hi){if(hi>lo)area+=hi-lo;lo=a;hi=b;}else hi=Math.max(hi,b);}if(hi>lo)area+=hi-lo;}
 if(area>=800*480*SAFETY_FILL_RATIO){safety.blockedHugeFills++;safety.blockedHugePixels+=area;safety.lastBlocked={sequence:item.sequence,area,ratio:Number((area/(800*480)).toFixed(4)),reason:'near-full-canvas-fill (transmitida)'};}
}
if(item.type==='undo'||item.type==='redo'){
  const history=documentLedger?.historyEvent?.();
  if(history&&enabled){
    if(item.type==='undo')window.GLTStrokeProtocol?.cancelPending?.(history);
    window.GLTStrokeProtocol?.nativeHistory?.(item.type,history);
    if(item.type==='undo')liveStats.cancelled++;
  }
  // State is provisional until the native server accepts the history command.
  remoteDirty=true;remoteDirtyReason='Esperando validar deshacer/rehacer remoto en el álbum';
 }else{
  if(item.type==='lasso'||item.type==='fill'||item.type==='shape')item.actionId=documentLedger?.lastActionId?.()??null;
  if(enabled&&!item.mirrorBlocked&&['stroke:start','stroke:move','stroke:end','stroke:cancel','lasso','fill','shape'].includes(item.type)){
   window.GLTStrokeProtocol?.event?.(item);liveStats.mirrored++;
  }
 }
 // Never automatically replay pre-calibration operations: they may have been undone.

for(const fn of subscribers){try{fn(entries.length,item)}catch{}}return true;}
function stagePixelChange(change){return documentLedger?.stagePixelChange(change)??false;}
function beginStroke({tool,color,opacity,size,device,point}){const strokeId=++strokeSequence;record({type:'stroke:start',strokeId,tool,color,opacity,size,device,point});return strokeId;}
function moveStroke(strokeId,points){return Number.isInteger(strokeId)&&Array.isArray(points)&&points.length?record({type:'stroke:move',strokeId,points}):false;}
function endStroke(strokeId,cancelled=false){return Number.isInteger(strokeId)?record({type:cancelled?'stroke:cancel':'stroke:end',strokeId}):false;}
function flushPending(){if(!enabled||!pendingOps.length)return;const batch=pendingOps.splice(0);if(pendingInvalidated){pendingDropped+=batch.length;return;}for(const op of batch)window.GLTStrokeProtocol?.event(op);}
function setMirrorEnabled(value){armed=!!value;if(!armed){enabled=false;pendingOps.length=0;pendingInvalidated=false;window.GLTStrokeProtocol?.enable(false);publish();return false;}
 const st=window.GLTStrokeProtocol?.status?.()||{};
 if(st.observed&&st.socketOpen){window.GLTStrokeProtocol?.enable(true);enabled=!!window.GLTStrokeProtocol?.status?.().enabled;/* no stale replay */}
 else{enabled=false;window.GLTStrokeProtocol?.bootstrapWhite?.(entries.length===0);}
 publish();return enabled;}
// Avoid feedback: protocol-status must never synchronously trigger another status publish.
window.GLTStrokeProtocol?.subscribe?.(state=>{if(armed&&!enabled&&!activating&&state.observed&&state.socketOpen){activating=true;try{window.GLTStrokeProtocol?.enable(true);enabled=!!window.GLTStrokeProtocol?.status?.().enabled;/* no stale replay */}finally{activating=false;}}if(enabled&&!state.enabled&&(!state.observed||!state.socketOpen))enabled=false;for(const fn of statusSubscribers){try{fn({...status(),protocol:state})}catch{}}});
// Core is the authority for the entire Lienzo module: turning it off cuts transmission.
window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo'&&e.detail.enabled===false)setMirrorEnabled(false);});
window.GLTCanvasProxy=Object.freeze({get enabled(){return enabled},get connected(){return status().connected},record,beginStroke,moveStroke,endStroke,
 stagePixelChange,setMirrorEnabled,getStatus:status,sendVisibleSnapshot(payload){if(!enabled||!payload||payload.schema!=='glt-raster-v1')return false;return window.GLTStrokeProtocol?.snapshot?.(payload)===true;},diagnostics:()=>({version:'4.6.14',liveStats,remoteDirty,remoteDirtyReason,safety:{...safety,threshold:SAFETY_FILL_RATIO},activation:{armed,enabled,pending:pendingOps.length,dropped:pendingDropped,invalidated:pendingInvalidated,method:'native-calibration-with-prebuffer'},encoder:{...encoderStats},protocol:window.GLTStrokeProtocol?.status?.()||null,operationsRecorded:entries.length,document:documentLedger?.status?.()||null}),
 exportDocument:()=>JSON.stringify(documentLedger?.export?.()||{},null,2),getDocumentStatus:()=>documentLedger?.status?.()||null,
 exportData:()=>JSON.stringify({schema:'glt-strokes-v2',localOnly:!enabled,canvas:{width:800,height:480},operations:entries},null,2),
 deliveryMark:()=>documentLedger?.mark?.()??0,delivery:(from,to)=>documentLedger?.delivery?.(from,to)||null,
 count:()=>entries.length,clearLog:()=>{entries.length=0;sequence=0;/* strokeSequence es monotónico: MAIN agrupa el historial remoto por sourceStrokeId hasta el cambio de turno. Solo se limpia el registro: el ledger se conserva porque la pila de deshacer del pintor sigue refiriéndose a esas acciones */for(const fn of subscribers)try{fn(0,null)}catch{}},
 subscribe:fn=>{subscribers.add(fn);return()=>subscribers.delete(fn)},subscribeStatus:fn=>{statusSubscribers.add(fn);fn(status());return()=>statusSubscribers.delete(fn)},sendStroke:()=>false});
})();
