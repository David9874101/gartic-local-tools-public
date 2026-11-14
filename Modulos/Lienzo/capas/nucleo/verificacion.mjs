// Núcleo de capas · Verificación de una publicación con lo que Gartic YA entrega (2026-11-14): la lista del turno (estado del servidor
// tras reconectar o recargar, ya conciliada en el libro) y las páginas del álbum (evento 9, capturadas de forma pasiva por el emisor).
// Funciones puras y sin efectos: no envían nada, no modifican el libro ni el documento.
// Tres estados distintos que nunca se mezclan:
//  · socket: escrita en el socket (transporte). No prueba que el servidor la guardara.
//  · lista:  confirmada en la lista del turno del servidor (conciliación por id y contenido, EXP9).
//  · album:  comparada con la página del álbum: cantidad, orden, contenido, ausentes, duplicadas y ajenas (por id y contenido).
// Sin evidencia: «no-verificable» con su motivo, nunca un aprobado.
import {huellaListaServidor} from './libro.mjs';
const sinId=v=>JSON.stringify([v[0],...v.slice(2)]);
// Lo que se publicó, según el libro exportado: las operaciones que salieron al socket (con su id de Gartic), en el orden de los ids,
// asociadas a la instantánea (composición) y al plan exacto que las originó.
export function esperadoDeLibro(lb){if(!lb||typeof lb!=='object'||!Array.isArray(lb.ops))return null;
 const salidas=lb.ops.filter(o=>Number.isInteger(o.idGartic)&&Array.isArray(o.v)&&!['planificada','encolada','cancelada','no_enviada'].includes(o.estado)).sort((a,b)=>a.idGartic-b.idGartic);
 const comp=(lb.composiciones||[]).at(-1)||null,estados={};for(const o of lb.ops)estados[o.estado]=(estados[o.estado]||0)+1;
 const ops=salidas.map(o=>{const v=o.v.slice();v[1]=o.idGartic;return v;});
 // Composición COMPLETA (EXP15, D3): todas las operaciones de su plan CONGELADO constan en el libro y salieron al socket. Liberar el
 // sufijo pendiente (reanudación) las quita del libro, pero el plan sigue teniéndolas: nunca rebaja el total.
 const salioLocal=new Set(salidas.map(o=>o.local)),locales=Array.isArray(comp?.locales)?comp.locales:[],pendientesPlan=comp?locales.filter(l=>!salioLocal.has(l)).length+Math.max(0,(comp.total||0)-locales.length):0;
 return {turno:lb.turno??null,composicion:comp?{id:comp.id,total:comp.total,huellaPlan:huellaListaServidor((comp.items||[]).map(v=>JSON.parse(sinId(v)))),pendientes:pendientesPlan,completa:pendientesPlan===0}:null,
  ids:ops.map(v=>v[1]),ops,huella:huellaListaServidor(ops.map(v=>JSON.parse(sinId(v)))),total:lb.ops.length,estados};}
// Compara lo publicado con una lista del servidor (página del álbum o lista del turno). Asociación por id; el contenido se compara sin id.
export function compararLista(esp,lista,{max=10}={}){
 if(!esp||!esp.ops.length)return {estado:'no-verificable',motivo:'no hay operaciones publicadas que comprobar'};
 if(!Array.isArray(lista))return {estado:'no-verificable',motivo:'no hay lista del servidor'};
 const porId=new Map();for(const [i,v] of lista.entries()){if(!Array.isArray(v)||!Number.isInteger(v[1]))continue;const a=porId.get(v[1]);if(a)a.push(i);else porId.set(v[1],[i]);}
 const esperados=new Set(esp.ids);let presentes=0;const faltan=[],distintas=[],duplicadas=[],pos=[];
 for(const v of esp.ops){const k=porId.get(v[1]);if(!k){faltan.push(v[1]);continue;}presentes++;if(k.length>1)duplicadas.push(v[1]);pos.push(k[0]);if(sinId(lista[k[0]])!==sinId(v))distintas.push(v[1]);}
 if(!presentes)return {estado:'no-verificable',motivo:'la lista no contiene ninguna operación de esta publicación',recibidas:lista.length,esperadas:esp.ops.length};
 const ajenas=lista.filter(v=>Array.isArray(v)&&!esperados.has(v[1])).length;
 let desorden=0;for(let i=1;i<pos.length;i++)if(pos[i]<pos[i-1])desorden++;
 const sub=esp.ops.filter(v=>porId.has(v[1])).map(v=>JSON.parse(sinId(lista[porId.get(v[1])[0]])));
 const ok=!faltan.length&&!distintas.length&&!duplicadas.length&&!ajenas&&!desorden&&lista.length===esp.ops.length;
 return {estado:ok?'coincide':'difiere',esperadas:esp.ops.length,recibidas:lista.length,presentes,faltan:faltan.length,distintas:distintas.length,duplicadas:duplicadas.length,ajenas,desorden,
  huellaEsperada:esp.huella,huellaRecibida:huellaListaServidor(sub),ejemplos:{faltan:faltan.slice(0,max),distintas:distintas.slice(0,max),duplicadas:duplicadas.slice(0,max)}};}
// Página del álbum que corresponde a la publicación: la que contiene más ids publicados (en partidas de varios jugadores el orden de
// las páginas no basta; la asociación es por id). Sin ninguna coincidencia: null («no verificable»).
export function paginaDe(esp,paginas){if(!esp||!Array.isArray(paginas))return null;const ids=new Set(esp.ids);let mejor=null,n=0;
 for(const [i,p] of paginas.entries()){if(!p||!Array.isArray(p.ops))continue;let k=0;for(const v of p.ops)if(ids.has(v[1]))k++;if(k>n){n=k;mejor={indice:i,coincidentes:k,pagina:p};}}return mejor;}
// Estado de verificación completo y compacto (hashes, conteos y diferencias; sin listas). rgba: resultado de la comparación de píxeles del
// documento oculto, si se hizo ({canales,px,max}) o null.
export function verificarPublicacion(lb,{paginas=null,rgba=null}={}){const esp=esperadoDeLibro(lb);
 if(!esp||!esp.ops.length)return {publicacion:null,socket:{estado:'no-verificable',motivo:'no hay operaciones publicadas en el libro'},lista:{estado:'no-verificable',motivo:'nada publicado'},album:{estado:'no-verificable',motivo:'nada publicado'},rgba:{estado:'no-verificable',motivo:'nada publicado'},veredicto:'no-verificable'};
 const e=esp.estados,escritas=(e.escrita||0)+(e.verificada||0)+(e.parcial||0)+(e.incierta||0),verificadas=e.verificada||0;
 // Completo solo si salió todo lo del libro Y, si hay composición, todo su plan congelado (D3: un sufijo liberado sigue pendiente).
 const pendPlan=esp.composicion?esp.composicion.pendientes:0,socket={estado:escritas===esp.total&&pendPlan===0?'escrito':'parcial',escritas,total:esp.total+(esp.composicion&&esp.total<esp.composicion.total?esp.composicion.total-esp.total:0),...(pendPlan?{pendientesDelPlan:pendPlan}:{})};
 const lista=verificadas===esp.total?{estado:'confirmado',confirmadas:verificadas,total:esp.total}:verificadas>0?{estado:'parcial',confirmadas:verificadas,total:esp.total,motivo:'solo parte de la publicación consta en la lista del turno recibida'}:{estado:'no-verificable',confirmadas:0,total:esp.total,motivo:'no se ha recibido la lista del turno del servidor después de publicar (solo llega al reconectar o recargar)'};
 const pg=paginaDe(esp,paginas);let album,r;
 if(!Array.isArray(paginas)||!paginas.length)album={estado:'no-verificable',motivo:'no se ha recibido ninguna página del álbum (evento 9)'};
 else if(!pg)album={estado:'no-verificable',motivo:'ninguna página del álbum recibida contiene operaciones de esta publicación',paginas:paginas.length};
 else{const c=compararLista(esp,pg.pagina.ops),om=pg.pagina.omitidas||0;album={...c,pagina:pg.indice,omitidasPorElCanal:om};
  // Elementos de la página que el canal no pudo leer (no son operaciones de dibujo válidas): lo leído puede coincidir, pero la página
  // ENTERA no se ha comprobado. Nunca un aprobado: «no-verificable» (si ya difiere, se mantiene «difiere»).
  if(album.estado==='coincide'&&om>0)album={...album,estado:'no-verificable',motivo:`la página del álbum trae ${om} elemento(s) que no se pudieron leer: no se puede comprobar entera`};
  if(pg.pagina.overflow)album={estado:'no-verificable',motivo:'página del álbum demasiado grande para copiarla'};}
 if(album.estado!=='coincide'&&album.estado!=='difiere')r={estado:'no-verificable',motivo:'sin página del álbum asociada'};
 else if(!rgba)r={estado:'no-verificable',motivo:'comparación de píxeles pendiente o no disponible'};
 else if(rgba.error)r={estado:'no-verificable',motivo:'comparación de píxeles: '+rgba.error};
 else r={estado:rgba.canales===0?'identico':'difiere',canales:rgba.canales,px:rgba.px,max:rgba.max,W:rgba.W,H:rgba.H};
 // Veredicto global (EXP15): «verificada» SOLO si todo lo publicado salió (socket completo), el álbum coincide y los píxeles son idénticos.
 // Una publicación incompleta (interrumpida y no reanudada) nunca se declara verificada, aunque lo que salió coincida.
 const veredicto=socket.estado!=='escrito'?'parcial':album.estado==='difiere'||r.estado==='difiere'?'difiere':album.estado==='coincide'&&r.estado==='identico'?'verificada':'no-verificable';
 return {publicacion:{turno:esp.turno,composicion:esp.composicion,ids:esp.ids.length?[esp.ids[0],esp.ids.at(-1)]:null,huella:esp.huella},socket,lista,album,rgba:r,veredicto};}
