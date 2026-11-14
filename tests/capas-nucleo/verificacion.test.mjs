// Núcleo de capas · Verificación de publicaciones con la lista del turno y el álbum (evento 9): estados separados (socket, lista,
// álbum, RGBA), «no-verificable» cuando falta evidencia, y detección de ausentes, duplicadas, contenido distinto, ajenas y desorden.
import {esperadoDeLibro,compararLista,paginaDe,verificarPublicacion} from '../../Modulos/Lienzo/capas/nucleo/verificacion.mjs';
import {ok} from './comun.mjs';
const op=(i,col='#E02020')=>[1,0,[col,4,10],100+i,200,3,1];
const libro=(n,{estado='escrita',id0=5000}={})=>({turno:3,ops:Array.from({length:n},(_,i)=>({local:'m:'+i,estado,idGartic:id0+i,v:op(i)})),composiciones:[{id:'abcdef0123456789',total:n,locales:Array.from({length:n},(_,i)=>'m:'+i),items:Array.from({length:n},(_,i)=>op(i))}]});
const album=(lb,f=x=>x)=>f(lb.ops.map(o=>{const v=o.v.slice();v[1]=o.idGartic;return v;}));
const L=libro(50),E=esperadoDeLibro(L);
ok('V1 lista completa (mismo orden, ids y contenido): coincide',compararLista(E,album(L)).estado==='coincide');
let c=compararLista(E,album(L,a=>a.filter((_,i)=>![3,20,49].includes(i))));ok('V2 lista incompleta: difiere, 3 ausentes',c.estado==='difiere'&&c.faltan===3,c);
c=compararLista(E,album(L,a=>[...a.slice(0,10),a[9],...a.slice(10)]));ok('V3 operación duplicada: difiere, 1 duplicada',c.estado==='difiere'&&c.duplicadas===1,c);
c=compararLista(E,album(L,a=>{a[7]=a[7].slice();a[7][2]=['#E02021',4,10];return a;}));ok('V4 ids correctos con contenido distinto (un canal de color): difiere, 1 distinta',c.estado==='difiere'&&c.distintas===1&&c.ejemplos.distintas[0]===5007,c);
c=compararLista(E,album(L,a=>[...a,[1,99999,['#000000',4,10],1,1,1,1]]));ok('V5 operación ajena añadida: difiere, 1 ajena',c.estado==='difiere'&&c.ajenas===1,c);
c=compararLista(E,album(L,a=>{[a[4],a[5]]=[a[5],a[4]];return a;}));ok('V6 orden alterado: difiere por desorden',c.estado==='difiere'&&c.desorden>0,c);
c=compararLista(E,[[1,1,['#000000',4,10],1,1,1,1]]);ok('V7 lista sin ninguna operación publicada: no-verificable (nunca PASS)',c.estado==='no-verificable',c);
let v=verificarPublicacion(L);ok('V8 sin álbum: socket «escrito», lista y álbum «no-verificable», RGBA «no-verificable»',v.socket.estado==='escrito'&&v.lista.estado==='no-verificable'&&v.album.estado==='no-verificable'&&v.rgba.estado==='no-verificable',v);
v=verificarPublicacion(L,{paginas:[{ops:[[1,1,['#000000',4,10],1,1,1,1]]},{ops:album(L)}],rgba:{canales:0,px:0,max:0,W:1516,H:848}});
ok('V9 álbum con otra página ajena y la propia: elige la propia, coincide, RGBA idéntico',v.album.estado==='coincide'&&v.album.pagina===1&&v.rgba.estado==='identico',v.album);
v=verificarPublicacion(L,{paginas:[{ops:album(L)}],rgba:{canales:3,px:1,max:1,W:1516,H:848}});ok('V10 RGBA con un canal distinto: «difiere» (sin tolerancia)',v.rgba.estado==='difiere'&&v.rgba.canales===3,v.rgba);
v=verificarPublicacion(L,{paginas:[{ops:album(L)}],rgba:null});ok('V11 álbum coincide pero sin comparación de píxeles: RGBA «no-verificable», no PASS',v.album.estado==='coincide'&&v.rgba.estado==='no-verificable',v.rgba);
v=verificarPublicacion(libro(50,{estado:'verificada'}));ok('V12 libro conciliado con la lista del turno: «confirmado» en lista',v.lista.estado==='confirmado'&&v.lista.confirmadas===50,v.lista);
v=verificarPublicacion({turno:0,ops:[],composiciones:[]});ok('V13 nada publicado: todo «no-verificable»',v.publicacion===null&&['socket','lista','album','rgba'].every(k=>v[k].estado==='no-verificable'),v);
v=verificarPublicacion(L,{paginas:[{ops:null,overflow:true,omitidas:0}]});ok('V14 página demasiado grande (sin lista): no-verificable',v.album.estado==='no-verificable',v.album);
const L2=libro(10);L2.ops[9].estado='cancelada';L2.ops[9].idGartic=null;v=verificarPublicacion(L2,{paginas:[{ops:album({ops:L2.ops.slice(0,9)})}]});
ok('V15 publicación parcial (una cancelada antes de salir): socket «parcial»; el álbum se compara con lo que sí salió',v.socket.estado==='parcial'&&v.socket.escritas===9&&v.album.estado==='coincide'&&v.album.esperadas===9,{socket:v.socket,album:v.album});
const p=paginaDe(E,[{ops:[]},{ops:album(L).slice(0,10)},{ops:album(L)}]);ok('V16 asociación por ids: la página con más operaciones publicadas',p.indice===2&&p.coincidentes===50);
v=verificarPublicacion(L,{paginas:[{n:51,omitidas:1,overflow:false,ops:album(L)}],rgba:{canales:0,px:0,max:0,W:1516,H:848}});
ok('V17 página con un elemento ilegible (p. ej. null) y el resto igual: álbum «no-verificable» y píxeles «no-verificable», nunca aprobado',v.album.estado==='no-verificable'&&v.rgba.estado==='no-verificable'&&/no se pudieron leer/.test(v.album.motivo),{album:v.album.estado,rgba:v.rgba.estado});
// V18–V19 (EXP15): veredicto global; una publicación incompleta nunca se declara verificada.
v=verificarPublicacion(L,{paginas:[{ops:album(L)}],rgba:{canales:0,px:0,max:0,W:1516,H:848}});ok('V18 publicación completa, álbum coincide y RGBA idéntico: veredicto «verificada»',v.veredicto==='verificada',v.veredicto);
{const L3=libro(10);L3.ops[9].estado='cancelada';L3.ops[9].idGartic=null;const w=verificarPublicacion(L3,{paginas:[{ops:album({ops:L3.ops.slice(0,9)})}],rgba:{canales:0,px:0,max:0,W:1516,H:848}});
 ok('V19 recuperación incompleta (publicación interrumpida y no reanudada): aunque lo que salió coincida y el RGBA sea idéntico, el veredicto es «parcial», nunca «verificada»',w.veredicto==='parcial'&&w.album.estado==='coincide',{veredicto:w.veredicto});}
