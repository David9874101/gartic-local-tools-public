// Adaptador de herramientas nativas y acciones, sin lienzo alternativo.
(() => {'use strict';
 const patterns={brush:/\b(brush|pencil|pen|lapiz|lápiz|pincel|draw)\b/i,eraser:/\b(eraser|erase|borrador|goma)\b/i,picker:/\b(eyedropper|eye.dropper|picker|pipette|cuentagotas|gotero)\b/i,fill:/\b(fill|bucket|paint.bucket|relleno|cubeta)\b/i,undo:/\b(undo|deshacer)\b/i,redo:/\b(redo|rehacer)\b/i};
 let lastSize=-1;
 const root=()=>window.GLTNativeDOM?.resolve()?.root||null;
 const nativeClasses={brush:'pen',eraser:'ers',fill:'fil',picker:'dropper',undo:'undo',redo:'redo'};
 let lastResult=null;
 const describe=el=>window.GLTNativeDOM?.describe(el);
 const findTool=action=>window.GLTNativeDOM?.findTool(action)||null;
 const visible=el=>window.GLTNativeDOM?.enabled(el);
 function tools(action){const el=findTool(action);if(!el){lastResult={action,ok:false,reason:'native tool not found'};return false;}
  (el.closest('button,[role="button"]')||el).click();lastResult={action,ok:true,target:describe(el)};return true;
 }
 function sizes(){const r=root();if(!r)return [];
  for(const selector of ['.options .thickness','.thickness','.sizes .size','.size-list .size','.size-selector button','.sizeSelector button','.brushSizes button','.sizes button','[class*="sizeList"] button','[class*="sizeSelector"] button']){
   const found=[...r.querySelectorAll(selector)].filter(visible);if(found.length>=5&&found.length<=12)return found.slice(0,5);
  }
  const found=[...r.querySelectorAll('.size')].filter(visible);return found.length>=5&&found.length<=12?found.slice(0,5):[];
 }
 function current(items){const i=items.findIndex(el=>el.classList.contains('sel')||el.classList.contains('selected')||el.classList.contains('active')||el.getAttribute('aria-pressed')==='true'||el.getAttribute('data-selected')==='true');return i>=0?i:lastSize;}
 function sizeClick(i,items=sizes()){if(items.length<5){lastResult={action:'size',ok:false,reason:'native sizes not found'};return false;}lastSize=Math.max(0,Math.min(4,i));items[lastSize].click();lastResult={action:'size',ok:true,target:describe(items[lastSize])};return true;}
 function execute(action){if(action==='smaller'||action==='larger'){
  const items=sizes();if(items.length<5)return false;const i=current(items);return sizeClick(Math.max(0,Math.min(4,(i<0?2:i)+(action==='smaller'?-1:1))),items);
 }if(/^size[1-5]$/.test(action))return sizeClick(Number(action.at(-1))-1);return tools(action);}
 window.GLTCanvasTools=Object.freeze({execute,availableSizes:()=>sizes().length,diagnostics:()=>({rootFound:!!root(),tools:Object.fromEntries(Object.keys(nativeClasses).map(a=>[a,describe(findTool(a))])),sizes:sizes().map(describe),lastResult})});
})();
