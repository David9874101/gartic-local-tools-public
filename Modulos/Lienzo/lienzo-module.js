// Lienzo · Adaptador con el ciclo de vida de Core: traduce activar y desactivar a las órdenes que ya entienden el motor y sus
// funciones. El módulo sigue ACTIVE en el lobby y entre rondas; las sesiones de dibujo las monta y libera native-canvas.js.
// Solo la desactivación desde Core cancela un trazo: las rondas y la salida de partida no pasan por aquí.
(()=>{'use strict';
 const L=window.GLTLifecycle,NC=window.GLTNativeCanvas;if(!L||!NC)return;
 const show=enabled=>window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:module-visibility',{detail:{name:'Lienzo',enabled}}));
 L.define({id:'Lienzo',title:'Lienzo',
  // Activar vence a un «false» heredado de la antigua casilla, que por sí solo mantendría Lienzo apagado al recargar.
  alsoSave:on=>on?{gltNativeCanvas:true}:null,
  // Con la extensión recargada, el dibujo en curso no se corta: Lienzo termina con la ronda y no vuelve a montarse.
  contextLost:'drain',drain:done=>NC.drain(done),
  enable(){show(true);},
  // Antes de liberar nada: primero la entrada, después la transmisión.
  quiesce(){NC.halt();window.GLTCanvasProxy?.setMirrorEnabled?.(false);},
  disable(){NC.halt();window.GLTCanvasProxy?.setMirrorEnabled?.(false);const before=NC.lastEnd;show(false);const end=NC.lastEnd;if(end!==before&&end?.error)throw Error(end.error);},
  status:()=>({phase:NC.state,reason:NC.reason}),
  guard:()=>NC.guard(),
  guardText:{none:'La ronda ya terminó: puedes desactivar Lienzo sin riesgo.',
   round:'Hay una ronda de dibujo en curso. Si desactivas Lienzo, dejará de enviarse lo que dibujes y Gartic recuperará su lienzo. Lo ya enviado no se borra.',
   stroke:'Tienes un trazo en curso y puede quedar incompleto. Si desactivas Lienzo, se cancela sin enviar nada más y Gartic recupera su lienzo. Lo ya enviado no se borra.',
   unknown:'No se puede saber si hay una ronda en curso. Si desactivas Lienzo ahora, puede perderse lo que estés dibujando.'},
 });
 // Hasta que Core lo active, ninguna función del lienzo queda montada, tampoco si está desactivado desde el arranque.
 show(false);
})();
