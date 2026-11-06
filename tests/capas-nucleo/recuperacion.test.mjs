// Núcleo de capas · Recuperación: proyecto y libro exportados e importados, separar lo no enviado, fin de turno y borradores.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {planificar,decidir,efectosDeParada} from '../../Modulos/Lienzo/capas/nucleo/planificador.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';import {restante} from '../../Modulos/Lienzo/capas/nucleo/reloj.mjs';
import {aplicarResultado,separarNoEnviado,cerrarTurno} from '../../Modulos/Lienzo/capas/nucleo/sincronizar.mjs';import {ok,lanza,P,F,recta,ColaSimulada,publicar} from './comun.mjs';
const prep=()=>{const d=new Documento({turno:1}),a=d.crear('A'),b=d.crear('B');for(let i=0;i<4;i++)d.dibujar(a,P('#E02020',6,10,recta(50+i*200,100,150+i*200,300)));for(let i=0;i<6;i++)d.dibujar(b,F(4,'#2040E0',4,10,50+i*200,500,120+i*200,600));
 const L=new Libro({turno:1}),cola=new ColaSimulada({alDespacho:e=>L.despacho(e)});return {d,a,b,L,cola};};

console.log('— publicación parcial y separación');
{const {d,a,b,L,cola}=prep(),plan=planificar(d,{hasta:b});for(const id of plan.capas){d.transicion(id,'pendiente');d.transicion(id,'publicando');}
 publicar({plan,libro:L,cola,efectos:efectosDeParada,parar:()=>cola.wire.length>=6?'cancelado por el usuario':null});aplicarResultado(d,L,plan);
 ok('V1 A publicada, B parcial',d.capa(a).estado==='publicada'&&d.capa(b).estado==='parcial',[d.capa(a).estado,d.capa(b).estado]);
 ok('V2 separar exige confirmación',lanza(()=>separarNoEnviado(d,L,b)));
 const n=separarNoEnviado(d,L,b,{confirmado:true});
 ok('V3 lo no enviado pasa a una capa nueva editable, encima; B queda publicada solo con lo escrito',d.capa(n).estado==='editable'&&d.capas.at(-1).id===n&&d.capa(b).estado==='publicada'&&d.capa(b).historial.every(e=>e.publicada)&&d.capa(n).historial.length===4);
 const p2=planificar(d,{hasta:n});ok('V4 el plan siguiente solo lleva lo separado (sin repetir lo escrito)',p2.ops.length===4&&p2.ops.every(o=>o.capa===n));
 d.transicion(n,'pendiente');d.transicion(n,'publicando');publicar({plan:p2,libro:L,cola,efectos:efectosDeParada});aplicarResultado(d,L,p2);
 const ids=cola.servidor.map(v=>v[1]);ok('V5b las referencias nunca se reutilizan tras liberar (si no, el emisor descartaría lo nuevo como cancelado)',new Set([...L.ops.values()].map(o=>o.ref)).size===L.ops.size&&[...L.ops.values()].every(o=>o.ref>=7000000));
 ok('V5 servidor completo: 10 operaciones, sin duplicados, en orden A→B→separada',cola.servidor.length===10&&new Set(ids).size===10&&cola.servidor.slice(0,4).every(v=>v[0]===1));}

console.log('— exportar e importar a mitad');
{const {d,a,b,L,cola}=prep(),plan=planificar(d,{hasta:a});for(const id of plan.capas){d.transicion(id,'pendiente');d.transicion(id,'publicando');}publicar({plan,libro:L,cola,efectos:efectosDeParada});aplicarResultado(d,L,plan);
 const D2=Documento.importar(JSON.parse(JSON.stringify(d.exportar()))),L2=Libro.importar(JSON.parse(JSON.stringify(L.exportar())));
 ok('W1 el proyecto restaurado conserva estados y bloqueos',D2.capa(a).estado==='publicada'&&lanza(()=>D2.deshacer(a))&&D2.capa(b).estado==='editable');
 const p=planificar(D2,{hasta:b});ok('W2 tras restaurar solo se planifica B (lo publicado no se repite)',p.ops.length===6&&p.ops.every(o=>o.capa===b));
 ok('W3 la huella del plan ya publicado sigue bloqueada tras restaurar',L2.huellas.has(plan.huella)&&lanza(()=>L2.abrir(plan)));
 ok('W4 el JSON del proyecto no incluye fondo ni heredado',(j=>j.fondo.length===0&&j.heredado.length===0)(new Documento({turno:1,fondo:[[8,1,['#000000',10],0,0,9,9,0]],heredado:[P('#000000',3,10,[[0,0],[5,5]])]}).exportar()));}

console.log('— fin de turno');
{const {d,a,b,L,cola}=prep(),plan=planificar(d,{hasta:a});for(const id of plan.capas){d.transicion(id,'pendiente');d.transicion(id,'publicando');}publicar({plan,libro:L,cola,efectos:efectosDeParada});aplicarResultado(d,L,plan);
 cerrarTurno(d);ok('X1 al terminar el turno: lo local pasa a borrador y lo publicado se archiva',d.capa(a).estado==='archivada'&&d.capa(b).estado==='borrador');
 ok('X2 un borrador no se planifica ni se publica',!planificar(d,{hasta:b}).compatible);
 const L2=new Libro({turno:2});d.turno=2;ok('X3 en el turno siguiente, nada del anterior se puede abrir en el libro nuevo sin pasar por «editable»',!planificar(d,{hasta:b}).compatible&&lanza(()=>L2.abrir({...plan,turno:1})));
 d.transicion(b,'editable');const p3=planificar(d,{hasta:b});ok('X4 restaurar el borrador como editable en otro turno es una decisión explícita y genera un plan nuevo de ese turno',p3.turno===2&&p3.compatible);}
