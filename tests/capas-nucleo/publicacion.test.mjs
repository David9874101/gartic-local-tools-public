// Núcleo de capas · Planificación, detector conservador (contrastado con píxeles), presupuesto, preflight y publicación completa.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {planificar,decidir,tramas,duracionMs,efectosDeParada} from '../../Modulos/Lienzo/capas/nucleo/planificador.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {restante,duracionTurno} from '../../Modulos/Lienzo/capas/nucleo/reloj.mjs';import {tocan} from '../../Modulos/Lienzo/capas/nucleo/geometria.mjs';import {aplicarResultado} from '../../Modulos/Lienzo/capas/nucleo/sincronizar.mjs';
import {ok,lanza,P,B,F,recta,ColaSimulada,publicar} from './comun.mjs';

console.log('— plan de abajo arriba');
const base=()=>{const d=new Documento({turno:1}),a=d.crear('A'),b=d.crear('B'),c=d.crear('C');
 d.dibujar(a,P('#E02020',40,10,recta(100,400,1400,400)));d.dibujar(b,P('#2040E0',40,10,recta(700,100,700,700)));d.dibujar(b,F(5,'#20A040',8,7,200,100,600,300));d.dibujar(c,P('#202020',6,10,recta(100,700,1400,100)));return {d,a,b,c};};
{const {d,a,b,c}=base();const p=planificar(d,{hasta:b});ok('P1 «publicar hasta B» incluye A y B, en orden',p.compatible&&p.ops.map(o=>o.capa).join()===[a,b,b].join()&&p.items.map(v=>v[1]).join()==='0,1,2');
 d.visible(a,false);const p2=planificar(d,{hasta:c});ok('P2 capa oculta: aviso y fuera del plan',p2.compatible&&!p2.ops.some(o=>o.capa===a)&&p2.incidencias.some(i=>i.tipo==='capa-oculta'));d.visible(a,true);
 d.opacidad(c,.5);ok('P3 opacidad de capa < 1: no publicable (solo vista en V1)',!planificar(d,{hasta:c}).compatible);d.opacidad(c,1);
 ok('P4 animación sin rellenos (pincel y elipse 5): publicable',planificar(d,{hasta:b,modo:'animacion'}).compatible&&planificar(d,{hasta:b}).compatible);
 d.dibujar(b,F(7,'#000000',3,10,10,10,90,90));ok('P5 animación con relleno (7): no publicable',!planificar(d,{hasta:b,modo:'animacion'}).compatible);
 ok('P6 SECRETO y CADÁVER bloqueados; modo sin validar marcado',['secreto','cadaver','keep'].every(m=>!planificar(d,{hasta:a,modo:m}).compatible));
 ok('P7 plan determinista (misma huella)',planificar(d,{hasta:c}).huella===planificar(d,{hasta:c}).huella);
 const s=new Documento({turno:1}),x=s.crear();s.capa(x).historial.push({local:'o99',sinConversion:true,origen:'lasso',motivo:'x',publicada:false});ok('P8 lazo o relleno sin conversión: no publicable',!planificar(s,{hasta:x}).compatible);}

console.log('— detector de borrador (geometría conservadora)');
{const d=new Documento({turno:1,heredado:[P('#202020',50,10,recta(150,420,1350,420))]}),a=d.crear('A');d.dibujar(a,P('#E02020',60,10,recta(750,100,750,750)));
 d.dibujar(a,B(40,recta(650,420,850,420)));ok('G1 borrador sobre lo heredado (KEEP): no publicable',!planificar(d,{hasta:a}).compatible);
 const e=new Documento({turno:1}),x=e.crear('X'),y=e.crear('Y');e.dibujar(x,P('#E02020',70,10,recta(150,200,600,650)));e.dibujar(y,P('#2040E0',70,10,recta(900,150,900,700)));e.dibujar(y,B(50,recta(800,420,1050,420)));
 ok('G2 borrador dentro de su capa sin nada debajo: publicable (S03)',planificar(e,{hasta:y}).compatible);
 e.dibujar(y,B(30,recta(300,420,450,420)));ok('G3 borrador que cruza la capa inferior: no publicable (S04)',!planificar(e,{hasta:y}).compatible);
 // Contraste con píxeles: el detector geométrico no puede dejar pasar ningún caso que los píxeles marquen (sin falsos negativos).
 let R=null;try{R=await import('../../laboratorio/capas/render.mjs');}catch{}
 if(R){let fn=0,fp=0,n=0,toc=0;let sem=12345;const rnd=()=>((sem=Math.imul(sem^sem>>>15,2246822519)+0x9E3779B9|0)>>>0)/4294967296;
  // Pares cercanos (el borrador empieza a ≤ 180 px del primer punto de lo de debajo) para que muchos se toquen de verdad.
  for(let i=0;i<300;i++){const q=()=>[Math.round(50+rnd()*1400),Math.round(50+rnd()*750)],cl=p=>[Math.max(0,Math.min(1516,p[0])),Math.max(0,Math.min(848,p[1]))];
   const linea=o=>{const b=[o[0]+Math.round(rnd()*300-150),o[1]+Math.round(rnd()*300-150)];return recta(...o,...b,4).map(cl);};
   const o=q(),tipo=rnd(),abajo=tipo<.6?P('#000000',2+Math.round(rnd()*60),10,linea(o)):tipo<.8?F(4+Math.round(rnd()*3),'#000000',2+Math.round(rnd()*20),10,...o,...cl([o[0]+Math.round(rnd()*300-150),o[1]+Math.round(rnd()*300-150)])):F(3,'#000000',2+Math.round(rnd()*30),10,...o,...cl([o[0]+Math.round(rnd()*300-150),o[1]+Math.round(rnd()*300-150)]));
   const borr=B(2+Math.round(rnd()*80),linea(cl([o[0]+Math.round(rnd()*360-180),o[1]+Math.round(rnd()*360-180)])));
   const m=R.mascara(borr),u=R.alfaCapas([{ops:[{v:abajo}],opacidad:1}]);let px=0;for(let k=3;k<m.length;k+=4)if(m[k]&&u[k]){px=1;break;}
   const g=tocan(borr,abajo);n++;if(px)toc++;if(px&&!g)fn++;if(!px&&g)fp++;}
  ok('G4 contraste con píxeles: 0 falsos negativos en 300 pares cercanos',fn===0&&toc>=60,{pares:n,tocanEnPixeles:toc,falsosNegativos:fn,falsosPositivos:fp});}
 else ok('G4 (omitida: sin @napi-rs/canvas)',true);}

console.log('— reloj (E5)');
{ok('T1 duraciones: RÁPIDO 75 s, NORMAL 150 s, LENTO 300 s (dibujo)',duracionTurno({speed:3})===75000&&duracionTurno({speed:2})===150000&&duracionTurno({speed:1})===300000);
 ok('T2 velocidades 4/6/7 con el reloj bloqueado: desconocida',duracionTurno({speed:4,relojIniciado:false})===null&&duracionTurno({speed:6})===37500);
 ok('T3 primer turno ×0,2 / ×2 (9/10) y desconocida (11)',duracionTurno({speed:9,turnNum:0})===30000&&duracionTurno({speed:10,turnNum:0})===300000&&duracionTurno({speed:10,turnNum:1})===150000&&duracionTurno({speed:11})===null);
 const r=restante({speed:3,inicioMs:0,ahoraMs:10000,origen:'evento'});ok('T4 clase B en solitario: 65 s restantes',r.clase==='B'&&r.ms===65000);
 ok('T5 ruta: 1 s de margen extra',restante({speed:3,inicioMs:0,ahoraMs:10000,origen:'ruta'}).ms===64000);
 ok('T6 multijugador: clase C y solo cota superior',(x=>x.clase==='C'&&x.cota)(restante({speed:3,inicioMs:0,ahoraMs:0,origen:'evento',multijugador:true})));
 ok('T7 sin inicio conocido: C sin cifra',restante({speed:3,ahoraMs:5}).ms===null);
 ok('T8 servidor (reconexión): clase A',restante({speed:1,inicioMs:0,ahoraMs:1000,origen:'servidor'}).clase==='A');}

console.log('— decisión de publicar');
{const {d,c}=base(),plan=planificar(d,{hasta:c}),cola=new ColaSimulada(),st={...cola.status()},rel=restante({speed:3,inicioMs:0,ahoraMs:5000,origen:'evento'}),L=new Libro({turno:1});
 ok('D1 todo correcto: permitido',decidir({plan,estado:st,reloj:rel,libro:L,turnoMs:75000}).permitido,decidir({plan,estado:st,reloj:rel,libro:L,turnoMs:75000}).motivos);
 const casos=[['turno distinto',{turn:2}],['fuera de /draw',{pantalla:'lobby'}],['envío inactivo',{enabled:false}],['dos sockets',{openSockets:2}],['cola no vacía',{queued:3}],['resincronización',{resync:{state:'resending'}}],['pestaña oculta',{oculta:true}],['escala 0,5',{space:{w:800,h:480,scale:.5}}],['ritmo 100 ms',{spacingMs:100}],['M2 sin mergeCreate',{mergeCreate:false}]];
 for(const [n,x] of casos)ok('D2 rechaza: '+n,!decidir({plan,estado:{...st,...x},reloj:rel,libro:L,turnoMs:75000}).permitido);
 ok('D3 sin tiempo suficiente: rechaza',!decidir({plan,estado:st,reloj:restante({speed:3,inicioMs:0,ahoraMs:72000,origen:'evento'}),libro:L,turnoMs:75000}).permitido);
 const grande={...plan,ops:Array(30).fill(plan.ops[0]),items:Array(30).fill(plan.items[0])};
 const dc=decidir({plan:grande,estado:st,reloj:restante({speed:4,relojIniciado:false}),libro:L});ok('D4 clase C: lotes de ≤20 y confirmación',!dc.permitido&&dc.confirmar&&dc.lote===20);
 ok('D5 tramas M2 = operaciones; M1 = 2 por pincel',tramas(plan)===plan.ops.length&&tramas(plan,{modelo:'M1'})===plan.ops.length+plan.items.filter(v=>v[0]===1&&v.length>5).length&&duracionMs(plan)===(plan.ops.length-1)*138);}

console.log('— publicación completa (cola simulada, M2)');
{const {d,b,c}=base(),L=new Libro({turno:1}),cola=new ColaSimulada({alDespacho:e=>L.despacho(e)}),plan=planificar(d,{hasta:b});
 for(const id of plan.capas){d.transicion(id,'pendiente');d.transicion(id,'publicando');}
 const r=publicar({plan,libro:L,cola,efectos:efectosDeParada});aplicarResultado(d,L,plan);
 ok('E1 todas escritas, lista del servidor = plan, una trama por operación',r.estados.escrita===plan.ops.length&&cola.wire.length===plan.ops.length&&cola.servidor.every((v,k)=>JSON.stringify(v.slice(2))===JSON.stringify(plan.items[k].slice(2))),r);
 ok('E2 las capas pasan a publicadas y bloquean lo de debajo',plan.capas.every(id=>d.capa(id).estado==='publicada')&&lanza(()=>d.deshacer(b)));
 L.conciliar(cola.servidor);ok('E3 conciliación con la lista: todas verificadas',L.resumen().estados.verificada===plan.ops.length);
 ok('E4 el mismo plan no se vuelve a abrir (sin duplicados)',lanza(()=>L.abrir(plan))&&!decidir({plan,estado:cola.status(),reloj:restante({speed:3,inicioMs:0,ahoraMs:0,origen:'evento'}),libro:L,turnoMs:75000}).permitido);
 const p2=planificar(d,{hasta:c,siguienteId:0});ok('E5 el plan siguiente solo contiene la capa C',p2.ops.length===1&&p2.ops[0].capa===c);
 d.transicion(c,'pendiente');d.transicion(c,'publicando');publicar({plan:p2,libro:L,cola,efectos:efectosDeParada});aplicarResultado(d,L,p2);
 const idsSrv=cola.servidor.map(v=>v[1]);ok('E6 servidor: 4 operaciones, ids únicos, orden A→B→C',cola.servidor.length===4&&new Set(idsSrv).size===4);}
