// Núcleo de capas · Estados inciertos: recarga o cierre a mitad de una publicación, conciliación con la lista del servidor y
// decisiones que exigen confirmación. Nada se reenvía por estar en duda.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {planificar,efectosDeParada} from '../../Modulos/Lienzo/capas/nucleo/planificador.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {ok,lanza,P,recta,ColaSimulada,eventos} from './comun.mjs';
const prep=()=>{const d=new Documento({turno:1}),a=d.crear('A');for(let i=0;i<8;i++)d.dibujar(a,P('#202020',4+i,10,recta(20+i*150,50,90+i*150,600)));const L=new Libro({turno:1}),cola=new ColaSimulada({alDespacho:e=>L.despacho(e)}),plan=planificar(d,{hasta:a});return {d,a,L,cola,plan};};

console.log('— recarga a mitad de la publicación');
// Guardado A MITAD del envío (marca enCurso del integrador, 2026-11-13): el guardado es anterior a la recarga, así que lo «planificado»
// pudo escribirse después. Debe quedar incierto, nunca «no_enviada» (que se reenviaría y duplicaría).
{const {L,cola,plan}=prep();L.abrir(plan);L.planes.at(-1).enCurso=true;
 plan.ops.slice(0,3).forEach(o=>{const e=L.ops.get(o.local);L.encolada(o.local);for(const ev of eventos(o.v,e.ref))cola.event(ev);});cola.paso();cola.paso();
 const R=Libro.importar(JSON.parse(JSON.stringify(L.exportar()))),st=R.resumen().estados;
 ok('U0 plan guardado a mitad de su envío: lo escrito sigue escrito; lo encolado y lo planificado pasan a «incierta» (nada a «no_enviada»)',st.escrita===2&&st.incierta===6&&!st.no_enviada,st);
 ok('U0b y nada de ello es publicable sin conciliar',R.restoPublicable().length===0);}
{const {L,cola,plan}=prep();L.abrir(plan);
 // Se entregan 5 operaciones a la cola y se escriben 3; la página se recarga (el registro de la cola se pierde).
 plan.ops.slice(0,5).forEach(o=>{const e=L.ops.get(o.local);L.encolada(o.local);for(const ev of eventos(o.v,e.ref))cola.event(ev);});cola.paso();cola.paso();cola.paso();
 const j=JSON.parse(JSON.stringify(L.exportar())),R=Libro.importar(j),st=R.resumen().estados;
 ok('U1 tras recargar: lo escrito sigue escrito; lo encolado pasa a «incierta»; lo no entregado, a «no_enviada»',st.escrita===3&&st.incierta===2&&st.no_enviada===3,st);
 ok('U2 lo incierto no se puede volver a publicar sin conciliar',!R.restoPublicable().some(l=>R.estadoDe(l)==='incierta')&&R.restoPublicable().length===3);
 ok('U3 liberar lo incierto se rechaza aunque se confirme',lanza(()=>R.liberar([plan.ops[3].local],{confirmado:true})));
 // El servidor (estado al reconectar) contiene las 3 escritas y UNA de las inciertas (llegó a escribirse antes de recargar).
 cola.paso();const lista=cola.servidor.slice();R.conciliar(lista);const st2=R.resumen().estados;
 ok('U4 conciliar: la incierta presente pasa a verificada, la ausente a «ausente»',st2.verificada===4&&st2.ausente===1,st2);
 ok('U5 «ausente» y «no_enviada» son publicables, pero solo con confirmación',R.restoPublicable().length===4&&lanza(()=>R.liberar(R.restoPublicable())));
 ok('U6 tras recargar, el plan anterior no se puede reabrir (huella persistente)',lanza(()=>R.abrir(plan)));}

console.log('— lista del servidor contradictoria');
{const {L,cola,plan}=prep();L.abrir(plan);plan.ops.slice(0,3).forEach(o=>{const e=L.ops.get(o.local);L.encolada(o.local);for(const ev of eventos(o.v,e.ref))cola.event(ev);});
 for(const x of efectosDeParada(L))if(x.orden==='cancel-pending')cola.cancelPending(x);cola.vaciar();L.cerrar('cancelado');
 const canc=[...L.ops.values()].find(o=>o.estado==='cancelada');
 // Alguien (p. ej. una resincronización) escribió igualmente la operación cancelada: aparece en la lista.
 L.conciliar([[...canc.v.slice(0,1),canc.idGartic,...canc.v.slice(2)]]);
 ok('U7 una operación cancelada que aparece en el servidor es una anomalía',L.anomalias.some(a=>/cancel/.test(a.motivo)),L.anomalias.at(-1));
 const L2=new Libro({turno:1}),c2=new ColaSimulada({alDespacho:e=>L2.despacho(e)});L2.abrir(plan);const o=plan.ops[0],e=L2.ops.get(o.local);L2.encolada(o.local);for(const ev of eventos(o.v,e.ref))c2.event(ev);c2.vaciar();L2.cerrar(null);
 L2.conciliar([c2.servidor[0],c2.servidor[0]]);ok('U8 duplicada en el servidor: anomalía',L2.anomalias.some(a=>/duplicada/.test(a.motivo)));
 const L3=new Libro({turno:1}),c3=new ColaSimulada({alDespacho:e=>L3.despacho(e)});L3.abrir(plan);const e3=L3.ops.get(o.local);L3.encolada(o.local);for(const ev of eventos(o.v,e3.ref))c3.event(ev);c3.vaciar();L3.cerrar(null);
 const otra=c3.servidor[0].slice();otra[2]=['#FFFFFF',1,1];L3.conciliar([otra]);ok('U9 contenido distinto en el servidor: «distinta», nunca se republica',L3.estadoDe(o.local)==='distinta'&&!L3.restoPublicable().includes(o.local));}
