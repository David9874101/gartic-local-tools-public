// Lienzo · Capas locales (EXPERIMENTAL, desactivado por defecto). Varias capas con historial propio sobre el lienzo de GLT, solo en
// local: NADA de lo que se dibuja en ellas se transmite (cada capa es un GLTPainter localOnly con un sumidero de captura, R2) y no
// hay botón de publicar. Reglas, historiales y estados: núcleo de capas (window.GLTCapasNucleo, generado desde nucleo/*.mjs).
// Se monta con GLTNativeCanvas.registerFeature y se libera con api.signal: al desactivar Lienzo o las capas no queda nada montado
// y GLT funciona como antes. Solo en turnos estándar (como NORMAL): con fondo, heredado, referencia o SECRETO no se activa.
// Interfaz: sección en Core (details.glt-core-addon) para activarlo y una ventana de Core para el panel; solo tokens --glt-*.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas,N=window.GLTCapasNucleo;if(!NC?.registerFeature||!N)return;
 const AJUSTES='gltCapas',BORRADOR='gltCapas:borrador',REFS='gltCapas:refs',FORMATO=1,MAX_CAPAS=8,REF0=7000000,MAX_IMPORT=5*1024*1024;
 const store={get:k=>new Promise(r=>{try{chrome.storage.local.get(k,d=>r(d||{}));}catch{r({});}}),set:o=>{try{chrome.storage.local.set(o);}catch{}}};
 let ajustes={activo:false,pos:null};
 // Integridad del JSON exportado o guardado: FNV-1a de 64 bits sobre el contenido en forma CANÓNICA (claves ordenadas), porque
 // chrome.storage no conserva el orden de las claves de los objetos.
 const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
 const huella=s=>{let h=0xcbf29ce484222325n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
 const T=(t,f)=>`var(--glt-${t},${f})`;
 const CSS=`.glt-capas-window{position:fixed;z-index:2147483600;width:250px;max-height:70vh;overflow:auto;border:2px solid ${T('edge','#9b83cc')};border-radius:12px;background:${T('bg','#352b60')};color:${T('text','#fff9ed')};font:12px/1.35 system-ui,sans-serif;box-shadow:0 10px 30px #0008}
 .glt-capas-window .glt-core-window-head{cursor:move;background:${T('bar','#513e7d')};color:${T('text','#fff9ed')};border-bottom:2px solid ${T('edge','#9b83cc')};padding:6px 8px}
 .glt-capas-window .glt-core-window-head strong{color:${T('accent','#f1b945')};font-size:12px}
 .glt-capas-window .glt-core-window-head button{background:${T('surface','#47376f')};color:${T('text','#fff9ed')};border-color:${T('edge','#9b83cc')}}
 .glt-capas-body{padding:7px 8px;display:flex;flex-direction:column;gap:6px}
 .glt-capas-aviso{font-size:11px;color:${T('muted','#e1d5f5')}}.glt-capas-estado{font-size:11px;padding:4px 6px;border-radius:7px;background:${T('surface','#47376f')}}
 .glt-capas-estado[data-nivel=ok]{border-left:4px solid #3fb950}.glt-capas-estado[data-nivel=aviso]{border-left:4px solid ${T('accent','#f1b945')}}.glt-capas-estado[data-nivel=no]{border-left:4px solid #e5534b}
 .glt-capas-lista{display:flex;flex-direction:column-reverse;gap:3px;margin:0;padding:0;list-style:none}
 .glt-capas-fila{display:flex;align-items:center;gap:3px;padding:3px;border:1px solid ${T('edge','#9b83cc')};border-radius:7px;background:${T('tile','#443664')}}
 .glt-capas-fila.activa{outline:2px solid ${T('accent','#f1b945')}}.glt-capas-fila.oculta .glt-capas-nombre{opacity:.5}
 .glt-capas-nombre{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
 .glt-capas-nombre input{width:100%;font:inherit;color:inherit;background:${T('canvas','#201a36')};border:1px solid ${T('edge','#9b83cc')};border-radius:4px}
 .glt-capas-window button{font:inherit;cursor:pointer;min-width:22px;padding:1px 5px;border-radius:6px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')};color:${T('text','#fff9ed')}}
 .glt-capas-window button[aria-pressed=true]{background:${T('accent','#f1b945')};color:${T('accent-text','#2d2250')}}
 .glt-capas-window button:disabled{opacity:.45;cursor:default}.glt-capas-fila button.peligro{border-color:#e5534b}
 .glt-capas-acciones{display:flex;flex-wrap:wrap;gap:4px}.glt-capas-addon label{display:flex;gap:6px;align-items:center}.glt-capas-addon small{display:block;margin:5px 0;color:${T('muted','#e1d5f5')}}`;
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
  let doc=null,libro=null,clave=null,montadas=new Map(),activa=null,preview=null,raf=0,guardarT=0,comprobar=0,confirmar=null,borradorGuardado=null,modo={ok:null,motivo:'Comprobando el modo del turno…'},bloqueoIncierto=false;
  // ── Ventana de Core (hereda los tokens del tema, también los personalizados) ──
  const win=window.GLTCore?.ui?.createWindow?.({id:'glt-capas',title:'Capas · EXPERIMENTAL',className:'glt-capas-window',hidden:false});
  if(win){const p=ajustes.pos,r=api.host.getBoundingClientRect(),ancho=262;
   const x=innerWidth-r.right>=ancho+8?r.right+8:r.left>=ancho+8?r.left-ancho:Math.max(0,innerWidth-ancho),y=Math.max(8,Math.min(innerHeight-200,r.top));
   Object.assign(win.style,p?{left:Math.min(p.x,innerWidth-60)+'px',top:Math.min(p.y,innerHeight-30)+'px'}:{left:x+'px',top:y+'px'});win.hidden=false;
   const head=win.querySelector('.glt-core-window-head');let drag=null;
   head?.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=win.getBoundingClientRect();drag={dx:e.clientX-r.left,dy:e.clientY-r.top};try{head.setPointerCapture(e.pointerId);}catch{}},{signal:sig});
   head?.addEventListener('pointermove',e=>{if(!drag)return;const x=Math.max(0,Math.min(innerWidth-60,e.clientX-drag.dx)),y=Math.max(0,Math.min(innerHeight-30,e.clientY-drag.dy));win.style.left=x+'px';win.style.top=y+'px';},{signal:sig});
   head?.addEventListener('pointerup',()=>{if(!drag)return;drag=null;const r=win.getBoundingClientRect();ajustes={...ajustes,pos:{x:Math.round(r.left),y:Math.round(r.top)}};guardarAjustes();},{signal:sig});}
  const cuerpo=el('div',{class:'glt-capas-body'});win?.append(cuerpo);
  // ── Persistencia ──
  const persistir=()=>{if(!doc)return;vivo={clave,doc,libro};sigRefGuardado=Math.max(sigRefGuardado,libro.sigRef);const p=empaquetarProyecto(doc,libro);store.set({[BORRADOR]:p,[REFS]:sigRefGuardado});};
  const guardar=()=>{clearTimeout(guardarT);guardarT=setTimeout(persistir,300);};
  // ── Capas en el lienzo ──
  const zBase=2;
  const lienzo=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;c.className='glt-capas-lienzo';c.style.cssText=`position:absolute;width:${W}px;height:${H}px;pointer-events:none;touch-action:none;`;return c;};
  const operaciones=c=>doc.efectivas(c).filter(e=>e.v).map(e=>e.v);
  // Repinta una capa desde su historial (como la lista que tendría el servidor; el borrador solo quita alfa de esa capa).
  function repintar(id){const m=montadas.get(id),c=doc.capa(id);if(!m)return;const x=m.canvas.getContext('2d');x.save();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);x.restore();
   window.GLTTurnRender?.draw(x,operaciones(c),true);m.painter.undoStack.length=0;m.painter.redoStack.length=0;}
  function montarCapa(c){const canvas=lienzo(),cap=N.crearCaptura({espacio:{w:W,h:H},juego:{w:W,h:H},politica:window.GLTSizePolicy,alEvento:e=>alCapturar(c.id,e)});
   const p=new window.GLTPainter(canvas,{localOnly:true,transparent:true,sink:cap});p.viewport=api.viewport;p.preview=preview;
   // Deshacer y rehacer de la capa los decide su historial (núcleo); los atajos y botones nativos llegan aquí (pintor activo).
   p.undo=()=>{if(p.inputSuspended)return false;p.finishActive(false);let ok=false;try{ok=doc.deshacer(c.id);}catch(e){say(e.message);}if(ok){repintar(c.id);guardar();pintarPanel();}return ok;};
   p.redo=()=>{if(p.inputSuspended)return false;p.finishActive(false);let ok=false;try{ok=doc.rehacer(c.id);}catch(e){say(e.message);}if(ok){repintar(c.id);guardar();pintarPanel();}return ok;};
   // Lazo y relleno no tienen conversión fiel al protocolo todavía: en capas no se usan (no se degradan en silencio).
   const setTool=p.setTool.bind(p);let avisado=0;p.setTool=t=>{if(t==='lasso'||t==='fill'){if(Date.now()-avisado>3000){avisado=Date.now();say('Capas: lazo y relleno no están disponibles (sin conversión fiel)',2500);}return false;}return setTool(t);};
   montadas.set(c.id,{canvas,painter:p,cap});repintar(c.id);}
  function alCapturar(id,e){if(e.tipo==='deshacer'||e.tipo==='rehacer')return;
   try{doc.aplicarCaptura(e,id);}catch(err){say('Capas: '+err.message,3000);repintar(id);}guardar();pintarPanel();}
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
  function soltar(){cancelAnimationFrame(raf);clearInterval(comprobar);if(doc){for(const m of montadas.values())try{m.painter.finishActive(false);}catch{}persistir();}
   api.setInputTarget(null);api.setActivePainter(null);for(const m of montadas.values()){try{m.painter.dispose();}catch{}m.canvas.remove();}montadas.clear();preview?.remove();clearTimeout(guardarT);}
  // ── Acciones del panel (solo editan el documento local) ──
  const accion=fn=>()=>{try{fn();}catch(e){say(e.message,3000);}apilar();guardar();pintarPanel();};
  const nueva=accion(()=>{if(doc.capas.length>=MAX_CAPAS)throw Error(`Como mucho ${MAX_CAPAS} capas`);const id=doc.crear('Capa '+(doc.capas.length+1));montarCapa(doc.capa(id));activar(id);});
  const eliminar=id=>accion(()=>{if(doc.capas.length<=1)throw Error('Tiene que quedar al menos una capa');const m=montadas.get(id);m.painter.finishActive(true);doc.eliminar(id);m.painter.dispose();m.canvas.remove();montadas.delete(id);activar(doc.activa);});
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
  let renombrando=null;
  function pintarPanel(){if(!win)return;const filas=[];
   const est=compatibilidad();
   cuerpo.replaceChildren(el('div',{class:'glt-capas-aviso',text:'Local: nada de lo que dibujas en capas se envía a Gartic. Solo turnos estándar (NORMAL).'}),
    el('div',{class:'glt-capas-estado','data-nivel':doc?est.nivel:modo.ok===false?'no':'aviso',role:'status',text:doc?est.texto:modo.motivo}));
   if(!doc){const bs=[];if(borradorGuardado)bs.push(el('small',{text:`Borrador guardado del turno ${borradorGuardado.turno} (${new Date(borradorGuardado.guardado).toLocaleTimeString()}).`}));cuerpo.append(...bs);return;}
   const lista=el('ul',{class:'glt-capas-lista','aria-label':'Capas (la de arriba es la superior)'});
   doc.capas.forEach((c,i)=>{const act=c.id===activa,nombre=el('span',{class:'glt-capas-nombre',title:'Activar (doble clic: renombrar)',text:c.nombre,onclick:accion(()=>activar(c.id)),ondblclick:()=>{renombrando=c.id;pintarPanel();}});
    if(renombrando===c.id){const inp=el('input',{value:c.nombre,'aria-label':'Nombre de la capa',maxlength:'40'});nombre.replaceChildren(inp);const fin=ok=>{if(ok&&inp.value.trim())doc.renombrar(c.id,inp.value.trim().slice(0,40));renombrando=null;guardar();pintarPanel();};
     inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')fin(true);if(e.key==='Escape')fin(false);});inp.addEventListener('blur',()=>fin(true));queueMicrotask(()=>inp.focus());}
    const b=(t,title,fn,o={})=>el('button',{type:'button',title,'aria-label':title,...o,onclick:fn},[t]);
    const borrar=confirmar?.k==='del:'+c.id;
    lista.append(el('li',{class:`glt-capas-fila${act?' activa':''}${c.visible?'':' oculta'}`,'aria-current':act?'true':'false'},[
     b(act?'●':'○',act?'Capa activa':'Activar',accion(()=>activar(c.id))),nombre,
     b('👁','Mostrar u ocultar',alternar(c.id,'visible'),{'aria-pressed':String(c.visible)}),b('🔒','Bloquear o desbloquear',alternar(c.id,'bloqueada'),{'aria-pressed':String(c.bloqueada)}),
     b('▲','Subir',mover(c.id,1),i===doc.capas.length-1?{disabled:''}:{}),b('▼','Bajar',mover(c.id,-1),i===0?{disabled:''}:{}),
     b('✎','Renombrar',()=>{renombrando=c.id;pintarPanel();}),b(borrar?'¿Sí?':'✕',borrar?'Pulsa otra vez para eliminar':'Eliminar capa',()=>dosPasos('del:'+c.id,eliminar(c.id)),{class:'peligro'})]));});
   const m=montadas.get(activa),cA=doc.capa(activa);
   const acc=el('div',{class:'glt-capas-acciones'},[el('button',{type:'button',onclick:nueva},['+ Capa']),
    el('button',{type:'button',onclick:()=>m?.painter.undo(),...(cA.historial.length?{}:{disabled:''})},['Deshacer']),el('button',{type:'button',onclick:()=>m?.painter.redo(),...(cA.rehacer.length?{}:{disabled:''})},['Rehacer']),
    el('button',{type:'button',onclick:exportar},['Exportar JSON']),el('button',{type:'button',onclick:()=>archivo.click()},['Importar JSON…']),archivo]);
   if(importado)acc.append(el('button',{type:'button',onclick:()=>dosPasos('imp',()=>{const r=importado;importado=null;sustituir(r,'proyecto importado');})},[confirmar?.k==='imp'?'¿Sustituir el actual?':'Usar importado']));
   if(borradorGuardado&&borradorGuardado.clave!==clave)acc.append(el('button',{type:'button',title:`Turno ${borradorGuardado.turno}, ${new Date(borradorGuardado.guardado).toLocaleTimeString()}`,onclick:()=>dosPasos('bor',()=>{const r=borradorGuardado.r;borradorGuardado=null;sustituir(r,'borrador');})},[confirmar?.k==='bor'?'¿Sustituir el actual?':'Restaurar borrador guardado']));
   cuerpo.append(lista,el('small',{class:'glt-capas-aviso',text:`Capa activa: ${cA.nombre} · ${cA.historial.length} acción(es) · ${cA.bloqueada?'bloqueada':cA.visible?'editable':'oculta (no se dibuja)'}`}),acc);}
  // ── Arranque: borrador guardado (para restaurar SOLO a petición) y comprobación del modo del turno ──
  store.get([BORRADOR,REFS]).then(d=>{if(sig.aborted)return;sigRefGuardado=Math.max(sigRefGuardado,Number(d?.[REFS])||REF0);
   try{if(d?.[BORRADOR]){const r=leerProyecto(d[BORRADOR]);sigRefGuardado=Math.max(sigRefGuardado,r.sigRef);if(!vivo||vivo.clave!==claveTurno())borradorGuardado={turno:r.turno,guardado:r.guardado,clave:null,r};}}catch{}
   const intentar=()=>{if(sig.aborted||doc)return;modo=modoTurno();if(modo.ok===true){clearInterval(comprobar);adjuntar();}else pintarPanel();};comprobar=setInterval(intentar,400);intentar();});
  pintarPanel();
  return()=>{soltar();win?.remove();};}});

 // ── Sección en Core: activar o desactivar (desactivado por defecto) ──
 let seccion=null,obs=null;
 function montarSeccion(){const host=document.querySelector('#glt-root #glt-panel .glt-core-options');if(!host)return false;if(seccion?.isConnected&&host.contains(seccion))return true;estilo(true);
  const cb=el('input',{type:'checkbox',name:'capas'});cb.checked=!!ajustes.activo;
  cb.addEventListener('change',()=>{ajustes={...ajustes,activo:cb.checked};guardarAjustes();NC.remountFeatures();});
  const ver=el('button',{type:'button',onclick:()=>{const w=document.getElementById('glt-capas');if(w)w.hidden=false;}},['Mostrar el panel']);
  seccion=el('details',{class:'glt-core-addon glt-capas-addon'},[el('summary',{},[el('span',{text:'▤ CAPAS (EXPERIMENTAL)'})]),el('label',{},[cb,el('span',{text:'Activar capas locales'})]),
   el('small',{text:'Desactivado por defecto. Solo en turnos estándar (NORMAL). Lo que dibujas en capas es local: no se envía nada a Gartic y no hay publicación en esta versión. Lazo y relleno no están disponibles en capas.'}),ver]);
  host.append(seccion);return true;}
 store.get(AJUSTES).then(d=>{ajustes={...ajustes,...(d?.[AJUSTES]||{})};if(seccion){const cb=seccion.querySelector('[name=capas]');if(cb)cb.checked=!!ajustes.activo;}if(ajustes.activo)NC.remountFeatures();});
 if(!montarSeccion()){obs=new MutationObserver(()=>{if(montarSeccion()){obs.disconnect();obs=null;}});obs.observe(document.documentElement,{childList:true,subtree:true});}
 window.GLTCapas=Object.freeze({get activo(){return !!ajustes.activo},get proyecto(){return vivo?{clave:vivo.clave,documento:vivo.doc.exportar(),libro:vivo.libro.exportar()}:null}});
})();
