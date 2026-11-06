// Núcleo de capas · Interrupciones durante una publicación (cola simulada): fin de turno antes, entre y durante operaciones, pérdida
// de socket, cancelación y reconexión con y sin la política R1. Criterio: nunca reenvío ni duplicado por parte del núcleo; todo
// reenvío ajeno (resincronización del emisor) se detecta como anomalía y bloquea nuevas publicaciones.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {planificar,decidir,efectosDeParada} from '../../Modulos/Lienzo/capas/nucleo/planificador.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';import {restante} from '../../Modulos/Lienzo/capas/nucleo/reloj.mjs';
import {aplicarResultado} from '../../Modulos/Lienzo/capas/nucleo/sincronizar.mjs';import {ok,P,F,recta,ColaSimulada,publicar} from './comun.mjs';
const doc=(n=10)=>{const d=new Documento({turno:1}),a=d.crear('A'),b=d.crear('B');for(let i=0;i<n;i++)d.dibujar(i<n/2?a:b,i%3?P('#'+(i*1234567%0xFFFFFF).toString(16).padStart(6,'0').toUpperCase(),3+i,10,recta(20+i*100,50,60+i*100,500)):F(4,'#202020',4,10,20+i*100,600,80+i*100,700));return {d,a,b};};
const preparar=({mergeCreate=true,r1=false}={})=>{const {d,a,b}=doc(),L=new Libro({turno:1}),cola=new ColaSimulada({mergeCreate,r1,alDespacho:e=>L.despacho(e)}),plan=planificar(d,{hasta:b});return {d,a,b,L,cola,plan};};
const dup=c=>{const ids=c.servidor.map(v=>v[1]);return ids.length-new Set(ids).size;};

console.log('— antes del primer trazo');
{const {L,cola,plan}=preparar();cola.cambioTurno();const dec=decidir({plan,estado:cola.status(),reloj:restante({speed:3,inicioMs:0,ahoraMs:0,origen:'evento'}),libro:L,turnoMs:75000});
 ok('I1 el turno cambió entre planificar y publicar: no se publica',!dec.permitido&&dec.motivos.some(m=>/turno/.test(m))&&cola.wire.length===0,dec.motivos);
 const L2=new Libro({turno:2});let err='';try{L2.abrir(plan);}catch(e){err=e.message;}ok('I2 el libro del turno nuevo rechaza un plan del anterior',/turno/.test(err),err);}

console.log('— entre trazos');
{const {L,cola,plan}=preparar();let n=0;const r=publicar({plan,libro:L,cola,efectos:efectosDeParada,parar:()=>{if(cola.wire.length>=4&&n++===0){cola.cambioTurno();}return cola.turno!==1?'cambio de turno':null;}});
 ok('I3 fin de turno tras 4 escritas: 4 escritas, el resto cancelado o no enviado, sin duplicados',r.estados.escrita===4&&(r.estados.cancelada||0)+(r.estados.no_enviada||0)===6&&dup(cola)===0,r);
 ok('I4 nada se escribe tras la parada',cola.wire.length===4);}

console.log('— durante una operación');
{const {L,cola,plan}=preparar({mergeCreate:false});const r=publicar({plan,libro:L,cola,efectos:efectosDeParada,parar:()=>{const o=[...L.ops.values()].find(o=>o.v[0]===1&&o.paquetes.some(p=>p.d===1&&p.stage==='written')&&o.paquetes.some(p=>p.d===3&&p.stage==='scheduled'));if(o&&cola.turno===1)cola.cambioTurno();return cola.turno!==1?'cambio de turno':null;}});
 ok('I5 M1: el pincel cortado entre su d:1 y su d:3 queda «parcial»',r.estados.parcial===1,r);
 ok('I6 «parcial» nunca entra en lo que se puede volver a publicar',!L.restoPublicable().some(l=>L.estadoDe(l)==='parcial'));
 const {L:L2,cola:c2,plan:p2}=preparar({mergeCreate:true});const r2=publicar({plan:p2,libro:L2,cola:c2,efectos:efectosDeParada,parar:()=>{if(c2.wire.length>=3&&c2.turno===1)c2.cambioTurno();return c2.turno!==1?'cambio de turno':null;}});
 ok('I7 M2: nunca hay operaciones parciales',!r2.estados.parcial,r2);}

console.log('— cancelación de cola y pérdida de socket');
{const {L,cola,plan}=preparar();const r=publicar({plan,libro:L,cola,efectos:efectosDeParada,parar:()=>cola.wire.length>=5?'cancelado por el usuario':null});
 ok('I8 cancelación: retira lo encolado, sin escrituras posteriores',r.motivo==='cancelado por el usuario'&&cola.wire.length===5&&(r.estados.cancelada||0)+(r.estados.no_enviada||0)===5,r);
 const e=efectosDeParada(L);ok('I9 efectos de parada: incluye «olvidar» de todas las operaciones con id (R1)',e.some(x=>x.orden==='olvidar-intencion'&&x.ids.length>=5));}

console.log('— reconexión sin R1 (comportamiento de RC1: S5c en el simulador con la extensión real)');
// a) Parada SIN retirar lo encolado (como S5c): la resincronización reenvía sola lo que faltaba.
{const {d,L,cola,plan}=preparar();publicar({plan,libro:L,cola,efectos:()=>[],parar:()=>{if(cola.wire.length>=4&&cola.socket)cola.cortarSocket();return cola.socket?null:'socket perdido';}});
 const antes=cola.wire.length,rs=cola.reconectar();cola.vaciar();const reenv=cola.wire.length-antes;
 ok('I10 sin cancel-pending ni R1, la resincronización reenvía sola',rs.estado==='resending'&&reenv>0,{resync:rs.estado,reenviadas:reenv});
 ok('I11 el libro lo detecta como anomalía (escritura no solicitada)',L.anomalias.some(a=>/no solicitada|fuera de su publicación/.test(a.motivo)),{anomalias:L.anomalias.length});
 ok('I12 con anomalías no se permite publicar nada más',!decidir({plan:planificar(d,{hasta:d.capas[1].id}),estado:cola.status(),reloj:restante({speed:3,inicioMs:0,ahoraMs:0,origen:'evento'}),libro:L,turnoMs:75000}).permitido);
 ok('I13 aun así, ninguna operación queda duplicada en el servidor',dup(cola)===0);}
// b) Parada CON cancel-pending: RC1 descarta en el despacho su propio reenvío de una referencia cancelada (cancelledStrokes/Actions).
{const {L,cola,plan}=preparar();publicar({plan,libro:L,cola,efectos:efectosDeParada,parar:()=>{if(cola.wire.length>=4&&cola.socket)cola.cortarSocket();return cola.socket?null:'socket perdido';}});
 const antes=cola.wire.length,rs=cola.reconectar();cola.vaciar();
 ok('I13b con cancel-pending, el reenvío de RC1 se programa pero se descarta (0 escrituras); el libro registra el intento',cola.wire.length===antes&&(rs.estado!=='resending'||L.anomalias.some(a=>/fuera de su publicación/.test(a.motivo))),{resync:rs.estado,escrituras:cola.wire.length-antes,anomalias:L.anomalias.length});}

console.log('— reconexión con R1 (política propuesta)');
{const {L,cola,plan}=preparar({r1:true});publicar({plan,libro:L,cola,efectos:efectosDeParada,parar:()=>{if(cola.wire.length>=4&&cola.socket)cola.cortarSocket();return cola.socket?null:'socket perdido';}});
 const antes=cola.wire.length,rs=cola.reconectar();cola.vaciar();
 ok('I14 con R1 nada se reenvía tras reconectar y no hay anomalías',cola.wire.length===antes&&L.anomalias.length===0,{resync:rs.estado});
 L.conciliar(cola.servidor);const r=L.resumen();ok('I15 tras conciliar: 4 verificadas y el resto queda para decisión del usuario',r.estados.verificada===4&&L.restoPublicable().length===6,r);}
