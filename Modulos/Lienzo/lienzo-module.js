// Lienzo · Adaptador con el ciclo de vida de Core: traduce activar y desactivar a las órdenes que ya entienden el motor y sus
// funciones. El módulo sigue ACTIVE en el lobby y entre rondas; las sesiones de dibujo las monta y libera native-canvas.js.
// Solo la desactivación desde Core cancela un trazo: las rondas y la salida de partida no pasan por aquí.
(()=>{'use strict';
 const L=window.GLTLifecycle,NC=window.GLTNativeCanvas;if(!L||!NC)return;
 const show=enabled=>window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:module-visibility',{detail:{name:'Lienzo',enabled}}));
 // Desactivar con operaciones en cola no las pierde en silencio: con la entrada ya bloqueada, la cola sigue a su ritmo hasta
 // vaciarse, como mucho DRAIN_MS. Terminan antes el cierre de la sesión, «Desactivar ya» y una reactivación pedida mientras
 // tanto, que deja la sesión como estaba. Lo que quede lo corta el apagado del espejo y lo cuenta el aviso de entrega.
 // La cola se observa en dos lecturas seguidas: el estado de MAIN llega con un instante de retraso.
 const DRAIN_MS=5000,POLL_MS=100;let draining=null;
 const queued=()=>window.GLTStrokeProtocol?.status?.()?.queued??0,pending=()=>window.GLTCanvasProxy?.delivery?.()?.pendiente??0;
 const drainNotice=(n,run)=>window.GLTCore?.ui?.notice?.('lienzo-drain',run?`Enviando ${n===1?'1 operación pendiente':n>1?n+' operaciones pendientes':'lo pendiente'} antes de desactivar Lienzo…`:null,{action:run?{label:'Desactivar ya',run}:null});
 function drainQueue(){if(draining)return draining.done;
  const d={},t0=Date.now();let finish,cancel=false,empty=0,timer=0,shown=false;d.done=new Promise(ok=>finish=ok);draining=d;
  const stop=()=>{cancel=true;step();};
  function step(){if(draining!==d)return;let end=null;
   if(L.status('Lienzo').desired&&!L.invalidated)end='reactivated';else if(!NC.mounted||NC.state!=='ACTIVE')end='closed';else if(cancel)end='cancel';
   else if(!queued()&&!pending()){if(++empty>=2)end='empty';}else empty=0;
   if(!end&&Date.now()-t0>=DRAIN_MS)end='timeout';
   if(end){clearInterval(timer);draining=null;if(shown)drainNotice(null);finish(end);return;}
   if(empty)return;shown=true;drainNotice(pending(),stop);}
  timer=setInterval(step,POLL_MS);step();return d.done;}
 L.define({id:'Lienzo',title:'Lienzo',
  // Activar vence a un «false» heredado de la antigua casilla, que por sí solo mantendría Lienzo apagado al recargar.
  alsoSave:on=>on?{gltNativeCanvas:true}:null,
  // Con la extensión recargada, el dibujo en curso no se corta: Lienzo termina con la ronda y no vuelve a montarse.
  contextLost:'drain',drain:done=>NC.drain(done),
  enable(){window.GLTCore?.ui?.notice?.('lienzo-oculto',null);show(true);},
  ...(NC.prepareDisable?{prepareDisable:ctx=>NC.prepareDisable(ctx)}:{}),
  // Antes de liberar nada: primero la entrada, después se vacía la cola y al final se corta la transmisión.
  quiesce(){NC.halt();},
  async disable(){NC.halt();const how=await drainQueue();
   if(how==='reactivated'){NC.resume();return;}
   window.GLTCanvasProxy?.setMirrorEnabled?.(false);const before=NC.lastEnd;show(false);const end=NC.lastEnd;if(end!==before&&end?.error)throw Error(end.error);
   // P2: el lienzo de Gartic no contiene lo dibujado con Lienzo. Solo se avisa si en esta ronda se escribió algún trazo GLT;
   // «enviado» no significa aceptado por el servidor, y no se toca el lienzo nativo.
   let log=null;try{log=window.GLTStrokeProtocol?.turnLog?.();}catch{}
   if(log?.glt>0&&!L.invalidated)window.GLTCore?.ui?.notice?.('lienzo-oculto','Los trazos de Lienzo enviados en esta ronda pueden no verse en el lienzo de Gartic mientras Lienzo esté desactivado. Si lo reactivas en esta misma ronda, volverán a mostrarse.');},
  status:()=>({phase:NC.state,reason:NC.reason}),
  guard:()=>NC.guard(),
  guardText:{none:'La ronda ya terminó: puedes desactivar Lienzo sin riesgo.',
   round:'Hay una ronda de dibujo en curso. Si desactivas Lienzo, dejarás de poder dibujar con él; lo pendiente se enviará primero (como máximo 5 s) y después Gartic recuperará su lienzo. Lo ya enviado no se borra.',
   stroke:'Tienes un trazo en curso: si desactivas Lienzo, se cancela a propósito y se retira lo que ya se hubiera enviado de él; esa cancelación no cuenta como operación pendiente perdida. Lo pendiente de antes se enviará primero (como máximo 5 s) y después Gartic recuperará su lienzo. El resto de lo ya enviado no se borra.',
   unknown:'No se puede saber si hay una ronda en curso. Si desactivas Lienzo ahora, puede perderse lo que estés dibujando.'},
 });
 // Hasta que Core lo active, ninguna función del lienzo queda montada, tampoco si está desactivado desde el arranque.
 show(false);
})();
