// MAIN-world observation only: no socket interception, network payloads or direct drawing.
(()=>{'use strict';
 const types=new Set(['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup','touchstart']);
 const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
 const registry=new WeakMap(),records=[];let seq=0;
 const native=t=>!!t?.closest?.('.drawingContainer')&&!t.closest('#glt-painter-lab,#glt-root');
 const globalTarget=t=>t===document||t===window;
 const describe=t=>globalTarget(t)?(t===window?'window':'document'):(t.tagName+'.'+String(t.className));
 function intercept(type,listener,options){
  if(!types.has(type)||!listener||(!native(this)&&!globalTarget(this)))return add.call(this,type,listener,options);
  const capture=typeof options==='boolean'?options:!!options?.capture;
  let map=registry.get(this);if(!map){map=new Map;registry.set(this,map);}
  let entries=map.get(listener);if(!entries){entries=[];map.set(listener,entries);}
  let entry=entries.find(x=>x.type===type&&x.capture===capture);
  if(!entry){
   const target=this,record={id:++seq,type,target:describe(target),direct:!globalTarget(target),trusted:0,synthetic:0,errors:0,lastError:null,active:false};
   entry={type,capture,record,target,wrapped:function(event){
    if(entry.once)record.active=false;const relevant=native(event.target);
    if(relevant)record[event.isTrusted?'trusted':'synthetic']++;
    try{return typeof listener==='function'?listener.call(this,event):listener.handleEvent(event);}
    catch(error){if(relevant){record.errors++;record.lastError=String(error?.message||error).slice(0,300);}throw error;}
   }};
   entries.push(entry);records.push(entry);if(records.length>300)records.shift();
  }
  entry.once=!!(typeof options==='object'&&options?.once);entry.record.active=!options?.signal?.aborted;
  if(options?.signal)add.call(options.signal,'abort',()=>{entry.record.active=false;},{once:true});
  return add.call(this,type,entry.wrapped,options);
 }
 EventTarget.prototype.addEventListener=intercept;
 EventTarget.prototype.removeEventListener=function(type,listener,options){const capture=typeof options==='boolean'?options:!!options?.capture;const entry=registry.get(this)?.get(listener)?.find(x=>x.type===type&&x.capture===capture);if(entry)entry.record.active=false;return remove.call(this,type,entry?.wrapped||listener,options);};
 add.call(document,'glt:native-probe-request',()=>{
  const live=records.filter(x=>globalTarget(x.target)||x.target.isConnected).map(x=>({...x.record}));
  const direct=live.filter(x=>x.direct&&x.active),pointer=direct.some(x=>x.type==='pointerdown'),mouse=direct.some(x=>x.type==='mousedown');
  const mode=pointer?'pointer':mouse?'mouse':null;
  document.dispatchEvent(new CustomEvent('glt:native-probe-response',{detail:JSON.stringify({installed:true,mode,handlers:live})}));
 });
})();
