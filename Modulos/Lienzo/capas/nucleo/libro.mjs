// Núcleo de capas (experimental, puro) · Libro de publicación persistente: estado de cada operación publicada o intentada, por turno.
// Estados por operación:
//  planificada → encolada (órdenes entregadas al emisor) → escrita (todas sus tramas escritas en el socket; NO es confirmación) |
//  cancelada (retirada de la cola antes de escribirse) | parcial (alguna trama escrita y otra no: solo M1) | no_enviada (nunca se
//  entregó) | incierta (entregada sin saber si llegó a escribirse: recarga, cierre o pérdida del registro) → tras conciliar con una
//  lista del servidor: verificada (está e idéntica) | distinta | ausente (no está en la lista).
// Garantías: una operación local solo puede estar en UN plan vivo; nunca se planifica de nuevo lo escrito, verificado, incierto o
// parcial; el libro jamás reenvía nada: «resto publicable» es una lista para que el usuario decida.
// Referencias (sourceStrokeId/actionId de origen): ÚNICAS y monótonas durante toda la vida de la página, nunca reutilizadas. El
// emisor de RC1 recuerda las canceladas (cancel-pending) sin borrarlas al cambiar de turno: reutilizar una referencia cancelaría la
// publicación nueva. El contador viaja con el libro exportado; el integrador debe compartirlo entre turnos.
// Política R1 (sin reenvío automático): toda escritura de una operación que el libro dio por cancelada, no enviada o ya escrita se
// registra como ANOMALÍA «escritura no solicitada» (p. ej. la resincronización de RC1 tras reconectar) y bloquea nuevas publicaciones.
// Composición (repintado multicapa, 2026-11-13): un plan cuyas operaciones NO son entradas del documento (locales sintéticos) y que
// representa a muchas entradas («cubre»). Se guarda el plan entero CONGELADO. Mientras exista, cada entrada cubierta tiene el estado
// AGREGADO de la composición (escrita solo si todas sus operaciones lo están): cuenta como enviada o intentada para la frontera, deshacer,
// vaciar y planificar. Solo se abre en un libro vacío; su continuación solo reabre lo que el libro liberó (sufijo no escrito).
const copia=x=>JSON.parse(JSON.stringify(x)),sinId=v=>{const w=copia(v);w[1]=0;return JSON.stringify(w);};
const FINALES=new Set(['escrita','verificada','distinta','ausente','cancelada','no_enviada','parcial','incierta']);
// Huella de una lista del servidor (FNV-1a 32 sobre su JSON exacto, ids incluidos): identifica el estado remoto del turno al empezar a
// publicar una composición, sin guardar ningún dato de sala.
export const huellaListaServidor=items=>{const s=JSON.stringify(items||[]);let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0')+':'+(items||[]).length;};
export class Libro{
 constructor({turno=null,sigRef=7000000}={}){this.turno=turno;this.sigRef=sigRef;this.planes=[];this.ops=new Map();this.anomalias=[];this.huellas=new Set();this.composiciones=[];this.cubiertas=new Map();}
 // Abre un plan (de planificador.planificar). Rechaza: otro turno, huella repetida, operaciones ya presentes en el libro o anomalías.
 abrir(plan){if(plan.turno!==this.turno)throw Error(`Plan del turno ${plan.turno} en el libro del turno ${this.turno}`);
  if(this.anomalias.length)throw Error('Hay anomalías sin resolver: no se publica');if(this.huellas.has(plan.huella))throw Error('Este plan ya se abrió en este turno');
  if(this.planes.some(p=>!p.cerrado))throw Error('Ya hay un plan en curso');
  for(const o of plan.ops)if(this.ops.has(o.local)||this.cubiertas.has(o.local))throw Error('La operación '+o.local+' ya está en el libro ('+this.estadoDe(o.local)+')');
  const pc=plan.composicion;let comp=null;
  if(pc){if(pc.turno!==this.turno)throw Error('Composición de otro turno');
   if(pc.continuacion){comp=this.composiciones.find(c=>c.id===pc.id);if(!comp)throw Error('Continuación de una composición inexistente');
    if(plan.ops.some(o=>!comp.locales.includes(o.local)||JSON.stringify(o.v)!==JSON.stringify(comp.items[comp.locales.indexOf(o.local)])))throw Error('La continuación no coincide con el plan congelado');}
   else{if(this.ops.size||this.planes.length||this.composiciones.length)throw Error('La composición solo se abre en un libro vacío (turno sin nada enviado)');
    if(!Array.isArray(pc.cubre)||!pc.cubre.length||plan.ops.length!==pc.total)throw Error('Composición incompleta');
    for(const l of pc.cubre)if(this.cubiertas.has(l))throw Error('Entrada cubierta dos veces: '+l);}}
  else if(plan.ops.some(o=>this.cubiertas.has(o.local)))throw Error('El plan contiene entradas de una composición');
  if(pc&&!pc.continuacion){comp={id:pc.id,turno:pc.turno,capa:plan.capas[0],total:pc.total,locales:plan.ops.map(o=>o.local),items:plan.ops.map(o=>copia(o.v)),cubre:[...pc.cubre],abierta:plan.huella,base:pc.base&&Number.isInteger(pc.base.n)&&typeof pc.base.huella==='string'?{n:pc.base.n,huella:pc.base.huella}:null,solitario:pc.solitario===true};
   this.composiciones.push(comp);for(const l of comp.cubre)this.cubiertas.set(l,comp.id);}
  const ref=this.sigRef;this.sigRef+=plan.ops.length;const p={huella:plan.huella,turno:plan.turno,abierto:true,cerrado:false,motivo:null,locales:plan.ops.map(o=>o.local)};
  plan.ops.forEach((o,k)=>this.ops.set(o.local,{local:o.local,capa:o.capa,v:copia(o.v),ref:ref+k,estado:'planificada',idGartic:null,paquetes:[],...(comp?{composicion:comp.id,indice:comp.locales.indexOf(o.local)}:{})}));
  this.huellas.add(plan.huella);this.planes.push(p);return p;}
 porRef(ref){for(const o of this.ops.values())if(o.ref===ref)return o;return null;}
 encolada(local){const o=this.ops.get(local);if(!o||o.estado!=='planificada')throw Error('No se puede encolar '+local);o.estado='encolada';}
 // Eventos de despacho del emisor ({stage,d,packetId,ref}). Escribir algo que el libro no esperaba es una anomalía (R1).
 despacho({stage,d,packetId,ref}){const o=this.porRef(ref);if(!o)return;
  if(stage==='scheduled'){if(o.estado!=='encolada'){this.anomalia(o,'trama programada fuera de su publicación');return;}o.paquetes.push({d,id:packetId,stage});o.idGartic=packetId;return;}
  if(stage==='written'&&['cancelada','no_enviada','escrita','verificada','incierta','parcial'].includes(o.estado)&&!o.paquetes.some(p=>p.stage==='scheduled'&&p.id===packetId&&p.d===d)){this.anomalia(o,'escritura no solicitada (posible reenvío automático del emisor)');return;}
  const p=o.paquetes.find(p=>p.stage==='scheduled'&&p.id===packetId&&p.d===d)||o.paquetes.find(p=>p.stage==='scheduled'&&p.id===packetId);if(p)p.stage=stage;
  this.recalcular(o);}
 recalcular(o){if(!['encolada','escrita','parcial','cancelada'].includes(o.estado))return;const P=o.paquetes,w=P.filter(p=>p.stage==='written').length,c=P.filter(p=>p.stage==='cancelled'||p.stage==='error').length,pend=P.filter(p=>p.stage==='scheduled').length;
  o.estado=pend?'encolada':w&&c?'parcial':w?'escrita':c?'cancelada':o.estado;}
 anomalia(o,motivo){this.anomalias.push({local:o.local,ref:o.ref,idGartic:o.idGartic,estado:o.estado,motivo});}
 // Cierre de un plan con información completa (la cola respondió) o sin ella (sinInfo: recarga, cierre, pérdida del registro).
 cerrar(motivo=null,{sinInfo=false}={}){const p=this.planes.find(p=>!p.cerrado);if(!p)return null;p.cerrado=true;p.motivo=motivo;
  for(const l of p.locales){const o=this.ops.get(l);if(o.estado==='planificada')o.estado='no_enviada';else if(o.estado==='encolada'&&sinInfo)o.estado='incierta';
   else if(o.estado==='encolada')o.estado=o.paquetes.some(x=>x.stage==='written')?'parcial':'incierta';}
  return this.resumen(p);}
 // Conciliación con una lista del servidor (estado al reconectar o página del álbum). Nunca cambia nada en el servidor.
 conciliar(lista){const pos=new Map();(lista||[]).forEach(v=>{if(Array.isArray(v)){const a=pos.get(v[1])||[];a.push(v);pos.set(v[1],a);}});
  for(const o of this.ops.values()){if(o.idGartic==null||!FINALES.has(o.estado)&&o.estado!=='encolada')continue;const en=pos.get(o.idGartic)||[];
   if(en.length>1){this.anomalia(o,'duplicada en la lista del servidor');continue;}
   if(['escrita','incierta','verificada','distinta','ausente','parcial','cancelada','no_enviada'].includes(o.estado)){
    if(!en.length){if(['escrita','incierta','verificada','parcial'].includes(o.estado))o.estado='ausente';continue;}
    if(o.estado==='cancelada'||o.estado==='no_enviada'){this.anomalia(o,'presente en el servidor aunque se canceló (reenvío ajeno al plan)');continue;}
    o.estado=sinId(en[0])===sinId(o.v)?'verificada':'distinta';}}
  return this.resumen();}
 // Lo que el usuario PODRÍA volver a publicar (decisión explícita): nunca lo escrito, verificado, incierto, parcial ni distinto.
 restoPublicable(){return [...this.ops.values()].filter(o=>o.estado==='cancelada'||o.estado==='no_enviada'||o.estado==='ausente').map(o=>o.local);}
 // Para reabrir esas operaciones en un plan nuevo se retiran del libro (quedan en la capa como locales). Requiere confirmación.
 // Recuperación EXACTA de una composición interrumpida (tras recargar o reiniciar), con la lista del turno tal como la devuelve el
 // SERVIDOR (no el modelo local). La lista debe empezar EXACTAMENTE por el estado remoto que había al empezar (base: misma huella) y seguir
 // con un PREFIJO del plan congelado, en orden y con el mismo contenido (salvo el id, que asigna el emisor), sin nada más y con ids únicos
 // y coherentes con los anotados. Entonces el prefijo queda «verificada» (con su id) y el resto «ausente» (no está en el servidor: se puede
 // volver a publicar sin duplicar). Cualquier otra cosa no toca el libro y devuelve el motivo. Nada se decide por un contador local.
 reconciliarComposicion(id,lista){const c=this.composiciones.find(x=>x.id===id),no=motivo=>({ok:false,motivo});
  if(!c)return no('composición inexistente');if(!c.base)return no('la publicación no registró el estado del servidor al empezar: no se puede comprobar por contenido');
  if(!Array.isArray(lista)||lista.some(v=>!Array.isArray(v)||!Number.isInteger(v[0])||!Number.isInteger(v[1])))return no('lista del servidor ausente o inválida');
  if(lista.length<c.base.n||huellaListaServidor(lista.slice(0,c.base.n))!==c.base.huella)return no('la lista del servidor no empieza como cuando se empezó a publicar (otro turno, otra sala o cambios remotos)');
  const g=lista.slice(c.base.n);if(g.length>c.items.length)return no(`el servidor tiene ${g.length} operaciones nuevas y el plan solo ${c.items.length}`);
  for(let i=0;i<g.length;i++)if(sinId(g[i])!==sinId(c.items[i]))return no(`la operación ${i+1} del servidor no coincide con la ${i+1}.ª del plan (contenido, orden o trazo incompleto)`);
  const ids=g.map(v=>v[1]);if(new Set(ids).size!==ids.length)return no('ids repetidos en la lista del servidor');
  for(let i=0;i<g.length;i++){const o=this.ops.get(c.locales[i]);if(o?.idGartic!=null&&o.idGartic!==ids[i])return no(`la operación ${i+1} tiene en el servidor un id distinto del anotado`);}
  for(let i=0;i<c.locales.length;i++){const o=this.ops.get(c.locales[i]);if(!o)continue;if(i<g.length){o.estado='verificada';o.idGartic=ids[i];}else o.estado='ausente';}
  return {ok:true,confirmadas:g.length,total:c.items.length,pendientes:c.items.length-g.length};}
 liberar(locales,{confirmado=false}={}){if(!confirmado)throw Error('Liberar operaciones exige confirmación del usuario');const ok=new Set(this.restoPublicable());
  for(const l of locales){if(!ok.has(l))throw Error('La operación '+l+' no se puede volver a publicar ('+this.ops.get(l)?.estado+')');this.ops.delete(l);}}
 estadoDe(local){const o=this.ops.get(local);if(o)return o.estado;const c=this.cubiertas.get(local);return c?this.estadoComposicion(c):null;}
 // Estado agregado de una composición (las operaciones liberadas para continuar cuentan como pendientes).
 estadoComposicion(id){const c=this.composiciones.find(x=>x.id===id);if(!c)return null;const e=c.locales.map(l=>this.ops.get(l)?.estado??'liberada');
  if(e.every(x=>x==='verificada'))return 'verificada';if(e.every(x=>x==='escrita'||x==='verificada'))return 'escrita';
  if(e.some(x=>x==='planificada'||x==='encolada'))return 'encolada';if(e.some(x=>x==='incierta'))return 'incierta';return 'parcial';}
 // La composición sin terminar (alguna operación no escrita): solo puede haber una por libro.
 composicionActiva(){return this.composiciones.find(c=>!['escrita','verificada'].includes(this.estadoComposicion(c.id)))||null;}
 resumenComposicion(id){const c=this.composiciones.find(x=>x.id===id);if(!c)return null;const r={};for(const l of c.locales){const e=this.ops.get(l)?.estado??'liberada';r[e]=(r[e]||0)+1;}
  return {id:c.id,total:c.total,cubre:c.cubre.length,estado:this.estadoComposicion(c.id),estados:r,ids:c.locales.map(l=>this.ops.get(l)?.idGartic??null)};}
 resumen(p=null){const ls=p?p.locales:[...this.ops.keys()],r={};for(const l of ls){const e=this.ops.get(l)?.estado;if(e)r[e]=(r[e]||0)+1;}return {estados:r,anomalias:this.anomalias.length,motivo:p?.motivo??null};}
 exportar(){return copia({schema:'glt-libro-capas-v1',turno:this.turno,sigRef:this.sigRef,planes:this.planes,ops:[...this.ops.values()],anomalias:this.anomalias,huellas:[...this.huellas],...(this.composiciones.length?{composiciones:this.composiciones}:{})});}
 // Al restaurar (recarga), lo que estaba encolado pasa a «incierta»: no se sabe si se escribió. Nunca se reenvía por ello.
 static importar(j){if(j?.schema!=='glt-libro-capas-v1')throw Error('Libro inválido');const l=new Libro({turno:j.turno,sigRef:Number.isInteger(j.sigRef)?j.sigRef:7000000});l.planes=copia(j.planes);l.anomalias=copia(j.anomalias||[]);l.huellas=new Set(j.huellas||[]);
  // Un plan guardado A MITAD de su envío (marca enCurso del integrador) no es una foto del instante de la recarga: lo que constaba
  // «planificada» pudo escribirse después del último guardado. Entonces pasa a «incierta» (nunca se reenvía sin conciliar), no a «no_enviada».
  const aMitad=(j.planes||[]).some(p=>!p.cerrado&&p.enCurso);
  for(const o of j.ops||[])l.ops.set(o.local,{...copia(o),estado:o.estado==='encolada'?'incierta':o.estado==='planificada'?(aMitad?'incierta':'no_enviada'):o.estado});
  for(const p of l.planes)if(!p.cerrado){p.cerrado=true;p.motivo='restaurado tras recarga';}
  for(const c of j.composiciones||[]){if(!c||typeof c.id!=='string'||!Array.isArray(c.locales)||!Array.isArray(c.items)||!Array.isArray(c.cubre)||c.locales.length!==c.items.length)throw Error('Libro inválido: composición');
   l.composiciones.push(copia(c));for(const x of c.cubre)l.cubiertas.set(x,c.id);}
  return l;}
}
