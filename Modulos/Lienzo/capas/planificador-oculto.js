// Capas · Planificador multicapa en un documento oculto de la extensión (chrome.offscreen), EXPERIMENTAL (2026-11-13).
// Por qué aquí: en las páginas web, Brave Shields altera las lecturas del lienzo (también desde content scripts) y la predicción por
// píxeles deja de ser fiable; en un documento de la propia extensión las lecturas son exactas (medido: tests/lab/capas-raster-ab.mjs).
// Qué hace: recibe del service worker una instantánea normalizada, la valida de forma estricta (núcleo: validarSolicitudPlan, que además
// recalcula su huella), ejecuta el planificador validado SIN cambios (GLTCapasRepintado, ráster del álbum: lienzo 2D por defecto) con la
// sonda del ráster antes y después, y devuelve el plan, sus métricas y las sondas. La decisión final (validarComposicion) la toma el
// módulo Capas con su propia instantánea.
// Qué NO hace: no tiene WebSocket, red, almacenamiento ni acceso a Gartic; no envía operaciones; no conserva nada entre solicitudes.
// Solo atiende al service worker de esta extensión (sin pestaña) que presente el testigo con el que creó este documento.
(()=>{'use strict';
 const N=window.GLTCapasNucleo,R=window.GLTCapasRepintado,TESTIGO=location.hash.slice(1);
 const texto=e=>String(e?.message||e).slice(0,200);
 async function planificar(entrada){
  if(!N||!R||!window.GLTTurnRender)return {ok:false,error:'interno',detalle:'planificador no cargado'};
  const v=N.validarSolicitudPlan(entrada);if(!v.ok)return {ok:false,error:'entrada',detalle:v.motivo};
  const snap=v.snap,t=performance.now(),RP=R.crearRepintado(),sinB=snap.capas.flatMap(c=>c.ops.filter(o=>o[0]!==2));
  // Con muchos borradores la búsqueda de predictores (lineal en borradores, y que nunca ganó en las mediciones) se omite: el plan es igual de exacto.
  const modo=snap.borradores>N.COMPOSICION.maxBorradoresConPredictores?'ninguno':'elegido';
  const antes=RP.sonda(sinB),res=RP.planificar(N.documentoDe(snap),{tol:0,modo,soloZona:'cambios'});
  // Optimización EXACTA (2026-11-13) solo si el plan base supera el límite de operaciones: misma imagen RGBA, verificada entera aquí; si no
  // fuera idéntica se conserva el plan base. Los planes que ya caben (p. ej. el de 321 validado en real) no cambian.
  const O=window.GLTCapasOptimizador,max=N.COMPOSICION.maxOps;
  if(O&&Array.isArray(res.plan)&&res.plan.length>max){// Presupuesto DETERMINISTA de trabajo (operaciones redibujadas en las pruebas de región): 150 000 ≈ 12-14 s aquí; el proyecto real usa ≈31 000
   // (se optimiza entero). Presupuesto de TIEMPO total: lo que quede hasta 45 s desde el inicio del cálculo (el servicio corta a los 60 s). Si se
   // agota o el optimizador falla, se publica el PLAN BASE (exacto): la optimización nunca bloquea el proyecto (EXP10).
   const restante=45000-(performance.now()-t);let o;
   if(restante<5000)o={ops:res.plan.length,estrategia:'base',presupuestoAgotado:'tiempo',ms:0};
   else try{o=await O.crearOptimizador(RP).optimizar(res.plan,{maxOps:max,presupuestoTrabajo:150000,presupuestoMs:restante});}catch(e){o={ops:res.plan.length,estrategia:'base',presupuestoAgotado:'error',error:texto(e),ms:0};}
   if(o.ops<res.plan.length){res.optimizacion={base:res.plan.length,ops:o.ops,estrategia:o.estrategia,pincelesOmitidos:o.pincelesOmitidos,rectangulos:o.rectangulos,imagenIgual:true,ms:o.ms,pruebasRegion:o.pruebasRegion,trabajo:o.trabajo,presupuestoAgotado:o.presupuestoAgotado};res.planBase=res.plan;res.plan=o.plan;res.ops=o.ops;}
   else res.optimizacion={base:res.plan.length,ops:res.plan.length,estrategia:'base',imagenIgual:true,ms:o.ms,trabajo:o.trabajo,presupuestoAgotado:o.presupuestoAgotado||null,...(o.error?{error:o.error}:{})};}
  const despues=RP.sonda(sinB);
  return {ok:true,huella:snap.huella,res,raster:{antes,despues},ms:Math.round(performance.now()-t),oculto:document.visibilityState};}
 chrome.runtime.onMessage.addListener((m,remitente,responder)=>{
  if(m?.type!=='gltCapasOculto')return;
  // Solo el service worker de ESTA extensión: mismo id, sin pestaña (un content script siempre trae pestaña) y con el testigo de creación.
  if(remitente?.id!==chrome.runtime.id||remitente.tab||!TESTIGO||m.testigo!==TESTIGO)return;
  if(m.op==='hola'){responder({ok:true,listo:!!(N&&R&&window.GLTTurnRender)});return;}
  if(m.op!=='planificar'||typeof m.solicitud!=='string'){responder({ok:false,error:'entrada',detalle:'operación no admitida'});return;}
  // Asíncrono para que el acuse del mensaje no dependa del cálculo (que es síncrono y dura segundos).
  setTimeout(async()=>{let r;try{r=await planificar(m.snap);}catch(e){r={ok:false,error:'interno',detalle:texto(e)};}responder({...r,solicitud:m.solicitud});},0);
  return true;});
})();
