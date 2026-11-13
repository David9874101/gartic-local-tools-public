// Núcleo de capas · Recuperación EXACTA de una composición interrumpida (EXP9, 2026-11-13): conciliación por contenido y orden con la
// lista que devuelve el servidor tras recargar. Se reanuda solo el sufijo demostradamente ausente; cualquier discrepancia bloquea sin tocar
// el libro. Nada depende de un contador local.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro,huellaListaServidor} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {instantanea,planComposicion,continuacionComposicion} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';import {reanudable} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {ok,P,B,recta} from './comun.mjs';
const T=7;
const prep=({conBase=true}={})=>{const d=new Documento({turno:T}),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',30,10,recta(200,300,1200,300)));d.dibujar(b,P('#2040E0',20,10,recta(700,100,700,600)));d.dibujar(b,B(30,recta(500,300,900,300)));
 const snap=instantanea(d),items=[...snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),...Array.from({length:8},(_,k)=>[6,0,['#FFFFFF',1,10],600+k,290,601+k,310])];
 const plan=planComposicion(snap,items);if(conBase)plan.composicion.base={n:0,huella:huellaListaServidor([])};
 const L=new Libro({turno:T});L.abrir(plan);
 // Recarga a mitad: el libro restaurado tiene todo «incierta» (como Libro.importar de un plan guardado a mitad).
 const R=Libro.importar(JSON.parse(JSON.stringify({...L.exportar(),planes:L.exportar().planes.map(p=>({...p,enCurso:true}))})));
 return {d,snap,plan,R,c:R.composiciones[0]};};
// Lo que el servidor guardó: los primeros k ítems del plan con ids asignados por el emisor (consecutivos desde 150000).
const servidor=(plan,k,id0=150000)=>plan.items.slice(0,k).map((v,i)=>{const w=JSON.parse(JSON.stringify(v));w[1]=id0+i;return w;});
const estados=(R,c)=>{const e={};for(const l of c.locales){const s=R.ops.get(l)?.estado??'liberada';e[s]=(e[s]||0)+1;}return e;};
console.log('— conciliación por contenido');
{const {plan,R,c}=prep(),n=plan.items.length,k=5;ok('E0 tras recargar, todo incierto (nada publicable sin conciliar)',estados(R,c).incierta===n,estados(R,c));
 const r=R.reconciliarComposicion(c.id,servidor(plan,k));ok('E1 prefijo de 5 en el servidor: 5 comprobadas (con su id), el resto ausente',r.ok&&r.confirmadas===k&&r.pendientes===n-k&&estados(R,c).verificada===k&&estados(R,c).ausente===n-k&&R.ops.get(c.locales[0]).idGartic===150000,{r,e:estados(R,c)});
 const r2=R.reconciliarComposicion(c.id,servidor(plan,k));ok('E2 repetir la comprobación es idempotente',r2.ok&&r2.confirmadas===k&&estados(R,c).verificada===k,r2);
 const d2=new Documento({turno:T});const ra=reanudable(d2,R,{conLista:true}),cont=continuacionComposicion(R,{sal:'s1'});
 ok('E3 se reanuda EXACTAMENTE el sufijo pendiente (desde la 6.ª), con el mismo contenido del plan congelado',ra.ok&&cont&&cont.ops.length===n-k&&cont.ops[0].indice===k&&JSON.stringify(cont.items)===JSON.stringify(plan.items.slice(k)),{ra,len:cont?.ops.length});}
{const {plan,R,c}=prep(),n=plan.items.length;let r=R.reconciliarComposicion(c.id,[]);ok('E4 nada en el servidor (recarga antes de escribir): todo ausente, se publica desde el principio',r.ok&&r.confirmadas===0&&estados(R,c).ausente===n,r);}
{const {plan,R,c}=prep(),n=plan.items.length,r=R.reconciliarComposicion(c.id,servidor(plan,n));ok('E5 todo en el servidor: todo comprobado, nada pendiente',r.ok&&r.pendientes===0&&estados(R,c).verificada===n,r);}
console.log('— discrepancias: bloquean sin tocar el libro');
const bloquea=(nombre,mut,re)=>{const {plan,R,c}=prep(),antes=JSON.stringify(estados(R,c)),r=R.reconciliarComposicion(c.id,mut(servidor(plan,6),plan));ok(nombre,!r.ok&&re.test(r.motivo)&&JSON.stringify(estados(R,c))===antes,r.motivo);};
bloquea('E6 una operación ajena antes del plan (otro estado remoto): bloquea',L=>[[1,99,['#000000',3,10],1,1],...L],/no empieza como|no coincide/);
{const {plan,R,c}=prep(),X=[1,5,['#111111',2,10],3,3];c.base={n:1,huella:huellaListaServidor([X])};
 const r1=R.reconciliarComposicion(c.id,[[1,5,['#222222',2,10],3,3],...servidor(plan,3)]),r2=R.reconciliarComposicion(c.id,[X,...servidor(plan,3)]);
 ok('E6b base no vacía: si la lista no empieza por ella (otro turno o sala) bloquea; si empieza, concilia el prefijo',!r1.ok&&/no empieza como/.test(r1.motivo)&&r2.ok&&r2.confirmadas===3,{r1:r1.motivo,r2});}
bloquea('E7 contenido distinto (p. ej. un trazo incompleto) en la 4.ª: bloquea',L=>{L[3]=JSON.parse(JSON.stringify(L[3]));L[3][3]+=1;return L;},/4\.ª/);
bloquea('E8 orden cambiado: bloquea',L=>[L[1],L[0],...L.slice(2)],/no coincide/);
bloquea('E9 una operación extra que no es del plan tras el prefijo: bloquea',L=>[...L,[1,170000,['#000000',3,10],5,5,1,1]],/no coincide/);
bloquea('E10 ids repetidos: bloquea',L=>{L[2]=JSON.parse(JSON.stringify(L[2]));L[2][1]=L[1][1];return L;},/ids repetidos/);
bloquea('E11 una operación que falta en medio (hueco): bloquea',L=>[...L.slice(0,2),...L.slice(3)],/no coincide/);
{const {plan,R,c}=prep();R.ops.get(c.locales[1]).idGartic=123;const r=R.reconciliarComposicion(c.id,servidor(plan,4));ok('E12 id del servidor distinto del anotado en el libro: bloquea',!r.ok&&/id distinto/.test(r.motivo),r.motivo);}
{const {plan,R,c}=prep(),n=plan.items.length,r=R.reconciliarComposicion(c.id,[...servidor(plan,n),...servidor(plan,1,190000)]);ok('E13 más operaciones que el plan: bloquea',!r.ok&&/más operaciones|nuevas/.test(r.motivo),r.motivo);}
{const {plan,R,c}=prep({conBase:false}),r=R.reconciliarComposicion(c.id,servidor(plan,3));ok('E14 sin estado remoto inicial registrado: no se puede comprobar por contenido',!r.ok&&/no registró/.test(r.motivo),r.motivo);}
