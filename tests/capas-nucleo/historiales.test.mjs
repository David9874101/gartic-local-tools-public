// Núcleo de capas · Historiales por capa, reglas del documento, transiciones y captura R2 (equivalencia con lo escrito en Gartic real).
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import {fileURLToPath} from 'node:url';
import {Documento,TRANSICIONES} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {crearCaptura} from '../../Modulos/Lienzo/capas/nucleo/captura.mjs';import {ok,lanza,P,B,F,recta,abs} from './comun.mjs';
const AQUI=path.dirname(fileURLToPath(import.meta.url)),RAIZ=path.resolve(AQUI,'../..');
// Política de grosores REAL del producto (size-policy.js de 810e430), cargada sin modificarla.
const ctx=vm.createContext({});ctx.window=ctx;vm.runInContext(fs.readFileSync(path.join(RAIZ,'Modulos/Lienzo/size-policy.js'),'utf8'),ctx);const POL=ctx.GLTSizePolicy;
const ids=(d,c)=>d.efectivas(d.capa(c)).map(e=>e.local).join(',');

console.log('— historiales');
{const d=new Documento({turno:1}),a=d.crear('A'),b=d.crear('B');
 const a1=d.dibujar(a,P('#000000',4,10,recta(0,0,50,0))),b1=d.dibujar(b,P('#000000',4,10,recta(0,10,50,10))),a2=d.dibujar(a,F(4,'#000000',2,10,1,1,9,9)),b2=d.dibujar(b,P('#000000',4,10,recta(0,20,50,20)));
 d.deshacer(a);ok('H1 deshacer en A no toca B',ids(d,a)===a1&&ids(d,b)===[b1,b2].join(','));
 d.rehacer(a);ok('H2 rehacer en A',ids(d,a)===[a1,a2].join(','));
 d.deshacer(b);const b3=d.dibujar(b,P('#000000',4,10,recta(0,30,50,30)));ok('H3 dibujar en B vacía solo el rehacer de B',!d.rehacer(b)&&ids(d,b)===[b1,b3].join(','));
 const v=d.vaciar(a);ok('H4 vaciar: la capa queda sin contenido efectivo',ids(d,a)==='');d.deshacer(a);ok('H5 deshacer el vaciado recupera el contenido',ids(d,a)===[a1,a2].join(','));
 d.activar(b);d.aplicarCaptura({tipo:'op',v:P('#FF0000',3,5,recta(5,5,9,9))});ok('H6 la captura va a la capa activa',d.capa(b).historial.length===3);
 d.bloquear(a,true);ok('H7 capa bloqueada: no dibuja ni deshace',lanza(()=>d.dibujar(a,P('#000000',1,1,[[0,0],[1,1]])))&&lanza(()=>d.deshacer(a)));d.bloquear(a,false);
 ok('H8 validación: grosor 1,5, opacidad 0, tipos 10/11/12 y coordenadas no enteras',[P('#000000',1.5,10,[[0,0],[1,1]]),P('#000000',2,0,[[0,0],[1,1]]),[11,0],[12,0,[0,0,1,1]],[1,0,['#000000',2,5],1.5,1]].every(x=>lanza(()=>d.dibujar(b,x))));}

console.log('— reglas de orden y estado');
{const d=new Documento({turno:1}),a=d.crear('A'),b=d.crear('B'),c=d.crear('C');d.dibujar(b,P('#000000',4,10,recta(0,0,9,9)));
 d.capa(b).historial[0].publicada=true;d.capa(b).estado='publicada';
 ok('R1 no se dibuja en una capa con algo publicado encima',lanza(()=>d.dibujar(a,P('#000000',4,10,recta(0,0,9,9)))));
 ok('R2 la capa de encima sí admite trazos',!lanza(()=>d.dibujar(c,P('#000000',4,10,recta(0,0,9,9)))));
 ok('R3 no se mueve una capa por debajo de una publicada',lanza(()=>d.mover(c,0))&&d.capas.map(x=>x.id).join()===[a,b,c].join());
 ok('R4 lo publicado no se mueve, elimina ni deshace',lanza(()=>d.mover(b,2))&&lanza(()=>d.eliminar(b))&&lanza(()=>d.deshacer(b)));
 const todos=Object.keys(TRANSICIONES);let malas=0,buenas=0;for(const de of todos)for(const a2 of todos){const dd=new Documento(),x=dd.crear();dd.capa(x).estado=de;const permit=TRANSICIONES[de].includes(a2);if(lanza(()=>dd.transicion(x,a2))===permit)malas++;else buenas++;}
 ok('R5 tabla de transiciones aplicada exactamente (49 combinaciones)',malas===0,{buenas,malas});
 ok('R6 transiciones clave prohibidas: publicada→editable, parcial→publicando, archivada→cualquiera',!TRANSICIONES.publicada.includes('editable')&&!TRANSICIONES.parcial.includes('publicando')&&TRANSICIONES.archivada.length===0);}

console.log('— captura R2');
{// a) Equivalencia con Gartic real: lo que E1-C escribió (sesión real, CDP) frente a la captura de las mismas llamadas del pintor.
 const D='C:/GarticPhoneMod/research-tools/results/fidelity/real/capas-e1c-m2-20261106-140007';
 if(fs.existsSync(D+'/sesion.jsonl')){const plan=JSON.parse(fs.readFileSync(D+'/plan-E1-C.json','utf8')),L=fs.readFileSync(D+'/sesion.jsonl','utf8').split('\n').filter(Boolean).map(x=>{try{return JSON.parse(x)}catch{return{}}});
  const reales=L.filter(x=>x.dir==='out'&&x.code===7&&x.d===1).map(x=>x.v),capt=[],cap=crearCaptura({politica:POL,alEvento:e=>capt.push(e)});
  for(const o of plan.ops){const v=o.v;if(v[0]===1){const p=abs(v),id=cap.beginStroke({tool:'brush',color:v[2][0],opacity:v[2][2]/10,size:v[2][1],point:p[0]});cap.moveStroke(id,p.slice(1));cap.endStroke(id);}
   else cap.record({type:'shape',tool:v[0],color:v[2][0],opacity:v[2][2]/10,size:v[2][1],points:[[v[3],v[4]],[v[5],v[6]]]});}
  const sin=v=>{const w=JSON.parse(JSON.stringify(v));w[1]=0;return JSON.stringify(w);};
  ok('C1 captura (escala 1) = las 100 tramas escritas en Gartic real en E1-C',reales.length===100&&capt.length===100&&capt.every((e,k)=>e.tipo==='op'&&sin(e.v)===sin(reales[k])),{reales:reales.length,capturadas:capt.length});}
 else ok('C1 (omitida: no está la sesión real de E1-C)',true);
 // b) Lienzo local 800×480 (laboratorio): escala uniforme centrada y grosor con la política real.
 const ev=[],cap=crearCaptura({espacio:{w:800,h:480},politica:POL,alEvento:e=>ev.push(e)}),s=Math.min(1516/800,848/480),ox=(1516-800*s)/2;
 let id=cap.beginStroke({tool:'brush',color:'#abcdef',opacity:.37,size:3,point:[100,100]});cap.moveStroke(id,[[100.2,100.1],[150,120],[-5,10],[150,120.2],[200,200]]);cap.endStroke(id);
 const v=ev[0].v;ok('C2 conversión 800×480: punto, color, opacidad y grosor como el emisor',v[2][0]==='#ABCDEF'&&v[2][2]===4&&v[2][1]===POL.wire(3*s)&&v[3]===Math.round(ox+100*s)&&v[4]===Math.round(100*s),v.slice(0,5));
 ok('C3 movimientos nulos tras redondear y puntos fuera del lienzo se omiten',(v.length-5)/2===2,{puntos:(v.length-3)/2});
 id=cap.beginStroke({tool:'eraser',size:20,point:[10,10]});cap.moveStroke(id,[[20,20]]);cap.endStroke(id);ok('C4 borrador: [2,0,grosor,…] sin color',ev[1].v[0]===2&&ev[1].v[2]===POL.wire(20*s));
 id=cap.beginStroke({tool:'brush',color:'#000000',opacity:1,size:5,point:[1,1]});cap.moveStroke(id,[[9,9]]);cap.endStroke(id,true);ok('C5 trazo cancelado: no deja operación',ev.length===2);
 cap.record({type:'lasso',points:[[0,0],[5,0],[5,5]],color:'#000000',opacity:1});cap.record({type:'fill',runs:[[1,1,4]],color:'#000000',opacity:1});
 ok('C6 lazo y relleno quedan como «sin conversión» (una entrada por acción, para que deshacer siga alineado)',ev.slice(2).every(e=>e.tipo==='sin-conversion')&&ev.length===4);
 cap.record({type:'undo'});cap.record({type:'redo'});cap.record({type:'clear'});ok('C7 deshacer, rehacer y vaciar se reenvían a la capa',ev.slice(4).map(e=>e.tipo).join()==='deshacer,rehacer,vaciar');
 const d=new Documento(),c=d.crear();for(const e of ev)d.aplicarCaptura(e,c);ok('C8 el documento refleja la secuencia capturada (deshacer/rehacer/vaciar)',d.efectivas(d.capa(c)).length===0&&d.capa(c).historial.length===5);
 ok('C9 sin política de grosores no hay captura',lanza(()=>crearCaptura({})));}
