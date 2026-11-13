// Lienzo · Laboratorio de microparches (EXPERIMENTAL, desactivado por defecto). Una herramienta: vista previa, «Enviar 8 microparches»
// con confirmación, estado y «Exportar resultado». Reglas y transmisión: window.GLTMicrolabNucleo (microlab-nucleo.js).
// Reutiliza lo existente: emisor (GLTStrokeProtocol.event, forma tipo 6 con capas:true, que no entra en la resincronización), canal de
// despacho (GLTProtocolChannel 'dispatch'), reloj del emisor (status().reloj), duración del turno del núcleo de Capas, renderizador
// GLTTurnRender para la vista previa y el gestor de ventanas de Core (posición, tema y colisiones; aquí solo el contenido).
// Se monta con GLTNativeCanvas.registerFeature y se libera con api.signal: al desactivar Lienzo o el laboratorio no queda nada.
// No envía READY ni pulsa Listo, no fabrica paquetes y no toca el publicador normal ni Capas.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas,M=window.GLTMicrolabNucleo;if(!NC?.registerFeature||!M)return;
 const AJUSTE='gltMicrolab',REF0=9000000,VERSION='microlab-multicapa-1';
 const store={get:k=>new Promise(r=>{try{chrome.storage.local.get(k,d=>r(d||{}));}catch{r({});}}),set:o=>{try{chrome.storage.local.set(o);}catch{}}};
 let activo=false,ventana=null;
 // Sesión de prueba = esta carga de página: un solo envío. El resultado sobrevive a desmontar Lienzo para poder exportarlo.
 let usado=false,enCurso=false,resultado=null,sigRef=REF0,planId='micro8',externo=null,refrescar=null;
 // Plan vigente: uno de los tres fijos o el externo cargado en esta página (no se guarda entre cargas).
 const PA=()=>planId==='externo'&&externo?externo:M.planDe(planId);
 const T=(t,f)=>`var(--glt-${t},${f})`;
 const CSS=`.glt-ml{display:flex;flex-direction:column;gap:7px;padding:8px}.glt-ml small{color:${T('muted','#e1d5f5')}}
 .glt-ml-previa{display:flex;gap:8px;align-items:center}.glt-ml-previa canvas{flex:none;width:192px;height:192px;image-rendering:pixelated;border-radius:6px;border:1px solid ${T('edge','#9b83cc')};background:#fff}
 .glt-ml-g{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;font-size:11px}.glt-ml-g li[data-ok=false]{color:${T('text','#fff9ed')};font-weight:600}.glt-ml-g li[data-ok=true]{color:${T('muted','#e1d5f5')}}
 .glt-ml-estado{padding:6px 8px;border-radius:10px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')};font-weight:600}.glt-ml-estado[data-e=interrumpido],.glt-ml-estado[data-e=bloqueado]{border-color:${T('danger','#e5534b')}}.glt-ml-estado[data-e=enviado]{border-color:${T('ok','#3fb950')}}
 .glt-ml button{font:inherit;color:${T('text','#fff9ed')};cursor:pointer;padding:5px 10px;border-radius:9px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')}}.glt-ml button:disabled{opacity:.45;cursor:default}
 .glt-ml button.glt-ml-principal{background:${T('accent','#f1b945')};color:${T('bg','#352b60')};font-weight:700}.glt-ml-conf{display:flex;flex-direction:column;gap:5px;padding:7px;border-radius:10px;border:2px solid ${T('accent','#f1b945')}}
 .glt-ml-conf label{display:flex;gap:6px;align-items:flex-start}.glt-ml-fila{display:flex;flex-wrap:wrap;gap:5px}.glt-microlab-addon label{display:flex;gap:6px;align-items:center}`;
 function estilo(on){let s=document.getElementById('glt-microlab-style');if(on&&!s){s=document.createElement('style');s.id='glt-microlab-style';s.textContent=CSS;document.head.append(s);}else if(!on)s?.remove();}
 const el=(t,p={},k=[])=>{const e=document.createElement(t);for(const [a,v] of Object.entries(p)){if(a==='class')e.className=v;else if(a==='text')e.textContent=v;else if(a.startsWith('on'))e.addEventListener(a.slice(2),v);else e.setAttribute(a,v);}e.append(...k);return e;};
 const P=()=>window.GLTStrokeProtocol,copia=v=>JSON.parse(JSON.stringify(v??null));
 // Órdenes para el emisor, las mismas que produce el pintor y usa Capas (capas:true: fuera de la resincronización). Pincel: inicio,
 // puntos y fin, que el emisor une en un d:1 completo; rectángulo: una forma.
 const ordenesDe=(v,ref)=>{if(v[0]!==1)return [{type:'shape',tool:v[0],points:[[v[3],v[4]],[v[5],v[6]]],color:v[2][0],size:v[2][1],opacity:v[2][2]/10,actionId:ref,capas:true}];const p=[[v[3],v[4]]];for(let i=5;i+1<v.length;i+=2){const q=p.at(-1);p.push([q[0]+v[i],q[1]+v[i+1]]);}return [{type:'stroke:start',strokeId:ref,tool:'brush',color:v[2][0],size:v[2][1],opacity:v[2][2]/10,point:p[0],capas:true},...(p.length>1?[{type:'stroke:move',strokeId:ref,points:p.slice(1)}]:[]),{type:'stroke:end',strokeId:ref}];};

 // Tinta visible: lienzo de GLT y capas de dibujo nativas del tamaño del juego (cursor y rejilla tienen otro tamaño). Cuenta los píxeles
 // que no son blancos ni transparentes; no deduce nada del historial.
 function pixeles(api){const lienzos=new Set([api.surface]);
  for(const c of document.querySelectorAll('.drawingContainer canvas'))if(!api.own(c)&&c.width===api.W&&c.height===api.H)lienzos.add(c);
  let revisados=0,conTinta=0;try{for(const c of lienzos){if(!c?.getContext||!c.width||!c.height)continue;const d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data;revisados++;
    for(let i=0;i<d.length;i+=4)if(d[i+3]!==0&&(d[i]!==255||d[i+1]!==255||d[i+2]!==255))conTinta++;}}catch{return null;}
  return {revisados,conTinta};}
 // Hechos del momento, siempre con el estado del emisor recién consultado (query es síncrona).
 function hechos(api,declaracion,conPixeles=true){window.GLTProtocolChannel?.query?.();const s=P()?.status?.()||{},tl=P()?.turnLog?.()||null,ahora=performance.now();
  const N=window.GLTCapasNucleo,duracion=Number.isInteger(s.reloj?.speed)&&N?.duracionTurno?N.duracionTurno({speed:s.reloj.speed,pantalla:'dibujo',turnNum:s.turn,turnMax:null}):null;
  const relojHechos={reloj:copia(s.reloj),turn:s.turn??null,ronda:s.roundsEnded??null,ahora,duracion};
  return {origen:location.origin,pantalla:window.GLTProtocolContract?.gameRoute?.(location.pathname)?.screen??null,turn:s.turn??null,ronda:s.roundsEnded??null,
   roundContext:!!s.roundContext,observed:!!s.observed,enabled:!!s.enabled,socketOpen:!!s.socketOpen,openSockets:s.openSockets??null,queued:s.queued??null,resync:s.resync?.state??null,
   oculta:document.hidden,space:s.space?{w:s.space.w,h:s.space.h,scale:s.space.scale}:null,
   modo:{secreto:!!document.querySelector('.book.dark'),referencia:!!NC.diagnostics?.()?.imports?.reference,base:tl?.base?{background:tl.base.background?.length??0,marks:tl.base.marks??0,floor:tl.base.floor??0}:null},
   lista:tl?{turn:tl.turn,items:tl.items.length,overflow:!!tl.overflow,base:!!tl.base}:null,pixeles:conPixeles===true?pixeles(api):conPixeles||null,capasActivas:window.GLTCapas?.activo===true,
   declaracion:declaracion||null,usado,enCurso,relojHechos,reloj:M.reloj(relojHechos,PA().minimoMs)};}

 NC.registerFeature({id:'microlab',mount(api){
  if(!activo)return null;estilo(true);const sig=api.signal,WM=window.GLTCore?.windows;
  const win=WM?.open({id:'microlab',owner:'Lienzo · Microparches',title:'Microparches (laboratorio)',ancho:300,anchoCompacto:94,signal:sig})||null;if(!win)return null;ventana=win;
  sig.addEventListener('abort',()=>{if(ventana===win)ventana=null;},{once:true});
  const cuerpo=el('div',{class:'glt-ml'});win.body.append(cuerpo);
  let confirmando=false,ultimo=null,progreso=null,clave='';
  // Vista previa: las 8 formas con el renderizador de GLT, recorte 96×96 desde (132,32) a escala 1:1 (se amplía sin suavizado).
  // micro8 conserva su recorte 1:1; los demás planes se ven enteros, reducidos al recuadro que los contiene.
  const previa=el('canvas',{width:M.PREVIA.w,height:M.PREVIA.h,title:'Vista previa local (no es evidencia del álbum)'});
  function pintarPrevia(){const PL=PA(),o=document.createElement('canvas');o.width=api.W;o.height=api.H;const ox=o.getContext('2d');ox.fillStyle='#fff';ox.fillRect(0,0,o.width,o.height);
   window.GLTTurnRender?.draw(ox,PL.ops.map(M.vectorDe));let r=M.PREVIA;
   if(PL.id==='externo')r={x:0,y:0,w:api.W,h:api.W};else if(PL.id!=='micro8'){const x0=Math.max(0,Math.min(...PL.ops.map(p=>p[1]))-8),y0=Math.max(0,Math.min(...PL.ops.map(p=>p[2]))-8),x1=Math.min(api.W,Math.max(...PL.ops.map(p=>p[3]))+8),y1=Math.min(api.H,Math.max(...PL.ops.map(p=>p[4]))+8),l=Math.max(x1-x0,y1-y0);r={x:x0,y:y0,w:l,h:l};}
   previa.width=previa.height=PL.id==='micro8'?M.PREVIA.w:192;const px=previa.getContext('2d');px.fillStyle='#fff';px.fillRect(0,0,previa.width,previa.height);px.drawImage(o,r.x,r.y,r.w,r.h,0,0,previa.width,previa.height);}
  pintarPrevia();const N=()=>PA().ops.length;
  const estadoTexto=()=>enCurso?{e:'enviando',t:'Enviando… '+(progreso?.escritas??0)+'/'+N()}:resultado?{e:resultado.estado,t:({enviado:'Enviado: ',interrumpido:'Interrumpido: ',bloqueado:'Bloqueado: '}[resultado.estado]||'')+resultado.motivo}
   :ultimo&&!ultimo.ok&&ultimo.bloqueo!=='declaracion'?{e:'bloqueado',t:'No se puede enviar: '+ultimo.motivo}:{e:'preparado',t:'Preparado: revisa la vista previa y pulsa enviar'};
  const relojTexto=r=>r?`speed ${r.speed??'?'} (${r.speedFuente||'sin fuente'}) · duración ${r.duracionMs==null?'?':(r.duracionMs/1000).toFixed(1)+' s'} · transcurrido ${r.transcurridoMs==null?'?':(r.transcurridoMs/1000).toFixed(1)+' s'} · restante ${r.restanteMs==null?'?':(r.restanteMs/1000).toFixed(1)+' s'}`:'';
  function pintar(){const h=ultimo,st=estadoTexto();cuerpo.replaceChildren(
   el('div',{class:'glt-ml-previa'},[previa,el('small',{text:PA().nombre+(PA().id==='externo'?'. Pinceles originales y rectángulos tipo 6. Máximo ':'. Formas tipo 6, grosor 1. Máximo ')+PA().ops.length+' operaciones y '+Math.round(PA().presupuestoMs/1000)+' s; sin Listo.'})]),
   el('label',{},[el('span',{text:'Plan: '}),(()=>{const s=el('select',{name:'plan',...(enCurso||usado?{disabled:''}:{}),onchange:e=>{if(enCurso||usado)return;planId=e.target.value==='externo'&&externo?'externo':M.planDe(e.target.value).id;store.set({[AJUSTE]:{activo,plan:planId}});pintarPrevia();clave='';evaluar();pintar();}},
     [...Object.values(M.PLANES),...(externo?[externo]:[])].map(p=>{const o=el('option',{value:p.id,text:p.nombre});if(p.id===planId)o.selected=true;return o;}));return s;})()]),
   el('div',{class:'glt-ml-estado','data-e':st.e,'aria-live':'polite'},[st.t]),
   el('ul',{class:'glt-ml-g'},(h?.guardas||[]).map(g=>el('li',{'data-ok':String(g.ok)},[(g.ok?'✓ ':'✗ ')+g.id+(g.ok?'':' — '+g.motivo)]))),
   el('small',{class:'glt-ml-reloj',text:relojTexto(h?.guardas.find(g=>g.id==='tiempo')?.valores)}),
   confirmando?el('div',{class:'glt-ml-conf'},[el('strong',{text:'Confirma antes de enviar'}),
     el('label',{},[el('input',{type:'checkbox',name:'privada'}),el('span',{text:'Es una partida privada y soy el único participante.'})]),
     el('label',{},[el('input',{type:'checkbox',name:'normal'}),el('span',{text:'El modo de la partida es Normal.'})]),
     el('small',{text:'Es tu declaración: GLT no puede verificar quién hay en la sala. Lo enviado no se puede retirar.'}),
     el('div',{class:'glt-ml-fila'},[el('button',{type:'button',class:'glt-ml-principal',onclick:confirmar},['Confirmar y enviar']),el('button',{type:'button',onclick:()=>{confirmando=false;pintar();}},['Cancelar'])])])
    :el('div',{class:'glt-ml-fila'},[el('button',{type:'button',class:'glt-ml-principal',onclick:()=>{confirmando=true;pintar();},...(enCurso||usado||!h||!h.listo?{disabled:''}:{})},['Enviar '+PA().ops.length+' microparches']),
     el('button',{type:'button',onclick:exportar,...(ultimo||resultado?{}:{disabled:''})},['Exportar resultado'])]));}
  let px=null,pxT=-1e9;
  function evaluar(){if(sig.aborted)return;if(performance.now()-pxT>3000){px=pixeles(api);pxT=performance.now();}const hs=hechos(api,null,px||false),g=M.guardas(hs);ultimo={...g,hechos:hs,listo:M.listoParaConfirmar(hs)};
   const k=JSON.stringify([g.guardas.map(x=>x.ok+x.motivo),estadoTexto().t,confirmando,ultimo.listo]);if(k!==clave&&!confirmando){clave=k;pintar();}
   // El reloj avanza aunque ninguna guarda cambie: su línea se actualiza sin repintar el panel.
   else{const r=cuerpo.querySelector('.glt-ml-reloj'),t=relojTexto(g.guardas.find(x=>x.id==='tiempo')?.valores);if(r&&r.textContent!==t)r.textContent=t;}}
  async function confirmar(){if(enCurso||usado)return;
   const declaracion={privada:!!cuerpo.querySelector('input[name=privada]')?.checked,normal:!!cuerpo.querySelector('input[name=normal]')?.checked};
   if(!declaracion.privada||!declaracion.normal){api.say?.('Marca las dos confirmaciones para enviar',2500);return;}
   // Contra clics dobles: en curso ANTES de cualquier espera. La sesión se consume con la primera orden entregada al emisor: un
   // preflight bloqueado no es un envío.
   enCurso=true;confirmando=false;progreso={escritas:0};const planEnvio=planId;const refs=new Set();const fecha=new Date().toISOString();pintar();
   const offDespacho=[];let r;
   try{r=await M.transmitir({plan:planEnvio,planObj:planEnvio==='externo'?externo:null,hechos:conPixeles=>({...hechos(api,declaracion,conPixeles),usado:false,enCurso:false}),
     enviar:(v,ref)=>{usado=true;refs.add(ref);const p=P();return !!p?.event&&ordenesDe(v,ref).every(e=>p.event(e)!==false);},
     cancelar:ref=>{P()?.cancelPending?.({actionId:ref});P()?.cancelPending?.({sourceStrokeId:ref});},
     suscribir:fn=>{const off=window.GLTProtocolChannel?.on?.('dispatch',d=>{fn(d);if(d?.stage==='written'&&refs.has(d.actionId??d.sourceStrokeId))progreso.escritas++;pintar();});offDespacho.push(off);return off;},
     referencia:()=>sigRef++,ahora:()=>performance.now(),esperar:ms=>new Promise(x=>setTimeout(x,ms)),signal:sig});}
   catch(e){r={ok:false,estado:'interrumpido',motivo:'Excepción local: '+String(e?.message||e).slice(0,120),ops:[]};}
   finally{enCurso=false;for(const f of offDespacho)f?.();}
   resultado={formato:'glt-microlab-v1',version:VERSION,fecha,declaracion,...r,final:M.guardas({...hechos(api,declaracion),usado:false,enCurso:false}),
    nota:'«escrita» = escrita en el socket por el emisor; la recepción y la fidelidad se comprueban en el álbum (evento 9).'};
   api.say?.(r.ok?N()+'/'+N()+' microparches escritos. No se pulsa Listo: espera el final del turno.':'Envío detenido: '+r.motivo,5000);clave='';pintar();}
  // Evidencia: plan, hechos de cada guarda, reloj desglosado, operaciones con ids y etapas. Sin URL de sala, cookies ni tokens.
  function exportar(){const datos=resultado||{formato:'glt-microlab-v1',version:VERSION,fecha:new Date().toISOString(),estado:'sin enviar',preflight:ultimo?{ok:ultimo.ok,bloqueo:ultimo.bloqueo,motivo:ultimo.motivo,guardas:ultimo.guardas}:null};
   const plan=PA().ops.map((p,i)=>{const v=M.vectorDe(p);return v[0]===6?{orden:i+1,tipo:6,color:v[2][0],opacidad:v[2][2],x0:v[3],y0:v[4],x1:v[5],y1:v[6],idEscrito:resultado?.ops?.[i]?.id??null}:{orden:i+1,tipo:v[0],color:v[2][0],grosor:v[2][1],opacidad:v[2][2],puntos:(v.length-3)/2,idEscrito:resultado?.ops?.[i]?.id??null};});
   const u=URL.createObjectURL(new Blob([JSON.stringify({...datos,planId:resultado?.plan||planId,plan,ruta:location.pathname},null,1)],{type:'application/json'}));
   const a=el('a',{href:u,download:`glt-microlab-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'')}.json`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);}
  refrescar=()=>{pintarPrevia();clave='';evaluar();pintar();};sig.addEventListener('abort',()=>{refrescar=null;},{once:true});
  const pulso=setInterval(evaluar,500);sig.addEventListener('abort',()=>clearInterval(pulso),{once:true});evaluar();pintar();
  return()=>{clearInterval(pulso);win.close();};}});

 // ── Sección en Core: activar o desactivar (desactivado por defecto) ──
 let seccion=null,obs=null;
 function montarSeccion(){const host=document.querySelector('#glt-root #glt-panel .glt-core-options');if(!host)return false;if(seccion?.isConnected&&host.contains(seccion))return true;estilo(true);
  const cb=el('input',{type:'checkbox',name:'microlab'});cb.checked=activo;cb.addEventListener('change',()=>{activo=cb.checked;store.set({[AJUSTE]:{activo,plan:planId}});NC.remountFeatures();});
  seccion=el('details',{class:'glt-core-addon glt-microlab-addon'},[el('summary',{},[el('span',{text:'⚗ MICROPARCHES (LABORATORIO)'})]),el('label',{},[cb,el('span',{text:'Mostrar el laboratorio de microparches'})]),
   el('small',{text:'Desactivado por defecto. Solo para una partida privada en solitario y en modo Normal: envía el plan elegido (8, 20 o 128 microrrectángulos) por el emisor de GLT, una vez por carga de página. No pulsa Listo.'}),
   el('button',{type:'button',onclick:()=>{ventana?.restore();ventana?.focus();}},['Mostrar el panel'])]);
  host.append(seccion);return true;}
 store.get(AJUSTE).then(d=>{activo=d?.[AJUSTE]?.activo===true;planId=M.planDe(d?.[AJUSTE]?.plan).id;const cb=seccion?.querySelector('[name=microlab]');if(cb)cb.checked=activo;if(activo)NC.remountFeatures();});
 if(!montarSeccion()){obs=new MutationObserver(()=>{if(montarSeccion()){obs.disconnect();obs=null;}});obs.observe(document.documentElement,{childList:true,subtree:true});}
 window.GLTMicrolab=Object.freeze({get activo(){return activo},get resultado(){return copia(resultado)},get usado(){return usado},get plan(){return planId},
  // Solo desde el mundo aislado de la extensión (la página no alcanza este objeto): carga un plan de repintado ya calculado.
  cargarPlan(nombre,vectores){if(enCurso||usado)return {ok:false,motivo:'El envío de esta sesión ya se usó o está en curso'};const r=M.planExterno(nombre,vectores);if(!r.ok)return r;externo=r.plan;planId='externo';refrescar?.();return {ok:true,operaciones:externo.ops.length,presupuestoMs:externo.presupuestoMs,minimoMs:externo.minimoMs};}});
})();
