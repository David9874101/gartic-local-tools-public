// Núcleo de capas · La memoria por firma (EXP10) nunca devuelve un resultado viejo: tras cada mutación aleatoria, instantánea,
// necesitaComposicion y elegible memorizadas = las de una copia recién importada (sin memoria).
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {instantanea,necesitaComposicion,elegible} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';
import {ok,P,B,recta} from './comun.mjs';
let s=99;const r=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;},ri=(a,b)=>Math.floor(a+r()*(b-a));
const d=new Documento({turno:4}),ids=[d.crear('A'),d.crear('B'),d.crear('C')],L=new Libro({turno:4});let fallos=0,pasos=0;
const igual=()=>{const f=Documento.importar(JSON.parse(JSON.stringify(d.exportar())));for(const c of d.capas){const g=f.capa(c.id);g.visible=c.visible;g.opacidad=c.opacidad;g.estado=c.estado;g.historial.forEach((e,i)=>{e.publicada=c.historial[i].publicada;});}
 const a=[instantanea(d).huella,JSON.stringify(necesitaComposicion(d)),JSON.stringify(elegible(d,L))],b=[instantanea(f).huella,JSON.stringify(necesitaComposicion(f)),JSON.stringify(elegible(f,L))];return a.every((x,i)=>x===b[i]);};
for(let i=0;i<400;i++){const id=ids[ri(0,3)],k=r();
 try{if(k<.4){const x=ri(50,1400),y=ri(50,800);d.dibujar(id,P(['#E02020','#2040E0','#20A040'][ri(0,3)],ri(2,40),10,recta(x,y,x+ri(-200,200),y+ri(-200,200))));}
  else if(k<.5){const x=ri(50,1400),y=ri(50,800);d.dibujar(id,B(ri(4,40),recta(x,y,x+ri(-150,150),y+ri(-150,150))));}
  else if(k<.62)d.deshacer(id);else if(k<.72)d.rehacer(id);else if(k<.76)d.vaciar(id);else if(k<.82)d.visible(id,!d.capa(id).visible);
  else if(k<.88)d.opacidad(id,r()<.5?1:.5);else if(k<.94)d.mover(id,ri(0,3));else{const c=d.capa(id),e=c.historial.find(e=>e.v&&!e.publicada);if(e)e.publicada=true;}}catch{}
 // Consultas intercaladas (para que la memoria esté «caliente» antes de la siguiente mutación).
 instantanea(d);necesitaComposicion(d);elegible(d,L);pasos++;if(!igual())fallos++;}
ok('M1 400 mutaciones aleatorias: la memoria coincide siempre con el cálculo sin memoria',fallos===0,{pasos,fallos});
