// Lienzo · Capas (EXPERIMENTAL, desactivado por defecto). Varias capas con historial propio sobre el lienzo de GLT. Cada capa es un
// GLTPainter localOnly con un sumidero de captura (R2): dibujar NO envía nada por sí mismo. El ENVÍO a Gartic lo decide la política
// del núcleo (nucleo/envio.mjs) y lo ejecuta este integrador con el emisor existente (GLTStrokeProtocol.event con capas:true, R1-a):
// de abajo arriba, por capas completas, cuando el reloj del turno lo exige (sin botón obligatorio; «Enviar ahora» es opcional); la
// capa frontera queda en vivo y lo que queda por debajo ya no admite trazos. Una composición que no se puede reproducir fielmente
// detiene el envío con el motivo. Nunca se reenvía nada automáticamente sin probar que no hay duplicados ni desorden. «Listo» es
// independiente: nunca lo pulsa ni lo envía este módulo; solo avisa antes si queda algo sin enviar.
// Reglas, historiales y estados: núcleo de capas (window.GLTCapasNucleo, generado desde nucleo/*.mjs).
// Se monta con GLTNativeCanvas.registerFeature y se libera con api.signal: al desactivar Lienzo o las capas no queda nada montado
// y GLT funciona como antes. Solo en turnos estándar (como NORMAL): con fondo, heredado, referencia o SECRETO no se activa.
// Seguridad: con las capas activadas hay tres modos y el paso a dibujar normal es siempre explícito: CAPAS (montadas; el envío lo
// lleva la política), EN PAUSA (turno no verificado o no compatible: no se dibuja ni se envía, con aviso sobre el lienzo) y NORMAL
// (el usuario eligió dibujar normal en ESTE turno: se envía como siempre).
// Interfaz: sección en Core (details.glt-core-addon) para activarlo y una ventana del gestor central de Core (GLTCore.windows) para el
// panel, que decide posición, compactación, minimización y colisiones; aquí solo se pinta su contenido. Solo tokens --glt-*.
// Repintado multicapa (EXPERIMENTAL, 2026-11-13, ajuste «repintado», desactivado por defecto): si en un turno vacío el proyecto solo choca
// por borrador entre capas, la política (nucleo/envio.mjs) pide publicar la COMPOSICIÓN entera. Aquí se calcula el plan con
// el optimizador validado en Gartic real (ráster del álbum) sobre una instantánea inmutable. Desde 2026-11-13 el cálculo NO se hace en
// la página (Brave Shields altera ahí las lecturas del lienzo): se pide al servicio de la extensión (service worker → documento oculto
// chrome.offscreen, planificador-sw.js y planificador-oculto.js), solo cuando no hay un trazo en curso; el núcleo valida aquí el resultado; y se envía con las mismas órdenes que el laboratorio validado. El proyecto sigue editable: cualquier
// cambio invalida el plan y se recalcula. Una parada deja la composición parcial y solo se continúa con la lista del servidor.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas,N=window.GLTCapasNucleo;if(!NC?.registerFeature||!N)return;
 const AJUSTES='gltCapas',BORRADOR='gltCapas:borrador',ANTERIOR='gltCapas:borrador-anterior',REFS='gltCapas:refs',FORMATO=1,MAX_CAPAS=8,REF0=7000000,MAX_IMPORT=5*1024*1024;
 const store={get:k=>new Promise(r=>{try{chrome.storage.local.get(k,d=>r(d||{}));}catch{r({});}}),
  set:(o,cb)=>{try{chrome.storage.local.set(o,()=>{const e=chrome.runtime?.lastError;cb?.(e?String(e.message||e):null);});}catch(e){cb?.(String(e?.message||e));}}};
 // Guardado: hasta 8 MB (bajo la cuota de 10 MB de chrome.storage.local); la capacidad comprueba además lo libre de verdad (EXP10).
 const MAX_GUARDADO=8000000,normalTurnos=new Set();
 let ajustes={activo:false,envio:true,repintado:false},ventanaCapas=null,estadoActual=()=>null,composicionActual=()=>null;
 // Verificación de publicaciones (ver «Verificación de publicaciones» más abajo): declarada aquí para que el panel pueda leerla siempre.
 const VERIF='gltCapas:verificacion',VERIF_DATOS='gltCapas:verificacion-datos';let verificacionActual=null;
 const ETIQ={escrito:'escrita en el socket',parcial:'parcial',confirmado:'confirmada en la lista del turno',coincide:'coincide con el álbum',identico:'RGBA idéntico',difiere:'DIFIERE','no-verificable':'No verificable'};
 // Participantes vistos en el vestíbulo (solo el número): el reloj solo vale como estimación en una partida individual; con más
 // jugadores (o sin saberlo) el turno puede terminar antes y no hay envío automático (clase C).
 let participantesSala=null;setInterval(()=>{if(!ajustes.activo||!/\/lobby\/?$/.test(location.pathname))return;const u=[...document.querySelectorAll('.user-container .user')].filter(e=>e.getClientRects().length&&!e.classList.contains('empty'));if(u.length)participantesSala=u.length;},1000);
 // Integridad del JSON exportado o guardado: FNV-1a de 64 bits sobre el contenido en forma CANÓNICA (claves ordenadas), porque
 // chrome.storage no conserva el orden de las claves de los objetos.
 const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
 // FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
 const huella=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
 const T=(t,f)=>`var(--glt-${t},${f})`;
 const CSS=`.glt-capas-p{display:flex;flex-direction:column;gap:7px;padding:8px}
 .glt-capas-modo{display:flex;align-items:center;gap:7px;padding:5px 10px;border-radius:999px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')};font-weight:700;font-size:11px;letter-spacing:.02em}
 .glt-capas-modo>i{flex:none;width:9px;height:9px;border-radius:50%;background:${T('ok','#3fb950')}}.glt-capas-modo[data-modo=pausa]>i{background:${T('danger','#e5534b')}}.glt-capas-modo[data-modo=normal]>i{background:${T('accent','#f1b945')}}
 .glt-capas-estado{font-size:11px;line-height:1.3;color:${T('muted','#e1d5f5')}}.glt-capas-estado[data-nivel=no]{color:${T('text','#fff9ed')}}
 .glt-capas-aviso{font-size:11px;color:${T('muted','#e1d5f5')}}
 .glt-capas-barra{display:flex;flex-wrap:wrap;gap:4px}
 .glt-capas-p button{font:inherit;color:${T('text','#fff9ed')};cursor:pointer}
 .glt-capas-ico{display:grid;place-items:center;width:30px;height:30px;padding:0;border-radius:10px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')}}
 .glt-capas-ico:disabled{opacity:.4;cursor:default}.glt-capas-ico[data-peligro]{border-color:${T('danger','#e5534b')}}.glt-capas-ico[data-confirma]{background:${T('danger','#e5534b')}}
 .glt-capas-p svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
 .glt-capas-lista{list-style:none;margin:0;padding:0;display:flex;flex-direction:column-reverse;gap:4px}
 .glt-capas-fila{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:7px;padding:4px 5px 4px 4px;border-radius:12px;border:2px solid transparent;background:${T('tile','#443664')};cursor:pointer;touch-action:none}
 .glt-capas-fila.activa{border-color:${T('accent','#f1b945')};background:color-mix(in srgb,${T('accent','#f1b945')} 16%,${T('tile','#443664')})}
 .glt-capas-fila.arrastrando{opacity:.45}.glt-capas-fila.destino-arriba{box-shadow:0 -3px 0 ${T('accent','#f1b945')}}.glt-capas-fila.destino-abajo{box-shadow:0 3px 0 ${T('accent','#f1b945')}}
 .glt-capas-mini{position:relative;width:64px;height:36px;border-radius:7px;overflow:hidden;border:1px solid ${T('edge','#9b83cc')};background:repeating-conic-gradient(#fff 0 25%,#e4e4e4 0 50%) 0 0/10px 10px}
 .glt-capas-mini canvas{position:absolute;inset:0;width:100%;height:100%}.glt-capas-fila.oculta .glt-capas-mini canvas{opacity:.3}
 .glt-capas-txt{min-width:0;display:flex;flex-direction:column}.glt-capas-nombre{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
 .glt-capas-sub{font-size:10px;color:${T('muted','#e1d5f5')};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .glt-capas-nombre input{width:100%;box-sizing:border-box;font:inherit;color:inherit;background:${T('canvas','#201a36')};border:1px solid ${T('edge','#9b83cc')};border-radius:5px}
 .glt-capas-tog{display:grid;place-items:center;width:26px;height:26px;padding:0;border:0;border-radius:8px;background:transparent}.glt-capas-tog[aria-pressed=false]{opacity:.45}
 .glt-v[data-compacto] .glt-capas-fila{grid-template-columns:auto;padding:3px;justify-items:center}.glt-v[data-compacto] .glt-capas-txt,.glt-v[data-compacto] .glt-capas-tog,.glt-v[data-compacto] .glt-capas-estado,.glt-v[data-compacto] .glt-capas-mas{display:none}
 .glt-v[data-compacto] .glt-capas-modo{padding:4px;justify-content:center}.glt-v[data-compacto] .glt-capas-modo>span,.glt-v[data-compacto] [data-extra]{display:none}.glt-v[data-compacto] .glt-capas-p{padding:6px}
 .glt-capas-envio{display:flex;flex-direction:column;gap:3px;padding:6px 8px;border-radius:10px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')}}.glt-capas-envio-motivo{font-size:11px;font-weight:600}
 .glt-capas-envio[data-envio=pausado],.glt-capas-envio[data-envio=error]{border-color:${T('danger','#e5534b')}}.glt-capas-fila.excluida{outline:1px dashed ${T('danger','#e5534b')}}
 .glt-capas-mas-d>summary{cursor:pointer;user-select:none}.glt-capas-mas-d .glt-capas-mas{margin-top:5px}.glt-capas-mas{display:flex;flex-wrap:wrap;gap:4px}.glt-capas-mas button{padding:3px 8px;border-radius:8px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')}}
 .glt-capas-pausa{position:absolute;inset:0;z-index:50;cursor:not-allowed;display:flex;align-items:flex-start;justify-content:center;background:repeating-linear-gradient(45deg,color-mix(in srgb,${T('bg','#352b60')} 22%,transparent) 0 12px,transparent 12px 24px)}
 .glt-capas-pausa>span{margin-top:10px;padding:5px 12px;border-radius:8px;border:2px solid ${T('accent','#f1b945')};background:${T('bar','#513e7d')};color:${T('text','#fff9ed')};font:600 12px/1.3 system-ui,sans-serif;pointer-events:none;max-width:80%;text-align:center}.glt-capas-addon label{display:flex;gap:6px;align-items:center}.glt-capas-addon small{display:block;margin:5px 0;color:${T('muted','#e1d5f5')}}`;
 // Iconos propios (trazos SVG sencillos, sin recursos de terceros).
 const ICO={mas:'<path d="M8 3v10M3 8h10"/>',duplicar:'<rect x="5" y="5" width="8" height="8" rx="2"/><path d="M3 10V4a1 1 0 0 1 1-1h6"/>',borrar:'<path d="M3 4h10M6 4V3h4v1M5 4l1 9h4l1-9"/>',
  deshacer:'<path d="M6 4 3 7l3 3"/><path d="M3 7h6a4 4 0 0 1 0 8H7"/>',rehacer:'<path d="m10 4 3 3-3 3"/><path d="M13 7H7a4 4 0 0 0 0 8h2"/>',subir:'<path d="m4 10 4-4 4 4"/>',bajar:'<path d="m4 6 4 4 4-4"/>',
  ojo:'<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/>',ojoNo:'<path d="M2 2l12 12M6.5 6.6A2 2 0 0 0 9.4 9.5M4.2 4.4C2.5 5.6 1.5 8 1.5 8S4 12.5 8 12.5c1.3 0 2.5-.5 3.5-1.1M7 3.6c.3 0 .7-.1 1-.1 4 0 6.5 4.5 6.5 4.5s-.5 1-1.5 2.1"/>',
  candado:'<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',abierto:'<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.9-.7"/>'};
 const svg=k=>{const t=document.createElement('template');t.innerHTML=`<svg viewBox="0 0 16 16" aria-hidden="true">${ICO[k]}</svg>`;return t.content.firstChild;};
 function estilo(on){let s=document.getElementById('glt-capas-style');if(on&&!s){s=document.createElement('style');s.id='glt-capas-style';s.textContent=CSS;document.head.append(s);}else if(!on)s?.remove();}
 const guardarAjustes=()=>store.set({[AJUSTES]:ajustes});
 const el=(t,p={},k=[])=>{const e=document.createElement(t);for(const [a,v] of Object.entries(p)){if(a==='class')e.className=v;else if(a==='text')e.textContent=v;else if(a.startsWith('on'))e.addEventListener(a.slice(2),v);else e.setAttribute(a,v);}e.append(...k);return e;};

 // Proyecto vivo de la página: sobrevive a desactivar y reactivar Lienzo en el mismo turno (clave = rondas terminadas + turno).
 let vivo=null,sigRefGuardado=REF0;
 const claveTurno=()=>{const s=window.GLTStrokeProtocol?.status?.()||{};return Number.isInteger(s.turn)?`${s.roundsEnded??0}:${s.turn}`:null;};
 // Solo turnos estándar (como NORMAL). Cualquier señal de un modo con contenido ajeno u oculto lo bloquea; sin datos, espera.
 function modoTurno(){if(window.GLTProtocolContract?.gameRoute?.(location.pathname)?.screen!=='draw')return {ok:false,motivo:'Fuera de la pantalla de dibujo'};
  if(document.querySelector('.book.dark'))return {ok:false,motivo:'SECRETO: capas bloqueadas (el modo oculta el dibujo)'};
  if(NC.diagnostics?.()?.imports?.reference)return {ok:false,motivo:'Turno con referencia translúcida (animación o similar): no validado'};
  const b=window.GLTStrokeProtocol?.turnLog?.()?.base;if(!b)return {ok:null,motivo:'Esperando el estado del turno…'};
  if(b.background?.length)return {ok:false,motivo:'Turno con fondo (COMPLEMENTAR, FONDO…): no validado'};
  if(b.marks>0||b.floor>0)return {ok:false,motivo:'Turno con dibujo heredado (KEEP, EN EQUIPO, FALTA UNA PARTE, CADÁVER…): no validado'};
  return {ok:true,motivo:'Turno estándar (como NORMAL)'};}
 const empaquetarProyecto=(doc,libro)=>{const contenido={formato:FORMATO,turno:doc.turno,guardado:Date.now(),documento:doc.exportar(),libro:libro.exportar(),sigRef:Math.max(libro.sigRef,sigRefGuardado)};
  return {schema:'glt-capas-proyecto-v1',...contenido,integridad:huella(canon(contenido))};};
 // Validación de un proyecto (guardado o importado): esquema, formato, integridad y reglas del núcleo (Documento.importar valida).
 // EXP18: el borrador se guarda como TEXTO JSON (chrome.storage convertía el objeto anidado en cada guardado: ≈ 90 ms con 3000 acciones); se
 // admiten también los guardados como objeto (versiones anteriores) y los importados.
 function leerProyecto(j){if(typeof j==='string'){try{j=JSON.parse(j);}catch{throw Error('Integridad no válida: el archivo se modificó o está dañado');}}if(j?.schema!=='glt-capas-proyecto-v1'||j.formato!==FORMATO)throw Error('No es un proyecto de capas de esta versión');
  const {schema,integridad,...contenido}=j;if(huella(canon(contenido))!==integridad)throw Error('Integridad no válida: el archivo se modificó o está dañado');
  const doc=N.Documento.importar(contenido.documento),libro=N.Libro.importar(contenido.libro);return {doc,libro,turno:contenido.turno,guardado:contenido.guardado,sigRef:Number.isInteger(contenido.sigRef)?contenido.sigRef:REF0};}

 NC.registerFeature({id:'capas',mount(api){
  if(!ajustes.activo)return null;
  estilo(true);const sig=api.signal,W=api.W,H=api.H,say=(t,ms=2500)=>api.say?.(t,ms);
  let doc=null,libro=null,clave=null,montadas=new Map(),activa=null,preview=null,raf=0,guardarT=0,comprobar=0,confirmar=null,borradorGuardado=null,borradorAnterior=null,almacenado=null,propio=false,modo={ok:null,motivo:'Comprobando el modo del turno…'},bloqueoIncierto=false,pausa=null,normal=false,errorGuardado=null,borradorDanado=null;
  // ── Ventana del gestor central de Core: posición, compactación, minimización y colisiones las decide Core. ──
  const WM=window.GLTCore?.windows;
  // Regiones protegidas: el lienzo visible (ninguna ventana se coloca encima por sí sola) y los controles nativos (críticos).
  WM?.protect('lienzo:superficie',{owner:'Lienzo',rects:()=>[api.stage.getBoundingClientRect()],signal:sig});
  WM?.protect('gartic:controles',{owner:'Lienzo',critical:true,signal:sig,rects:()=>[...document.querySelectorAll('.tools,.colors,.options,.content-button,.time')].filter(e=>!e.closest('#glt-root,#glt-capa-ventanas')&&e.getClientRects().length).map(e=>e.getBoundingClientRect())});
  const win=WM?.open({id:'capas',owner:'Lienzo · Capas',title:'Capas',ancho:290,anchoCompacto:94,signal:sig,alCompactar:()=>pintarPanel()})||null;
  if(win){win.el.id='glt-capas';ventanaCapas=win;sig.addEventListener('abort',()=>{if(ventanaCapas===win)ventanaCapas=null;},{once:true});}
  const cuerpo=el('div',{class:'glt-capas-p'});win?.body.append(cuerpo);
  // ── Persistencia ──
  const persistir=()=>{if(!doc)return;sigRefGuardado=Math.max(sigRefGuardado,libro.sigRef);
   // Un proyecto vacío (nada dibujado ni enviado) no sustituye en el almacenamiento al borrador que aún se ofrece: si no, pasar por un
   // turno sin tocar nada borraba el trabajo guardado (tests/lab/capas-borrador-turnos.mjs). Tampoco se anota como proyecto vivo: si no,
   // un nuevo montaje en el mismo turno (p. ej. justo tras recargar) dejaba de ofrecer el borrador guardado (K1 intermitente).
   if(borradorGuardado&&!libro.ops.size&&doc.capas.every(c=>!c.historial.length)){if(vivo?.doc===doc)vivo=null;store.set({[REFS]:sigRefGuardado});return;}
   vivo={clave,doc,libro,propio};
   const t0g=performance.now(),p=JSON.stringify(empaquetarProyecto(doc,libro)),n=p.length;tamProyecto=n;costeGuardado=performance.now()-t0g;
   if(n>MAX_GUARDADO){errorGuardado=`El proyecto (${Math.round(n/1e6)} MB) supera el límite de guardado: sigue en memoria; exporta el JSON`;store.set({[REFS]:sigRefGuardado});pintarPanel();return;}
   // Recargar no puede borrar un dibujo (2026-11-14): si lo guardado es OTRO proyecto (no restaurado: p. ej. se dibuja en el proyecto nuevo
   // tras recargar sin restaurar), la primera escritura lo conserva como «borrador anterior» (restaurable) en la misma operación.
   const o={[BORRADOR]:p,[REFS]:sigRefGuardado};if(!propio&&almacenado)o[ANTERIOR]=almacenado;const D0=doc;
   store.set(o,e=>{const antes=errorGuardado;errorGuardado=e?'No se pudo guardar el borrador: '+e:null;if(!e){guardadosOk++;almacenado=p;if(doc===D0){propio=true;if(vivo?.doc===D0)vivo.propio=true;}}if(antes!==errorGuardado)pintarPanel();});};
  let guardadosOk=0;
  // El guardado (serializar y escribir todo el proyecto) no se hace en mitad de un trazo: se pospone mientras dure, como mucho 3 s.
  let ultimaEdicion=0,guardarDesde=0,costeGuardado=0;const guardarCuando=()=>{if(trazoEnCurso()&&Date.now()-guardarDesde<3000){guardarT=setTimeout(guardarCuando,150);return;}guardarDesde=0;persistir();};
  // Toda edición pasa por aquí: si cambia la huella del dibujo, la vista «Como se publicará» se cierra en el acto, sin esperar al pulso (revisión
  // EXP17, F2: tras deshacer seguía «verificada» una huella vieja hasta 400 ms).
  const guardar=()=>{if(vistaPub&&doc&&N.instantanea(doc).huella!==vistaPub.huella)cerrarVistaPublicacion();ultimaEdicion=Date.now();if(!guardarDesde)guardarDesde=Date.now();clearTimeout(guardarT);guardarT=setTimeout(guardarCuando,300);};
  // ── Capas en el lienzo ──
  const zBase=2;
  const lienzo=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;c.className='glt-capas-lienzo';c.style.cssText=`position:absolute;width:${W}px;height:${H}px;pointer-events:none;touch-action:none;`;return c;};
  const operaciones=c=>doc.efectivas(c).filter(e=>e.v).map(e=>e.v);
  // Repinta una capa desde su historial (como la lista que tendría el servidor; el borrador solo quita alfa de esa capa).
  // Se pinta en un lienzo nuevo fuera de pantalla y se copia con putImageData (copia exacta de píxeles): repintar sobre el contexto ya
  // usado por el pintor daba un antialias distinto (medido: ~1.000 px de borde), y así lo visto en vivo = lo reconstruido al montar.
  // EXP18 (perfil con 3000 acciones: ≈ 55 ms por trazo con una capa de 389 operaciones, y crece con la capa). El ráster de CPU es determinista y
  // draw() no arrastra estado entre operaciones (save/restore por operación): pintar la operación NUEVA sobre la reconstrucción anterior da los
  // mismos píxeles que reconstruir toda la capa. Solo en ese caso (misma capa y mismo documento; la lista anterior es un prefijo, comprobado por
  // identidad de objetos y longitud); cualquier otro cambio (deshacer, vaciar, otro proyecto) reconstruye entera. Una sola caché (≈ 5 MB).
  let cacheRep=null;sig.addEventListener('abort',()=>{cacheRep=null;},{once:true});
  function repintar(id){const m=montadas.get(id),c=doc.capa(id);if(!m)return;const ops=operaciones(c);let o,ox;
   const k=cacheRep;if(k&&k.doc===doc&&k.id===id&&ops.length===k.n+1&&(k.n===0||ops[k.n-1]===k.ultima)){({o,ox}=k);window.GLTTurnRender?.draw(ox,[ops[k.n]],true);}
   else{o=document.createElement('canvas');o.width=W;o.height=H;ox=o.getContext('2d',{willReadFrequently:true});window.GLTTurnRender?.draw(ox,ops,true);}
   cacheRep={doc,id,o,ox,n:ops.length,ultima:ops.at(-1)};
   m.canvas.getContext('2d').putImageData(ox.getImageData(0,0,W,H),0,0);m.painter.undoStack.length=0;m.painter.redoStack.length=0;}
  function montarCapa(c){const canvas=lienzo(),cap=N.crearCaptura({espacio:{w:W,h:H},juego:{w:W,h:H},politica:window.GLTSizePolicy,alEvento:e=>alCapturar(c.id,e)});
   const p=new window.GLTPainter(canvas,{localOnly:true,transparent:true,sink:cap});p.viewport=api.viewport;p.preview=preview;
   // Deshacer y rehacer de la capa los decide su historial (núcleo); los atajos y botones nativos llegan aquí (pintor activo).
   p.undo=()=>{if(p.inputSuspended)return false;p.finishActive(false);const u=c.historial.at(-1);if(u&&(u.publicada||libro?.estadoDe(u.local)!=null)){say('Ya enviado a Gartic: no se puede deshacer (Gartic no permite retirarlo)',3000);return false;}
    let ok=false;try{ok=doc.deshacer(c.id);}catch(e){say(e.message);}if(ok){repintar(c.id);guardar();pintarPanel();}return ok;};
   p.redo=()=>{if(p.inputSuspended)return false;p.finishActive(false);let ok=false;try{ok=doc.rehacer(c.id);}catch(e){say(e.message);}if(ok){repintar(c.id);guardar();pintarPanel();}return ok;};
   // Lazo y relleno no tienen conversión fiel al protocolo todavía: en capas no se usan (no se degradan en silencio).
   const setTool=p.setTool.bind(p);let avisado=0;p.setTool=t=>{if(t==='lasso'||t==='fill'){if(Date.now()-avisado>3000){avisado=Date.now();say('Capas: lazo y relleno no están disponibles (sin conversión fiel)',2500);}return false;}return setTool(t);};
   // Empezar a dibujar invalida el cálculo de composición en curso (su instantánea dejará de ser la actual): se cancela en el acto para que el
   // documento oculto deje de ocupar la GPU mientras se dibuja (EXP10, medido: con 3000 acciones el cálculo dura ~20 s y sus lecturas de la GPU
   // coincidían con picos de 90-230 ms en los fotogramas del lápiz). Se recalcula en reposo, como siempre.
   canvas.addEventListener('pointerdown',()=>{if(calculando)cancelarCalculo();},{signal:sig,capture:true});
   montadas.set(c.id,{canvas,painter:p,cap});repintar(c.id);}
  // Dibujar o editar después de «Enviar ahora» anula la orden: lo nuevo no sale sin otra acción explícita.
  function alCapturar(id,e){if(e.tipo==='deshacer'||e.tipo==='rehacer')return;forzar=null;
   if(e.tipo==='vaciar'&&doc.capa(id).historial.some(x=>x.publicada||libro?.estadoDe(x.local)!=null)){say('Esta capa ya tiene contenido en Gartic: no se puede vaciar',3000);repintar(id);return;}
   try{doc.aplicarCaptura(e,id);}catch(err){say('Capas: '+err.message,3000);}repintar(id);guardar();pintarPanelDiferido();}
  // EXP18 (perfil con 3000 acciones): repintar el panel al levantar el lápiz recalculaba la compatibilidad (el plan ordinario) en la misma tarea
  // del pointerup (≈ 100 ms). Se aplaza a 250 ms sin trazo en curso, agrupando trazos seguidos. Solo es vista: la política la decide el pulso.
  let panelT=null;sig.addEventListener('abort',()=>clearTimeout(panelT),{once:true});
  function pintarPanelDiferido(){clearTimeout(panelT);panelT=setTimeout(function f(){if(sig.aborted)return;if(trazoEnCurso()){panelT=setTimeout(f,150);return;}panelT=null;pintarPanel();},250);}
  // Orden visual = orden del documento (de abajo arriba); la vista previa va justo encima de la capa activa.
  function apilar(){let z=zBase;for(const c of doc.capas){const m=montadas.get(c.id);if(!m)continue;m.canvas.style.zIndex=String(z);m.canvas.style.display=c.visible?'':'none';m.canvas.style.opacity=String(c.opacidad);
    if(m.canvas.parentNode!==api.stage)api.stage.append(m.canvas);if(c.id===activa){preview.style.zIndex=String(z+1);}z+=2;}if(vistaPub)vistaPub.canvas.style.zIndex=String(z+2);}
  function activar(id){const m=montadas.get(id),c=doc.capa(id);for(const [k,x] of montadas){x.canvas.style.pointerEvents=k===id?'auto':'none';if(k!==id)x.painter.finishActive(false);}
   activa=id;doc.activar(id);const bloquear=c.bloqueada||!c.visible||c.estado!=='editable'||doc.tapadaPorPublicado(c);if(bloquear)m.painter.suspendInput();else if(m.painter.inputSuspended)m.painter.resolveSuspended(true);
   api.setInputTarget(m.canvas);api.setActivePainter(m.painter);apilar();}
  // ── Vista «Como se publicará» (EXP16) ── La vista por capas del editor NO puede coincidir píxel a píxel con lo que publica Gartic: el editor
  // pinta con ráster de CPU (pintor y repintar con willReadFrequently) y compone capas transparentes, y el ráster de GPU de un trazo depende
  // además del historial de dibujo de su lienzo (laboratorio/fidelidad/vista-*.mjs, docs/architecture/CAPAS_VISTA_EXP16.md). Lo único exacto es
  // pintar la MISMA lista que se publica, en orden, en un solo lienzo opaco con el ráster por defecto (el validado frente al álbum real):
  // el plan de composición si hace falta, o las capas visibles en orden si no. Solo se muestra a petición, encima del editor y sin recibir
  // eventos; se cierra al empezar a dibujar o si el dibujo cambia. Nunca se lee, no toca capas, plan, envío ni pintor.
  let vistaPub=null;
  function listaPublicacion(){if(!doc)return {motivo:'sin proyecto'};const snap=N.instantanea(doc);
   const vis=doc.capas.filter(c=>c.visible&&operaciones(c).length);if(!vis.length)return {motivo:'no hay nada visible que publicar'};
   if(vis.some(c=>c.opacidad<1))return {motivo:'una capa visible tiene opacidad de capa distinta de 100 % (no existe en Gartic: no se publica así)'};
   if(N.necesitaComposicion(doc)){if(comp?.estado==='lista'&&comp.snapshot===snap.huella&&Array.isArray(comp.items))return {lista:comp.items,origen:`plan de composición (${comp.items.length} operaciones)`,huella:snap.huella};
    return {motivo:comp?.estado==='bloqueada'?'la composición no es publicable':'la composición todavía se está calculando'};}
   const lista=vis.flatMap(c=>operaciones(c));return {lista,origen:`capas visibles en orden (${lista.length} operaciones)`,huella:snap.huella};}
  function abrirVistaPublicacion(){const L=listaPublicacion();if(!L.lista){say('Vista «como se publicará» no disponible: '+L.motivo,3500);return;}
   const c=document.createElement('canvas');c.width=W;c.height=H;c.className='glt-capas-publicacion';c.style.cssText=`position:absolute;width:${W}px;height:${H}px;pointer-events:none;touch-action:none;z-index:${zBase+2*doc.capas.length+2};`;
   const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);const t0=performance.now();window.GLTTurnRender.draw(x,L.lista,false);
   api.stage.append(c);vistaPub={canvas:c,huella:L.huella,origen:L.origen,ops:L.lista.length,ms:Math.round(performance.now()-t0),verificacion:'pendiente',corregida:false,msVerificacion:null,temporales:[]};pintarPanel();
   // Cualquier toque sobre el escenario la cierra (también sobre la superficie, si la capa activa está oculta o bloqueada).
   api.stage.addEventListener('pointerdown',cerrarAlTocar,{signal:sig,capture:true,once:true});verificarVista(vistaPub,L.lista);}
  // Verificación (EXP17). Medido: la PRIMERA pintura de la lista tras cargar la página difiere a veces en 1 px (±1 a ±14) de pintarla después
  // (6 de 22 aperturas, en píxeles distintos); las pinturas posteriores coinciden siempre entre sí y con el álbum real de 1190. El ráster de GPU
  // depende del estado previo de la página y no hay forma de fijarlo, así que la vista NO se declara exacta sin comprobarlo: se pinta la misma
  // lista en un lienzo nuevo e independiente y se comparan las dos, sin tolerancia. Coinciden → «verificada». Difieren → se pinta una tercera:
  // si la segunda y la tercera coinciden, se muestra esa pintura (la que se repite) y queda «verificada»; si no, «no verificada». No es un
  // repintado a ciegas: solo se sustituye lo que se ha demostrado distinto, por una pintura confirmada por otra independiente. Cada paso va en
  // su propia tarea (pintar, leer, comparar), las lecturas son copias a un lienzo de CPU y se abandona si la vista se cierra o se reabre.
  async function verificarVista(v,lista){const t0=performance.now(),pasos=v.pasosMs=[],paso=f=>new Promise((r,rechazar)=>setTimeout(()=>{if(vistaPub!==v||sig.aborted)return r(null);try{const t=performance.now(),x=f();pasos.push(Math.round(performance.now()-t));r(x);}catch(e){rechazar(e);}},0));
   const nuevo=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,lista,false);return c;};
   const leer=c=>{const l=document.createElement('canvas');l.width=W;l.height=H;const x=l.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);return new Uint32Array(x.getImageData(0,0,W,H).data.buffer);};
   // Leer un lienzo cuya lista la GPU aún no ha rasterizado bloquea el hilo hasta que termina (medido con 3316 operaciones: 120–250 ms; con
   // createImageBitmap o dos fotogramas, igual). Se coloca un momento DEBAJO de la vista (tapado por ella, sin eventos) para que el compositor
   // lo rasterice fuera del hilo, y se lee tras unos fotogramas proporcionales a la lista (≈ 1 por cada 250 operaciones; 3316 → 16, y la
   // lectura baja a ≈ 14 ms). La espera NO decide el resultado: si no basta, la lectura solo tarda más; la exactitud la da la comparación.
   const fotogramas=n=>new Promise(r=>{const t=setTimeout(r,n*40);let k=0;const f=()=>{if(++k>=n){clearTimeout(t);r();}else requestAnimationFrame(f);};requestAnimationFrame(f);});
   const temporales=v.temporales,rasterizar=async c=>{temporales.push(c);c.style.zIndex='';c.className='glt-capas-publicacion-verificacion';c.style.cssText=v.canvas.style.cssText;c.style.zIndex=String((Number(v.canvas.style.zIndex)||0)-1);v.canvas.before(c);await fotogramas(2+Math.ceil(lista.length/250));return vistaPub===v&&!sig.aborted;};
   const iguales=(a,b)=>{if(!a||!b||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;};
   const fin=(estado,c2)=>{if(vistaPub!==v)return;if(!doc||N.instantanea(doc).huella!==v.huella){cerrarVistaPublicacion();return;}if(c2){c2.className=v.canvas.className;c2.style.cssText=v.canvas.style.cssText;v.canvas.replaceWith(c2);v.canvas=c2;v.corregida=true;}v.verificacion=estado;v.msVerificacion=Math.round(performance.now()-t0);pintarPanel();};
   try{const c2=await paso(nuevo);if(!c2||!(await rasterizar(c2)))return;const B=await paso(()=>leer(c2));if(!B)return;const A=await paso(()=>leer(v.canvas));if(!A)return;
    if(iguales(A,B))return fin('verificada');
    const c3=await paso(nuevo);if(!c3||!(await rasterizar(c3)))return;const C=await paso(()=>leer(c3));if(!C)return;
    return iguales(B,C)?fin('verificada',c2):fin('no-verificada');}
   catch{fin('no-verificada');}
   finally{for(const c of temporales)if(c!==v.canvas)c.remove();temporales.length=0;}}
  function cerrarAlTocar(){if(vistaPub)cerrarVistaPublicacion();}
  function cerrarVistaPublicacion(silencio){if(!vistaPub)return;try{api.stage.removeEventListener('pointerdown',cerrarAlTocar,{capture:true});}catch{}for(const c of vistaPub.temporales||[])c.remove();vistaPub.canvas.remove();vistaPub=null;if(!silencio)pintarPanel();}
  function seguir(){raf=requestAnimationFrame(seguir);const s=api.surface.style;for(const el2 of [preview,...[...montadas.values()].map(m=>m.canvas),...(vistaPub?[vistaPub.canvas]:[])]){if(el2.style.transform!==s.transform)el2.style.transform=s.transform;if(el2.style.left!==s.left)el2.style.left=s.left;if(el2.style.top!==s.top)el2.style.top=s.top;}}
  function adjuntar(){clave=claveTurno();const turno=window.GLTStrokeProtocol?.status?.()?.turn??null;
   if(vivo&&vivo.clave===clave){doc=vivo.doc;libro=vivo.libro;propio=vivo.propio===true;}else{doc=new N.Documento({turno});libro=new N.Libro({turno,sigRef:Math.max(sigRefGuardado,REF0)});propio=false;}
   bloqueoIncierto=[...libro.ops.values()].some(o=>o.estado==='incierta');
   if(!doc.capas.length)doc.crear('Capa 1');
   preview=lienzo();preview.classList.add('glt-capas-preview');api.stage.append(preview);
   for(const c of doc.capas)montarCapa(c);activar(doc.activa||doc.capas.at(-1).id);seguir();vivo={clave,doc,libro,propio};
   say(ajustes.envio?'Capas: se envían a Gartic de abajo arriba cuando el turno lo exige (lo enviado no se puede retirar)':'Capas: envío automático desactivado; lo que dibujas no se envía',4000);
   reanudarSiSeguro();pintarPanel();}
  // ── Pausa: ni capas ni envío. Una capa sobre el escenario recibe el puntero (también el reenviado desde los márgenes) y un pintor
  // ficticio suspendido recibe deshacer, rehacer y herramientas: el pintor normal no recibe nada. ──
  function pausar(){if(pausa)return;const c=el('div',{class:'glt-capas-pausa','aria-live':'polite'},[el('span',{text:'Capas activadas · dibujo en pausa: no se envía nada'})]);
   const ficticio=new window.GLTPainter(document.createElement('canvas'),{localOnly:true});ficticio.suspendInput();
   for(const t of ['pointerdown','pointermove','pointerup'])c.addEventListener(t,e=>{e.preventDefault();e.stopPropagation();if(t==='pointerdown')say('Capas activadas: el dibujo está en pausa en este turno y no se envía nada. Decide en el panel de capas.',3500);},{signal:sig});
   api.stage.append(c);api.setInputTarget(c);api.setActivePainter(ficticio);pausa={c,ficticio};}
  function reanudar(){if(!pausa)return;pausa.c.remove();pausa.ficticio.dispose();pausa=null;api.setInputTarget(null);api.setActivePainter(null);}
  // Dibujar normal (se envía) en este turno: solo por decisión explícita, y solo para este turno.
  function dibujarNormal(){clave=claveTurno();normalTurnos.add(clave??'sin-turno');normal=true;clearInterval(comprobar);reanudar();say('Dibujo NORMAL en este turno: lo que dibujes SE ENVÍA a Gartic',4000);pintarPanel();}
  function volverACapas(){normalTurnos.delete(claveTurno()??'sin-turno');normal=false;pausar();clearInterval(comprobar);comprobar=setInterval(intentar,400);intentar();}
  function desactivarCapas(){ajustes={...ajustes,activo:false};guardarAjustes();const cb=document.querySelector('.glt-capas-addon input[name=capas]');if(cb)cb.checked=false;say('Capas desactivadas: el dibujo vuelve a enviarse',3500);NC.remountFeatures();}
  function intentar(){if(sig.aborted||doc||normal)return;modo=modoTurno();if(modo.ok===true){clearInterval(comprobar);reanudar();adjuntar();}else pintarPanel();}
  // Quita las capas del lienzo (el proyecto queda guardado). La ventana y la pausa no se tocan aquí.
  function desmontarCapas(){cerrarVistaPublicacion(true);cancelAnimationFrame(raf);if(envio)parar('Lienzo o las capas se desactivaron');if(doc){for(const m of montadas.values())try{m.painter.finishActive(false);}catch{}clearTimeout(guardarT);persistir();}
   api.setInputTarget(null);api.setActivePainter(null);for(const m of montadas.values()){try{m.painter.dispose();}catch{}m.canvas.remove();}montadas.clear();preview?.remove();preview=null;doc=null;libro=null;activa=null;comp=null;cancelarCalculo();}
  function soltar(){clearInterval(comprobar);clearInterval(vigiaTurno);desmontarCapas();reanudar();clearTimeout(guardarT);}
  // El proyecto va ligado a SU turno, sin depender de cuándo vuelva a montarse Lienzo: si la clave del turno cambia con las capas
  // montadas (o con el dibujo normal elegido), se guarda lo que había como borrador (restaurable solo a petición), se desmonta y se
  // vuelve a la pausa hasta verificar el turno nuevo. La decisión «dibujar normal» también caduca con el turno.
  const vigiaTurno=setInterval(()=>{const k=claveTurno();if(!k||!clave||k===clave)return;if(envio)parar('cambio de turno');const previo=doc?empaquetarProyecto(doc,libro):null;
   desmontarCapas();clave=null;if(normal){normal=false;normalTurnos.delete(k);}if(previo){try{const r=leerProyecto(previo);borradorGuardado={turno:r.turno,guardado:r.guardado,clave:null,r};}catch{}}
   modo={ok:null,motivo:'Turno nuevo: comprobando el modo…'};pausar();clearInterval(comprobar);comprobar=setInterval(intentar,400);intentar();say('Turno nuevo: capas en pausa hasta verificarlo; el borrador anterior solo se restaura a petición',3500);},300);
  // ── Envío a Gartic: la política del núcleo decide; aquí solo se alimenta el emisor existente y se sigue su despacho. ──
  const P=()=>window.GLTStrokeProtocol,VENTANA=2,espera=ms=>new Promise(r=>setTimeout(r,ms));
  // forzar: «Enviar ahora» (o «Comprobar y reanudar»), una orden explícita ligada al turno, al proyecto y, si la hay, a la instantánea de
  // la composición en que se dio. Cualquier cambio de ellos la anula: nunca dispara un envío más tarde por sí sola.
  let envio=null,bloqueo=null,rechazo=null,forzar=null,salSeq=0,sync=null,claveSync='',inicios=[];
  const forzado=()=>{if(!forzar)return false;if(forzar.clave!==claveTurno()||forzar.doc!==doc||(forzar.snapshot&&(!doc||N.instantanea(doc).huella!==forzar.snapshot)))forzar=null;return !!forzar;};
  const ordenar=()=>{forzar={clave:claveTurno(),doc,snapshot:sync?.composicion?.estado==='lista'?sync.composicion.snapshot:null,t:Date.now()};};
  const pantalla=()=>window.GLTProtocolContract?.gameRoute?.(location.pathname)?.screen??null;
  const instantanea=()=>{const st=P()?.status?.()||{};return {...st,pantalla:pantalla(),oculta:document.hidden,spacingMs:st.scheduler?.spacingMs,mergeCreate:st.scheduler?.mergeCreate};};
  // Reloj (E5) con el inicio del turno que anota el emisor; solo estimación fiable en una partida individual confirmada en el vestíbulo.
  // Reloj de Gartic en la pantalla de dibujo: «bloqueado» = detenido (el turno no termina por tiempo hasta que arranque). Solo lectura.
  const relojGartic=()=>{if(pantalla()!=='draw')return null;const t=[...document.querySelectorAll('.time')].find(e=>!e.closest('#glt-root,#glt-capa-ventanas,#glt-capas')&&e.getClientRects().length);return t?t.classList.contains('lock'):null;};
  // Participantes: lo observado en el vestíbulo; tras recargar (sin vestíbulo), lo que la composición en curso anotó al empezar (solo se
  // pudo empezar en solitario). Sin ninguno de los dos, multijugador (DESCONOCIDO).
  function relojTurno(){const st=P()?.status?.()||{},r=st.reloj||{},ca=libro?.composicionActiva?.();const multi=participantesSala!=null?participantesSala!==1:!(ca?.solitario===true);const a={speed:r.speed,pantalla:'dibujo',turnNum:st.turn,turnMax:null,inicioMs:r.turno===st.turn?r.inicio:null,origen:r.turno===st.turn?r.origen:null,ahoraMs:performance.now(),multijugador:multi};
   const t=N.estadoTemporal({reloj:N.restante(a),speed:Number.isInteger(r.speed)?r.speed:null,bloqueado:relojGartic(),multijugador:a.multijugador});
   return {reloj:t.reloj,turnoMs:t.estado==='LIMITADO_CONFIRMADO'?N.duracionTurno(a):null,temporal:t.estado};}
  const abs=v=>{const p=[[v[3],v[4]]];for(let i=5;i+1<v.length;i+=2){const q=p.at(-1);p.push([q[0]+v[i],q[1]+v[i+1]]);}return p;};
  // Las mismas órdenes que produce el pintor, marcadas capas:true (no entran en la resincronización: R1-a) con la referencia del libro.
  function ordenes(o,ref){const v=o.v;if(v[0]===1||v[0]===2){const p=abs(v),[color,size,a]=v[0]===1?v[2]:['#000000',v[2],10];
    return [{type:'stroke:start',strokeId:ref,tool:v[0]===1?'brush':'eraser',color,size,opacity:a/10,point:p[0],capas:true},{type:'stroke:move',strokeId:ref,points:p.slice(1)},{type:'stroke:end',strokeId:ref}];}
   const [c,g,a]=v[2];return [{type:'shape',tool:v[0],points:[[v[3],v[4]],[v[5],v[6]]],color:c,size:g,opacity:a/10,actionId:ref,capas:true}];}
  // Composición: las MISMAS órdenes que el microlab usó en la prueba real de 321 (rectángulo: una forma; pincel: inicio, puntos si los hay
  // y fin, que el emisor une en un d:1 completo), con capas:true (fuera de la resincronización).
  function ordenesComposicion(v,ref){if(v[0]!==1)return [{type:'shape',tool:v[0],points:[[v[3],v[4]],[v[5],v[6]]],color:v[2][0],size:v[2][1],opacity:v[2][2]/10,actionId:ref,capas:true}];
   const p=abs(v);return [{type:'stroke:start',strokeId:ref,tool:'brush',color:v[2][0],size:v[2][1],opacity:v[2][2]/10,point:p[0],capas:true},...(p.length>1?[{type:'stroke:move',strokeId:ref,points:p.slice(1)}]:[]),{type:'stroke:end',strokeId:ref}];}
  // Cálculo de la composición sobre una instantánea inmutable, en el documento oculto de la extensión (lecturas de píxeles exactas también
  // con Brave Shields; no bloquea esta página). Solo viaja la instantánea normalizada. Se pide sin trazo en curso y tras 0,9 s sin editar
  // (o ya, si el turno aprieta). La respuesta SOLO se aplica si es de la solicitud vigente, del mismo documento y de la misma huella que
  // el proyecto tiene AHORA: una edición, un proyecto sustituido o un turno nuevo la descartan (y la política pide recalcular).
  // Fallos: los definitivos (sin chrome.offscreen, entrada rechazada, límite de tiempo) bloquean esa huella con su motivo; los transitorios
  // (worker suspendido, canal cortado, servicio ocupado) se reintentan con espera, como mucho 3 veces por huella.
  let comp=null,calculando=null,fallos={huella:null,n:0,hasta:0};const ESPERA_PLAN_MS=75000,MAX_FALLOS=3;
  const trazoEnCurso=()=>[...montadas.values()].some(m=>m.painter.active!=null);
  const servicio=m=>new Promise(r=>{try{chrome.runtime.sendMessage({type:'gltCapasPlan',...m},x=>{const e=chrome.runtime.lastError;r(e?{ok:false,error:'canal',detalle:String(e.message||e).slice(0,160)}:x&&typeof x==='object'?x:{ok:false,error:'canal',detalle:'sin respuesta del servicio'});});}catch(e){r({ok:false,error:'canal',detalle:String(e?.message||e).slice(0,160)});}});
  function cancelarCalculo(){if(!calculando)return;const c=calculando;calculando=null;clearTimeout(c.reloj);servicio({op:'cancelar',solicitud:c.solicitud});}
  const DEFINITIVOS={'sin-offscreen':()=>'este navegador no ofrece documentos ocultos de extensión (chrome.offscreen): la composición no se puede calcular con lecturas fiables',entrada:d=>'el servicio de planificación rechazó la instantánea ('+d+')',tiempo:d=>'el cálculo de la composición superó el límite de tiempo ('+d+'): proyecto demasiado costoso para el planificador experimental'};
  // Reposo antes de calcular: 0,9 s hasta 500 operaciones (como antes) y 1 ms más por operación adicional (EXP10). El planificador validado es
  // síncrono y usa la GPU (≈1,5 s con 3000 acciones): si un trazo empieza durante él, sus fotogramas lo notan; con proyectos grandes se espera más.
  function calcularComposicion(urgente){if(!doc||envio||trazoEnCurso())return;const snap=N.instantanea(doc);if(!urgente&&Date.now()-ultimaEdicion<900+Math.max(0,snap.operaciones-500))return;if(comp?.snapshot===snap.huella)return;
   if(calculando){if(calculando.snapshot===snap.huella&&calculando.doc===doc)return;cancelarCalculo();}
   if(fallos.huella!==snap.huella)fallos={huella:snap.huella,n:0,hasta:0};if(Date.now()<fallos.hasta)return;
   const D=doc,t=performance.now(),solicitud=crypto.randomUUID(),c=calculando={solicitud,snapshot:snap.huella,doc:D,reloj:0};
   const recibir=r=>{if(calculando!==c)return;clearTimeout(c.reloj);calculando=null;
    // Nada antiguo se aplica: mismo documento montado y misma huella que el proyecto tiene ahora.
    if(sig.aborted||doc!==D||N.instantanea(doc).huella!==snap.huella)return;
    const ms=Math.round(performance.now()-t);
    if(r?.ok&&r.solicitud===solicitud&&r.huella===snap.huella&&r.res&&r.raster){let v;try{v=N.validarComposicion(snap,r.res,{raster:r.raster});}catch(e){v={ok:false,motivos:['respuesta del planificador inválida: '+String(e?.message||e).slice(0,120)]};}
     const plan=Array.isArray(r.res.plan)?r.res.plan:null;fallos={huella:snap.huella,n:0,hasta:0};
     comp={snapshot:snap.huella,estado:v.ok?'lista':'bloqueada',motivo:v.ok?null:v.motivos.join(' · '),operaciones:v.operaciones,duracionMs:v.duracionMs,fidelidad:v.fidelidad,raster:r.raster,validacion:v,items:v.ok?plan:null,planCalculado:plan,planBase:Array.isArray(r.res.planBase)?r.res.planBase:null,optimizacion:v.optimizacion??r.res.optimizacion??null,elegidos:r.res.elegidos,ms,msPlanificador:r.ms??null,origen:'documento oculto de la extensión',calculada:Date.now(),capas:snap.capas.length,cubre:snap.cubre.length};}
    else{const cod=r?.ok?'interno':String(r?.error||'interno'),det=String(r?.detalle||'respuesta que no corresponde a la solicitud').slice(0,160);
     if(DEFINITIVOS[cod])comp={snapshot:snap.huella,estado:'bloqueada',motivo:DEFINITIVOS[cod](det),error:cod,calculada:Date.now()};
     else{fallos.n++;if(fallos.n>=MAX_FALLOS)comp={snapshot:snap.huella,estado:'bloqueada',motivo:`no se pudo calcular la composición tras ${MAX_FALLOS} intentos (${cod}: ${det})`,error:cod,calculada:Date.now()};else fallos.hasta=Date.now()+1500*fallos.n;}}
    tick();};
   c.reloj=setTimeout(()=>{if(calculando!==c)return;servicio({op:'cancelar',solicitud});recibir({ok:false,error:'tiempo',detalle:`sin respuesta en ${ESPERA_PLAN_MS/1000} s`});},ESPERA_PLAN_MS);
   servicio({op:'planificar',solicitud,snap:N.solicitudDe(snap)}).then(recibir);}
  sig.addEventListener('abort',cancelarCalculo,{once:true});
  // Entorno de ráster para el diagnóstico (navegador y GPU; nada de cuenta, sala ni perfil).
  function entorno(){let gpu=null;try{const g=document.createElement('canvas').getContext('webgl'),e=g?.getExtension('WEBGL_debug_renderer_info');gpu=e?String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)).slice(0,160):null;g?.getExtension('WEBGL_lose_context')?.loseContext();}catch{}
   return {navegador:String(navigator.userAgent).slice(0,200),gpu,rasterValidado:[...N.RASTER_VALIDADO]};}
  // Diagnóstico exportable (sin datos de cuenta ni de sala): instantánea, validación, plan y estado de cada operación en el libro.
  function diagnosticoComposicion(){const c=libro?.composiciones?.at(-1);return {schema:'glt-capas-composicion-diagnostico-v1',fecha:new Date().toISOString(),turno:doc?.turno??null,ajuste:!!ajustes.repintado,
   entorno:entorno(),politica:sync?{estado:sync.estado,motivo:sync.motivo,composicion:sync.composicion??null}:null,
   calculando:calculando?{snapshot:calculando.snapshot,solicitud:calculando.solicitud}:null,envioAutomatico:!!ajustes.envio,sinVerificarReal:ajustes.sinVerificar===true,capacidad,temporal,reloj:relojVisto,relojGartic:relojGartic(),ordenExplicita:forzar?{t:forzar.t,snapshot:forzar.snapshot}:null,inicios,bloqueo:bloqueo||rechazo?.motivo||null,enCurso:envio?{total:envio.total,escritas:envio.escritas,parada:envio.parada,detenidoPorUsuario:!!envio.detener,temporalAlEmpezar:envio.temporal0,relojArranco:envio.relojArranco}:null,
   album:(()=>{const vf=libro?verificacionDeLibro(libro):null;return vf&&!vf.provisional?`álbum (evento 9): ${vf.album.estado} · píxeles: ${vf.rgba.estado}`:'álbum sin verificar: todavía no ha llegado la página del álbum (evento 9) de esta publicación; «escrita» = salió por el socket, «verificada» = consta en la lista del turno';})(),verificacion:libro?verificacionDeLibro(libro):verificacionActual,calculo:comp?{...comp,items:undefined,planCalculado:undefined,plan:comp.planCalculado??comp.items??null,planAceptado:!!comp.items}:null,
   libro:c?{...libro.resumenComposicion(c.id),operaciones:c.locales.map((l,k)=>{const o=libro.ops.get(l);return {indice:k,estado:o?.estado??'liberada',idGartic:o?.idGartic??null,ref:o?.ref??null,v:c.items[k]};})}:null,anomalias:libro?.anomalias??[]};}
  function exportarDiagnostico(){const u=URL.createObjectURL(new Blob([JSON.stringify(diagnosticoComposicion(),null,1)],{type:'application/json'})),a=el('a',{href:u,download:`glt-capas-composicion-turno${doc?.turno??''}-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'')}.json`});
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);say('Diagnóstico de la composición exportado (JSON)');}
  // Estado de la vista «Como se publicará» (también sin composición, p. ej. capas sin borradores entre sí).
  const estadoVista=()=>vistaPub?{huella:vistaPub.huella,origen:vistaPub.origen,ops:vistaPub.ops,ms:vistaPub.ms,verificacion:vistaPub.verificacion,corregida:vistaPub.corregida,msVerificacion:vistaPub.msVerificacion,pasosMs:vistaPub.pasosMs?[...vistaPub.pasosMs]:null}:null;
  composicionActual=()=>doc?{ajuste:!!ajustes.repintado,vista:estadoVista(),calculando:calculando?{snapshot:calculando.snapshot}:null,calculo:comp?{snapshot:comp.snapshot,estado:comp.estado,motivo:comp.motivo,operaciones:comp.operaciones??null,pinceles:comp.validacion?.pinceles??null,rectangulos:comp.validacion?.rectangulos??null,predictores:comp.validacion?.predictores??null,duracionMs:comp.duracionMs??null,fidelidad:comp.fidelidad??null,ms:comp.ms??null,origen:comp.origen??null,error:comp.error??null,optimizacion:comp.optimizacion??null,vistaPublicacion:estadoVista(),capacidad,persistencia:{bytes:comp.bytesRecuperables??null,ms:comp.medidaPersistenciaMs??null}}:null,
   raster:comp?.validacion?.raster??null,politica:sync?.composicion??null,libro:libro?.composiciones?.length?libro.resumenComposicion(libro.composiciones.at(-1).id):null,instantanea:N.instantanea(doc).huella}:null;
  sig.addEventListener('abort',()=>{composicionActual=()=>null;},{once:true});
  // Despacho del emisor (programada, escrita, cancelada…): al libro, que detecta escrituras no solicitadas (R1).
  const offDespacho=window.GLTProtocolChannel?.on?.('dispatch',d=>{const lb=envio?.libro||libro,ref=d?.sourceStrokeId??d?.actionId;if(!lb||!Number.isInteger(ref)||!lb.porRef(ref))return;
   lb.despacho({stage:d.stage,d:d.d,packetId:d.packetId,ref});if(envio)envio.escritas=envio.plan.ops.filter(o=>['escrita','parcial'].includes(lb.estadoDe(o.local))||lb.ops.get(o.local)?.paquetes.some(x=>x.stage==='written')).length;});
  // El seguimiento del despacho sigue vivo hasta que termine un envío en curso (para registrar sus cancelaciones).
  let soltarDespacho=false;sig.addEventListener('abort',()=>{if(envio)soltarDespacho=true;else offDespacho?.();},{once:true});
  function motivoParada(){const st=P()?.status?.(),b=envio.base;if(!st)return 'sin estado del emisor';if(sig.aborted)return 'Lienzo o las capas se desactivaron';
   // Primero el socket (antes que «envío desactivado», que el emisor también marca durante una reconexión): cerrado, sin ronda, OTRO
   // socket (captured cuenta los sockets observados: una reconexión rápida puede no verse cerrada en el estado, que llega con retraso)
   // o turno desconocido (estado aún no recibido tras reconectar). Todo ello exige la lista del servidor para reanudar.
   if(!st.socketOpen||!st.roundContext||st.captured!==b.socket||st.turn==null||st.openSockets!==1)return 'socket';if(!st.enabled)return 'envío de GLT desactivado';
   if(st.turn!==b.turno)return 'cambio de turno';if(st.roundsEnded!==b.rondas)return 'ronda terminada';
   if(pantalla()!=='draw')return 'fuera de la pantalla de dibujo';if((st.resync?.resent||0)!==b.reenviadas||st.resync?.state==='resending')return 'resincronización del emisor';if(envio.libro.anomalias.length)return 'anomalía en el libro';
   // Pestaña oculta: Chrome limita los temporizadores (≥1 s) y el envío se alargaría sin control; se para y se reanuda con la lista.
   if(document.hidden||envio.oculta)return 'pestaña oculta';if(envio.detener)return PARADA_USUARIO;
   // Checkpoint (EXP10): una composición promete recuperación; si su estado no se pudo guardar (cuota llena, límite de guardado), se para.
   if(envio.composicion&&errorGuardado)return PARADA_GUARDADO;return null;}
  // Ocultación breve (menos que un paso del bucle de envío): el evento la deja anotada y la parada es determinista (capas-detener-limites L5).
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&envio&&!envio.parada)envio.oculta=true;},{signal:sig});
  // Paradas que exigen la lista del servidor para continuar (no se reanudan solas aunque lo no escrito conste cancelado).
  const PARADA_USUARIO='detenido por el usuario',PARADA_GUARDADO='checkpoint no guardado',CON_LISTA=new Set(['socket','restaurado tras recarga',PARADA_USUARIO,'pestaña oculta',PARADA_GUARDADO]);
  // «Detener envío»: idempotente (doble clic = una parada). No retira de Gartic lo ya escrito: eso no se puede deshacer.
  const detenerEnvio=()=>{if(!envio||envio.parada||envio.detener)return;envio.detener=true;forzar=null;parar(PARADA_USUARIO);say('Envío detenido: lo ya escrito sigue en Gartic (no se puede retirar); para continuar, «Comprobar y reanudar» con la lista del servidor',5000);pintarPanel();};
  // Parar: no alimentar más y retirar de la cola lo que siga sin escribir (orden existente). Lo escrito no se toca ni se reenvía.
  // En una parada VOLUNTARIA (detener o pestaña oculta) la operación que ya empezó a escribirse (su d:1 salió y quedan sus d:3) se deja
  // terminar: cancelarla dejaría en Gartic un trazo truncado (estado «parcial»; capas-detener-limites L2). Con el socket perdido o el turno
  // cambiado no se puede completar nada y se cancela todo lo no escrito, como antes.
  const VOLUNTARIAS=new Set([PARADA_USUARIO,'pestaña oculta']);
  function parar(m){if(!envio||envio.parada)return;envio.parada=m;for(const o of envio.plan.ops){if(envio.libro.estadoDe(o.local)!=='encolada')continue;const lo=envio.libro.ops.get(o.local),ref=lo.ref;
   if(VOLUNTARIAS.has(m)&&lo.paquetes?.some(p=>p.stage==='written'))continue;P()?.cancelPending?.(o.v[0]>=3?{actionId:ref}:{sourceStrokeId:ref});}}
  const LOTE=50;// operaciones por lote: unidad de checkpoint y de progreso (no cambia ningún mensaje)
  async function enviarPlan(plan,origen){const d=N.decidir({plan,estado:instantanea(),reloj:null,libro,sinPresupuesto:true});
   // Preflight no superado: aviso transitorio (se vuelve a evaluar en 2 s); no envía nada ni toca el libro. Una orden explícita
   // rechazada se anula: no queda pendiente para dispararse más tarde.
   if(!d.permitido){rechazo={motivo:'No se puede enviar ahora: '+d.motivos.join(' · '),t:Date.now()};if(origen.manual)forzar=null;return;}rechazo=null;
   if(plan.composicion&&!plan.composicion.continuacion){const tl=P()?.turnLog?.(),turnoAhora=P()?.status?.()?.turn;
    if(!tl||tl.turn!==turnoAhora||!tl.base||tl.overflow){rechazo={motivo:'No se puede publicar la composición todavía: falta la lista del servidor de este turno',t:Date.now()};if(origen.manual)forzar=null;return;}
    if(tl.items.length){bloqueo=`No se publica la composición: el turno ya tiene ${tl.items.length} operación(es) en Gartic que este proyecto no registra (¿una publicación anterior sin su libro?). No se envía nada encima.`;forzar=null;return;}
    plan.composicion.base={n:tl.items.length,huella:N.huellaListaServidor(tl.items.map(x=>x.v))};plan.composicion.solitario=participantesSala===1;}
   inicios=[...inicios.slice(-9),{...origen,turno:doc?.turno??null,operaciones:plan.ops.length,composicion:!!plan.composicion,fecha:new Date().toISOString()}];
   const st=P().status(),D=doc,LB=libro;try{LB.abrir(plan);}catch(e){bloqueo='No se puede enviar: '+e.message;return;}
   // El libro se guarda al abrir el plan y cada ≤1 s durante el envío (marca enCurso): una recarga a mitad no lo olvida ni lo duplica.
   const abierto=LB.planes.at(-1);if(abierto&&!abierto.cerrado)abierto.enCurso=true;let guardadoEnvio=0;const guardarEnvio=()=>{if(D===doc){guardadoEnvio=Date.now();clearTimeout(guardarT);persistir();}};envio={plan,libro:LB,doc:D,capa:plan.capas[0],total:plan.ops.length,escritas:0,parada:null,detener:false,temporal0:origen?.temporal??null,relojArranco:null,composicion:!!plan.composicion,lote:1,lotes:Math.ceil(plan.ops.length/LOTE),base:{turno:st.turn,rondas:st.roundsEnded,reenviadas:st.resync?.resent||0,socket:st.captured}};
   // Composición (EXP10): promete recuperación, así que la primera operación espera a que el checkpoint inicial conste GUARDADO (el error de
   // un guardado anterior no cuenta: se intenta de nuevo). Si falla o no se confirma en 3 s, se para sin enviar nada.
   const n0=guardadosOk;if(envio.composicion)errorGuardado=null;guardarEnvio();pintarPanel();
   const ord=plan.composicion?ordenesComposicion:(o,ref)=>ordenes(o,ref);
   try{if(envio.composicion){for(let k=0;k<100&&guardadosOk===n0&&!errorGuardado;k++)await espera(30);if(guardadosOk===n0&&!errorGuardado)errorGuardado='No se confirmó el guardado inicial de la publicación';}
    for(const [i,o] of plan.ops.entries()){
     for(;;){const m=motivoParada();if(m){parar(m);break;}const enVuelo=plan.ops.filter(x=>LB.estadoDe(x.local)==='encolada').length;if(enVuelo<VENTANA&&(P().status().queued||0)<VENTANA*2)break;await espera(30);}
     // Checkpoint: al cerrar cada lote y, entre lotes, cada segundo si guardar es barato (proyectos normales, como en EXP7/EXP9) o cada 5 s si es caro.
     if(envio.parada)break;if(i>0&&i%LOTE===0){envio.lote=i/LOTE+1;guardarEnvio();}else if(Date.now()-guardadoEnvio>(costeGuardado<30?1000:5000))guardarEnvio();LB.encolada(o.local);const ref=LB.ops.get(o.local).ref;
     for(const ev of ord(plan.composicion?o.v:o,ref))if(P().event(ev)===false){parar('el emisor no admitió una operación');break;}if(envio.parada)break;}
    for(let i=0;i<800&&plan.ops.some(x=>LB.estadoDe(x.local)==='encolada');i++){const m=!envio.parada&&motivoParada();if(m)parar(m);await espera(25);}
   }finally{const par=envio.parada,esComp=envio.composicion,ini=inicios.at(-1);if(ini)Object.assign(ini,{parada:par||null,detenidoPorUsuario:!!envio.detener,relojArranco:envio.relojArranco,escritas:envio.escritas});LB.cerrar(par||'completo');N.marcarEnviadas(D,LB);envio=null;
    if(par)bloqueo=esComp?`Envío parcial de la composición (${par}): no se reenvía nada; comprueba con la lista del servidor para continuar`:par==='socket'?'Conexión perdida durante el envío: no se reenvía nada automáticamente':CON_LISTA.has(par)?`Envío detenido (${par}): lo escrito sigue en Gartic; comprueba con la lista del servidor para continuar`:'Envío detenido: '+par;
    if(soltarDespacho)offDespacho?.();
    if(D===doc){if(par)reanudarSiSeguro();guardar();apilar();pintarPanel();}else{try{store.set({[BORRADOR]:JSON.stringify(empaquetarProyecto(D,LB)),[REFS]:Math.max(sigRefGuardado,LB.sigRef)});}catch{}}}}
  // Reanudar solo si se prueba sin duplicados ni desorden: tras una parada sin pérdida de socket (lo no escrito consta cancelado),
  // automáticamente; tras perder el socket o recargar, solo a petición y con la lista del servidor (conciliar).
  const BARRERA_MS=2000;
  function reanudarSiSeguro({conLista=false}={}){if(!doc||!libro)return false;
   // El motivo de la última parada viene del libro (persistente): tras perder el socket o recargar, solo con la lista del servidor.
   const ult=libro.planes.at(-1)?.motivo||null,porSocket=CON_LISTA.has(ult)||[...libro.ops.values()].some(o=>o.estado==='incierta');
   if(!conLista&&porSocket){if(libro.planes.length&&[...libro.ops.values()].some(o=>!['verificada'].includes(o.estado)))bloqueo=bloqueo||'Conexión perdida o recarga durante el envío: comprueba con la lista del servidor antes de seguir';return false;}
   const ca=libro.composicionActiva?.(),trasRecarga=[...libro.ops.values()].some(o=>o.estado==='incierta')||libro.planes.some(p=>/^restaurado tras recarga/.test(p.motivo||''));
   if(conLista&&ca&&N.instantanea(doc).huella!==ca.id){bloqueo='Publicación interrumpida: el proyecto cambió desde que empezó la publicación; el plan anterior no se continúa (deshaz los cambios o publica en otro turno)';return false;}
   if(conLista){const tl=P()?.turnLog?.();if(!tl||tl.turn!==doc.turno||!tl.base){bloqueo='No hay lista del servidor para este turno todavía: no se reanuda';return false;}
    // Barrera (EXP10): tras un corte de socket o una recarga, la lista del servidor solo vale si llegó al menos BARRERA_MS después del corte; antes
    // podría faltar una operación del socket viejo que el servidor aún no había procesado (y se reenviaría duplicada). Mitigación, no prueba.
    if(porSocket||trasRecarga){const corte=Math.max(tl.base.cierre||0,trasRecarga?Math.round(performance.timeOrigin):0),hueco=tl.base.at!=null&&corte?tl.base.at-corte:null;
     if(hueco!=null&&hueco<BARRERA_MS){bloqueo=`Publicación interrumpida: la lista del servidor llegó ${hueco} ms después del corte (menos de ${BARRERA_MS/1000} s); podría faltar una operación en tránsito. Recarga la página para obtener una lista nueva`;return false;}}
    if(ca&&trasRecarga){// Tras recargar: solo vale la lista que devolvió el SERVIDOR (ningún elemento propio posterior), comprobada por contenido.
     if(tl.overflow){bloqueo='Publicación interrumpida: la lista del servidor es demasiado larga para comprobarla';return false;}
     if(tl.items.some(x=>x.o!=='s')){bloqueo='Publicación interrumpida: la lista del turno incluye escrituras posteriores a la recarga; no es solo la del servidor';return false;}
     const rc=libro.reconciliarComposicion(ca.id,tl.items.map(x=>x.v));if(!rc.ok){bloqueo='Publicación interrumpida: '+rc.motivo;return false;}}
    else libro.conciliar(tl.items.map(x=>x.v));}
   const r=N.reanudable(doc,libro,{conLista});if(!r.ok){bloqueo='No se reanuda: '+r.motivo;return false;}
   // Solo se guarda si algo cambió (un guardado de más reescribiría el contador de referencias con el valor en memoria).
   const cambio=r.liberadas.length>0||conLista;if(cambio)salSeq++;if(conLista){for(const p of libro.planes)if(CON_LISTA.has(p.motivo))p.motivo+=' (conciliado)';}bloqueo=null;if(cambio)guardar();return true;}
  // ── Capacidad de publicación (EXP10): cuota de almacenamiento real (cada 10 s), registro del emisor y compuerta explícita. ──
  let cuota={libre:null,t:0},tamProyecto=0;
  const medirCuota=()=>{if(Date.now()-cuota.t<10000)return;cuota.t=Date.now();try{chrome.storage.local.getBytesInUse(null,u=>{if(chrome.runtime.lastError)return;const Q=chrome.storage.local.QUOTA_BYTES||10485760;cuota.libre=Math.max(0,Math.min(MAX_GUARDADO,Q-u+tamProyecto-262144));});}catch{}};
  // Estado recuperable (EXP10): proyecto guardado (tamaño real de la última serialización) + COTA SUPERIOR de lo que el libro crece al
  // abrir la composición (núcleo: cotaAperturaComposicion, comprobada contra la apertura real) + el registro de despacho de cada operación
  // (medido ≈60 B por operación con el proyecto de referencia y con 3000 acciones; se reservan 256). Medido en la extensión
  // (tests/lab/capas-medida-almacen.mjs): la estimación anterior (2,2 × los ítems) se quedaba corta (689 KB frente a 960 KB reales).
  const BYTES_DESPACHO_OP=256;
  function bytesRecuperables(){if(!tamProyecto)return null;try{return tamProyecto+N.cotaAperturaComposicion(N.instantanea(doc),comp.items,{sigRef:libro.sigRef})+comp.items.length*BYTES_DESPACHO_OP;}catch{return null;}}
  function capacidadActual(){if(!comp||comp.estado!=='lista'||!comp.items)return null;medirCuota();const tl=P()?.turnLog?.();
   // Una vez por composición, fuera de los trazos; mientras no hay medida, la persistencia queda «midiendo».
   if(comp.bytesRecuperables==null&&!trazoEnCurso()){const t=performance.now();comp.bytesRecuperables=bytesRecuperables();comp.medidaPersistenciaMs=Math.round(performance.now()-t);}
   // Sin medir la cuota o el estado recuperable no se promete recuperación: la persistencia queda pendiente (no publicable todavía).
   return N.capacidadPublicacion({ops:comp.items.length,permitirSinVerificar:ajustes.sinVerificar===true,listaMax:tl?.base?.max??null,baseN:tl?.items?.length??0,
    bytesNecesarios:comp.bytesRecuperables??null,bytesDisponibles:cuota.libre,exigirPersistencia:true});}
  let temporal='DESCONOCIDO',relojVisto=null,syncT=0,capacidad=null;
  // Prioridad del lápiz (EXP10): tras una edición la memoria se invalida y el pulso recalcula el detector de todo el proyecto; con un trazo en
  // curso y sin envío activo se pospone (como mucho 2 s seguidos). El envío en curso y sus paradas no dependen de este pulso.
  let ultimoPulso=0;
  function tick(){if(sig.aborted||!doc||!libro||normal)return;if(vistaPub&&N.instantanea(doc).huella!==vistaPub.huella){cerrarVistaPublicacion();say('Vista «como se publicará» cerrada: el dibujo cambió',2500);}if(!envio&&trazoEnCurso()&&Date.now()-ultimoPulso<2000)return;ultimoPulso=Date.now();syncT=Date.now();medirCuota();const rt=relojTurno(),{reloj,turnoMs}=rt;temporal=rt.temporal;relojVisto=reloj;
   if(rechazo&&Date.now()-rechazo.t>2000)rechazo=null;const fz=forzado();
   sync=N.estadoEnvio({doc,libro,reloj,turnoMs,enCurso:envio?{capa:envio.capa,total:envio.total,escritas:envio.escritas,composicion:envio.composicion,lote:envio.lote,lotes:envio.lotes}:null,bloqueo:bloqueo||rechazo?.motivo||null,forzar:fz,automatico:!!ajustes.envio,usarComposicion:!!ajustes.repintado,composicion:comp,capacidad:(capacidad=ajustes.repintado?capacidadActual():null)});
   sync.temporal=temporal;const a=sync.accion;
   if(envio&&!envio.relojArranco&&envio.temporal0==='ILIMITADO_CONFIRMADO'&&temporal!=='ILIMITADO_CONFIRMADO'){envio.relojArranco=new Date().toISOString();say('El reloj del turno ha arrancado durante el envío: quedan ≈37 s; lo que no quepa quedará sin enviar (no se reenvía nada)',6000);}
   // Origen de cada inicio de envío (diagnóstico): orden explícita o decisión automática, con el ajuste y el estado temporal.
   const origen={manual:fz,motivo:a?.motivo||a?.tipo||null,ajusteEnvio:!!ajustes.envio,temporal};
   if(a&&!envio){if(a.tipo==='calcular-composicion'){// Urgente solo con una cuenta atrás CONFIRMADA (EXP10): con el tiempo desconocido la composición no se puede enviar y una
     // cifra estimada (p. ej. 37,5 s de las velocidades de reloj detenido) lanzaba cálculos sin esperar al reposo mientras se dibujaba.
     const urgente=temporal==='LIMITADO_CONFIRMADO'&&Number.isFinite(reloj?.ms)&&reloj.ms<((comp?.duracionMs??45000)*1.5+45000);calcularComposicion(urgente);}
    else if(a.tipo==='enviar-composicion'){const snap=N.instantanea(doc);if(comp?.estado==='lista'&&comp.snapshot===snap.huella&&a.snapshot===snap.huella)enviarPlan(N.planComposicion(snap,comp.items,{sal:'s'+salSeq}),origen);}
    else if(a.tipo==='continuar-composicion'){let plan=null;try{plan=N.continuacionComposicion(libro,{sal:'s'+salSeq});}catch(e){bloqueo='No se continúa la composición: '+e.message;}if(plan)enviarPlan(plan,origen);}
    else{const plan=N.planDe(doc,libro,a.capa,{sal:'s'+salSeq});enviarPlan(plan,origen);}}
   if(forzar&&!sync.accion&&!envio&&!sync.pendientes)forzar=null;
   // El permiso experimental forma parte de la clave (EXP15): con 1190 ya publicable, activarlo no cambia el estado y el aviso
   // «PERMITIDAS» no aparecía hasta otro repintado.
   const k=envio?['envio',sync.estado,!!envio.parada,bloqueo,sync.composicion?.estado].join('|'):[ajustes.sinVerificar===true,sync.estado,sync.motivo.replace(/\d+ s$/,''),sync.pendientes,sync.escritas,bloqueo,sync.composicion?.estado,sync.composicion?.snapshot,comp?.estado,...sync.filas.map(f=>f.tipo+f.pendientes+f.enviadas)].join('|');
   if(k!==claveSync&&!arrastre&&!renombrando){claveSync=k;pintarPanel();}else{const t=cuerpo.querySelector('.glt-capas-envio-motivo');if(t&&t.textContent!==sync.motivo)t.textContent=sync.motivo;
    const q=cuerpo.querySelector('.glt-capas-envio-cuenta');if(q){const txt=`Pendientes enviables ${sync.pendientes} · escritas en el socket ${sync.escritas} · comprobadas con la lista del turno ${sync.verificadas||0}${sync.escritas?' · álbum sin verificar':''}`;if(envio&&q.textContent!==txt)q.textContent=txt;}}}
  const pulso=setInterval(tick,400);estadoActual=()=>doc&&sync?{...sync,enCurso:!!envio,bloqueo,turno:doc.turno}:null;sig.addEventListener('abort',()=>{estadoActual=()=>null;},{once:true});sig.addEventListener('abort',()=>clearInterval(pulso),{once:true});
  const enviarAhora=()=>{ordenar();tick();};
  const comprobarYReanudar=()=>{if(envio){say('Ya hay un envío en curso: no se inicia otra reanudación',3000);return;}if(reanudarSiSeguro({conLista:true})&&(ordenar(),true))say('Comprobado con la lista del servidor: se reanuda el envío sin duplicados',3500);else say(bloqueo||'No se puede reanudar',4000);tick();pintarPanel();};
  // ── Acciones del panel (solo editan el documento local) ──
  const accion=fn=>()=>{forzar=null;try{fn();}catch(e){say(e.message,3000);}apilar();guardar();pintarPanel();};
  const enLibroCapa=id=>{const c=doc.capa(id);return c.historial.some(e=>e.publicada||libro?.estadoDe(e.local)!=null);};
  const exigirLibre=id=>{if(enLibroCapa(id))throw Error('Esta capa tiene contenido enviado o en envío a Gartic: no se puede eliminar ni mover');};
  const nueva=accion(()=>{if(doc.capas.length>=MAX_CAPAS)throw Error(`Como mucho ${MAX_CAPAS} capas`);const id=doc.crear('Capa '+(doc.capas.length+1));montarCapa(doc.capa(id));activar(id);});
  const eliminar=id=>accion(()=>{exigirLibre(id);if(doc.capas.length<=1)throw Error('Tiene que quedar al menos una capa');const m=montadas.get(id);m.painter.finishActive(true);doc.eliminar(id);m.painter.dispose();m.canvas.remove();montadas.delete(id);activar(doc.activa);});
  const duplicar=id=>accion(()=>{if(doc.capas.length>=MAX_CAPAS)throw Error(`Como mucho ${MAX_CAPAS} capas`);const o=doc.capa(id),i=doc.capas.indexOf(o),n=doc.crear((o.nombre+' copia').slice(0,40));
   for(const v of operaciones(o))doc.dibujar(n,v);doc.mover(n,i+1);const c=doc.capa(n);c.visible=o.visible;c.opacidad=o.opacidad;montarCapa(c);repintar(n);activar(n);});
  const colocarEn=(id,pos)=>accion(()=>{exigirLibre(id);doc.mover(id,pos);});
  const mover=(id,d)=>accion(()=>{exigirLibre(id);const i=doc.capas.findIndex(c=>c.id===id);doc.mover(id,i+d);});
  const alternar=(id,k)=>accion(()=>{const c=doc.capa(id);if(k==='visible')doc.visible(id,!c.visible);else doc.bloquear(id,!c.bloqueada);if(id===activa)activar(id);});
  function exportar(){const p=empaquetarProyecto(doc,libro),u=URL.createObjectURL(new Blob([JSON.stringify(p,null,1)],{type:'application/json'})),a=el('a',{href:u,download:`glt-capas-turno${doc.turno??''}-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'')}.json`});
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);say('Proyecto de capas exportado (JSON)');}
  // Sustituir el proyecto actual por uno guardado o importado: siempre una acción explícita (dos pulsaciones) y nunca automática.
  // ¿El libro importado es de ESTE turno de ESTA partida? Toda partida empieza en el turno 0: coincidir el número no basta. La
  // identidad comprobable es la lista que el servidor tiene del turno: lo que el libro dice haber entregado (con su id de Gartic)
  // tiene que estar en ella con el mismo contenido. Sin lista no se decide (espera); con coincidencia parcial tampoco.
  function identidadLibro(lb,turno){const entregadas=[...lb.ops.values()].filter(o=>o.idGartic!=null&&!['planificada','encolada','cancelada','no_enviada'].includes(o.estado));
   if(!entregadas.length)return {ok:true,motivo:'sin operaciones entregadas'};
   const tl=window.GLTStrokeProtocol?.turnLog?.();if(!tl||tl.turn!==turno||!tl.base||tl.overflow)return {ok:false,espera:true,motivo:'sin la lista del servidor de este turno: no se puede comprobar de qué partida es el libro'};
   // Composición interrumpida: la identidad se prueba con la conciliación por contenido (sobre una copia, sin tocar el libro). Si la lista
   // del servidor es la base registrada + un prefijo exacto del plan, el libro es de este turno aunque falten operaciones que el libro
   // daba por escritas (se escribieron en el socket pero el servidor no las guardó: quedarán «ausentes»).
   const ca=lb.composicionActiva?.();if(ca?.base&&tl.items.every(x=>x.o==='s')){const r=N.Libro.importar(lb.exportar()).reconciliarComposicion(ca.id,tl.items.map(x=>x.v));
    if(r.ok)return {ok:true,motivo:`composición: el servidor tiene un prefijo exacto del plan (${r.confirmadas} de ${r.total})`};}
   const sinId=v=>JSON.stringify([v[0],...v.slice(2)]),hay=new Set(tl.items.map(x=>x.v[1]+'|'+sinId(x.v)));
   const presentes=entregadas.filter(o=>hay.has(o.idGartic+'|'+sinId(o.v))).length;
   if(presentes===entregadas.length)return {ok:true,motivo:`${presentes} operaciones entregadas constan en este turno`};
   if(!presentes)return {ok:false,otra:true,motivo:`${entregadas.length} operaciones entregadas del libro no constan en este turno (otra partida, o no llegaron a escribirse)`};
   return {ok:false,motivo:`solo ${presentes} de ${entregadas.length} operaciones entregadas constan en este turno`};}
  function sustituir(r,origen){const turno=window.GLTStrokeProtocol?.status?.()?.turn??null;
   const mismoTurno=r.turno===turno&&r.libro.turno===turno,id=mismoTurno?identidadLibro(r.libro,turno):null;
   // Sin poder decidir, no se cambia nada: ni el proyecto actual ni el importado (que sigue intacto en su archivo o borrador).
   if(id&&!id.ok&&!id.otra){say('No se restaura: '+id.motivo,5000);return;}
   sigRefGuardado=Math.max(sigRefGuardado,r.sigRef,r.libro.sigRef);
   for(const m of montadas.values()){m.painter.finishActive(true);m.painter.dispose();m.canvas.remove();}montadas.clear();
   doc=r.doc;doc.turno=turno;for(const c of doc.capas)if(c.estado==='borrador')doc.transicion(c.id,'editable');
   // El libro de otro turno o de otra partida no vale aquí; las referencias siguen siendo únicas (contador máximo conocido).
   libro=mismoTurno&&id.ok?r.libro:new N.Libro({turno,sigRef:sigRefGuardado});
   // Lo enviado en OTRO turno no está en el álbum de este: se restaura como local (editable y por enviar).
   if(libro!==r.libro)for(const c of doc.capas)for(const e of c.historial){e.publicada=false;delete e.idGartic;}bloqueoIncierto=[...libro.ops.values()].some(o=>o.estado==='incierta');
   // El proyecto restaurado es «propio» del almacenamiento solo si viene del borrador guardado; si no (anterior, importado, el del turno
   // previo), la primera escritura conserva lo guardado como borrador anterior.
   propio=r.almacenado===true;if(origen==='borrador anterior')borradorAnterior=null;
   if(!doc.capas.length)doc.crear('Capa 1');for(const c of doc.capas)montarCapa(c);activar(doc.activa||doc.capas.at(-1).id);vivo={clave,doc,libro,propio};persistir();say(id?.otra?`Capas: ${origen} restaurado como dibujo local sin enviar: ${id.motivo}`:`Capas: ${origen} restaurado`,id?.otra?6000:3000);pintarPanel();}
  const dosPasos=(k,fn)=>{if(confirmar?.k===k&&Date.now()-confirmar.t<4000){confirmar=null;fn();}else{confirmar={k,t:Date.now()};pintarPanel();}};
  const archivo=el('input',{type:'file',accept:'.json,application/json'});archivo.hidden=true;let importado=null;
  archivo.addEventListener('change',async()=>{const f=archivo.files[0];archivo.value='';try{if(!f)return;if(f.size>MAX_IMPORT)throw Error('El archivo supera 5 MB');importado=leerProyecto(JSON.parse(await f.text()));say('Proyecto válido: pulsa «Usar importado» para sustituir el actual',3500);}catch(e){importado=null;say('No se puede importar: '+e.message,4000);}pintarPanel();},{signal:sig});
  // ── Panel ──
  function compatibilidad(){if(!doc)return {nivel:'aviso',texto:modo.motivo};if(bloqueoIncierto)return {nivel:'no',texto:'Publicación bloqueada: hay operaciones en estado incierto (conciliar antes)'};
   const tope=doc.capas.filter(c=>c.estado==='editable').at(-1);if(!tope)return {nivel:'aviso',texto:'Sin capas editables'};
   const p=N.planificarConMemoria(doc,{hasta:tope.id,modo:'estandar'}),g=[...new Set(p.incidencias.filter(i=>i.grave).map(i=>i.tipo))],a=[...new Set(p.incidencias.filter(i=>!i.grave).map(i=>i.tipo))];
   if(ajustes.repintado&&g.length&&g.every(t=>t==='borrador-entre-capas')){const c=sync?.composicion;
    return {nivel:c?.estado==='bloqueada'?'no':'aviso',texto:c?.estado==='lista'?`Borrador entre capas: se publicará como composición (${c.operaciones} operaciones, ≈${Math.ceil(c.duracionMs/1000)} s; zona de borradores exacta en la predicción)`:c?.estado==='bloqueada'?'Borrador entre capas: composición no publicable (ver el motivo del envío)':c?.estado==='enviada'||c?.estado==='parcial'||c?.estado==='enviando'?'Publicada como composición':'Borrador entre capas: preparando la composición…'};}
   return g.length?{nivel:'no',texto:'No publicable tal cual: '+g.join(', ')}:{nivel:a.length?'aviso':'ok',texto:`Compatible con NORMAL (${p.operaciones} operaciones)`+(a.length?' · '+a.join(', '):'')+''};}
  let renombrando=null,arrastre=null,abiertoMas=false;
  // Miniatura real de la capa sobre el papel (copia reducida de su lienzo; se rehace con cada repintado del panel, que ocurre al terminar cada trazo).
  function miniatura(id){const m=montadas.get(id),c=el('canvas');c.width=128;c.height=Math.max(1,Math.round(128*H/W));if(m){const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(m.canvas,0,0,c.width,c.height);}return c;}
  // Reordenar arrastrando la fila (umbral de 4 px; las filas no dibujan). El destino se marca con una línea arriba o abajo.
  function arrastrarFila(e,fila,id){if(e.button!==0||e.target.closest('button,input'))return;const y0=e.clientY;let destino=null;
   const mov=ev=>{if(!arrastre&&Math.abs(ev.clientY-y0)<4)return;if(!arrastre){arrastre=id;fila.classList.add('arrastrando');}
    for(const f of fila.parentNode.children)f.classList.remove('destino-arriba','destino-abajo');destino=null;
    const t=[...fila.parentNode.children].find(f=>{const r=f.getBoundingClientRect();return ev.clientY>=r.top&&ev.clientY<=r.bottom;});
    if(t&&t!==fila){const r=t.getBoundingClientRect(),arriba=ev.clientY<r.top+r.height/2;t.classList.add(arriba?'destino-arriba':'destino-abajo');destino={id:t.dataset.capa,arriba};}};
   const fin=()=>{removeEventListener('pointermove',mov,true);removeEventListener('pointerup',fin,true);removeEventListener('pointercancel',fin,true);const era=arrastre;arrastre=null;
    if(!era){return;}if(!destino){pintarPanel();return;}
    const i=doc.capas.findIndex(c=>c.id===era);let t=doc.capas.findIndex(c=>c.id===destino.id)+(destino.arriba?1:0);if(i<t)t--;
    if(t===i)pintarPanel();else colocarEn(era,t)();};
   addEventListener('pointermove',mov,{capture:true,signal:sig});addEventListener('pointerup',fin,{capture:true,signal:sig});addEventListener('pointercancel',fin,{capture:true,signal:sig});}
  function pintarPanel(){if(!win)return;
   const est=compatibilidad(),estado=doc?'local':normal?'normal':'pausa';
   const textoSin=normal?'Dibujo NORMAL en este turno: los trazos SE ENVÍAN a Gartic.':modo.ok===false?`Capas no disponibles: ${modo.motivo}. El dibujo está EN PAUSA: no se envía nada.`:`${modo.motivo} El dibujo está en pausa hasta verificarlo: no se envía nada.`;
   const ENV={local:'Capas · local',preparando:'Capas · enviando',enviando:'Capas · enviando',verificacion:'Capas · enviado (sin confirmar)',verificado:'Capas · enviado y comprobado',pausado:'Capas · envío en pausa',error:'Capas · error de envío'};
   // «pendientes» cuenta solo lo enviable: las excluidas también deben aparecer en el resumen.
   // Esto describe la entrega parcial; no cambia decisiones, bloqueos ni la guarda de Listo.
   const excluidas=(sync?.filas||[]).filter(f=>f.tipo==='excluida').reduce((n,f)=>n+f.pendientes,0);
   const parcial=excluidas>0&&['verificacion','verificado'].includes(sync?.estado);
   const compP=sync?.composicion?.estado==='parcial';
   const pastilla=doc?(parcial||compP?'Capas · envío parcial':sync?ENV[sync.estado]:'Capas · local'):{pausa:'En pausa · Nada se envía',normal:'Normal · Se envía'}[estado]||'Capas';
   win.el.dataset.modo=estado;
   const envioModo=doc&&sync?({local:'local',verificado:'local',verificacion:'local',preparando:'normal',enviando:'normal'}[sync.estado]||'pausa'):estado;
   cuerpo.replaceChildren(el('div',{class:'glt-capas-modo','data-modo':envioModo,'data-envio':doc&&sync?sync.estado:'',title:pastilla},[el('i'),el('span',{text:pastilla})]),
    el('div',{class:'glt-capas-estado','data-nivel':doc?est.nivel:normal?'aviso':'no','data-modo':estado,role:'status',text:doc?est.texto:textoSin}));
   if(errorGuardado)cuerpo.append(el('div',{class:'glt-capas-estado','data-nivel':'no',role:'alert',text:errorGuardado}));
   if(borradorDanado)cuerpo.append(el('small',{class:'glt-capas-estado',text:'Borrador guardado ignorado: '+borradorDanado}));
   if(!doc){const bs=[];if(borradorGuardado)bs.push(el('small',{class:'glt-capas-estado',text:`Borrador guardado del turno ${borradorGuardado.turno} (${new Date(borradorGuardado.guardado).toLocaleTimeString()}).`}));
    const b=(t,fn,k)=>el('button',{type:'button',onclick:k?()=>dosPasos(k,fn):fn},[t]);
    bs.push(el('div',{class:'glt-capas-mas'},normal?[b(modo.ok===false?'Comprobar de nuevo y volver a capas':'Volver a capas (pausa hasta verificar)',volverACapas)]:
     [b(confirmar?.k==='normal'?'¿Seguro? Lo que dibujes SE ENVIARÁ':'Dibujar normal en este turno (se envía)',dibujarNormal,'normal'),b('Desactivar capas',desactivarCapas)]));
    cuerpo.append(...bs);return;}
   // Estado del envío a Gartic: motivo (cuenta atrás, progreso o pausa), contadores, avisos y acciones opcionales.
   if(sync){const caja=el('div',{class:'glt-capas-envio','data-envio':sync.estado,role:'status'},[el('div',{class:'glt-capas-envio-motivo',text:sync.motivo}),
     el('div',{class:'glt-capas-sub glt-capas-envio-cuenta',text:`Pendientes enviables ${sync.pendientes} · excluidas ${excluidas} · escritas en el socket ${sync.escritas} · comprobadas con la lista del turno ${sync.verificadas||0}${sync.escritas?' · álbum sin verificar':''}`})]);
    const C=sync.composicion;if(C){const txt={calculando:'Composición: preparando…',lista:`Composición: ${C.operaciones} operaciones · ≈${Math.ceil((C.duracionMs||0)/1000)} s · zona de borradores exacta en la predicción${comp?.optimizacion?.valida?` · optimizada sin pérdida desde ${comp.optimizacion.base} (imagen idéntica)`:''}`,
      bloqueada:'Composición: bloqueada',enviando:'Composición: envío en curso',parcial:(()=>{const ver=C.estados?.verificada||0,esc=(C.estados?.escrita||0)+ver,pct=C.total?Math.floor(100*ver/C.total):0;return `Publicación interrumpida · plan ${C.total} · escritas ${esc} · comprobadas ${ver} · confirmado ${ver}/${C.total} (${pct} %) · pendientes ${C.total-ver} · álbum sin verificar`;})(),
      enviada:C.estado==='verificada'||C.estados?.verificada===C.total?`Composición enviada y comprobada con la lista del servidor (${C.total})`:`Composición enviada a nivel de transporte (${C.total} operaciones) · álbum no verificado`}[C.estado];
     if(txt)caja.append(el('div',{class:'glt-capas-sub glt-capas-composicion','data-composicion':C.estado,text:txt}));}
    // Capacidad técnica y volumen validado en Gartic real, por separado (EXP10): lo que se PUEDE publicar y recuperar aquí no es lo probado en real.
    if(C&&comp?.estado==='lista'&&!envio&&capacidad?.validacion){const t=capacidad.tecnica,v=capacidad.validacion,mb=n=>Number.isFinite(n)?(n/1e6).toFixed(1).replace('.',',')+' MB':'?',
      rec=t.limites.find(l=>l.nombre==='recuperacion'),per=t.limites.find(l=>l.nombre==='persistencia');
     caja.append(el('div',{class:'glt-capas-sub glt-capas-capacidad','data-tecnica':t.ok?'ok':'no',text:`Capacidad técnica: ${t.ok?'publicable y recuperable':'NO'}${rec?` · lista del turno ${rec.valor}/${rec.maximo}`:''}${per?` · estado recuperable ${mb(per.valor)} de ${mb(per.maximo)} libres`:''}`}));
     const sg=capacidad.seguridad;if(sg)caja.append(el('div',{class:'glt-capas-sub glt-capas-seguridad','data-seguridad':sg.superado?(sg.permiso?'permitido':'bloqueado'):'dentro',text:`Límite de seguridad: ${sg.limite} operaciones (por encima, solo con tu permiso explícito)${capacidad.experimental?.es?' · este plan es EXPERIMENTAL: supera lo validado en Gartic real':''}`}));
     caja.append(el('div',{class:'glt-capas-sub glt-capas-validacion','data-validacion':v.estado,text:`Validado en Gartic real: ${v.validadoReal} operaciones (${v.fecha}) · este plan: ${v.ops} → ${{'dentro-de-lo-validado':'dentro de lo validado','sobre-lo-validado-dentro-del-limite':`por encima de lo validado, dentro del límite prudencial (${v.limitePrudencial})`,'sin-validar-con-permiso':'SIN VALIDAR en Gartic real (permitido por ti, experimental)','sin-validar-bloqueado':`SIN VALIDAR en Gartic real: bloqueado por encima de ${v.limitePrudencial}`}[v.estado]}`}));}
    // Verificación de lo publicado en este libro: la real si ya llegó el álbum; si no, «No verificable» explícito (nunca un aprobado).
    if(libro&&[...libro.ops.values()].some(o=>Number.isInteger(o.idGartic))){const vf=verificacionDeLibro(libro);if(vf)caja.append(el('div',{class:'glt-capas-sub glt-capas-verificacion','data-album':vf.album.estado,text:textoVerificacion(vf)}));}
    for(const a of sync.avisos)caja.append(el('div',{class:'glt-capas-sub glt-capas-aviso-envio',text:'⚠ '+a}));
    if(ajustes.sinVerificar===true&&ajustes.repintado)caja.append(el('div',{class:'glt-capas-sub glt-capas-aviso-envio',text:'⚠ Publicaciones mayores que lo verificado en Gartic real PERMITIDAS (experimental)'}));
    // «Enviar ahora» solo cuando hay algo listo: con composición, solo con el plan calculado y aceptado (nunca mientras se prepara) y
    // con un estado posterior a la última edición (si no, el botón respondería a la instantánea anterior).
    if(C&&ultimaEdicion>=syncT)claveSync='';// estado anterior a la edición: el próximo pulso vuelve a pintar el panel
    const bs=[];if(sync.pendientes&&!envio&&(sync.estado==='local'||sync.sinReloj)&&!(C&&(sync.sinReloj||sync.noCabe||C.estado!=='lista'||ultimaEdicion>=syncT)))bs.push(el('button',{type:'button',onclick:enviarAhora,title:'Opcional: empieza a enviar ya (lo enviado no se puede retirar)'},['Enviar ahora']));
    if(envio&&!envio.parada)bs.push(el('button',{type:'button','data-accion':'detener',onclick:detenerEnvio,title:'Deja de enviar lo que falta. Lo ya escrito sigue en Gartic: detener no lo retira'},['Detener envío']));
    if((bloqueo&&/lista del servidor|Conexión perdida|incierto|Publicación interrumpida/.test(bloqueo))||(!envio&&C?.estado==='parcial'))bs.push(el('button',{type:'button',onclick:comprobarYReanudar,title:'Concilia con la lista del servidor y reanuda solo si no hay duplicados ni desorden'},['Comprobar y reanudar']));
    bs.push(el('button',{type:'button','data-accion':'vista-publicacion',onclick:()=>vistaPub?cerrarVistaPublicacion():abrirVistaPublicacion(),title:'Muestra, encima de las capas, exactamente lo que se publicará en Gartic (el plan, con el ráster validado). Solo lectura: se cierra al dibujar'},[vistaPub?'Volver a las capas':'Ver como se publicará']));
    if(vistaPub)caja.append(el('div',{class:'glt-capas-sub glt-capas-vista-publicacion',text:`Viendo cómo se publicará: ${vistaPub.origen}, pintado con el ráster de este navegador. ${vistaPub.verificacion==='verificada'?'Verificada: otra pintura independiente da exactamente los mismos píxeles.':vistaPub.verificacion==='no-verificada'?'Vista previa no verificada: dos pinturas de la misma lista no coinciden en este navegador; puede diferir en algún píxel de lo que se publique.':'Comprobando la vista…'} No se puede dibujar en esta vista; al dibujar se vuelve a las capas.`}));
    if(bs.length)caja.append(el('div',{class:'glt-capas-mas'},bs));caja.setAttribute('data-extra','');cuerpo.append(caja);}
   const filaEnvio=new Map((sync?.filas||[]).map(f=>[f.id,f]));
   const cA=doc.capa(activa),m=montadas.get(activa),iA=doc.capas.indexOf(cA),borrar=confirmar?.k==='del:'+activa;
   const ico=(k,title,fn,o={})=>el('button',{type:'button',class:'glt-capas-ico',title,'aria-label':title,...o,onclick:fn},[svg(k)]),no=c=>c?{disabled:''}:{};
   const barra=el('div',{class:'glt-capas-barra',role:'toolbar','aria-label':'Capas'},[
    ico('mas','Nueva capa',nueva,no(doc.capas.length>=MAX_CAPAS)),ico('duplicar','Duplicar capa',duplicar(activa),{...no(doc.capas.length>=MAX_CAPAS),'data-extra':''}),
    ico('subir','Subir',mover(activa,1),{...no(iA===doc.capas.length-1),'data-extra':''}),ico('bajar','Bajar',mover(activa,-1),{...no(iA===0),'data-extra':''}),
    ico('deshacer','Deshacer',()=>m?.painter.undo(),no(!cA.historial.length)),ico('rehacer','Rehacer',()=>m?.painter.redo(),no(!cA.rehacer.length)),
    ico('borrar',borrar?'Pulsa otra vez para eliminar':'Eliminar capa',()=>dosPasos('del:'+activa,eliminar(activa)),{...no(doc.capas.length<=1),'data-peligro':'',...(borrar?{'data-confirma':''}:{}),'data-extra':''})]);
   const lista=el('ul',{class:'glt-capas-lista','aria-label':'Capas (la de arriba es la superior)'});
   for(const c of doc.capas){const act=c.id===activa;
    const nombre=el('span',{class:'glt-capas-nombre',title:'Doble clic: renombrar',text:c.nombre,ondblclick:e=>{e.stopPropagation();renombrando=c.id;pintarPanel();}});
    if(renombrando===c.id){const inp=el('input',{value:c.nombre,'aria-label':'Nombre de la capa',maxlength:'40'});nombre.replaceChildren(inp);let hecho=false;
     const fin=ok=>{if(hecho)return;hecho=true;if(ok&&inp.value.trim())doc.renombrar(c.id,inp.value.trim().slice(0,40));renombrando=null;guardar();pintarPanel();};
     inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')fin(true);if(e.key==='Escape')fin(false);});inp.addEventListener('blur',()=>fin(true));queueMicrotask(()=>inp.focus());}
    const tog=(k,on,title,fn)=>el('button',{type:'button',class:'glt-capas-tog',title,'aria-label':title,'aria-pressed':String(on),onclick:e=>{e.stopPropagation();fn();}},[svg(k)]);
    const fe=filaEnvio.get(c.id),TIPO={enviada:' · enviada','en-vivo':' · en vivo','en-vivo-pendiente':' · en vivo',excluida:' · no se enviará',oculta:' · oculta (no se enviará)'};
    const sub=`${c.historial.length} acción(es)`+(c.bloqueada?' · bloqueada':c.visible?'':' · oculta')+(fe?(TIPO[fe.tipo]||'')+(fe.enviadas?` · ${fe.enviadas} enviadas`:''):'');
    const fila=el('li',{class:`glt-capas-fila${act?' activa':''}${c.visible?'':' oculta'}${fe?.tipo==='excluida'?' excluida':''}`,'data-envio':fe?.tipo||'','data-capa':c.id,'aria-current':act?'true':'false',title:act?'Capa activa':'Activar',onclick:()=>{if(!act)accion(()=>activar(c.id))();}},[
     el('div',{class:'glt-capas-mini'},[miniatura(c.id)]),el('div',{class:'glt-capas-txt'},[nombre,el('span',{class:'glt-capas-sub',text:sub})]),
     tog(c.visible?'ojo':'ojoNo',c.visible,'Mostrar u ocultar',alternar(c.id,'visible')),tog(c.bloqueada?'candado':'abierto',c.bloqueada,'Bloquear o desbloquear',alternar(c.id,'bloqueada'))]);
    fila.addEventListener('pointerdown',e=>arrastrarFila(e,fila,c.id));lista.append(fila);}
   const mas=el('details',{class:'glt-capas-mas-d'},[el('summary',{class:'glt-capas-estado',text:'Más'}),el('div',{class:'glt-capas-mas'},[
    el('button',{type:'button',onclick:exportar},['Exportar JSON']),el('button',{type:'button',onclick:()=>archivo.click()},['Importar JSON…']),archivo,
    ...(comp||calculando||libro?.composiciones?.length?[el('button',{type:'button',onclick:exportarDiagnostico,title:'Plan, validación y estado de cada operación de la composición'},['Exportar diagnóstico de composición'])]:[])])]);
   const masB=mas.lastChild;if(abiertoMas)mas.open=true;mas.addEventListener('toggle',()=>{abiertoMas=mas.open;});
   if(importado){masB.append(el('button',{type:'button',onclick:()=>dosPasos('imp',()=>{const r=importado;importado=null;sustituir(r,'proyecto importado');})},[confirmar?.k==='imp'?'¿Sustituir el actual?':'Usar importado']));mas.open=true;}
   if(borradorGuardado&&borradorGuardado.clave!==clave){masB.append(el('button',{type:'button',title:`Turno ${borradorGuardado.turno}, ${new Date(borradorGuardado.guardado).toLocaleTimeString()}`,onclick:()=>dosPasos('bor',()=>{const r=borradorGuardado.r;borradorGuardado=null;sustituir(r,'borrador');})},[confirmar?.k==='bor'?'¿Sustituir el actual?':'Restaurar borrador guardado']));mas.open=true;}
   if(borradorAnterior){masB.append(el('button',{type:'button',title:`Turno ${borradorAnterior.turno}, ${new Date(borradorAnterior.guardado).toLocaleTimeString()} · el proyecto actual pasará a ser el borrador anterior`,onclick:()=>dosPasos('ant',()=>{const r=borradorAnterior.r;sustituir(r,'borrador anterior');})},[confirmar?.k==='ant'?'¿Sustituir el actual?':'Restaurar borrador anterior']));mas.open=true;}
   mas.setAttribute('data-extra','');cuerpo.append(barra,lista,mas);}
  // ── Arranque: borrador guardado (para restaurar SOLO a petición) y comprobación del modo del turno ──
  if(normalTurnos.has(claveTurno()??'sin-turno')){normal=true;clave=claveTurno();}else pausar();
  store.get([BORRADOR,ANTERIOR,REFS]).then(d=>{if(sig.aborted)return;sigRefGuardado=Math.max(sigRefGuardado,Number(d?.[REFS])||REF0);almacenado=d?.[BORRADOR]||null;
   try{if(d?.[BORRADOR]){const r=leerProyecto(d[BORRADOR]);r.almacenado=true;sigRefGuardado=Math.max(sigRefGuardado,r.sigRef);if(!vivo||vivo.clave!==claveTurno())borradorGuardado={turno:r.turno,guardado:r.guardado,clave:null,r};}}catch(e){borradorDanado=String(e?.message||e).slice(0,160);}
   try{if(d?.[ANTERIOR]){const r=leerProyecto(d[ANTERIOR]);sigRefGuardado=Math.max(sigRefGuardado,r.sigRef);borradorAnterior={turno:r.turno,guardado:r.guardado,r};}}catch{}
   if(!normal){comprobar=setInterval(intentar,400);intentar();}else pintarPanel();});
  pintarPanel();
  return()=>{soltar();win?.close();};}});

 // ── Sección en Core: activar o desactivar (desactivado por defecto) ──
 let seccion=null,obs=null;
 function montarSeccion(){const host=document.querySelector('#glt-root #glt-panel .glt-core-options');if(!host)return false;if(seccion?.isConnected&&host.contains(seccion))return true;estilo(true);
  const cb=el('input',{type:'checkbox',name:'capas'});cb.checked=!!ajustes.activo;
  cb.addEventListener('change',()=>{ajustes={...ajustes,activo:cb.checked};guardarAjustes();NC.remountFeatures();});
  const ver=el('button',{type:'button',onclick:()=>{ventanaCapas?.restore();ventanaCapas?.focus();}},['Mostrar el panel']);
  const cbE=el('input',{type:'checkbox',name:'capasEnvio'});cbE.checked=ajustes.envio!==false;cbE.addEventListener('change',()=>{ajustes={...ajustes,envio:cbE.checked};guardarAjustes();});
  const cbR=el('input',{type:'checkbox',name:'capasRepintado'});cbR.checked=!!ajustes.repintado;cbR.addEventListener('change',()=>{ajustes={...ajustes,repintado:cbR.checked};guardarAjustes();});
  const cbV=el('input',{type:'checkbox',name:'capasSinVerificar'});cbV.checked=ajustes.sinVerificar===true;cbV.addEventListener('change',()=>{ajustes={...ajustes,sinVerificar:cbV.checked};guardarAjustes();});
  seccion=el('details',{class:'glt-core-addon glt-capas-addon'},[el('summary',{},[el('span',{text:'▤ CAPAS (EXPERIMENTAL)'})]),el('label',{},[cb,el('span',{text:'Activar capas'})]),el('label',{},[cbE,el('span',{text:'Enviar las capas a Gartic automáticamente'})]),el('label',{},[cbR,el('span',{text:'Repintado multicapa (experimental): publicar como composición el borrador entre capas'})]),el('label',{},[cbV,el('span',{text:'Permitir publicaciones mayores que lo verificado en Gartic real (solo pruebas; sigue limitado por tiempo, recuperación y almacenamiento)'})]),
   el('small',{text:'Desactivado por defecto. Solo en turnos estándar (NORMAL). Las capas se envían de abajo arriba cuando el reloj del turno lo exige (solo en partidas individuales); lo enviado no se puede retirar y lo que quede por debajo ya no admite trazos. «Listo» sigue siendo independiente. Lazo y relleno no están disponibles en capas.'}),ver]);
  host.append(seccion);return true;}
 store.get(AJUSTES).then(d=>{ajustes={...ajustes,...(d?.[AJUSTES]||{})};if(seccion){const cb=seccion.querySelector('[name=capas]');if(cb)cb.checked=!!ajustes.activo;const ce=seccion.querySelector('[name=capasEnvio]');if(ce)ce.checked=ajustes.envio!==false;const cr=seccion.querySelector('[name=capasRepintado]');if(cr)cr.checked=!!ajustes.repintado;const cv=seccion.querySelector('[name=capasSinVerificar]');if(cv)cv.checked=ajustes.sinVerificar===true;}if(ajustes.activo)NC.remountFeatures();});
 // El ajuste puede cambiar fuera de la casilla (otra pestaña, restaurar una copia de seguridad): se sigue y se vuelve a montar.
 try{chrome.storage.onChanged.addListener((ch,area)=>{if(area!=='local'||!ch[AJUSTES])return;const antes=!!ajustes.activo;ajustes={...ajustes,...(ch[AJUSTES].newValue||{activo:false})};
  const cb=seccion?.querySelector('[name=capas]');if(cb)cb.checked=!!ajustes.activo;if(antes!==!!ajustes.activo)NC.remountFeatures();});}catch{}
 if(!montarSeccion()){obs=new MutationObserver(()=>{if(montarSeccion()){obs.disconnect();obs=null;}});obs.observe(document.documentElement,{childList:true,subtree:true});}
 // ── Verificación de publicaciones (2026-11-14) ── Con lo que Gartic ya entrega: la lista del turno (ya conciliada en el libro) y las
 // páginas del álbum (evento 9) que el emisor captura de forma pasiva. Funciona fuera del lienzo (en el álbum, tras cambiar de turno o
 // recargar) porque usa el libro GUARDADO. Solo lee: no envía nada a Gartic ni modifica la publicación, el libro o el proyecto.
 // Píxeles: la comparación RGBA a resolución nativa se pinta en el documento oculto de la extensión (nada pesado en la página).
 // Diagnóstico compacto (hashes, recuentos, ejemplos de ids); las listas completas solo con ajustes.verificacionCompleta (depuración).
 let albumRevVisto=null,verificando=false;
 // Memoria barata para el panel y el diagnóstico: copiar el libro (≈1 MB con 1190 operaciones) solo cuando cambia lo publicado o llega
 // una verificación nueva, no en cada repintado.
 let memoVerif={k:null,v:null};
 function verificacionDeLibro(L){if(!L)return verificacionActual;let n=0;for(const o of L.ops.values())if(Number.isInteger(o.idGartic))n+=o.estado==='verificada'?2:1;
  const k=L.ops.size+':'+n+':'+(verificacionActual?.fecha||'');if(memoVerif.L===L&&memoVerif.k===k)return memoVerif.v;const v=verificacionDe(L.exportar());memoVerif={L,k,v};return v;}
 function verificacionDe(lb){if(!lb)return verificacionActual;let esp=null;try{esp=N.esperadoDeLibro(lb);}catch{return null;}if(!esp||!esp.ops.length)return null;
  if(verificacionActual?.publicacion?.huella===esp.huella)return verificacionActual;try{return {fecha:null,provisional:true,...N.verificarPublicacion(lb)};}catch{return null;}}
 function textoVerificacion(v){return `Verificación · socket: ${ETIQ[v.socket.estado]||v.socket.estado} (${v.socket.escritas??0}/${v.socket.total??0}) · lista: ${ETIQ[v.lista.estado]||v.lista.estado} · álbum: ${ETIQ[v.album.estado]||v.album.estado}${v.album.estado==='difiere'?` (faltan ${v.album.faltan}, distintas ${v.album.distintas}, duplicadas ${v.album.duplicadas}, ajenas ${v.album.ajenas})`:''} · píxeles: ${ETIQ[v.rgba.estado]||v.rgba.estado}${v.rgba.estado==='difiere'?` (${v.rgba.px} px)`:''} · resultado: ${{verificada:'VERIFICADA',parcial:'PARCIAL (publicación incompleta)',difiere:'DIFIERE','no-verificable':'No verificable'}[v.veredicto]||'No verificable'}`;}
 store.get(VERIF).then(d=>{if(d?.[VERIF]&&typeof d[VERIF]==='object')verificacionActual=d[VERIF];});
 const compararRGBA=(a,b)=>new Promise(r=>{try{chrome.runtime.sendMessage({type:'gltCapasPlan',op:'comparar',solicitud:crypto.randomUUID(),a,b},x=>{const e=chrome.runtime.lastError;r(e?{error:String(e.message||e).slice(0,120)}:x?.ok?x:{error:(x?.error||'sin respuesta')+(x?.detalle?': '+x.detalle:'')});});}catch(e){r({error:String(e?.message||e).slice(0,120)});}});
 async function verificarAlbum(){if(verificando||!ajustes.activo)return;const P=window.GLTStrokeProtocol;let al=null;try{al=P?.album?.();}catch{}if(!al||al.rev===albumRevVisto)return;albumRevVisto=al.rev;if(!al.pages.length)return;
  verificando=true;try{const d=await store.get([BORRADOR,ANTERIOR]);let mejor=null;
   for(const k of [BORRADOR,ANTERIOR]){if(!d?.[k])continue;let lb;try{lb=leerProyecto(d[k]).libro.exportar();}catch{continue;}
    const v=N.verificarPublicacion(lb,{paginas:al.pages});if(v.album.estado==='coincide'||v.album.estado==='difiere'){mejor={lb,v};break;}if(!mejor&&v.publicacion)mejor={lb,v};}
   if(!mejor)return;let v=mejor.v;
   if(v.album.estado==='coincide'||v.album.estado==='difiere'){const esp=N.esperadoDeLibro(mejor.lb),pg=N.paginaDe(esp,al.pages);const rgba=await compararRGBA(esp.ops,pg.pagina.ops);v=N.verificarPublicacion(mejor.lb,{paginas:al.pages,rgba});
    if(ajustes.verificacionCompleta===true)store.set({[VERIF_DATOS]:{fecha:new Date().toISOString(),esperado:esp.ops,pagina:pg.pagina.ops}});}
   verificacionActual={fecha:new Date().toISOString(),...v};store.set({[VERIF]:verificacionActual});}
  finally{verificando=false;}}
 setInterval(verificarAlbum,1500);
 window.GLTCapas=Object.freeze({get verificacion(){return vivo?verificacionDeLibro(vivo.libro):verificacionActual;},get activo(){return !!ajustes.activo},get envio(){return estadoActual();},antesDeListo(){const e=estadoActual();return e?N.antesDeListo(e):null;},get proyecto(){return vivo?{clave:vivo.clave,documento:vivo.doc.exportar(),libro:vivo.libro.exportar()}:null},get composicion(){return composicionActual();}});
})();
