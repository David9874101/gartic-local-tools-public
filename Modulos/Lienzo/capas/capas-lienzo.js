// Lienzo · Capas locales (EXPERIMENTAL, desactivado por defecto). Varias capas con historial propio sobre el lienzo de GLT, solo en
// local: NADA de lo que se dibuja en ellas se transmite (cada capa es un GLTPainter localOnly con un sumidero de captura, R2) y no
// hay botón de publicar. Reglas, historiales y estados: núcleo de capas (window.GLTCapasNucleo, generado desde nucleo/*.mjs).
// Se monta con GLTNativeCanvas.registerFeature y se libera con api.signal: al desactivar Lienzo o las capas no queda nada montado
// y GLT funciona como antes. Solo en turnos estándar (como NORMAL): con fondo, heredado, referencia o SECRETO no se activa.
// Seguridad: con las capas activadas hay tres estados y el paso a enviar es siempre explícito: LOCAL (capas montadas, nada se
// envía), EN PAUSA (capas activadas pero el turno no está verificado o no es compatible: no se dibuja ni se envía, con aviso sobre el
// lienzo) y NORMAL (el usuario eligió dibujar normal en ESTE turno: se envía). Nunca se pasa solo de capas a enviar.
// Interfaz: sección en Core (details.glt-core-addon) para activarlo y una ventana del gestor central de Core (GLTCore.windows) para el
// panel, que decide posición, compactación, minimización y colisiones; aquí solo se pinta su contenido. Solo tokens --glt-*.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas,N=window.GLTCapasNucleo;if(!NC?.registerFeature||!N)return;
 const AJUSTES='gltCapas',BORRADOR='gltCapas:borrador',REFS='gltCapas:refs',FORMATO=1,MAX_CAPAS=8,REF0=7000000,MAX_IMPORT=5*1024*1024;
 const store={get:k=>new Promise(r=>{try{chrome.storage.local.get(k,d=>r(d||{}));}catch{r({});}}),
  set:(o,cb)=>{try{chrome.storage.local.set(o,()=>{const e=chrome.runtime?.lastError;cb?.(e?String(e.message||e):null);});}catch(e){cb?.(String(e?.message||e));}}};
 const MAX_GUARDADO=4000000,normalTurnos=new Set();
 let ajustes={activo:false},ventanaCapas=null;
 // Integridad del JSON exportado o guardado: FNV-1a de 64 bits sobre el contenido en forma CANÓNICA (claves ordenadas), porque
 // chrome.storage no conserva el orden de las claves de los objetos.
 const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
 const huella=s=>{let h=0xcbf29ce484222325n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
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
 function leerProyecto(j){if(j?.schema!=='glt-capas-proyecto-v1'||j.formato!==FORMATO)throw Error('No es un proyecto de capas de esta versión');
  const {schema,integridad,...contenido}=j;if(huella(canon(contenido))!==integridad)throw Error('Integridad no válida: el archivo se modificó o está dañado');
  const doc=N.Documento.importar(contenido.documento),libro=N.Libro.importar(contenido.libro);return {doc,libro,turno:contenido.turno,guardado:contenido.guardado,sigRef:Number.isInteger(contenido.sigRef)?contenido.sigRef:REF0};}

 NC.registerFeature({id:'capas',mount(api){
  if(!ajustes.activo)return null;
  estilo(true);const sig=api.signal,W=api.W,H=api.H,say=(t,ms=2500)=>api.say?.(t,ms);
  let doc=null,libro=null,clave=null,montadas=new Map(),activa=null,preview=null,raf=0,guardarT=0,comprobar=0,confirmar=null,borradorGuardado=null,modo={ok:null,motivo:'Comprobando el modo del turno…'},bloqueoIncierto=false,pausa=null,normal=false,errorGuardado=null,borradorDanado=null;
  // ── Ventana del gestor central de Core: posición, compactación, minimización y colisiones las decide Core. ──
  const WM=window.GLTCore?.windows;
  // Regiones protegidas: el lienzo visible (ninguna ventana se coloca encima por sí sola) y los controles nativos (críticos).
  WM?.protect('lienzo:superficie',{owner:'Lienzo',rects:()=>[api.stage.getBoundingClientRect()],signal:sig});
  WM?.protect('gartic:controles',{owner:'Lienzo',critical:true,signal:sig,rects:()=>[...document.querySelectorAll('.tools,.colors,.options,.content-button,.time')].filter(e=>!e.closest('#glt-root,#glt-capa-ventanas')&&e.getClientRects().length).map(e=>e.getBoundingClientRect())});
  const win=WM?.open({id:'capas',owner:'Lienzo · Capas',title:'Capas',ancho:290,anchoCompacto:94,signal:sig,alCompactar:()=>pintarPanel()})||null;
  if(win){win.el.id='glt-capas';ventanaCapas=win;sig.addEventListener('abort',()=>{if(ventanaCapas===win)ventanaCapas=null;},{once:true});}
  const cuerpo=el('div',{class:'glt-capas-p'});win?.body.append(cuerpo);
  // ── Persistencia ──
  const persistir=()=>{if(!doc)return;vivo={clave,doc,libro};sigRefGuardado=Math.max(sigRefGuardado,libro.sigRef);const p=empaquetarProyecto(doc,libro),n=JSON.stringify(p).length;
   if(n>MAX_GUARDADO){errorGuardado=`El proyecto (${Math.round(n/1e6)} MB) supera el límite de guardado: sigue en memoria; exporta el JSON`;store.set({[REFS]:sigRefGuardado});pintarPanel();return;}
   store.set({[BORRADOR]:p,[REFS]:sigRefGuardado},e=>{const antes=errorGuardado;errorGuardado=e?'No se pudo guardar el borrador: '+e:null;if(antes!==errorGuardado)pintarPanel();});};
  const guardar=()=>{clearTimeout(guardarT);guardarT=setTimeout(persistir,300);};
  // ── Capas en el lienzo ──
  const zBase=2;
  const lienzo=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;c.className='glt-capas-lienzo';c.style.cssText=`position:absolute;width:${W}px;height:${H}px;pointer-events:none;touch-action:none;`;return c;};
  const operaciones=c=>doc.efectivas(c).filter(e=>e.v).map(e=>e.v);
  // Repinta una capa desde su historial (como la lista que tendría el servidor; el borrador solo quita alfa de esa capa).
  // Se pinta en un lienzo nuevo fuera de pantalla y se copia con putImageData (copia exacta de píxeles): repintar sobre el contexto ya
  // usado por el pintor daba un antialias distinto (medido: ~1.000 px de borde), y así lo visto en vivo = lo reconstruido al montar.
  function repintar(id){const m=montadas.get(id),c=doc.capa(id);if(!m)return;const o=document.createElement('canvas');o.width=W;o.height=H;const ox=o.getContext('2d',{willReadFrequently:true});
   window.GLTTurnRender?.draw(ox,operaciones(c),true);m.canvas.getContext('2d').putImageData(ox.getImageData(0,0,W,H),0,0);m.painter.undoStack.length=0;m.painter.redoStack.length=0;}
  function montarCapa(c){const canvas=lienzo(),cap=N.crearCaptura({espacio:{w:W,h:H},juego:{w:W,h:H},politica:window.GLTSizePolicy,alEvento:e=>alCapturar(c.id,e)});
   const p=new window.GLTPainter(canvas,{localOnly:true,transparent:true,sink:cap});p.viewport=api.viewport;p.preview=preview;
   // Deshacer y rehacer de la capa los decide su historial (núcleo); los atajos y botones nativos llegan aquí (pintor activo).
   p.undo=()=>{if(p.inputSuspended)return false;p.finishActive(false);let ok=false;try{ok=doc.deshacer(c.id);}catch(e){say(e.message);}if(ok){repintar(c.id);guardar();pintarPanel();}return ok;};
   p.redo=()=>{if(p.inputSuspended)return false;p.finishActive(false);let ok=false;try{ok=doc.rehacer(c.id);}catch(e){say(e.message);}if(ok){repintar(c.id);guardar();pintarPanel();}return ok;};
   // Lazo y relleno no tienen conversión fiel al protocolo todavía: en capas no se usan (no se degradan en silencio).
   const setTool=p.setTool.bind(p);let avisado=0;p.setTool=t=>{if(t==='lasso'||t==='fill'){if(Date.now()-avisado>3000){avisado=Date.now();say('Capas: lazo y relleno no están disponibles (sin conversión fiel)',2500);}return false;}return setTool(t);};
   montadas.set(c.id,{canvas,painter:p,cap});repintar(c.id);}
  function alCapturar(id,e){if(e.tipo==='deshacer'||e.tipo==='rehacer')return;
   try{doc.aplicarCaptura(e,id);}catch(err){say('Capas: '+err.message,3000);}repintar(id);guardar();pintarPanel();}
  // Orden visual = orden del documento (de abajo arriba); la vista previa va justo encima de la capa activa.
  function apilar(){let z=zBase;for(const c of doc.capas){const m=montadas.get(c.id);if(!m)continue;m.canvas.style.zIndex=String(z);m.canvas.style.display=c.visible?'':'none';m.canvas.style.opacity=String(c.opacidad);
    if(m.canvas.parentNode!==api.stage)api.stage.append(m.canvas);if(c.id===activa){preview.style.zIndex=String(z+1);}z+=2;}}
  function activar(id){const m=montadas.get(id),c=doc.capa(id);for(const [k,x] of montadas){x.canvas.style.pointerEvents=k===id?'auto':'none';if(k!==id)x.painter.finishActive(false);}
   activa=id;doc.activar(id);const bloquear=c.bloqueada||!c.visible||c.estado!=='editable';if(bloquear)m.painter.suspendInput();else if(m.painter.inputSuspended)m.painter.resolveSuspended(true);
   api.setInputTarget(m.canvas);api.setActivePainter(m.painter);apilar();}
  function seguir(){raf=requestAnimationFrame(seguir);const s=api.surface.style;for(const el2 of [preview,...[...montadas.values()].map(m=>m.canvas)]){if(el2.style.transform!==s.transform)el2.style.transform=s.transform;if(el2.style.left!==s.left)el2.style.left=s.left;if(el2.style.top!==s.top)el2.style.top=s.top;}}
  function adjuntar(){clave=claveTurno();const turno=window.GLTStrokeProtocol?.status?.()?.turn??null;
   if(vivo&&vivo.clave===clave){doc=vivo.doc;libro=vivo.libro;}else{doc=new N.Documento({turno});libro=new N.Libro({turno,sigRef:Math.max(sigRefGuardado,REF0)});}
   bloqueoIncierto=[...libro.ops.values()].some(o=>o.estado==='incierta');
   if(!doc.capas.length)doc.crear('Capa 1');
   preview=lienzo();preview.classList.add('glt-capas-preview');api.stage.append(preview);
   for(const c of doc.capas)montarCapa(c);activar(doc.activa||doc.capas.at(-1).id);seguir();vivo={clave,doc,libro};
   say('Capas (experimental): lo que dibujas en ellas no se envía',3500);pintarPanel();}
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
  function desmontarCapas(){cancelAnimationFrame(raf);if(doc){for(const m of montadas.values())try{m.painter.finishActive(false);}catch{}clearTimeout(guardarT);persistir();}
   api.setInputTarget(null);api.setActivePainter(null);for(const m of montadas.values()){try{m.painter.dispose();}catch{}m.canvas.remove();}montadas.clear();preview?.remove();preview=null;doc=null;libro=null;activa=null;}
  function soltar(){clearInterval(comprobar);clearInterval(vigiaTurno);desmontarCapas();reanudar();clearTimeout(guardarT);}
  // El proyecto va ligado a SU turno, sin depender de cuándo vuelva a montarse Lienzo: si la clave del turno cambia con las capas
  // montadas (o con el dibujo normal elegido), se guarda lo que había como borrador (restaurable solo a petición), se desmonta y se
  // vuelve a la pausa hasta verificar el turno nuevo. La decisión «dibujar normal» también caduca con el turno.
  const vigiaTurno=setInterval(()=>{const k=claveTurno();if(!k||!clave||k===clave)return;const previo=doc?empaquetarProyecto(doc,libro):null;
   desmontarCapas();clave=null;if(normal){normal=false;normalTurnos.delete(k);}if(previo){try{const r=leerProyecto(previo);borradorGuardado={turno:r.turno,guardado:r.guardado,clave:null,r};}catch{}}
   modo={ok:null,motivo:'Turno nuevo: comprobando el modo…'};pausar();clearInterval(comprobar);comprobar=setInterval(intentar,400);intentar();say('Turno nuevo: capas en pausa hasta verificarlo; el borrador anterior solo se restaura a petición',3500);},300);
  // ── Acciones del panel (solo editan el documento local) ──
  const accion=fn=>()=>{try{fn();}catch(e){say(e.message,3000);}apilar();guardar();pintarPanel();};
  const nueva=accion(()=>{if(doc.capas.length>=MAX_CAPAS)throw Error(`Como mucho ${MAX_CAPAS} capas`);const id=doc.crear('Capa '+(doc.capas.length+1));montarCapa(doc.capa(id));activar(id);});
  const eliminar=id=>accion(()=>{if(doc.capas.length<=1)throw Error('Tiene que quedar al menos una capa');const m=montadas.get(id);m.painter.finishActive(true);doc.eliminar(id);m.painter.dispose();m.canvas.remove();montadas.delete(id);activar(doc.activa);});
  const duplicar=id=>accion(()=>{if(doc.capas.length>=MAX_CAPAS)throw Error(`Como mucho ${MAX_CAPAS} capas`);const o=doc.capa(id),i=doc.capas.indexOf(o),n=doc.crear((o.nombre+' copia').slice(0,40));
   for(const v of operaciones(o))doc.dibujar(n,v);doc.mover(n,i+1);const c=doc.capa(n);c.visible=o.visible;c.opacidad=o.opacidad;montarCapa(c);repintar(n);activar(n);});
  const colocarEn=(id,pos)=>accion(()=>doc.mover(id,pos));
  const mover=(id,d)=>accion(()=>{const i=doc.capas.findIndex(c=>c.id===id);doc.mover(id,i+d);});
  const alternar=(id,k)=>accion(()=>{const c=doc.capa(id);if(k==='visible')doc.visible(id,!c.visible);else doc.bloquear(id,!c.bloqueada);if(id===activa)activar(id);});
  function exportar(){const p=empaquetarProyecto(doc,libro),u=URL.createObjectURL(new Blob([JSON.stringify(p,null,1)],{type:'application/json'})),a=el('a',{href:u,download:`glt-capas-turno${doc.turno??''}-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'')}.json`});
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);say('Proyecto de capas exportado (JSON)');}
  // Sustituir el proyecto actual por uno guardado o importado: siempre una acción explícita (dos pulsaciones) y nunca automática.
  function sustituir(r,origen){const turno=window.GLTStrokeProtocol?.status?.()?.turn??null;sigRefGuardado=Math.max(sigRefGuardado,r.sigRef,r.libro.sigRef);
   for(const m of montadas.values()){m.painter.finishActive(true);m.painter.dispose();m.canvas.remove();}montadas.clear();
   doc=r.doc;doc.turno=turno;for(const c of doc.capas)if(c.estado==='borrador')doc.transicion(c.id,'editable');
   // El libro de otro turno no vale aquí; las referencias siguen siendo únicas (contador máximo conocido).
   libro=r.turno===turno&&r.libro.turno===turno?r.libro:new N.Libro({turno,sigRef:sigRefGuardado});bloqueoIncierto=[...libro.ops.values()].some(o=>o.estado==='incierta');
   if(!doc.capas.length)doc.crear('Capa 1');for(const c of doc.capas)montarCapa(c);activar(doc.activa||doc.capas.at(-1).id);vivo={clave,doc,libro};persistir();say(`Capas: ${origen} restaurado`,3000);pintarPanel();}
  const dosPasos=(k,fn)=>{if(confirmar?.k===k&&Date.now()-confirmar.t<4000){confirmar=null;fn();}else{confirmar={k,t:Date.now()};pintarPanel();}};
  const archivo=el('input',{type:'file',accept:'.json,application/json'});archivo.hidden=true;let importado=null;
  archivo.addEventListener('change',async()=>{const f=archivo.files[0];archivo.value='';try{if(!f)return;if(f.size>MAX_IMPORT)throw Error('El archivo supera 5 MB');importado=leerProyecto(JSON.parse(await f.text()));say('Proyecto válido: pulsa «Usar importado» para sustituir el actual',3500);}catch(e){importado=null;say('No se puede importar: '+e.message,4000);}pintarPanel();},{signal:sig});
  // ── Panel ──
  function compatibilidad(){if(!doc)return {nivel:'aviso',texto:modo.motivo};if(bloqueoIncierto)return {nivel:'no',texto:'Publicación bloqueada: hay operaciones en estado incierto (conciliar antes)'};
   const tope=doc.capas.filter(c=>c.estado==='editable').at(-1);if(!tope)return {nivel:'aviso',texto:'Sin capas editables'};
   const p=N.planificar(doc,{hasta:tope.id,modo:'estandar'}),g=[...new Set(p.incidencias.filter(i=>i.grave).map(i=>i.tipo))],a=[...new Set(p.incidencias.filter(i=>!i.grave).map(i=>i.tipo))];
   return g.length?{nivel:'no',texto:'No publicable tal cual: '+g.join(', ')}:{nivel:a.length?'aviso':'ok',texto:`Compatible con NORMAL (${p.ops.length} operaciones)`+(a.length?' · '+a.join(', '):'')+' · publicación no disponible en esta versión'};}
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
   const pastilla={local:'Modo local · Nada se envía',pausa:'En pausa · Nada se envía',normal:'Normal · Se envía'}[estado];
   win.el.dataset.modo=estado;
   cuerpo.replaceChildren(el('div',{class:'glt-capas-modo','data-modo':estado,title:pastilla},[el('i'),el('span',{text:pastilla})]),
    el('div',{class:'glt-capas-estado','data-nivel':doc?est.nivel:normal?'aviso':'no','data-modo':estado,role:'status',text:doc?est.texto:textoSin}));
   if(errorGuardado)cuerpo.append(el('div',{class:'glt-capas-estado','data-nivel':'no',role:'alert',text:errorGuardado}));
   if(borradorDanado)cuerpo.append(el('small',{class:'glt-capas-estado',text:'Borrador guardado ignorado: '+borradorDanado}));
   if(!doc){const bs=[];if(borradorGuardado)bs.push(el('small',{class:'glt-capas-estado',text:`Borrador guardado del turno ${borradorGuardado.turno} (${new Date(borradorGuardado.guardado).toLocaleTimeString()}).`}));
    const b=(t,fn,k)=>el('button',{type:'button',onclick:k?()=>dosPasos(k,fn):fn},[t]);
    bs.push(el('div',{class:'glt-capas-mas'},normal?[b(modo.ok===false?'Comprobar de nuevo y volver a capas':'Volver a capas (pausa hasta verificar)',volverACapas)]:
     [b(confirmar?.k==='normal'?'¿Seguro? Lo que dibujes SE ENVIARÁ':'Dibujar normal en este turno (se envía)',dibujarNormal,'normal'),b('Desactivar capas',desactivarCapas)]));
    cuerpo.append(...bs);return;}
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
    const sub=`${c.historial.length} acción(es)`+(c.bloqueada?' · bloqueada':c.visible?'':' · oculta');
    const fila=el('li',{class:`glt-capas-fila${act?' activa':''}${c.visible?'':' oculta'}`,'data-capa':c.id,'aria-current':act?'true':'false',title:act?'Capa activa':'Activar',onclick:()=>{if(!act)accion(()=>activar(c.id))();}},[
     el('div',{class:'glt-capas-mini'},[miniatura(c.id)]),el('div',{class:'glt-capas-txt'},[nombre,el('span',{class:'glt-capas-sub',text:sub})]),
     tog(c.visible?'ojo':'ojoNo',c.visible,'Mostrar u ocultar',alternar(c.id,'visible')),tog(c.bloqueada?'candado':'abierto',c.bloqueada,'Bloquear o desbloquear',alternar(c.id,'bloqueada'))]);
    fila.addEventListener('pointerdown',e=>arrastrarFila(e,fila,c.id));lista.append(fila);}
   const mas=el('details',{class:'glt-capas-mas-d'},[el('summary',{class:'glt-capas-estado',text:'Más'}),el('div',{class:'glt-capas-mas'},[
    el('button',{type:'button',onclick:exportar},['Exportar JSON']),el('button',{type:'button',onclick:()=>archivo.click()},['Importar JSON…']),archivo])]);
   const masB=mas.lastChild;if(abiertoMas)mas.open=true;mas.addEventListener('toggle',()=>{abiertoMas=mas.open;});
   if(importado){masB.append(el('button',{type:'button',onclick:()=>dosPasos('imp',()=>{const r=importado;importado=null;sustituir(r,'proyecto importado');})},[confirmar?.k==='imp'?'¿Sustituir el actual?':'Usar importado']));mas.open=true;}
   if(borradorGuardado&&borradorGuardado.clave!==clave){masB.append(el('button',{type:'button',title:`Turno ${borradorGuardado.turno}, ${new Date(borradorGuardado.guardado).toLocaleTimeString()}`,onclick:()=>dosPasos('bor',()=>{const r=borradorGuardado.r;borradorGuardado=null;sustituir(r,'borrador');})},[confirmar?.k==='bor'?'¿Sustituir el actual?':'Restaurar borrador guardado']));mas.open=true;}
   mas.setAttribute('data-extra','');cuerpo.append(barra,lista,mas);}
  // ── Arranque: borrador guardado (para restaurar SOLO a petición) y comprobación del modo del turno ──
  if(normalTurnos.has(claveTurno()??'sin-turno')){normal=true;clave=claveTurno();}else pausar();
  store.get([BORRADOR,REFS]).then(d=>{if(sig.aborted)return;sigRefGuardado=Math.max(sigRefGuardado,Number(d?.[REFS])||REF0);
   try{if(d?.[BORRADOR]){const r=leerProyecto(d[BORRADOR]);sigRefGuardado=Math.max(sigRefGuardado,r.sigRef);if(!vivo||vivo.clave!==claveTurno())borradorGuardado={turno:r.turno,guardado:r.guardado,clave:null,r};}}catch(e){borradorDanado=String(e?.message||e).slice(0,160);}
   if(!normal){comprobar=setInterval(intentar,400);intentar();}else pintarPanel();});
  pintarPanel();
  return()=>{soltar();win?.close();};}});

 // ── Sección en Core: activar o desactivar (desactivado por defecto) ──
 let seccion=null,obs=null;
 function montarSeccion(){const host=document.querySelector('#glt-root #glt-panel .glt-core-options');if(!host)return false;if(seccion?.isConnected&&host.contains(seccion))return true;estilo(true);
  const cb=el('input',{type:'checkbox',name:'capas'});cb.checked=!!ajustes.activo;
  cb.addEventListener('change',()=>{ajustes={...ajustes,activo:cb.checked};guardarAjustes();NC.remountFeatures();});
  const ver=el('button',{type:'button',onclick:()=>{ventanaCapas?.restore();ventanaCapas?.focus();}},['Mostrar el panel']);
  seccion=el('details',{class:'glt-core-addon glt-capas-addon'},[el('summary',{},[el('span',{text:'▤ CAPAS (EXPERIMENTAL)'})]),el('label',{},[cb,el('span',{text:'Activar capas locales'})]),
   el('small',{text:'Desactivado por defecto. Solo en turnos estándar (NORMAL). Lo que dibujas en capas es local: no se envía nada a Gartic y no hay publicación en esta versión. Lazo y relleno no están disponibles en capas.'}),ver]);
  host.append(seccion);return true;}
 store.get(AJUSTES).then(d=>{ajustes={...ajustes,...(d?.[AJUSTES]||{})};if(seccion){const cb=seccion.querySelector('[name=capas]');if(cb)cb.checked=!!ajustes.activo;}if(ajustes.activo)NC.remountFeatures();});
 // El ajuste puede cambiar fuera de la casilla (otra pestaña, restaurar una copia de seguridad): se sigue y se vuelve a montar.
 try{chrome.storage.onChanged.addListener((ch,area)=>{if(area!=='local'||!ch[AJUSTES])return;const antes=!!ajustes.activo;ajustes={...ajustes,...(ch[AJUSTES].newValue||{activo:false})};
  const cb=seccion?.querySelector('[name=capas]');if(cb)cb.checked=!!ajustes.activo;if(antes!==!!ajustes.activo)NC.remountFeatures();});}catch{}
 if(!montarSeccion()){obs=new MutationObserver(()=>{if(montarSeccion()){obs.disconnect();obs=null;}});obs.observe(document.documentElement,{childList:true,subtree:true});}
 window.GLTCapas=Object.freeze({get activo(){return !!ajustes.activo},get proyecto(){return vivo?{clave:vivo.clave,documento:vivo.doc.exportar(),libro:vivo.libro.exportar()}:null}});
})();
