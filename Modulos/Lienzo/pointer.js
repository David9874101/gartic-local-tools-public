// Adaptador sin interferencia: expone exclusivamente el puntero real del Core.
(() => {'use strict';
 const core=window.GLTCore;if(!core)return;
 window.GLTCanvasPointer=Object.freeze({
  get:(rect)=>core.pointer.get('lienzo',rect),
  lastPen:()=>core.pointer.last('pen'),
  active:()=>core.pointer.active()
 });
})();
