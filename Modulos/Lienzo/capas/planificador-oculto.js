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
 // Comparación RGBA (verificación de publicaciones, 2026-11-14): pinta en plano sobre blanco, con el ráster validado del álbum, la
 // predicción del plan y la página del álbum, a resolución nativa (1516×848), y cuenta canales y píxeles distintos (tolerancia 0).
 // Solo cuenta: no devuelve imágenes ni listas.
 const opValida=v=>Array.isArray(v)&&v.length>=3&&v.length<=40000&&Number.isInteger(v[0])&&(v[0]>=1&&v[0]<=8||v[0]===10)&&Number.isInteger(v[1])&&v.slice(3).every(x=>typeof x==='number'&&Number.isFinite(x));
 function comparar(a,b){if(!N||!R||!window.GLTTurnRender)return {ok:false,error:'interno',detalle:'planificador no cargado'};
  let nums=0;for(const L of [a,b]){if(!Array.isArray(L)||L.length>20000)return {ok:false,error:'entrada',detalle:'lista fuera de rango'};for(const v of L){if(!opValida(v))return {ok:false,error:'entrada',detalle:'operación inválida'};if((nums+=v.length)>4000000)return {ok:false,error:'entrada',detalle:'listas demasiado grandes'};}}
  // pix devuelve una copia nueva de los datos en cada lectura: PA y PB son independientes.
  const t=performance.now(),RP=R.crearRepintado(),PA=RP.pix(RP.flat(a)),PB=RP.pix(RP.flat(b));let canales=0,px=0,max=0;for(let p=0;p<PA.length;p+=4){let d=0;for(let k=0;k<4;k++){const x=Math.abs(PA[p+k]-PB[p+k]);if(x){canales++;d=Math.max(d,x);}}if(d){px++;if(d>max)max=d;}}
  return {ok:true,canales,px,max,W:1516,H:848,ms:Math.round(performance.now()-t)};}
 chrome.runtime.onMessage.addListener((m,remitente,responder)=>{
  if(m?.type!=='gltCapasOculto')return;
  // Solo el service worker de ESTA extensión: mismo id, sin pestaña (un content script siempre trae pestaña) y con el testigo de creación.
  if(remitente?.id!==chrome.runtime.id||remitente.tab||!TESTIGO||m.testigo!==TESTIGO)return;
  if(m.op==='hola'){responder({ok:true,listo:!!(N&&R&&window.GLTTurnRender)});return;}
  if(m.op==='comparar'&&typeof m.solicitud==='string'){setTimeout(()=>{let r;try{r=comparar(m.a,m.b);}catch(e){r={ok:false,error:'interno',detalle:texto(e)};}responder({...r,solicitud:m.solicitud});},0);return true;}
  if(m.op!=='planificar'||typeof m.solicitud!=='string'){responder({ok:false,error:'entrada',detalle:'operación no admitida'});return;}
  // Asíncrono para que el acuse del mensaje no dependa del cálculo (que es síncrono y dura segundos).
  setTimeout(async()=>{let r;try{r=await planificar(m.snap);}catch(e){r={ok:false,error:'interno',detalle:texto(e)};}responder({...r,solicitud:m.solicitud});},0);
  return true;});
})();
