// Núcleo de capas · Composición (repintado multicapa): libro, estado agregado, política de envío, interrupciones, reanudación solo con la
// lista del servidor, duplicados, tiempo insuficiente, recarga y compatibilidad sin el ajuste. Sin canvas: el plan se construye a mano
// (originales + rectángulos), porque aquí se prueba el contrato de publicación, no el ráster (eso es tests/lab/capas-composicion-modelo.mjs).
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {efectosDeParada,planificar} from '../../Modulos/Lienzo/capas/nucleo/planificador.mjs';
import {estadoEnvio,marcarEnviadas,reanudable,frontera,planDe} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {planificarConMemoria,instantanea,planComposicion,continuacionComposicion,necesitaComposicion,elegible,validarRaster,validarComposicion,RASTER_VALIDADO,solicitudDe,validarSolicitudPlan,huellaInstantanea,documentoDe,SOLICITUD} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';
import {ok,lanza,P,B,recta,ColaSimulada,publicar} from './comun.mjs';
const T=5;
// Documento tipo: capa A con dos trazos, capa B con un trazo y un borrador que cruza A (borrador entre capas).
const base=()=>{const d=new Documento({turno:T}),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(a,P('#20A040',20,10,recta(200,500,1200,500)));
 d.dibujar(b,P('#2040E0',30,10,recta(700,100,700,600)));d.dibujar(b,B(36,recta(500,300,900,300)));return {d,a,b};};
// Plan de composición «a mano»: originales sin el borrador + n rectángulos de corrección.
const itemsDe=(snap,n=12)=>[...snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),...Array.from({length:n},(_,k)=>[6,0,['#FFFFFF',1,10],500+k,290,501+k,310])];
const listo=(snap,items)=>({snapshot:snap.huella,estado:'lista',operaciones:items.length,duracionMs:(items.length-1)*138,fidelidad:{dentroDeZona:{px:0,max:0}}});
const relojB=ms=>({clase:'B',ms});
const est=(d,l,o={})=>estadoEnvio({doc:d,libro:l,reloj:relojB(280000),turnoMs:300000,usarComposicion:true,...o});
// Publica un plan con la cola simulada y el libro (como el integrador): parar(k) devuelve un motivo tras k escrituras.
const enviar=(plan,libro,cola,pararTras=null)=>{let escritas=0;return publicar({plan,libro,cola,efectos:efectosDeParada,parar:()=>{escritas=[...libro.ops.values()].filter(o=>o.estado==='escrita').length;return pararTras!=null&&escritas>=pararTras?'cambio de pantalla':null;}});};
const conCola=libro=>new ColaSimulada({turno:T,r1:true,alDespacho:e=>libro.despacho(e)});

console.log('— sin el ajuste: comportamiento anterior intacto');
{const {d,a}=base(),l=new Libro({turno:T});const e=estadoEnvio({doc:d,libro:l,reloj:relojB(5000),turnoMs:300000});
 ok('C0 sin usarComposicion: la política envía la capa de abajo como siempre',e.accion?.tipo==='enviar'&&e.accion.capa===a&&!e.composicion,e.motivo);
 const {d:d2}=base();ok('C0b el detector sigue marcando el borrador entre capas',!!necesitaComposicion(d2));}

console.log('— decisión de la composición');
{const {d}=base(),l=new Libro({turno:T});const snap=instantanea(d),items=itemsDe(snap);
 const e0=est(d,l);ok('C1 sin calcular: acción «calcular-composicion» con la huella actual',e0.accion?.tipo==='calcular-composicion'&&e0.accion.snapshot===snap.huella&&e0.estado==='local',e0.motivo);
 const e1=est(d,l,{composicion:listo(snap,items)});ok('C2 lista y con tiempo de sobra: espera (envío automático en N s), sin acción',e1.estado==='local'&&!e1.accion&&e1.envioEnMs>0&&e1.composicion.estado==='lista',e1.motivo);
 const dur=(items.length-1)*138,margen=30000,justo=dur*1.5+3000+margen;
 const e2=est(d,l,{composicion:listo(snap,items),reloj:relojB(justo+500)});ok('C3 al llegar el momento: «enviar-composicion»',e2.accion?.tipo==='enviar-composicion',e2.motivo);
 const e3=est(d,l,{composicion:listo(snap,items),reloj:relojB(dur*1.2+3000+margen-1)});ok('C4 tiempo insuficiente: no se inicia (no cabe) y se dice por qué',e3.estado==='pausado'&&!e3.accion&&e3.noCabe&&/No cabe/.test(e3.motivo),e3.motivo);
 const e4=est(d,l,{composicion:listo(snap,items),reloj:relojB(dur*1.2+3000+margen+10)});ok('C5 entre el mínimo y el margen completo: aún se inicia (cabe con holgura del 20 %)',e4.accion?.tipo==='enviar-composicion',e4.motivo);
 const e5=est(d,l,{composicion:listo(snap,items),reloj:{clase:'C',ms:null,motivo:'multijugador'},forzar:true});ok('C6 sin reloj fiable (C): bloqueado incluso con «Enviar ahora»',e5.estado==='pausado'&&!e5.accion&&e5.sinReloj,e5.motivo);
 const e6=est(d,l,{composicion:listo(snap,items),forzar:true});ok('C7 «Enviar ahora» con tiempo: se envía ya',e6.accion?.tipo==='enviar-composicion',e6.motivo);
 const e7=est(d,l,{composicion:{snapshot:snap.huella,estado:'bloqueada',motivo:'la predicción no es exacta'}});ok('C8 plan no validado: bloqueado con su motivo',e7.estado==='pausado'&&/no es exacta/.test(e7.motivo)&&!e7.accion,e7.motivo);
 d.dibujar(d.capas[1].id,P('#000000',4,10,recta(100,100,150,150)));const e8=est(d,l,{composicion:listo(snap,items)});ok('C9 editar después de calcular: la composición se recalcula (huella distinta)',e8.accion?.tipo==='calcular-composicion'&&e8.accion.snapshot!==snap.huella,e8.motivo);
 const s2=instantanea(d),i2=itemsDe(s2),e9=est(d,l,{composicion:listo(s2,i2),automatico:false,reloj:relojB(1e4+(i2.length-1)*138*1.5+33000)});ok('C10 envío automático desactivado: aun en el momento justo, no se envía solo',!e9.accion&&e9.composicion?.estado==='lista',e9.motivo);}
{const {d,b}=base();d.opacidad(b,.5);const l=new Libro({turno:T}),e=est(d,l),e0=estadoEnvio({doc:d,libro:l,reloj:relojB(280000),turnoMs:300000});ok('C11 opacidad de capa: no se usa la composición y la política es idéntica a la de sin ajuste',!e.composicion&&JSON.stringify(e)===JSON.stringify(e0)&&!elegible(d,l).ok,e.motivo);}
{const d=new Documento({turno:T,heredado:[P('#000000',20,10,recta(10,10,500,10))]}),a=d.crear('A');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(a,B(30,recta(100,10,300,10)));
 ok('C12 con heredado (KEEP…): no elegible',!elegible(d,new Libro({turno:T})).ok);}

console.log('— envío completo');
{const {d,a,b}=base(),l=new Libro({turno:T}),snap=instantanea(d),items=itemsDe(snap),plan=planComposicion(snap,items),cola=conCola(l);
 const r=enviar(plan,l,cola);marcarEnviadas(d,l);const srv=cola.servidor.map(v=>JSON.stringify([v[0],...v.slice(2)])),esp=items.map(v=>JSON.stringify([v[0],...v.slice(2)]));
 ok('E1 todas escritas, en orden, una vez; sin borradores en el servidor',r.estados.escrita===items.length&&JSON.stringify(srv)===JSON.stringify(esp)&&!cola.servidor.some(v=>v[0]===2),r);
 ok('E2 ids consecutivos registrados en el libro',l.resumenComposicion(plan.composicion.id).ids.every((x,i,a)=>i===0||x===a[i-1]+1));
 ok('E3 todas las entradas cubiertas (también el borrador) quedan publicadas y ligadas a la composición',d.capas.every(c=>c.historial.every(e=>e.publicada&&e.composicion===plan.composicion.id)));
 ok('E4 la frontera pasa a la capa superior; la inferior ya no admite trazos',frontera(d,l)===1&&lanza(()=>d.dibujar(a,P('#000000',4,10,recta(1,1,9,9)))));
 ok('E5 no se puede deshacer lo enviado',d.deshacer(b)===false);
 let dup=false;try{l.abrir(planComposicion(snap,items,{sal:'otra'}));}catch{dup=true;}ok('E6 reintento o doble clic: una segunda composición se rechaza',dup);
 const e=est(d,l);ok('E7 tras completar: «enviada (sin confirmar)», sin acción de composición',e.composicion?.estado==='enviada'&&!e.accion&&e.estado==='verificacion',e.motivo);
 const nueva=d.dibujar(b,P('#FF00FF',8,10,recta(100,700,300,700)));const e2=est(d,l);const pl=planDe(d,l,b);
 ok('E8 lo nuevo encima (capa superior) sale en vivo, solo lo nuevo',e2.accion?.tipo==='enviar'&&pl.ops.length===1&&pl.ops[0].local===nueva,e2.motivo);
 d.dibujar(b,B(20,recta(500,300,600,300)));const e3=est(d,l);ok('E9 un borrador nuevo sobre lo enviado: bloqueado (no hay segunda composición)',e3.estado==='pausado'&&/borrador|borraría/i.test(e3.motivo),e3.motivo);
 l.conciliar(cola.servidor);ok('E10 tras conciliar con la lista del servidor: verificada',l.estadoComposicion(plan.composicion.id)==='verificada');}

console.log('— interrupciones');
{const {d}=base(),l=new Libro({turno:T}),snap=instantanea(d),items=itemsDe(snap,30),plan=planComposicion(snap,items),cola=conCola(l);
 enviar(plan,l,cola,10);marcarEnviadas(d,l);const r=l.resumenComposicion(plan.composicion.id);
 ok('I1 corte a mitad: prefijo escrito, resto cancelado; nada se marca publicado',r.estado==='parcial'&&(r.estados.escrita||0)>=10&&(r.estados.cancelada||0)>0&&d.capas.every(c=>c.historial.every(e=>!e.publicada)),r);
 const sv=cola.servidor.length;const e=est(d,l);ok('I2 tras la parada: pausa «publicación interrumpida», nunca se reinicia ni se reenvía solo',e.estado==='pausado'&&!e.accion&&/interrumpida/.test(e.motivo)&&e.composicion?.estado==='parcial'&&cola.servidor.length===sv,e.motivo);
 const sinLista=reanudable(d,l,{conLista:false});ok('I3 sin la lista del servidor no se reanuda',!sinLista.ok&&/lista del servidor/.test(sinLista.motivo),sinLista);
 ok('I4 todas las entradas cubiertas constan en el libro (el integrador bloquea deshacer y vaciar con estadoDe)',d.capas.every(c=>c.historial.every(e=>l.estadoDe(e.local)==='parcial')));
 l.conciliar(cola.servidor);const conLista=reanudable(d,l,{conLista:true});ok('I5 con la lista: se libera solo el sufijo no escrito',conLista.ok&&conLista.liberadas.length===items.length-sv,conLista);
 const e2=est(d,l);ok('I6 la política propone continuar la composición (no recalcularla)',e2.accion?.tipo==='continuar-composicion'&&e2.composicion.faltan===items.length-sv,e2.motivo);
 const cont=continuacionComposicion(l,{sal:'c1'});ok('I7 la continuación es el sufijo del plan CONGELADO, mismos locales',cont.ops.length===items.length-sv&&cont.ops.every((o,i)=>JSON.stringify(o.v)===JSON.stringify(items[sv+i])&&o.local===plan.ops[sv+i].local),{n:cont.ops.length});
 enviar(cont,l,cola);marcarEnviadas(d,l);const srv=cola.servidor.map(v=>JSON.stringify([v[0],...v.slice(2)]));
 ok('I8 tras continuar: el servidor tiene el plan entero, en orden y sin duplicados',JSON.stringify(srv)===JSON.stringify(items.map(v=>JSON.stringify([v[0],...v.slice(2)]))),{servidor:srv.length,plan:items.length});
 ok('I9 y entonces se marcan publicadas las entradas cubiertas',d.capas.every(c=>c.historial.every(e=>e.publicada)));}
{const {d}=base(),l=new Libro({turno:T}),snap=instantanea(d),items=itemsDe(snap,20),plan=planComposicion(snap,items),cola=conCola(l);
 // Corte de socket: lo encolado no se escribe y el libro lo cierra sin saber si llegó.
 l.abrir(plan);let k=0;for(const o of plan.ops){l.encolada(o.local);const e=l.ops.get(o.local);
  const evs=o.v[0]===6?[{type:'shape',tool:6,points:[[o.v[3],o.v[4]],[o.v[5],o.v[6]]],color:o.v[2][0],size:1,opacity:1,actionId:e.ref}]:(()=>{const p=[[o.v[3],o.v[4]]];for(let i=5;i+1<o.v.length;i+=2){const q=p.at(-1);p.push([q[0]+o.v[i],q[1]+o.v[i+1]]);}return [{type:'stroke:start',strokeId:e.ref,tool:'brush',color:o.v[2][0],size:o.v[2][1],opacity:o.v[2][2]/10,point:p[0]},{type:'stroke:move',strokeId:e.ref,points:p.slice(1)},{type:'stroke:end',strokeId:e.ref}];})();
  for(const ev of evs)cola.event(ev);if(++k===8)break;}
 for(let i=0;i<3;i++)cola.paso();cola.cortarSocket();l.cerrar('socket',{sinInfo:true});
 const r=l.resumenComposicion(plan.composicion.id);ok('I10 corte de socket: lo encolado queda «incierta»',(r.estados.incierta||0)>0,r);
 ok('I11 sin lista: no se reanuda',!reanudable(d,l,{conLista:false}).ok);
 // Recarga: el libro se exporta e importa (como el borrador guardado).
 const l2=Libro.importar(JSON.parse(JSON.stringify(l.exportar())));ok('I12 recarga: el libro restaura la composición y su estado agregado',l2.composiciones.length===1&&l2.estadoDe(d.capas[0].historial[0].local)===l.estadoDe(d.capas[0].historial[0].local)&&l2.cubiertas.size===snap.cubre.length);
 cola.socket=true;l2.conciliar(cola.servidor);const rr=reanudable(d,l2,{conLista:true});
 ok('I13 con la lista tras reconectar: lo presente queda verificado, lo ausente se libera',rr.ok&&rr.liberadas.length===items.length-cola.servidor.length,{rr,srv:cola.servidor.length});}

console.log('— integridad del libro');
{const {d}=base(),l=new Libro({turno:T}),snap=instantanea(d),items=itemsDe(snap),plan=planComposicion(snap,items);
 ok('B1 composición de otro turno: rechazada',lanza(()=>new Libro({turno:T+1}).abrir(plan)));
 const l3=new Libro({turno:T});l3.abrir(planDe(d,l3,d.capas[0].id));ok('B2 en un libro con algo ya enviado: rechazada',lanza(()=>l3.abrir(plan)));
 l.abrir(plan);l.cerrar('prueba');l.liberar([plan.ops[0].local],{confirmado:true});
 ok('B3 continuación que no coincide con el plan congelado: rechazada',lanza(()=>l.abrir({...plan,huella:'x',ops:[{...plan.ops[0],v:[6,0,['#000000',1,10],0,0,1,1]}],composicion:{...plan.composicion,continuacion:true}})));
 ok('B3b continuación de una composición inexistente: rechazada',lanza(()=>new Libro({turno:T}).abrir({...plan,huella:'y',composicion:{...plan.composicion,continuacion:true}})));
 ok('B4 libro importado con una composición dañada: rechazado',lanza(()=>Libro.importar({...l.exportar(),composiciones:[{id:'x',locales:[1],items:[],cubre:[]}]})));
 const otro={...planDe(d,new Libro({turno:T}),d.capas[0].id),huella:'z'};ok('B5 un plan normal con entradas cubiertas: rechazado',lanza(()=>l.abrir(otro)));}

console.log('— ráster del navegador (diagnóstico 2026-11-13: 836 operaciones con otro ráster)');
{const EX={alteradas:0,dependeDelContenido:0,exactas:true},S=(huella,det=true,dib='b1ed152a',modo='acelerado',lecturas=EX)=>({huella,determinista:det,modo,dibujo:{igual:det,huella:dib},lecturas}),V=RASTER_VALIDADO[0];
 ok('V1 ráster validado, estable antes y después: aceptado',!validarRaster({antes:S(V),despues:S(V)}).length);
 ok('V2 sin sonda: rechazado',validarRaster(null).some(m=>/sonda/.test(m)));
 ok('V3 lienzo sin acelerar (d8324fc3): rechazado aunque sea determinista',validarRaster({antes:S('d8324fc3',true,'38ddb236','cpu'),despues:S('d8324fc3',true,'38ddb236','cpu')}).some(m=>/sin validar/.test(m)));
 ok('V4 no determinista (Graphite): rechazado',validarRaster({antes:S('ea432544',false),despues:S('ea432544',false)}).some(m=>/no es determinista/.test(m)));
 {const m4=validarRaster({antes:S('ea432544',false,'a'),despues:S('ea432544',true,'b')});ok('V4b no determinista (Graphite, EXP18): un ÚNICO motivo, con la causa y el remedio (chrome://flags/#skia-graphite), y sigue bloqueando',m4.length===1&&/no es determinista/.test(m4[0])&&/skia-graphite/.test(m4[0])&&!/sin validar|cambió/.test(m4[0]));}
 {const r=validarComposicion(null,{plan:[[1,0,['#000000',2,10],5,5,1,1]]},{raster:{antes:S('ea432544',false),despues:S('ea432544',false)}});ok('V4c validarComposicion con ráster no determinista: bloquea con un único motivo (sin las consecuencias de fidelidad)',r.ok===false&&r.motivos.length===1&&/no es determinista/.test(r.motivos[0]),r.motivos);}
 ok('V5 el ráster cambia durante el cálculo: rechazado',validarRaster({antes:S(V),despues:S(V,true,'otro')}).some(m=>/cambió/.test(m)));
 const {d}=base(),snap=instantanea(d),plan=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),res={plan,tol:0,soloZona:'cambios',dentroDeZona:{px:0,max:0},fueraIgualAPublicacionNormal:true,enZona:10,metricas:{px:0,max:0}};
 const okV=validarComposicion(snap,res,{raster:{antes:S(V),despues:S(V)}}),noV=validarComposicion(snap,res,{raster:{antes:S('d8324fc3'),despues:S('d8324fc3')}});
 ok('V6 el mismo plan exacto: válido con el ráster validado y bloqueado con otro',okV.ok&&!noV.ok&&noV.raster.huella==='d8324fc3',{ok:okV.motivos,no:noV.motivos});
 // Brave Shields (medido): lecturas alteradas, deterministas y dependientes del contenido; la huella cambia por sitio y por sesión.
 const brave={alteradas:238,dependeDelContenido:470,exactas:false},mB=validarRaster({antes:S('9881579e',true,'x','acelerado',brave),despues:S('9881579e',true,'x','acelerado',brave)});
 ok('V7 lecturas alteradas (Brave Shields): bloqueado y el primer motivo lo dice',mB.length&&/altera las lecturas/.test(mB[0]),mB);
 const mV=validarRaster({antes:S(V,true,'b1ed152a','acelerado',brave),despues:S(V,true,'b1ed152a','acelerado',brave)});
 ok('V8 aunque la huella coincidiera con la validada, con lecturas alteradas se bloquea',mV.some(m=>/altera las lecturas/.test(m)),mV);
 ok('V9 sonda sin comprobación de lecturas (versión anterior): bloqueado',validarRaster({antes:{...S(V),lecturas:undefined},despues:{...S(V),lecturas:undefined}}).some(m=>/lecturas/.test(m)));}

// ── Solicitud al servicio oculto (chrome.offscreen): solo viaja la instantánea normalizada y se valida de forma estricta en el destino ──
{const {d}=base(),snap=instantanea(d),s=solicitudDe(snap),otra=x=>JSON.parse(JSON.stringify(x)),v=validarSolicitudPlan(otra(s));
 ok('Q1 la solicitud de una instantánea válida se acepta y conserva la huella',v.ok&&v.snap.huella===snap.huella&&v.snap.operaciones===4&&v.snap.borradores===1,v.motivo);
 ok('Q2 la copia normalizada produce el mismo documento para el planificador',JSON.stringify(documentoDe(v.snap))===JSON.stringify(documentoDe(snap)));
 ok('Q3 solo lleva lo que entra en la huella (sin nombres de capa, estados ni libro)',JSON.stringify(Object.keys(s).sort())==='["capas","cubre","huella","turno"]'&&s.capas.every(c=>JSON.stringify(Object.keys(c).sort())==='["id","opacidad","ops"]'));
 const mal=(n,f,re)=>{const x=otra(s);const y=f(x)??x;const r=validarSolicitudPlan(y);ok(n,!r.ok&&re.test(r.motivo||''),r.motivo);};
 mal('Q4 instantánea modificada (un punto distinto, misma huella): rechazada',x=>{x.capas[0].ops[0][3]+=1;},/huella no corresponde/);
 mal('Q5 operación añadida sin entrada cubierta: rechazada',x=>{x.capas[0].ops.push(otra(x.capas[0].ops[0]));},/entradas cubiertas/);
 mal('Q6 orden de capas cambiado: rechazado por la huella',x=>{x.capas.reverse();},/huella no corresponde/);
 mal('Q7 campo extra en la instantánea: rechazado',x=>{x.url='https://ejemplo.invalid';},/campos no admitidos/);
 mal('Q8 campo extra en una capa: rechazado',x=>{x.capas[0].nombre='A';},/forma no admitida/);
 mal('Q9 forma geométrica (tipo 6): no admitida en la instantánea',x=>{x.capas[0].ops[0]=[6,0,['#000000',1,10],1,1,5,5];},/tipo 6 no admitido/);
 mal('Q10 id de operación distinto de 0',x=>{x.capas[0].ops[0][1]=7;},/id distinto de 0/);
 mal('Q11 color inválido',x=>{x.capas[0].ops[0][2][0]='red';},/pincel inválido/);
 mal('Q12 coordenadas no enteras',x=>{x.capas[0].ops[0][3]=1.5;},/coordenadas no enteras/);
 mal('Q13 trazo muy fuera del lienzo',x=>{x.capas[0].ops[0][3]=900000;},/fuera del lienzo/);
 mal('Q14 opacidad de capa fuera de rango',x=>{x.capas[0].opacidad=3;},/opacidad de capa/);
 mal('Q15 identificador de capa inválido',x=>{x.capas[0].id='<img>';},/identificador de capa/);
 mal('Q16 identificador de capa repetido',x=>{x.capas[1].id=x.capas[0].id;},/identificador de capa/);
 mal('Q17 entrada cubierta inválida',x=>{x.cubre[0]='__proto__';},/entrada cubierta inválida/);
 mal('Q18 huella con forma inválida',x=>{x.huella='zz';},/huella de la instantánea/);
 mal('Q19 turno inválido',x=>{x.turno='0';},/turno inválido/);
 mal('Q20 sin capas',x=>{x.capas=[];},/capas fuera de rango/);
 mal('Q21 más de 8 capas',x=>{x.capas=Array.from({length:9},(_,i)=>({id:'c'+(i+1),opacidad:1,ops:[]}));},/capas fuera de rango/);
 mal('Q22 no es un objeto',()=>[1,2,3],/no es un objeto/);
 ok('Q23 nulo o ausente',!validarSolicitudPlan(null).ok&&!validarSolicitudPlan(undefined).ok&&!validarSolicitudPlan('x').ok);
 // EXP10: la entrada se acota por PRESUPUESTO de números (memoria), no por número de acciones ni de borradores.
 mal('Q24 más números que el presupuesto del planificador: rechazado',x=>{const o=x.capas[0].ops.find(q=>q[0]===1);const largo=[1,0,o[2],100,100,...Array.from({length:SOLICITUD.maxNumerosPorOp-5},(_,k)=>[1,0,-1,0][k%4])];x.capas[0].ops=Array.from({length:Math.ceil(SOLICITUD.maxNumeros/largo.length)+1},()=>otra(largo));},/demasiado grande/);
 {const D=new Documento({turno:T}),a=D.crear('A'),b=D.crear('B');for(let i=0;i<1000;i++)D.dibujar(a,P('#E02020',6,10,recta(10+(i%140)*10,10+Math.floor(i/140)*40,20+(i%140)*10,30+Math.floor(i/140)*40)));
  for(let i=0;i<30;i++)D.dibujar(b,B(8,recta(100+i*30,300,120+i*30,320)));const r=validarSolicitudPlan(solicitudDe(instantanea(D)));
  ok('Q24b 1000 acciones y 30 borradores: ya no se rechazan por número (sin topes de 424 ni de 24)',r.ok&&r.snap.operaciones===1030&&r.snap.borradores===30,r.motivo);}
 mal('Q26 operación desmesurada (decenas de miles de puntos)',x=>{x.capas[0].ops[0]=[1,0,['#000000',2,10],5,5,...Array(40000).fill(0)];},/demasiado larga/);
 // Otro turno, mismo dibujo: la huella es otra (un resultado de otro turno no se puede confundir con el de este).
 const d2=base().d;d2.turno=T+1;ok('Q27 la huella liga la instantánea a su turno',instantanea(d2).huella!==snap.huella&&huellaInstantanea({turno:T,capas:s.capas,cubre:s.cubre})===snap.huella);}
// EXP18 · planificar({soloIncidencias}) y planificarConMemoria: las MISMAS incidencias que el plan completo y el mismo número de operaciones,
// en documentos con borradores entre capas, capas ocultas, opacidad de capa, borrador sobre lo publicado y modo animación; la memoria
// devuelve el mismo resultado mientras el documento no cambia, otro en cuanto cambia, y está congelado.
{const casos=[];const d1=base().d;casos.push(['base',d1]);
 const d2=base().d;d2.visible(d2.capas[0].id,false);casos.push(['capa oculta',d2]);
 const d3=base().d;d3.opacidad?.(d3.capas[1].id,0.5);if(!d3.opacidad)d3.capas[1].opacidad=0.5;casos.push(['opacidad',d3]);
 const d4=new Documento({turno:T}),a4=d4.crear('A'),b4=d4.crear('B');for(let i=0;i<40;i++)d4.dibujar(a4,P('#2050E0',6+i%9,1+i%10,recta(50+i*20,100,90+i*20,700)));for(let i=0;i<12;i++)d4.dibujar(b4,B(10,recta(40+i*70,400,80+i*70,420)));casos.push(['40 trazos y 12 borradores',d4]);
 for(const [n,d] of casos)for(const modo of ['estandar','animacion']){const tope=d.capas.at(-1).id,F=planificar(d,{hasta:tope,modo}),S=planificar(d,{hasta:tope,modo,soloIncidencias:true});
  ok(`SI ${n} (${modo}): soloIncidencias = plan completo (incidencias idénticas, mismas operaciones, sin lista)`,JSON.stringify(S.incidencias)===JSON.stringify(F.incidencias)&&S.compatible===F.compatible&&S.operaciones===F.ops.length&&S.ops===undefined);}
 const d=base().d,tope=d.capas.at(-1).id,m1=planificarConMemoria(d,{hasta:tope}),m2=planificarConMemoria(d,{hasta:tope});
 ok('SI memoria: el mismo objeto mientras el documento no cambia, y congelado',m1===m2&&Object.isFrozen(m1)&&Object.isFrozen(m1.incidencias));
 d.dibujar(d.capas[0].id,P('#000000',4,10,recta(10,10,40,40)));const m3=planificarConMemoria(d,{hasta:tope});
 ok('SI memoria: otro resultado en cuanto el documento cambia (una operación más)',m3!==m1&&m3.operaciones===m1.operaciones+1);}
