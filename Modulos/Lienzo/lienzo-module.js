// Lienzo · Adaptador con el ciclo de vida de Core: traduce activar y desactivar a las órdenes que ya entienden el motor y sus
// funciones. El módulo sigue ACTIVE en el lobby y entre rondas; las sesiones de dibujo las monta y libera native-canvas.js.
// Solo la desactivación desde Core cancela un trazo: las rondas y la salida de partida no pasan por aquí.
(()=>{'use strict';
 const L=window.GLTLifecycle,NC=window.GLTNativeCanvas;if(!L||!NC)return;
 const show=enabled=>window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:module-visibility',{detail:{name:'Lienzo',enabled}}));
 L.define({id:'Lienzo',title:'Lienzo',
  enable(){show(true);},
  // Antes de liberar nada: primero la entrada, después la transmisión.
  quiesce(){NC.halt();window.GLTCanvasProxy?.setMirrorEnabled?.(false);},
  disable(){NC.halt();window.GLTCanvasProxy?.setMirrorEnabled?.(false);const before=NC.lastEnd;show(false);const end=NC.lastEnd;if(end!==before&&end?.error)throw Error(end.error);},
  status:()=>({phase:NC.state,reason:NC.reason}),
 });
 // Hasta que Core lo active, ninguna función del lienzo queda montada, tampoco si está desactivado desde el arranque.
 show(false);
})();
