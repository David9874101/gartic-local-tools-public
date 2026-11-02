// Estado de envío de la ronda: indicador de lo pendiente y aviso de lo que quedó sin enviar al cerrarse. Solo informa con los
// registros de GLT: «enviado» es escrito en el socket, no aceptado por Gartic, y nada de esto recupera lo perdido ni cambia la cola.
// Desactivar Lienzo a mano también avisa: el vaciado previo (lienzo-module.js) puede terminar con operaciones sin enviar.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas;if(!NC?.registerFeature)return;
 const CSS='.glt-delivery{position:absolute;left:6px;top:6px;z-index:2;padding:2px 7px;border-radius:7px;font:600 11px/15px sans-serif;pointer-events:none;color:var(--glt-text,#fff9ed);background:var(--glt-bar,#513e7d)}';
 const pending=m=>{const d=window.GLTCanvasProxy?.delivery?.(m);return d?d.pendiente:0;};
 const proto=()=>window.GLTStrokeProtocol,proxy=()=>window.GLTCanvasProxy;
 // Tras cerrar la sesión la cola todavía descarta lo suyo: se espera a que se vacíe, con tope, y se cuenta solo esa ronda.
 function closing(from,kind){const to=proxy()?.deliveryMark?.();let tries=0;const t=setInterval(()=>{if((proto()?.status?.()?.queued??0)>0&&++tries<30)return;clearInterval(t);
   const d=proxy()?.delivery?.(from,to);if(!d)return;const lost=d.noEnviado+d.local+d.pendiente;window.GLTCore?.log?.('info','Lienzo','Ronda cerrada: '+JSON.stringify(d));
   // Al desactivar a mano se cuentan solo las pendientes descartadas; un trazo a medias se canceló a propósito y se dice aparte.
   const manual=kind==='manual',cut=manual&&NC.lastEnd?.cancelledStroke?' El trazo a medias se canceló a propósito al desactivar y no está incluido.':'';
   if(lost>0&&(kind==='round'||kind==='exit'||manual))window.GLTCore?.ui?.notice?.('lienzo-delivery',`${lost===1?'1 operación':lost+' operaciones'}${manual?(lost===1?' pendiente':' pendientes'):''} de la ronda no llegaron a enviarse a Gartic${manual?' al desactivar Lienzo':''} y no se pueden recuperar.${cut}`);},150);}
 NC.registerFeature({id:'delivery',mount(api){
  const style=document.createElement('style');style.textContent=CSS;document.head.append(style);
  const el=document.createElement('div');el.className='glt-delivery';el.hidden=true;api.stage.append(el);
  let t=0;const show=()=>{t=0;const n=pending(api.roundMark);el.hidden=!n;if(n)el.textContent='Pendientes de enviar: '+n;};
  const off=proto()?.subscribe?.(()=>{if(!t)t=setTimeout(show,200);});
  api.signal.addEventListener('abort',()=>{clearTimeout(t);off?.();el.remove();style.remove();if(NC.mounted)return;const m=api.roundMark,kind=NC.lastEnd?.kind;queueMicrotask(()=>closing(m,kind));},{once:true});
  return null;}});
})();
