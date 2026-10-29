// Shared native DOM discovery. Never select the laboratory or a preview canvas.
(()=>{'use strict';
 const own='#glt-root,#glt-painter-lab,[id^="glt-"],.glt-painter-test-surface';
 const patterns={brush:/\b(brush|pencil|pen|lapiz|lápiz|pincel)\b/i,eraser:/\b(eraser|erase|borrador|goma)\b/i,fill:/\b(fill|bucket|relleno|cubeta)\b/i,picker:/\b(eyedropper|picker|pipette|cuentagotas|gotero)\b/i,undo:/\b(undo|deshacer)\b/i,redo:/\b(redo|rehacer)\b/i};
 const classes={brush:'pen',eraser:'ers',fill:'fil',picker:'dropper',undo:'undo',redo:'redo'};
 const controls='.tool,button,[role="button"],[title],[aria-label],[data-tool],[data-tooltip],.pen,.ers,.fil,.undo,.redo';
 let observed=null,reason='not resolved',source=null;
 const native=el=>!!el?.isConnected&&!el.closest(own);
 const visible=el=>{if(!native(el)||!el.getClientRects().length)return false;const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.visibility!=='collapse'&&s.display!=='none';};
 const enabled=el=>visible(el)&&!el.disabled&&!el.closest('[disabled],[aria-disabled="true"],.disabled');
 const metadata=el=>['title','aria-label','data-tooltip','data-tool','data-testid'].map(k=>el?.getAttribute(k)||'').join(' ');
 const describe=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {tag:el.tagName,id:el.id,className:String(el.className),visible:visible(el),enabled:enabled(el),rect:{x:r.x,y:r.y,width:r.width,height:r.height}};};
 const eligible=c=>c?.tagName==='CANVAS'&&enabled(c)&&!c.closest('.ready,[aria-disabled="true"]')&&c.getBoundingClientRect().width>0&&c.getBoundingClientRect().height>0;
 function matches(el,action){return el.classList.contains(classes[action])||patterns[action]?.test(metadata(el)+' '+metadata(el.firstElementChild));}
 function hasTools(node){const items=[...node.querySelectorAll(controls)].filter(enabled);return items.some(e=>matches(e,'brush'))&&items.some(e=>matches(e,'eraser')||matches(e,'fill'));}
 function scope(canvas){let n=canvas?.parentElement;while(n&&n!==document.body&&n!==document.documentElement){if(native(n)&&hasTools(n))return n;n=n.parentElement;}return null;}
 function resolve(){
  const canvases=[...document.querySelectorAll('canvas')].filter(eligible);
  if(observed&&!eligible(observed))observed=null;
  let candidates=canvases.filter(c=>c.closest('.drawingContainer'));
  // A genuine input target is useful when a framework renames its containers.
  if(observed&&scope(observed)){source='trusted-pointer';reason=null;return {canvas:observed,root:scope(observed)};}
  if(!candidates.length)candidates=canvases.filter(c=>scope(c));
  if(candidates.length>1){
   const container=candidates[0].closest('.drawingContainer');
   if(container&&candidates.every(c=>c.closest('.drawingContainer')===container)){
    const r=container.getBoundingClientRect();
    const hit=document.elementsFromPoint?.(r.left+r.width/2,r.top+r.height/2).find(c=>candidates.includes(c)&&getComputedStyle(c).pointerEvents!=='none');
    if(hit)candidates=[hit];
   }
  }
  if(candidates.length!==1){source=null;reason=candidates.length?'ambiguous native canvases':'no active native canvas';return null;}
  const canvas=candidates[0],root=scope(canvas);
  source=canvas.closest('.drawingContainer')?'drawing-container':'canvas-and-tools';
  reason=root?null:'native controls not found near canvas';return {canvas,root};
 }
 function findTool(action){const r=resolve()?.root;if(!r||!patterns[action])return null;
  const items=[...r.querySelectorAll(controls)].filter(enabled);
  const matched=items.filter(el=>matches(el,action));
  const buttons=[...new Set(matched.map(el=>el.closest('button,[role="button"]')||el))].filter(enabled);
  // A disabled or ambiguous control must never be clicked by guesswork.
  return buttons.length===1?buttons[0]:null;
 }
 document.addEventListener('pointerdown',e=>{if(window.GLTCanvasProxy?.enabled!==true||!e.isTrusted)return;const c=e.target?.tagName==='CANVAS'?e.target:null;if(eligible(c)&&scope(c))observed=c;},true);
 // GLT must never repaint, hide or override the game's native canvas.
 // Previous releases set inline backgroundColor and a MutationObserver
 // reapplied white even after the proxy had been disabled.
 const backgroundState={applied:0,lastReason:'disabled-native-canvas-unmodified'};
 function ensureWhiteNativeBackground(){
  backgroundState.lastReason='disabled-native-canvas-unmodified';
  return false;
 }
 window.GLTNativeDOM=Object.freeze({resolve,findTool,visible,enabled,describe,ensureWhiteNativeBackground,backgroundState,diagnostics(){const result=resolve();return {source,reason,canvas:describe(result?.canvas),root:describe(result?.root),canvases:[...document.querySelectorAll('canvas')].filter(native).slice(0,20).map(c=>({...describe(c),width:c.width,height:c.height,ancestors:(()=>{const a=[];for(let p=c.parentElement;p&&a.length<5;p=p.parentElement)a.push({tag:p.tagName,id:p.id,className:String(p.className)});return a;})()})),controls:[...document.querySelectorAll(controls)].filter(native).slice(0,80).map(e=>({...describe(e),metadata:metadata(e).trim().slice(0,160)}))};}});
})();
