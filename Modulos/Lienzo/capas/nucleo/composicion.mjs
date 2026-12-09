// Núcleo de capas (experimental, puro) · Publicación por COMPOSICIÓN (repintado multicapa, 2026-11-13).
// Problema: Gartic no tiene capas; un borrador de una capa superior, enviado tal cual, borraría también lo de las capas de debajo.
// Solución validada en Gartic real (speedpaintFail, 321 operaciones: álbum = predicción, 0 px): publicar la composición entera como una
// lista SIN borradores: los trazos originales en orden de capas, pinceles «predictores» donde un borrador cambia la composición y
// rectángulos tipo 6 opacos que corrigen exactamente la zona que los borradores cambian. El plan lo calcula repintado.mjs (con canvas,
// en el ráster del álbum); aquí solo se decide cuándo aplica, se congela una instantánea y se valida el plan antes de aceptarlo.
// Alcance deliberadamente estrecho (lo único demostrado): turno vacío (nada enviado ni intentado), sin heredado ni fondo, capas visibles al
// 100 %, solo pinceles y borradores, modo estándar. Todo lo demás conserva el bloqueo con su motivo.
// Nada de esto envía: devuelve decisiones y planes que el integrador ejecuta con el emisor existente.
import {validarOp} from './documento.mjs';
import {planificar,RITMO_MS} from './planificador.mjs';
// EXP10 (2026-11-13): maxOps ya no es un tope del plan sino la COMPUERTA «sin verificación en Gartic real» (política prudente vigente; en real
// solo se midieron 321/353): por encima, solo si el usuario lo permite explícitamente, y siempre bajo los límites de capacidad (capacidadPublicacion).
// También es el umbral a partir del cual se aplica el optimizador exacto. maxBorradoresConPredictores: con más borradores la búsqueda de
// predictores (que nunca ganó en las mediciones) se omite; el plan sigue siendo exacto. Ya no hay tope de borradores.
// EXP15: maxOps (400) es el UMBRAL DEL OPTIMIZADOR y de la regla de prueba de validarComposicion (no cambia: cambiaría los planes) y el
// prudencial INICIAL del límite de seguridad. El límite de seguridad vigente y el volumen validado los deriva envio.mjs del registro
// VALIDACIONES_REALES; verificadoReal queda solo como dato informativo, igual al máximo registrado.
export const COMPOSICION=Object.freeze({maxOps:400,verificadoReal:1190,maxBorradoresConPredictores:24,maxPredictoresPorBorrador:12,W:1516,H:848});
// Ráster validado en el álbum real (plan de 321, 0 px): huella de la sonda de repintado.mjs en Chrome 157 con el lienzo 2D acelerado
// por Ganesh (D3D11, NVIDIA) del laboratorio. Medido 2026-11-13: sin acelerar → d8324fc3 (plan de 353); Skia Graphite → ea432544 y no
// siempre determinista. Solo se acepta un plan calculado con este ráster, estable antes y después del cálculo.
export const RASTER_VALIDADO=Object.freeze(['0745481a']);
// Primero, la integridad de las lecturas: si el navegador altera getImageData (p. ej. Brave Shields en cualquier web), la huella, el modo y
// el determinismo medidos no describen el ráster real, y ninguna predicción por píxeles es fiable.
export function validarRaster(r){const m=[];if(!r?.antes||!r?.despues)return ['sin sonda del ráster del navegador'];
 const L=[r.antes.lecturas,r.despues.lecturas];
 if(L.some(x=>!x))m.push('sin comprobación de las lecturas de píxeles');
 else if(L.some(x=>!x.exactas))m.push(`el navegador altera las lecturas de píxeles en esta página (protección contra huellas, p. ej. Brave Shields: ${L[0].alteradas} px de un color sólido alterados, ${L[0].dependeDelContenido} px que cambian con el contenido); la predicción no es fiable`);
 // Ráster no determinista (EXP18, medido 2026-12-08: Chrome 159 y Brave 158 activan Skia Graphite por defecto con GPU NVIDIA; la misma lista
 // pintada dos veces da píxeles distintos con cualquier método de GPU). Es la causa y lo demás son consecuencias (huella sin validar, cambio
 // durante el cálculo): se da un único motivo, con el remedio. Sigue bloqueando igual.
 if(!r.antes.determinista||!r.despues.determinista){m.push('el ráster de este navegador no es determinista: el mismo dibujo pintado dos veces da píxeles distintos (Skia Graphite, activo por defecto en Chrome 159 y Brave 158 con algunas GPU), así que no se puede garantizar una publicación exacta. Para usar la composición: chrome://flags/#skia-graphite (en Brave, brave://flags/#skia-graphite) → «Disabled» y reiniciar el navegador');return m;}
 if(r.antes.huella!==r.despues.huella||r.antes.dibujo?.huella!==r.despues.dibujo?.huella)m.push('el ráster cambió durante el cálculo');
 if(!RASTER_VALIDADO.includes(r.antes.huella))m.push(`ráster sin validar en el álbum real (huella ${r.antes.huella}, ${r.antes.modo}; validado: ${RASTER_VALIDADO.join(', ')})`);
 return m;}
const copia=x=>JSON.parse(JSON.stringify(x));
// FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const sinId=v=>{const w=copia(v);w[1]=0;return w;};
const conContenido=(doc,c)=>doc.efectivas(c).some(e=>e.v||e.sinConversion);
// Instantánea INMUTABLE de lo que se publicaría: capas visibles (de abajo arriba) con su opacidad y sus operaciones efectivas (id 0), las
// entradas locales que cubre y una huella que cambia con cualquier edición (contenido, orden, visibilidad, opacidad o entradas).
function instantaneaDirecta(doc){const capas=[],cubre=[];
 for(const c of doc.capas){if(!c.visible)continue;const ef=doc.efectivas(c).filter(e=>e.v);capas.push({id:c.id,opacidad:c.opacidad,ops:ef.map(e=>sinId(e.v))});for(const e of ef)cubre.push(e.local);}
 const tope=capas.filter(c=>c.ops.length).at(-1)?.id??null;
 const huella=huellaInstantanea({turno:doc.turno,capas,cubre});
 return Object.freeze({turno:doc.turno,capas,cubre,tope,huella,operaciones:capas.reduce((n,c)=>n+c.ops.length,0),borradores:capas.reduce((n,c)=>n+c.ops.filter(v=>v[0]===2).length,0)});}
// Solicitud de plan al servicio oculto de la extensión (chrome.offscreen, 2026-11-13): lo ÚNICO que viaja es la instantánea normalizada.
// solicitudDe la recorta a lo que entra en la huella; validarSolicitudPlan la comprueba de forma estricta en el destino (forma, límites,
// solo pinceles y borradores válidos del protocolo con id 0 y dentro de un margen del lienzo) y RECALCULA la huella: una instantánea
// alterada por el camino no coincide y se rechaza. Devuelve una copia normalizada; nunca reutiliza el objeto recibido.
// Entrada del planificador por PRESUPUESTO, no por número de acciones (EXP10): maxNumeros acota la memoria de la instantánea en el documento
// oculto (4 M números, unos 32 MB como Float64: unas 25 000 acciones como las del proyecto real); el servicio acota además los bytes del mensaje.
export const SOLICITUD=Object.freeze({maxCapas:8,maxNumerosPorOp:20005,maxNumeros:4000000,margen:4096});
// Memoria por firma del documento (EXP10): el pulso de la política (cada 400 ms) recalculaba la instantánea, el plan del detector y la
// elegibilidad de todo el proyecto aunque nada hubiera cambiado; con miles de acciones saturaba la página. Las entradas del documento son
// inmutables y cada adición recibe un local creciente (sec); deshacer/rehacer solo mueven entradas entre historial y rehacer. La firma (turno,
// sec, fondo/heredado y, por capa: orden, visibilidad, opacidad, estado, longitud, última entrada, publicadas y rehacer) cambia con cualquier
// mutación que afecte al resultado; si cambia, se recalcula. Mismo resultado que sin memoria.
const MEMO=new WeakMap();
export function firmaDocumento(doc){let s=doc.turno+'|'+doc.sec+'|'+(doc.fondo?.length||0)+'|'+(doc.heredado?.length||0)+'|';
 for(const c of doc.capas){let pub=0;for(const e of c.historial)if(e.publicada)pub++;s+=c.id+','+c.visible+','+c.opacidad+','+c.estado+','+c.historial.length+','+(c.historial.at(-1)?.local||'')+','+pub+','+(c.rehacer?.length||0)+';';}
 return s;}
const memo=(doc,clave,fn)=>{if(!doc||typeof doc!=='object')return fn();const f=firmaDocumento(doc);let m=MEMO.get(doc);if(!m||m.f!==f){m={f,v:new Map()};MEMO.set(doc,m);}
 if(!m.v.has(clave))m.v.set(clave,fn());return m.v.get(clave);};
export function instantanea(doc){return memo(doc,'instantanea',()=>instantaneaDirecta(doc));}
// EXP18 (perfil con 3000 acciones): el panel (compatibilidad) y el detector recalculaban el plan ordinario entero en cada repintado y en cada
// pulso tras una edición (≈ 600 ms en tres trazos). Depende solo del documento y de {hasta, modo}: misma memoria por firma. Solo para quien LEE
// el plan (incidencias y número de operaciones; sin la lista: soloIncidencias): se congela el resultado para que una mutación falle en vez de contaminar la memoria.
export function planificarConMemoria(doc,{hasta,modo='estandar'}={}){return memo(doc,'plan:'+hasta+':'+modo,()=>{const p=planificar(doc,{hasta,modo,soloIncidencias:true});Object.freeze(p.incidencias);return Object.freeze(p);});}
export function necesitaComposicion(doc,{modo='estandar'}={}){return memo(doc,'necesita:'+modo,()=>necesitaComposicionDirecta(doc,{modo}));}
export function elegible(doc,libro,{modo='estandar'}={}){const kl=libro?libro.ops.size+','+libro.planes.length+','+(libro.composiciones?.length||0):'-';return memo(doc,'elegible:'+modo+':'+kl,()=>elegibleDirecto(doc,libro,{modo}));}
export const huellaInstantanea=({turno,capas,cubre})=>fnv(JSON.stringify({turno,capas:capas.map(c=>[c.id,c.opacidad,c.ops]),cubre}));
export const solicitudDe=snap=>({huella:snap.huella,turno:snap.turno,capas:snap.capas.map(c=>({id:c.id,opacidad:c.opacidad,ops:copia(c.ops)})),cubre:[...snap.cubre]});
export function validarSolicitudPlan(s){const no=motivo=>({ok:false,motivo}),L=SOLICITUD,{W,H}=COMPOSICION;
 if(!s||typeof s!=='object'||Array.isArray(s))return no('la instantánea no es un objeto');
 if(Object.keys(s).some(k=>!['huella','turno','capas','cubre'].includes(k)))return no('la instantánea trae campos no admitidos');
 if(typeof s.huella!=='string'||!/^[0-9a-f]{16}$/.test(s.huella))return no('huella de la instantánea inválida');
 if(s.turno!==null&&!(Number.isInteger(s.turno)&&s.turno>=0&&s.turno<=100000))return no('turno inválido');
 if(!Array.isArray(s.capas)||!s.capas.length||s.capas.length>L.maxCapas)return no('número de capas fuera de rango');
 if(!Array.isArray(s.cubre))return no('lista de entradas cubiertas inválida');
 let ops=0,borr=0,nums=0;const ids=new Set(),capas=[];
 for(const c of s.capas){if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!['id','opacidad','ops'].includes(k)))return no('capa con forma no admitida');
  if(typeof c.id!=='string'||!/^c\d{1,6}$/.test(c.id)||ids.has(c.id))return no('identificador de capa inválido o repetido');ids.add(c.id);
  if(typeof c.opacidad!=='number'||!(c.opacidad>0&&c.opacidad<=1))return no('opacidad de capa inválida');
  if(!Array.isArray(c.ops))return no('operaciones de capa inválidas');
  const lista=[];for(const v of c.ops){++ops;
   if(!Array.isArray(v)||v.length>L.maxNumerosPorOp)return no('operación demasiado larga o inválida');
   const e=validarOp(v);if(e)return no(`operación ${ops}: ${e}`);
   if(v[0]!==1&&v[0]!==2)return no(`operación ${ops}: tipo ${v[0]} no admitido (solo pinceles y borradores)`);
   if(v[1]!==0)return no(`operación ${ops}: id distinto de 0`);
   if(v[0]===1&&(v[2].length!==3||typeof v[2][0]!=='string'))return no(`operación ${ops}: configuración inválida`);
   if(v[0]===2)++borr;
   nums+=v.length;if(nums>L.maxNumeros)return no(`instantánea demasiado grande para el planificador (más de ${L.maxNumeros} números)`);
   let x=v[3],y=v[4];const dentro=()=>x>=-L.margen&&y>=-L.margen&&x<=W+L.margen&&y<=H+L.margen;if(!dentro())return no(`operación ${ops}: fuera del lienzo`);
   for(let i=5;i+1<v.length;i+=2){x+=v[i];y+=v[i+1];if(!dentro())return no(`operación ${ops}: fuera del lienzo`);}
   lista.push(v[0]===1?[1,0,[v[2][0],v[2][1],v[2][2]],...v.slice(3)]:[2,0,v[2],...v.slice(3)]);}
  capas.push({id:c.id,opacidad:c.opacidad,ops:lista});}
 if(!ops)return no('instantánea sin operaciones');
 if(s.cubre.length!==ops)return no('las entradas cubiertas no corresponden a las operaciones');
 const cubre=[];for(const l of s.cubre){if(typeof l!=='string'||!/^o\d{1,9}$/.test(l))return no('entrada cubierta inválida');cubre.push(l);}
 if(new Set(cubre).size!==cubre.length)return no('entradas cubiertas repetidas');
 const snap={turno:s.turno,capas,cubre};snap.huella=huellaInstantanea(snap);
 if(snap.huella!==s.huella)return no('la huella no corresponde al contenido (instantánea modificada)');
 snap.operaciones=ops;snap.borradores=borr;return {ok:true,snap};}
// Forma que espera repintado.mjs (la misma que un documento: capas visibles con historial de entradas {v}).
export const documentoDe=snap=>({capas:snap.capas.map(c=>({visible:true,opacidad:c.opacidad,historial:c.ops.map(v=>({v:copia(v)}))}))});
// ¿Hace falta? Solo si el plan ordinario de todo el documento (hasta la capa visible más alta con contenido) choca por borrador entre capas.
function necesitaComposicionDirecta(doc,{modo='estandar'}={}){const tope=[...doc.capas].reverse().find(c=>c.visible&&conContenido(doc,c));if(!tope)return null;
 const p=planificarConMemoria(doc,{hasta:tope.id,modo}),g=p.incidencias.filter(i=>i.grave);
 return g.some(i=>i.tipo==='borrador-entre-capas')?{tope:tope.id,incidencias:g}:null;}
// ¿Se puede publicar como composición? Motivos concretos si no (se conserva el bloqueo). avisos: no bloquean.
function elegibleDirecto(doc,libro,{modo='estandar'}={}){const m=[],avisos=[];
 if(modo!=='estandar')m.push(`modo ${modo} sin validar para la composición`);
 if(doc.heredado?.length||doc.fondo?.length)m.push('el turno trae dibujo heredado o fondo (la composición parte de un lienzo en blanco)');
 if(libro&&(libro.ops.size||libro.planes.length||libro.composiciones?.length))m.push('ya se envió o intentó algo en este turno (la composición solo se publica entera desde un turno vacío)');
 const vis=doc.capas.filter(c=>c.visible);let borr=0;
 for(const c of vis){const ef=doc.efectivas(c);
  if(c.estado!=='editable')m.push(`«${c.nombre}» está en estado ${c.estado}`);
  if(c.opacidad<1&&ef.some(e=>e.v))m.push(`«${c.nombre}» tiene opacidad de capa < 100 % (sin validar)`);
  if(ef.some(e=>e.sinConversion))m.push(`«${c.nombre}» tiene lazo o relleno sin conversión`);
  if(ef.some(e=>e.v&&e.v[0]!==1&&e.v[0]!==2))m.push(`«${c.nombre}» tiene formas geométricas (solo se han validado pinceles y borradores)`);
  borr+=ef.filter(e=>e.v?.[0]===2).length;}
 const iTope=doc.capas.findLastIndex(c=>c.visible&&conContenido(doc,c));
 for(const [i,c] of doc.capas.entries())if(!c.visible&&i<iTope&&conContenido(doc,c))avisos.push(`«${c.nombre}» está oculta: queda fuera de la composición y ya no se enviará`);
 return {ok:!m.length,motivos:[...new Set(m)],avisos,borradores:borr};}
// Validación del resultado de repintado.mjs contra la instantánea. Exige: solo pinceles (1) y rectángulos (6) válidos del protocolo,
// dentro de 1516×848, id 0, rectángulos de grosor 1 y opacidad 10; las operaciones originales (sin borradores) en su orden; predictores
// acotados; tolerancia 0 y fidelidad prevista exacta (0 px en la zona que cambian los borradores; fuera, idéntico a publicar sin borradores).
export function validarComposicion(snap,res,{raster=null}={}){const m=[],plan=res?.plan,{W,H}=COMPOSICION;
 m.push(...validarRaster(raster));
 // Ráster no determinista (EXP18): las comprobaciones de fidelidad que siguen no significan nada con él (serían consecuencias): solo esa causa.
 if(raster?.antes&&raster?.despues&&(!raster.antes.determinista||!raster.despues.determinista))return {ok:false,motivos:m};
 if(!Array.isArray(plan)||!plan.length)return {ok:false,motivos:['plan vacío o ausente']};
 // El tamaño del plan ya no lo decide la validación (exactitud): lo deciden la compuerta y las capacidades en la política (capacidadPublicacion).
 let pinceles=0,rect=0;
 for(const [k,v] of plan.entries()){const e=validarOp(v),pre=`operación ${k+1}: `;if(e){m.push(pre+e);break;}if(v[1]!==0){m.push(pre+'id distinto de 0');break;}
  if(v[0]===6){rect++;if(v[2][1]!==1||v[2][2]!==10||!(v[3]>=0&&v[4]>=0&&v[5]<=W&&v[6]<=H&&v[5]>v[3]&&v[6]>v[4])){m.push(pre+'rectángulo fuera de lo validado');break;}continue;}
  if(v[0]!==1){m.push(pre+'tipo '+v[0]+' no admitido en la composición');break;}pinceles++;
  let x=v[3],y=v[4];if(!(x>=0&&y>=0&&x<=W&&y<=H)){m.push(pre+'pincel fuera del lienzo');break;}
  let fuera=false;for(let i=5;i+1<v.length;i+=2){x+=v[i];y+=v[i+1];if(!(x>=0&&y>=0&&x<=W&&y<=H)){fuera=true;break;}}if(fuera){m.push(pre+'pincel fuera del lienzo');break;}}
 // Los originales (todo lo de la instantánea salvo los borradores) deben estar en el plan, en orden y antes de los rectángulos.
 const orig=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)).map(v=>JSON.stringify(v)),txt=plan.map(v=>JSON.stringify(v));let j=0,primerRect=plan.findIndex(v=>v[0]===6);if(primerRect<0)primerRect=plan.length;
 // Emparejamiento en orden: cada pincel del plan es el siguiente original que coincide (saltando los omitidos) o un predictor; j cuenta
 // los originales emparejados. Sin optimización, los saltos no se admiten (j tiene que llegar a todos).
 // Índice de posiciones de cada original (en orden) y búsqueda binaria de la primera ≥ desde: el mismo emparejamiento que indexOf(·,desde),
 // en O(m log n) en vez de O(n·m) (con miles de operaciones, la validación en la página llegaba a cientos de ms; EXP10).
 const pos=new Map();orig.forEach((x,i)=>{const a=pos.get(x);a?a.push(i):pos.set(x,[i]);});
 let desde=0;for(let k=0;k<primerRect;k++){const a=pos.get(txt[k]);if(!a)continue;let lo=0,hi=a.length;while(lo<hi){const mi=(lo+hi)>>1;if(a[mi]<desde)lo=mi+1;else hi=mi;}if(lo<a.length){j++;desde=a[lo]+1;}}
 // Optimización exacta (2026-11-13): solo si el plan base superaba el límite, el documento oculto verificó la MISMA imagen RGBA completa y
 // el plan es una subsecuencia ordenada del plan base (no inventa pinceles). Entonces pueden faltar originales (redundantes: no cambian ni
 // un píxel). Sin esa prueba, faltar un original sigue bloqueando.
 const opt=res.optimizacion&&res.optimizacion.ops<res.optimizacion.base?res.optimizacion:null;
 let optOk=false;if(opt){const pb=Array.isArray(res.planBase)?res.planBase.filter(v=>v[0]===1).map(v=>JSON.stringify(v)):[],pp=txt.slice(0,primerRect);let q=0;for(const x of pb)if(q<pp.length&&x===pp[q])q++;
  optOk=opt.imagenIgual===true&&opt.base>COMPOSICION.maxOps&&opt.ops===plan.length&&Array.isArray(res.planBase)&&res.planBase.length===opt.base&&q===pp.length;
  if(!optOk)m.push('optimización sin prueba válida (imagen idéntica, plan base por encima del límite y subsecuencia del plan base)');}
 if(j!==orig.length&&!optOk)m.push(`faltan operaciones originales o cambió su orden (${j}/${orig.length})`);
 if(plan.slice(primerRect).some(v=>v[0]!==6))m.push('hay pinceles después de los rectángulos');
 const predictores=pinceles-j;if(predictores<0||predictores>snap.borradores*COMPOSICION.maxPredictoresPorBorrador)m.push(`predictores fuera de rango (${predictores})`);
 if(res.tol!==0||res.soloZona!=='cambios')m.push('el plan no es el exacto por zona de cambios (tolerancia 0)');
 if(!res.dentroDeZona||res.dentroDeZona.px!==0)m.push(`la predicción no es exacta en la zona de los borradores (${res.dentroDeZona?.px??'?'} px)`);
 if(res.fueraIgualAPublicacionNormal!==true)m.push('fuera de la zona, la predicción no coincide con publicar sin borradores');
 return {ok:!m.length,motivos:m,raster:raster?{huella:raster.antes?.huella??null,modo:raster.antes?.modo??null,determinista:!!(raster.antes?.determinista&&raster.despues?.determinista),lecturasExactas:!!(raster.antes?.lecturas?.exactas&&raster.despues?.lecturas?.exactas)}:null,operaciones:plan.length,pinceles,rectangulos:rect,originales:orig.length,predictores,optimizacion:opt?{base:opt.base,ops:opt.ops,estrategia:opt.estrategia,pincelesOmitidos:opt.pincelesOmitidos,originalesOmitidos:orig.length-j,valida:optOk,ms:opt.ms}:null,duracionMs:duracionComposicion(plan.length),
  fidelidad:{zonaPx:res.enZona??null,dentroDeZona:res.dentroDeZona??null,fueraIgualAPublicacionNormal:res.fueraIgualAPublicacionNormal??null,frenteALaVistaPorCapas:res.metricas?{px:res.metricas.px,max:res.metricas.max}:null}};}
export const duracionComposicion=n=>n?(n-1)*RITMO_MS:0;
// Plan de envío de una composición ya validada (para Libro.abrir y el integrador). Locales sintéticos «m<huella>:<índice>»: no son entradas
// del documento; las entradas que la composición representa van en «cubre».
export function planComposicion(snap,items,{sal=''}={}){const id=snap.huella,tope=snap.tope;if(!tope)throw Error('Composición sin contenido');
 const its=items.map(v=>sinId(v)),ops=its.map((v,k)=>({v,capa:tope,local:`m${id.slice(0,12)}:${k}`,indice:k}));
 return {turno:snap.turno,capas:[tope],ops,items:its,incidencias:[],compatible:true,huella:fnv(JSON.stringify(its)+'|'+id+'|'+sal),
  composicion:{id,turno:snap.turno,total:its.length,cubre:[...snap.cubre],continuacion:false}};}
// Continuación de una composición interrumpida: SOLO el sufijo que el libro liberó (no escrito o ausente del servidor, tras reanudable),
// con el plan CONGELADO (nunca se recalcula ni se reenvía lo anterior).
export function continuacionComposicion(libro,{sal=''}={}){const c=libro.composicionActiva?.();if(!c)return null;
 const faltan=c.locales.map((l,k)=>({l,k})).filter(x=>!libro.ops.has(x.l));if(!faltan.length)return null;
 const k0=faltan[0].k;if(faltan.some((x,i)=>x.k!==k0+i)||k0+faltan.length!==c.locales.length)throw Error('Lo pendiente de la composición no es un sufijo: no se continúa');
 const ops=faltan.map(x=>({v:copia(c.items[x.k]),capa:c.capa,local:x.l,indice:x.k}));
 return {turno:c.turno,capas:[c.capa],ops,items:ops.map(o=>o.v),incidencias:[],compatible:true,huella:fnv(JSON.stringify(ops.map(o=>o.v))+'|'+c.id+'|continuación '+k0+'|'+sal),
  composicion:{id:c.id,turno:c.turno,total:c.locales.length,continuacion:true,desde:k0}};}
