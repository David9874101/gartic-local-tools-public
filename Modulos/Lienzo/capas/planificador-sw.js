// Capas · Servicio de planificación multicapa (service worker), EXPERIMENTAL (2026-11-13). Lo carga background.js con importScripts.
// Intermediario entre el módulo Capas (content script en garticphone.com) y el documento oculto de la extensión que calcula el plan
// (planificador-oculto.html, chrome.offscreen). Aquí no se calcula ni se envía nada a Gartic: solo se valida, se ordena y se vigila.
//  · Remitente: esta extensión (sender.id), una pestaña, su marco principal y una URL de garticphone.com. Una página web no puede
//    hablar con la extensión (no hay externally_connectable) y el documento oculto no es un recurso accesible desde la web.
//  · Operaciones: «planificar» (instantánea normalizada con límites de tamaño y forma) y «cancelar». Todo lo demás se ignora o rechaza.
//  · Concurrencia: un cálculo a la vez; por pestaña solo cuenta la última solicitud (la anterior se responde «sustituida» y, si estaba
//    en curso, se aborta cerrando el documento); cola acotada.
//  · Cancelación y límite de tiempo: el planificador es síncrono, así que abortar = cerrar el documento oculto (se recrea al siguiente uso).
//  · Ciclo de vida: el documento se crea al primer uso, se reutiliza, y se cierra tras un rato sin trabajo. Va ligado a un testigo
//    aleatorio de ESTA vida del service worker: si el worker se suspende y vuelve, el documento que quedara se cierra y se crea otro.
//    Una respuesta solo se entrega si corresponde a la solicitud en curso (identificador y huella de la instantánea).
(()=>{'use strict';
 const TIPO='gltCapasPlan',TIPO_OCULTO='gltCapasOculto',DOC='Modulos/Lienzo/capas/planificador-oculto.html',ORIGEN='https://garticphone.com/';
 // EXP10: presupuesto de BYTES del mensaje (16 MB, bajo el máximo de 64 MiB de chrome.runtime) y de números (memoria), no de operaciones.
 const LIM={maxBytes:16000000,maxCapas:8,maxNumeros:4000000,maxNumerosPorOp:20005,tiempoMs:60000,inactivoMs:20000,maxCola:4};
 const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,HUELLA=/^[0-9a-f]{16}$/;
 let testigo=null,actual=null,preparando=null,tInactivo=0;const cola=[],cuenta={creados:0,cerrados:0,calculos:0,rechazados:0,abortados:0};
 const texto=e=>String(e?.message||e).slice(0,200);
 const remitenteValido=s=>!!s&&s.id===chrome.runtime.id&&Number.isInteger(s.tab?.id)&&s.frameId===0&&typeof s.url==='string'&&s.url.startsWith(ORIGEN);
 // Comprobación de forma y límites ANTES de crear nada (la estricta, con las reglas del núcleo y la huella, se hace en el documento oculto).
 function formaValida(s){
  if(!s||typeof s!=='object'||Array.isArray(s))return 'la instantánea no es un objeto';
  if(Object.keys(s).some(k=>!['huella','turno','capas','cubre'].includes(k)))return 'la instantánea trae campos no admitidos';
  if(typeof s.huella!=='string'||!HUELLA.test(s.huella))return 'huella inválida';
  if(s.turno!==null&&!Number.isInteger(s.turno))return 'turno inválido';
  if(!Array.isArray(s.capas)||!s.capas.length||s.capas.length>LIM.maxCapas||!Array.isArray(s.cubre))return 'capas fuera de rango';
  let ops=0,nums=0;for(const c of s.capas){if(!c||typeof c!=='object'||typeof c.id!=='string'||c.id.length>8||typeof c.opacidad!=='number'||!Array.isArray(c.ops))return 'capa inválida';
   for(const v of c.ops){++ops;if(!Array.isArray(v)||v.length<5||v.length>LIM.maxNumerosPorOp)return 'operación inválida';if((nums+=v.length)>LIM.maxNumeros)return `instantánea demasiado grande (más de ${LIM.maxNumeros} números)`;}}
  if(s.cubre.length!==ops||s.cubre.some(l=>typeof l!=='string'||l.length>12))return 'entradas cubiertas inválidas';
  let n=0;try{n=JSON.stringify(s).length;}catch{return 'instantánea no serializable';}
  return n>LIM.maxBytes?`instantánea demasiado grande (${Math.ceil(n/1e6)} MB > ${LIM.maxBytes/1e6} MB)`:null;}
 const hayDocumento=async()=>{try{return (await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})).length>0;}catch{return false;}};
 let cerrando=null;
 function cerrar(){testigo=null;clearTimeout(tInactivo);return cerrando||(cerrando=(async()=>{try{await chrome.offscreen.closeDocument();cuenta.cerrados++;}catch{}finally{cerrando=null;}})());}
 // Crea (o reutiliza) el documento oculto de esta vida del worker y espera a que responda.
 async function preparar(){
  if(!chrome.offscreen?.createDocument||!chrome.runtime.getContexts)throw Object.assign(Error('este navegador no ofrece documentos ocultos de extensión (chrome.offscreen)'),{codigo:'sin-offscreen'});
  if(preparando)return preparando;
  preparando=(async()=>{if(cerrando)await cerrando;const hay=await hayDocumento();if(hay&&testigo)return;if(hay)await cerrar();
   const t=crypto.randomUUID();
   await chrome.offscreen.createDocument({url:DOC+'#'+t,reasons:['DOM_PARSER'],justification:'Calcular en un lienzo propio de la extensión el plan de publicación de las capas (lecturas de píxeles exactas).'});
   testigo=t;cuenta.creados++;
   for(let i=0;i<40;i++){const r=await chrome.runtime.sendMessage({type:TIPO_OCULTO,testigo:t,op:'hola'}).catch(()=>null);if(r?.ok&&r.listo)return;if(r?.ok)break;await new Promise(x=>setTimeout(x,50));}
   await cerrar();throw Object.assign(Error('el documento oculto no arrancó'),{codigo:'interno'});})();
  try{await preparando;}finally{preparando=null;}}
 const programarCierre=()=>{clearTimeout(tInactivo);tInactivo=setTimeout(()=>{if(!actual&&!cola.length)cerrar();},LIM.inactivoMs);};
 function responder(e,r){if(e.respondida)return;e.respondida=true;clearTimeout(e.reloj);try{e.responder({...r,solicitud:e.solicitud});}catch{}}
 // Abortar la solicitud en curso: se responde ya y se cierra el documento (única forma de parar un cálculo síncrono).
 function abortar(e,codigo,detalle){if(e.respondida)return;cuenta.abortados++;responder(e,{ok:false,error:codigo,detalle});e.aborto?.();if(actual===e)cerrar();}
 async function bombear(){if(actual||!cola.length)return;const e=actual=cola.shift();clearTimeout(tInactivo);
  e.reloj=setTimeout(()=>abortar(e,'tiempo',`el cálculo superó ${Math.round(LIM.tiempoMs/1000)} s`),LIM.tiempoMs);
  try{await preparar();if(e.respondida)return;const t=testigo;cuenta.calculos++;
   const r=await Promise.race([chrome.runtime.sendMessage({type:TIPO_OCULTO,testigo:t,op:'planificar',solicitud:e.solicitud,snap:e.snap}),new Promise((_,no)=>{e.aborto=()=>no(Error('abortada'));})]);
   if(e.respondida)return;
   // La respuesta tiene que ser la de ESTA solicitud y ESTA instantánea.
   if(!r||r.solicitud!==e.solicitud)responder(e,{ok:false,error:'interno',detalle:'respuesta ajena a la solicitud'});
   else if(!r.ok)responder(e,{ok:false,error:r.error==='entrada'?'entrada':'interno',detalle:texto(r.detalle)});
   else if(r.huella!==e.snap.huella)responder(e,{ok:false,error:'interno',detalle:'la respuesta no corresponde a la instantánea'});
   else responder(e,{ok:true,huella:r.huella,res:r.res,raster:r.raster,ms:r.ms});}
  catch(err){if(!e.respondida){const c=err?.codigo||'interno';responder(e,{ok:false,error:c,detalle:texto(err)});if(c!=='sin-offscreen')await cerrar();}}
  finally{if(actual===e)actual=null;programarCierre();bombear();}}
 function planificar(m,remitente,responderFn){const tab=remitente.tab.id;
  if(typeof m.solicitud!=='string'||!ID.test(m.solicitud)){cuenta.rechazados++;responderFn({ok:false,error:'entrada',detalle:'identificador de solicitud inválido'});return;}
  const mal=formaValida(m.snap);if(mal){cuenta.rechazados++;responderFn({ok:false,error:'entrada',detalle:mal,solicitud:m.solicitud});return;}
  // Identificador repetido (en curso o en cola): no se calcula dos veces ni se sustituye a sí misma.
  if(actual?.solicitud===m.solicitud||cola.some(x=>x.solicitud===m.solicitud)){cuenta.rechazados++;responderFn({ok:false,error:'duplicada',detalle:'solicitud ya en curso',solicitud:m.solicitud});return;}
  // Por pestaña solo vale la última: lo anterior de esa pestaña se sustituye.
  for(let i=cola.length-1;i>=0;i--)if(cola[i].tab===tab)responder(cola.splice(i,1)[0],{ok:false,error:'sustituida',detalle:'llegó una solicitud más reciente'});
  if(actual?.tab===tab)abortar(actual,'sustituida','llegó una solicitud más reciente');
  if(cola.length>=LIM.maxCola){cuenta.rechazados++;responderFn({ok:false,error:'ocupado',detalle:'demasiadas solicitudes en espera',solicitud:m.solicitud});return;}
  cola.push({tab,solicitud:m.solicitud,snap:m.snap,responder:responderFn,respondida:false,reloj:0,aborto:null});bombear();}
 function cancelar(m,remitente,responderFn){const tab=remitente.tab.id;let n=0;
  for(let i=cola.length-1;i>=0;i--)if(cola[i].tab===tab&&(!m.solicitud||cola[i].solicitud===m.solicitud)){responder(cola.splice(i,1)[0],{ok:false,error:'cancelada',detalle:'cancelada por Capas'});n++;}
  if(actual&&actual.tab===tab&&!actual.respondida&&(!m.solicitud||actual.solicitud===m.solicitud)){abortar(actual,'cancelada','cancelada por Capas');n++;}
  responderFn({ok:true,canceladas:n});}
 // Comparación RGBA para la verificación de publicaciones: listas de operaciones (predicción del plan y página del álbum), acotadas; se
 // pinta en el documento oculto (lectura exacta, sin trabajo en la página). Una a la vez por pestaña; el resultado son solo recuentos.
 const comparando=new Set();
 async function compararListas(m,remitente,responderFn){const tab=remitente.tab.id;
  const valida=L=>Array.isArray(L)&&L.length<=20000&&L.every(v=>Array.isArray(v)&&v.length>=3&&v.length<=LIM.maxNumerosPorOp);
  if(typeof m.solicitud!=='string'||!ID.test(m.solicitud)||!valida(m.a)||!valida(m.b)){cuenta.rechazados++;responderFn({ok:false,error:'entrada',detalle:'listas no válidas'});return;}
  let n=0;try{n=JSON.stringify([m.a,m.b]).length;}catch{n=Infinity;}if(n>LIM.maxBytes){cuenta.rechazados++;responderFn({ok:false,error:'entrada',detalle:'listas demasiado grandes'});return;}
  if(comparando.has(tab)){responderFn({ok:false,error:'ocupado',detalle:'ya hay una comparación en curso'});return;}
  comparando.add(tab);clearTimeout(tInactivo);
  try{await preparar();const r=await Promise.race([chrome.runtime.sendMessage({type:TIPO_OCULTO,testigo,op:'comparar',solicitud:m.solicitud,a:m.a,b:m.b}),new Promise(x=>setTimeout(()=>x({ok:false,error:'tiempo',detalle:'la comparación superó 30 s'}),30000))]);
   responderFn(r&&r.solicitud===m.solicitud||r?.error==='tiempo'?{ok:!!r.ok,canales:r.canales,px:r.px,max:r.max,W:r.W,H:r.H,ms:r.ms,error:r.ok?undefined:r.error,detalle:r.ok?undefined:texto(r.detalle),solicitud:m.solicitud}:{ok:false,error:'interno',detalle:'respuesta ajena a la solicitud'});}
  catch(err){responderFn({ok:false,error:err?.codigo||'interno',detalle:texto(err)});}
  finally{comparando.delete(tab);programarCierre();}}
 chrome.runtime.onMessage.addListener((m,remitente,responderFn)=>{
  if(!m||m.type!==TIPO)return;
  if(!remitenteValido(remitente)){cuenta.rechazados++;return;}
  if(m.op==='planificar'){planificar(m,remitente,responderFn);return true;}
  if(m.op==='comparar'){compararListas(m,remitente,responderFn);return true;}
  if(m.op==='cancelar'&&(m.solicitud===undefined||(typeof m.solicitud==='string'&&ID.test(m.solicitud)))){cancelar(m,remitente,responderFn);return;}
  cuenta.rechazados++;responderFn({ok:false,error:'entrada',detalle:'operación no admitida'});});
 // Una pestaña cerrada o que navega fuera ya no espera nada.
 const soltarPestana=tab=>{for(let i=cola.length-1;i>=0;i--)if(cola[i].tab===tab)responder(cola.splice(i,1)[0],{ok:false,error:'cancelada',detalle:'pestaña cerrada'});if(actual?.tab===tab)abortar(actual,'cancelada','pestaña cerrada');};
 try{chrome.tabs.onRemoved.addListener(soltarPestana);}catch{}
 // Arranque del worker (también tras una suspensión): un documento oculto de una vida anterior no tiene testigo válido; se cierra.
 hayDocumento().then(h=>{if(h&&!testigo&&!actual&&!preparando)cerrar();});
 // Solo diagnóstico y pruebas, alcanzable únicamente desde el propio service worker (ningún mensaje llega aquí): estado sin contenido
 // de dibujos, y ajuste de los tiempos de espera para ensayar el límite de tiempo y el cierre por inactividad.
 self.GLTCapasPlanificador=Object.freeze({estado:async()=>({documento:await hayDocumento(),conTestigo:!!testigo,enCurso:actual?{tab:actual.tab,solicitud:actual.solicitud}:null,cola:cola.length,limites:{...LIM},cuenta:{...cuenta}}),
  ajustarTiempos({tiempoMs,inactivoMs}={}){if(Number.isFinite(tiempoMs)&&tiempoMs>=1)LIM.tiempoMs=tiempoMs;if(Number.isFinite(inactivoMs)&&inactivoMs>=1)LIM.inactivoMs=inactivoMs;return {...LIM};}});
})();
