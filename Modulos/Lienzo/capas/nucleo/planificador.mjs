// Núcleo de capas (experimental, puro) · Planificador: plan de abajo arriba, detector conservador, tramas y duración, presupuesto con
// el reloj (E5), preflight sobre una instantánea del emisor y efectos de parada. No envía nada: devuelve decisiones y órdenes que el
// integrador ejecutaría con el emisor existente (GLTStrokeProtocol.event / cancel-pending).
import {tocan} from './geometria.mjs';
export const RITMO_MS=138;   // medido en E1-C (135 ms del emisor + temporizadores)
export const CUBETA_MS=1400; // separación del emisor para tramas de cubeta
// Huella propia (FNV-1a de 64 bits con BigInt): sin dependencias, igual en Node y en la extensión.
// FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
const huella=items=>{const s=JSON.stringify(items);let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const copia=x=>JSON.parse(JSON.stringify(x));

// Capas que entran al publicar «hasta» una capa: todas las no publicadas desde la más baja hasta ella (de abajo arriba).
export function capasDelPlan(doc,hasta){const i=doc.capas.findIndex(c=>c.id===hasta);if(i<0)throw Error('Capa inexistente');
 const r=[];for(let k=0;k<=i;k++){const c=doc.capas[k];if(c.estado==='publicada'||c.estado==='archivada')continue;r.push(c);}return r;}

// modo: 'estandar' | 'animacion' (sin 6, 7 y 8, REAL) | 'secreto' | 'cadaver' (bloqueados) | otro (no validado: aviso grave).
// soloIncidencias (EXP18): para quien solo lee las incidencias y el número de operaciones (panel y detector de composición). No copia las
// operaciones ni construye la lista ni su huella; compara con el objeto original (la memoria de geometría acierta entre pulsos). Mismas incidencias.
export function planificar(doc,{hasta,modo='estandar',siguienteId=0,soloIncidencias=false}={}){let nOps=0;const inc=[],grave=(tipo,capa,detalle,local=null)=>inc.push({tipo,capa,local,detalle,grave:true}),aviso=(tipo,capa,detalle)=>inc.push({tipo,capa,local:null,detalle,grave:false});
 if(modo==='secreto'||modo==='cadaver')grave('modo-bloqueado',null,`Publicación por capas bloqueada en ${modo} (adaptador pendiente)`);
 else if(!['estandar','animacion'].includes(modo))grave('modo-no-validado',null,`Modo ${modo} sin validar para publicación por capas`);
 const capas=capasDelPlan(doc,hasta),ops=[];let id=siguienteId;const debajo=[...doc.heredado.map(v=>({v,capa:'heredado'}))];
 for(const c of doc.capas){if(c.estado==='publicada'||c.estado==='archivada')for(const e of doc.efectivas(c))if(e.v)debajo.push({v:e.v,capa:c.id});}
 for(const c of capas){
  if(c.estado!=='editable'){grave('estado',c.id,`Capa en estado ${c.estado}`);continue;}
  if(!c.visible){aviso('capa-oculta',c.id,'Capa oculta: no se publica y quedará por debajo de lo publicado (dejará de admitir trazos)');continue;}
  if(c.opacidad<1){grave('opacidad-de-capa',c.id,'La opacidad de capa es solo de vista en V1: no se publica fielmente');continue;}
  const efect=doc.efectivas(c);
  for(const e of efect){
   if(e.sinConversion){grave('sin-conversion',c.id,`${e.origen}: ${e.motivo}`,e.local);continue;}
   const v=soloIncidencias?e.v:copia(e.v);
   if(modo==='animacion'&&v[0]>=6&&v[0]<=8)grave('relleno-en-animacion',c.id,'El servidor descarta 6, 7 y 8 en animación',e.local);
   // Borrador: no puede tocar nada que vaya antes en la lista (capas inferiores, lo heredado o lo ya publicado).
   if(v[0]===2){const t=debajo.find(x=>tocan(v,x.v));if(t)grave('borrador-entre-capas',c.id,`Puede borrar contenido de ${t.capa==='heredado'?'lo heredado':'la capa '+t.capa}`,e.local);}
   if(soloIncidencias){nOps++;continue;}
   v[1]=id++;ops.push({v,capa:c.id,local:e.local});}
  for(const e of efect)if(e.v)debajo.push({v:e.v,capa:c.id});}
 if(soloIncidencias)return {turno:doc.turno,capas:capas.map(c=>c.id),incidencias:inc,compatible:!inc.some(i=>i.grave),operaciones:nOps};
 const items=ops.map(o=>o.v);return {turno:doc.turno,capas:capas.map(c=>c.id),ops,items,incidencias:inc,compatible:!inc.some(i=>i.grave),huella:huella(items.map(v=>{const w=copia(v);w[1]=0;return w;}))};}

export function tramas(plan,{modelo='M2'}={}){let n=0;for(const v of plan.items)n+=modelo==='M1'&&(v[0]===1||v[0]===2)&&v.length>5?2:1;return n;}
export function duracionMs(plan,opts){const n=tramas(plan,opts);return n?(n-1)*RITMO_MS:0;}

// Decisión de publicar. estado: instantánea del emisor (status de GLTStrokeProtocol + ruta + visibilidad). reloj: salida de restante().
// sinPresupuesto: solo el preflight (el momento del envío lo decide otra política, p. ej. envio.estadoEnvio con el reloj).
export function decidir({plan,estado,reloj,libro,turnoMs=null,modelo='M2',maxLoteC=20,sinPresupuesto=false}){const m=[],dur=duracionMs(plan,{modelo});
 if(!plan.compatible)m.push('composición no publicable: '+[...new Set(plan.incidencias.filter(i=>i.grave).map(i=>i.tipo))].join(', '));
 if(!plan.ops.length)m.push('nada que publicar');
 const s=estado||{};
 if(s.turn!==plan.turno)m.push(`turno ${s.turn} distinto del del plan (${plan.turno})`);if(s.pantalla!=='draw')m.push('fuera de /draw');
 if(!s.enabled)m.push('envío de GLT inactivo');if(!s.socketOpen||!s.roundContext)m.push('sin ronda o socket');if(s.openSockets!==1)m.push('se esperaba un único socket');
 if(s.queued!==0)m.push('cola no vacía');if(s.resync?.state==='resending')m.push('resincronización en curso');if(s.oculta)m.push('pestaña oculta');
 const sp=s.space||{};if(sp.w!==1516||sp.h!==848||sp.scale!==1)m.push('espacio distinto de 1516×848 a escala 1');
 if(!(s.spacingMs>=135))m.push('ritmo por debajo de 135 ms');if(modelo==='M2'&&s.mergeCreate!==true)m.push('M2 requiere mergeCreate activo');
 if(libro){if(libro.turno!==plan.turno)m.push('libro de otro turno');if(libro.anomalias.length)m.push('hay anomalías sin resolver en el libro');if(libro.huellas.has(plan.huella))m.push('este plan ya se publicó en este turno');
  if(plan.ops.some(o=>libro.estadoDe(o.local)!==null))m.push('el plan contiene operaciones ya presentes en el libro');}
 // Presupuesto (E5). B/A: restante − máx(5 s, 10 % del turno) ≥ duración×1,5 + 3 s. C: solo lotes pequeños con confirmación.
 const necesario=dur*1.5+3000;let lote=null,confirmar=false;
 if(sinPresupuesto){}
 else if(!reloj||reloj.clase==='C'){if(plan.ops.length>maxLoteC)m.push(`tiempo desconocido: como mucho ${maxLoteC} operaciones por lote`);confirmar=true;lote=maxLoteC;
  if(reloj?.cota&&reloj.ms!=null&&reloj.ms<necesario)m.push('no cabe ni en la cota superior del tiempo');}
 else{const margen=Math.max(5000,.1*(turnoMs??0));if(reloj.ms-margen<necesario)m.push(`no cabe: restante ≈${(reloj.ms/1000).toFixed(1)} s − margen ${(margen/1000).toFixed(1)} s < ${(necesario/1000).toFixed(1)} s`);}
 return {permitido:!m.length,motivos:m,duracionMs:dur,necesarioMs:necesario,clase:reloj?.clase??'C',confirmar,lote};}

// Órdenes al parar (las ejecuta el integrador). R1: además de retirar lo encolado, el emisor debe OLVIDAR estas operaciones para que
// su resincronización no las reenvíe tras una reconexión (orden propuesta, inexistente en RC1).
export function efectosDeParada(libro){const r=[];for(const o of libro.ops.values()){if(o.estado!=='encolada'&&o.estado!=='planificada')continue;
 const forma=o.v[0]>=3&&o.v[0]<=8;r.push({orden:'cancel-pending',...(forma?{actionId:o.ref}:{sourceStrokeId:o.ref})});}
 // Todas, también las escritas: si alguna faltara en la lista tras reconectar, la resincronización la reenviaría por su cuenta.
 const olvidar=[...libro.ops.values()].filter(o=>o.idGartic!=null).map(o=>o.idGartic);
 if(olvidar.length)r.push({orden:'olvidar-intencion',ids:olvidar,requiere:'R1 (cambio en el emisor, no autorizado)'});return r;}
