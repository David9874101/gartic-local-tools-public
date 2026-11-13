// Núcleo de capas · Estado temporal del turno (LIMITADO_CONFIRMADO / ILIMITADO_CONFIRMADO / DESCONOCIDO) y obediencia al ajuste de envío
// automático (2026-11-13): sin el ajuste, ninguna decisión de la política inicia un envío sin una orden explícita.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {restante,estadoTemporal,RELOJ_DETENIDO} from '../../Modulos/Lienzo/capas/nucleo/reloj.mjs';
import {estadoEnvio} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';import {instantanea} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';
import {ok,P,B,recta} from './comun.mjs';
const T=5,B300=restante({speed:1,pantalla:'dibujo',turnNum:T,inicioMs:0,origen:'evento',ahoraMs:10000});
console.log('— estado temporal');
ok('T1 cuenta atrás conocida (LENTO, en solitario): LIMITADO_CONFIRMADO con el mismo reloj',estadoTemporal({reloj:B300,speed:1,bloqueado:false}).estado==='LIMITADO_CONFIRMADO'&&estadoTemporal({reloj:B300,speed:1,bloqueado:null}).reloj===B300);
ok('T2 reloj detenido visible, velocidad 7 (OBRA MAESTRA): ILIMITADO_CONFIRMADO, clase I sin milisegundos',(t=>t.estado==='ILIMITADO_CONFIRMADO'&&t.reloj.clase==='I'&&t.reloj.ms===null)(estadoTemporal({speed:7,bloqueado:true})));
ok('T3 reloj detenido visible con velocidad no observada: ILIMITADO_CONFIRMADO (la señal es del propio cliente de Gartic)',estadoTemporal({speed:null,bloqueado:true}).estado==='ILIMITADO_CONFIRMADO');
ok('T4 detenido pero en multijugador: DESCONOCIDO',estadoTemporal({speed:7,bloqueado:true,multijugador:true}).estado==='DESCONOCIDO');
ok('T5 reloj detenido con velocidad RÁPIDO (contradicción): DESCONOCIDO',estadoTemporal({speed:3,bloqueado:true,reloj:B300}).estado==='DESCONOCIDO');
ok('T6 velocidad 4/6/7 con el reloj ya en marcha o sin ver el reloj: DESCONOCIDO (no se estima r/4 desde el inicio del turno)',RELOJ_DETENIDO.every(s=>estadoTemporal({speed:s,bloqueado:false,reloj:{clase:'B',ms:30000}}).estado==='DESCONOCIDO'&&estadoTemporal({speed:s,bloqueado:null,reloj:{clase:'B',ms:30000}}).estado==='DESCONOCIDO'));
ok('T7 sin datos: DESCONOCIDO, clase C',(t=>t.estado==='DESCONOCIDO'&&t.reloj.clase==='C')(estadoTemporal({})));
console.log('— composición y estado temporal');
const base=()=>{const d=new Documento({turno:T}),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,P('#2040E0',30,10,recta(700,100,700,600)));d.dibujar(b,B(36,recta(500,300,900,300)));return {d,a,b};};
const listo=s=>({snapshot:s.huella,estado:'lista',operaciones:40,duracionMs:39*138,fidelidad:{dentroDeZona:{px:0,max:0}}});
const I=estadoTemporal({speed:7,bloqueado:true}).reloj,C=estadoTemporal({}).reloj;
{const {d}=base(),l=new Libro({turno:T}),s=instantanea(d),e=(o)=>estadoEnvio({doc:d,libro:l,usarComposicion:true,composicion:listo(s),...o});
 const a1=e({reloj:I,automatico:true});ok('T8 ILIMITADO + automático: no se envía solo (no hay plazo), y se ofrece «Enviar ahora»',!a1.accion&&a1.estado==='local'&&!a1.sinReloj&&!a1.noCabe&&a1.ilimitado,a1.motivo);
 const a2=e({reloj:I,automatico:false,forzar:true});ok('T9 ILIMITADO + «Enviar ahora»: envía la composición sin contador de segundos',a2.accion?.tipo==='enviar-composicion'&&a2.accion.snapshot===s.huella,a2.motivo);
 const a3=e({reloj:C,automatico:true,forzar:true});ok('T10 DESCONOCIDO: la composición sigue bloqueada aunque se pida',!a3.accion&&a3.sinReloj,a3.motivo);
 const a4=e({reloj:B300,automatico:false});ok('T11 LIMITADO con el automático desactivado: nada sale',!a4.accion&&/desactivado/.test(a4.motivo),a4.motivo);}
console.log('— capa en vivo y ajuste');
{const d=new Documento({turno:T}),a=d.crear('A'),l=new Libro({turno:T});d.dibujar(a,P('#E02020',10,10,recta(100,100,300,100)));const e1=d.capa(a).historial[0];e1.publicada=true;d.dibujar(a,P('#2020E0',10,10,recta(100,200,300,200)));
 const off=estadoEnvio({doc:d,libro:l,reloj:B300,automatico:false}),on=estadoEnvio({doc:d,libro:l,reloj:B300,automatico:true}),fz=estadoEnvio({doc:d,libro:l,reloj:C,automatico:false,forzar:true});
 ok('T12 capa en vivo con el automático desactivado: lo nuevo espera (sin acción)',!off.accion&&off.estado==='local'&&/capa en vivo/.test(off.motivo),off.motivo);
 ok('T13 con el automático activado: lo nuevo de la capa en vivo sale al momento (como antes)',on.accion?.tipo==='enviar'&&on.accion.motivo==='en-vivo',on.motivo);
 ok('T14 «Enviar ahora» en la capa en vivo: envío manual',fz.accion?.tipo==='enviar'&&fz.accion.motivo==='manual',fz.motivo);}
