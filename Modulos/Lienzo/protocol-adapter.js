// Content world: maps lab events to the GPMod-inspired wire encoder in MAIN.
(()=>{'use strict';let enabled=false;let state={observed:false,enabled:false,turn:null,sent:0,captured:0,lastError:''};const listeners=new Set();
 document.addEventListener('glt:protocol-status',e=>{if(e.detail&&typeof e.detail==='object'){state={...e.detail};enabled=!!state.enabled;for(const fn of listeners){try{fn({...state})}catch{}}}});
 let requestSequence=0;const results=new Map();
 document.addEventListener('glt:protocol-result',e=>{if(results.has(e.detail?.requestId))results.set(e.detail.requestId,e.detail.ok===true);});
 const send=detail=>document.dispatchEvent(new CustomEvent('glt:protocol-command',{detail}));
 function event(op){if(!enabled||!op)return false;
  if(op.type==='stroke:start')send({kind:'start',strokeId:op.strokeId,tool:op.tool,color:op.color,size:op.size,opacity:op.opacity,point:op.point,sourceStrokeId:op.strokeId});
  else if(op.type==='stroke:move')send({kind:'move',strokeId:op.strokeId,points:op.points,sourceStrokeId:op.strokeId});
  else if(op.type==='stroke:end'||op.type==='stroke:cancel')send({kind:'end',strokeId:op.strokeId,cancel:op.type==='stroke:cancel',sourceStrokeId:op.strokeId});
  else if(op.type==='lasso')send({kind:'lasso',points:op.points,color:op.color,opacity:op.opacity,actionId:op.actionId});
  else if(op.type==='fill')send({kind:'fill',runs:op.runs,color:op.color,opacity:op.opacity,actionId:op.actionId});
else if(op.type==='shape')send({kind:'shape',tool:op.tool,points:op.points,color:op.color,opacity:op.opacity,size:op.size,actionId:op.actionId});
  else return false;
  return true;
 }
 window.GLTStrokeProtocol=Object.freeze({event,bootstrapWhite(noLocalDrawing){send({kind:'bootstrap',noLocalDrawing:!!noLocalDrawing});return !!state.observed;},enable(value){send({kind:'enable',value:!!value});},ready(value){send({kind:'ready',value:!!value});},setSpace(w,h,gameW,gameH){send({kind:'space',w,h,gameW,gameH});},snapshot(payload){if(!enabled||!payload)return false;const requestId='snapshot-'+(++requestSequence);results.set(requestId,false);send({kind:'snapshot',payload,requestId});const ok=results.get(requestId);results.delete(requestId);return ok;},nativeHistory(kind,target){if(!target||!['undo','redo'].includes(kind))return false;send({kind:'remote-'+kind,actionId:target.actionId,sourceStrokeId:target.sourceStrokeId,expectedWritten:target.expectedWritten??0});return true;},cancelPending(target){if(target)send({kind:'cancel-pending',actionId:target.actionId,sourceStrokeId:target.sourceStrokeId});},setMode(value){send({kind:'mode',value});},status(){return {...state}},subscribe(fn){listeners.add(fn);fn({...state});return()=>listeners.delete(fn)}});
 document.dispatchEvent(new Event('glt:protocol-query'));
})();
