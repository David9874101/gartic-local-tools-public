// Content world: maps lab events to the GPMod-inspired wire encoder in MAIN.
(()=>{'use strict';let enabled=false;let state={observed:false,enabled:false,turn:null,sent:0,captured:0,lastError:''};const listeners=new Set();
 // Canal privado con el mundo principal (protocol-channel.js): los datos ya llegan validados y copiados según el contrato.
 const channel=window.GLTProtocolChannel;
 channel?.on('status',s=>{state=s;enabled=!!state.enabled;for(const fn of listeners){try{fn({...state})}catch{}}});
 let requestSequence=0;const results=new Map();
 channel?.on('result',r=>{if(results.has(r.requestId))results.set(r.requestId,r.ok);});
 // Registro del turno (continuidad visual): respuesta síncrona al despacho; se guarda la última copia por revisión.
 const logs=new Map();let lastLog=null,lastAlbum=null;
 channel?.on('turnlog',r=>{if(logs.has(r.requestId))logs.set(r.requestId,r);});channel?.on('album',r=>{if(logs.has(r.requestId))logs.set(r.requestId,r);});
 const send=detail=>channel?.command(detail);
 function event(op){if(!enabled||!op)return false;
  if(op.type==='stroke:start')send({kind:'start',strokeId:op.strokeId,tool:op.tool,color:op.color,size:op.size,opacity:op.opacity,point:op.point,sourceStrokeId:op.strokeId,...(op.capas===true?{capas:true}:{})});
  else if(op.type==='stroke:move')send({kind:'move',strokeId:op.strokeId,points:op.points,sourceStrokeId:op.strokeId});
  else if(op.type==='stroke:end'||op.type==='stroke:cancel')send({kind:'end',strokeId:op.strokeId,cancel:op.type==='stroke:cancel',sourceStrokeId:op.strokeId});
  else if(op.type==='lasso')send({kind:'lasso',points:op.points,color:op.color,opacity:op.opacity,actionId:op.actionId});
  else if(op.type==='fill')send({kind:'fill',runs:op.runs,color:op.color,opacity:op.opacity,actionId:op.actionId});
else if(op.type==='shape')send({kind:'shape',tool:op.tool,points:op.points,color:op.color,opacity:op.opacity,size:op.size,actionId:op.actionId,...(op.capas===true?{capas:true}:{})});
  else return false;
  return true;
 }
 window.GLTStrokeProtocol=Object.freeze({event,bootstrapWhite(noLocalDrawing){send({kind:'bootstrap',noLocalDrawing:!!noLocalDrawing});return !!state.observed;},enable(value){send({kind:'enable',value:!!value});},ready(value){send({kind:'ready',value:!!value});},setSpace(w,h,gameW,gameH){send({kind:'space',w,h,gameW,gameH});},snapshot(payload){if(!enabled||!payload)return false;const requestId='snapshot-'+(++requestSequence);results.set(requestId,false);send({kind:'snapshot',payload,requestId});const ok=results.get(requestId);results.delete(requestId);return ok;},nativeHistory(kind,target){if(!target||!['undo','redo'].includes(kind))return false;send({kind:'remote-'+kind,actionId:target.actionId,sourceStrokeId:target.sourceStrokeId,expectedWritten:target.expectedWritten??0});return true;},turnLog(){const requestId='turnlog-'+(++requestSequence);logs.set(requestId,null);send({kind:'turnlog',requestId,rev:lastLog?.rev??null});const r=logs.get(requestId);logs.delete(requestId);if(!r)return null;
  if(!r.same)lastLog={turn:r.turn,rev:r.rev,overflow:r.overflow,items:r.items,base:r.base??null};const l=lastLog;if(!l||l.turn!==r.turn)return null;
  let g=0,n=0,s=0;for(const x of l.items)x.o==='g'?g++:x.o==='n'?n++:s++;return {turn:l.turn,rev:l.rev,overflow:l.overflow,items:l.items,base:l.base,glt:g,native:n,server:s};},
 // Páginas del álbum capturadas pasivamente por el emisor (solo listas de dibujo). Solo lectura: no envía nada a Gartic.
 album(){const requestId='album-'+(++requestSequence);logs.set(requestId,null);send({kind:'album',requestId,rev:lastAlbum?.rev??null});const r=logs.get(requestId);logs.delete(requestId);if(!r)return null;
  if(!r.same)lastAlbum={rev:r.rev,pages:r.pages};return {rev:lastAlbum.rev,pages:lastAlbum.pages};},
 cancelPending(target){if(target)send({kind:'cancel-pending',actionId:target.actionId,sourceStrokeId:target.sourceStrokeId});},setMode(value){send({kind:'mode',value});},status(){return {...state}},subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn)}});
 channel?.query();
})();
