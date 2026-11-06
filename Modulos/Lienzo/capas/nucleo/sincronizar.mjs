// Núcleo de capas (experimental, puro) · Puente entre el libro de publicación y el documento: marcar lo publicado, separar lo que no
// llegó a enviarse (solo con confirmación) y cerrar el turno. Nada de esto transmite ni reintenta.
const copia=x=>JSON.parse(JSON.stringify(x));
// Tras cerrar un plan: las entradas escritas o verificadas pasan a publicadas (bloqueadas) y la capa queda «publicada» si todo su
// contenido efectivo lo está, o «parcial» si no.
export function aplicarResultado(doc,libro,plan){const porCapa=new Map();for(const o of plan.ops)(porCapa.get(o.capa)||porCapa.set(o.capa,[]).get(o.capa)).push(o.local);
 for(const [id,locales] of porCapa){const c=doc.capa(id);let todas=true;
  for(const e of c.historial){if(!locales.includes(e.local))continue;const st=libro.estadoDe(e.local);if(st==='escrita'||st==='verificada'){e.publicada=true;e.idGartic=libro.ops.get(e.local).idGartic;}else todas=false;}
  if(c.estado==='pendiente')doc.transicion(id,'publicando');doc.transicion(id,todas&&doc.efectivas(c).every(e=>e.publicada||!e.v)?'publicada':'parcial');}}
// «Separar lo no enviado»: las operaciones cancelada/no_enviada/ausente de una capa parcial pasan a una capa NUEVA editable, encima de
// todo; la capa original se queda solo con lo publicado. Las inciertas, parciales o distintas no se mueven (no se sabe qué hay en el servidor).
export function separarNoEnviado(doc,libro,capaId,{confirmado=false}={}){if(!confirmado)throw Error('Separar exige confirmación del usuario');
 const c=doc.capa(capaId);if(c.estado!=='parcial')throw Error('Solo se separa una capa parcial');const libres=new Set(libro.restoPublicable());
 const mover=c.historial.filter(e=>e.v&&!e.publicada&&libres.has(e.local)),dudosas=c.historial.filter(e=>e.v&&!e.publicada&&!libres.has(e.local));
 if(dudosas.length)throw Error(`${dudosas.length} operaciones en estado incierto o parcial: concilia con el servidor antes de separar`);
 libro.liberar(mover.map(e=>e.local),{confirmado:true});
 const n=doc.crear(c.nombre+' (no enviado)');for(const e of mover)doc.dibujar(n,copia(e.v));
 c.historial=c.historial.filter(e=>!mover.includes(e));c.rehacer=[];doc.transicion(capaId,'publicada');return n;}
// Fin del turno: lo local pasa a borrador (exportable, nunca se publica en otro turno), lo que se estaba publicando queda parcial y lo
// publicado se archiva.
export function cerrarTurno(doc){for(const c of doc.capas){if(c.estado==='editable'||c.estado==='pendiente')c.estado='borrador';else if(c.estado==='publicando')c.estado='parcial';else if(c.estado==='publicada')c.estado='archivada';}}
