// GENERADO por Modulos/Lienzo/capas/empaquetar.mjs desde repintado.mjs. NO EDITAR A MANO: se edita el módulo y se regenera.
(()=>{'use strict';if(window.GLTCapasRepintado)return;
// Capas · Repintado multicapa (EXPERIMENTAL, 2026-11-13). Copia del optimizador del laboratorio (laboratorio/multicapa/optimizador.mjs,
// validado en Gartic real con el plan de 321 operaciones de speedpaintFail: álbum = predicción, 0 px en 1516×848). Mismo algoritmo y mismo
// ráster; solo cambia el envoltorio: crearRepintado() DEVUELVE la API en vez de instalar un global, y el renderizador se recibe (por defecto
// window.GLTTurnRender). tests/lab/capas-composicion-modelo.mjs exige que reproduzca byte a byte el plan validado.
// No envía ni toca el documento: recibe una instantánea {capas:[{visible,opacidad,historial:[{v}]}]} y devuelve el plan y sus métricas.
//
// Notas del original:
// Publicación multicapa · optimizador de repintado (SOLO laboratorio, 2026-11-12). Implementación propia; no importa ni llama al
// emisor ni al publicador. Se instala en una página con GLTTurnRender (el modelo que el álbum real reprodujo con 0 px en los planes
// escala128 y alfa20). Objetivo: la composición local por capas; plan: operaciones originales sin borradores + pinceles predictores
// opcionales + rectángulos tipo 6 opacos que corrigen lo que el borrador entre capas cambia.
// Diferencias con el prototipo de 930 operaciones (exp/glt-capas-repintado 19ebbae):
//  1. Empaquetado con tolerancia: un rectángulo puede cubrir píxeles de colores objetivo distintos si existe un color a ≤ tol de todos
//     (intersección de intervalos por canal); con tol 0 equivale a exigir el mismo color. Crece en 2D (derecha/abajo y abajo/derecha).
//  2. Zona: solo se corrige dentro de la huella de los borradores (dilatada); fuera, el plan queda como una publicación sin borradores.
//  3. Predictores elegidos por simulación: cada candidato (trazo entero o tramos con tinta borrada, con su color dominante local) se
//     adopta solo si reduce el total de operaciones del plan reproducido entero.
// El plan se valida SIEMPRE reproduciéndolo completo (no el lienzo incremental) y midiendo contra el objetivo.
// Ráster (hecho real 2026-11-12, diagnostico-raster.mjs): el álbum pinta en un lienzo 2D por defecto (acelerado). Con ese contexto,
// GLTTurnRender reproduce el álbum real del plan de 353 con 0 px; con {willReadFrequently:true} (ráster de CPU) se aparta 45 082 px.
// Por eso los lienzos de dibujo usan el contexto por defecto y se LEEN copiándolos a un lienzo de CPU (leer directamente un lienzo
// acelerado puede hacer que Chrome lo pase a CPU). cpu=true conserva el modelo anterior, solo para comparar.
function crearRepintado({cpu=false,render=null}={}){
 const RENDER=render||window.GLTTurnRender;
 const W=1516,H=848,N=W*H;
 const cv=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;},ctx=c=>cpu?c.getContext('2d',{willReadFrequently:true}):c.getContext('2d');
 let lector=null;
 const paper=()=>{const c=cv(),x=ctx(c);x.fillStyle='#fff';x.fillRect(0,0,W,H);return c;};
 const pix=c=>{if(cpu)return ctx(c).getImageData(0,0,W,H).data;if(!lector){lector=cv();}const x=lector.getContext('2d',{willReadFrequently:true});x.globalCompositeOperation='copy';x.drawImage(c,0,0);return x.getImageData(0,0,W,H).data;};
 // Publicación plana como la ve el álbum: directamente sobre blanco (hecho real 2026-11-12: lienzo del álbum opaco e igual a este modelo).
 const flat=ops=>{const c=paper();RENDER.draw(ctx(c),ops,false);return c;};
 const capa=(ops)=>{const c=cv();RENDER.draw(ctx(c),ops,true);return c;};
 const opsDe=c=>{const k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true);return c.historial.slice(k+1).filter(e=>e.v).map(e=>e.v);};
 const visibles=d=>d.capas.filter(c=>c.visible);
 const local=(d,sinBorradores=false)=>{const c=paper(),x=ctx(c);for(const l of visibles(d)){x.globalAlpha=l.opacidad;x.drawImage(capa(opsDe(l).filter(v=>!sinBorradores||v[0]!==2)),0,0);}return c;};
 const hex=(r,g,b)=>'#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 function diff(A,B,zona=null){let px=0,max=0,mas1=0,fuera=0;const hist={};for(let p=0;p<N;p++){const i=p*4,m=Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]));if(m){px++;if(m>1)mas1++;if(zona&&!zona[p])fuera++;const k=m>8?'9+':String(m);hist[k]=(hist[k]||0)+1;if(m>max)max=m;}}return {px,max,mayoresDe1:mas1,fueraDeZona:zona?fuera:null,hist};}

 // Empaquetador. cur/tgt: RGBA; sucio = error > tol (y dentro de zona si se da). Devuelve rectángulos [x0,y0,x1,y1,r,g,b].
 function empaquetar(cur,tgt,{tol=0,zona=null,estricto=false}={}){
  const sucio=new Uint8Array(N);let n=0,bx0=W,by0=H,bx1=-1,by1=-1;
  for(let p=0;p<N;p++){if(zona&&!zona[p])continue;const i=p*4;if(Math.max(Math.abs(cur[i]-tgt[i]),Math.abs(cur[i+1]-tgt[i+1]),Math.abs(cur[i+2]-tgt[i+2]))>tol){sucio[p]=1;n++;const x=p%W,y=(p-x)/W;if(x<bx0)bx0=x;if(x>bx1)bx1=x;if(y<by0)by0=y;if(y>by1)by1=y;}}
  if(!n)return [];
  // Intervalo admisible acumulado (lo/hi por canal) al añadir el píxel p; false si queda vacío. Los píxeles limpios que el rectángulo
  // atraviese también deben seguir a ≤ tol de su objetivo (no se estropea nada: ni lo ya correcto ni lo ya corregido).
  const I=new Int16Array(6),S=new Int16Array(6);
  const reinicia=()=>{I[0]=I[2]=I[4]=0;I[1]=I[3]=I[5]=255;};
  const cabe=p=>{if(estricto&&zona&&!zona[p])return false;const i=p*4;for(let k=0;k<3;k++){const lo=Math.max(I[k*2],tgt[i+k]-tol),hi=Math.min(I[k*2+1],tgt[i+k]+tol);if(lo>hi)return false;S[k*2]=lo;S[k*2+1]=hi;}I.set(S);return true;};
  const guarda=()=>Int16Array.from(I),repone=s=>I.set(s);
  // Crece desde (x,y): primero en un eje hasta donde quepa, después en el otro mientras la franja entera quepa.
  function crecer(x,y,horizontalPrimero,hecho){reinicia();cabe(y*W+x);let x1=x+1,y1=y+1;
   const col=(xx,ya,yb)=>{const s=guarda();for(let yy=ya;yy<yb;yy++)if(!cabe(yy*W+xx)){repone(s);return false;}return true;};
   const fil=(yy,xa,xb)=>{const s=guarda();for(let xx=xa;xx<xb;xx++)if(!cabe(yy*W+xx)){repone(s);return false;}return true;};
   const utilCol=(xx,ya,yb)=>{for(let yy=ya;yy<yb;yy++){const p=yy*W+xx;if(sucio[p]&&!hecho[p])return true;}return false;};
   const utilFil=(yy,xa,xb)=>{for(let xx=xa;xx<xb;xx++){const p=yy*W+xx;if(sucio[p]&&!hecho[p])return true;}return false;};
   // Se permite atravesar hasta 2 columnas/filas sin nada pendiente si después hay algo pendiente (se recorta al final).
   const der=()=>{let ult=x1;while(x1<=bx1&&col(x1,y,y1)){x1++;if(utilCol(x1-1,y,y1))ult=x1;else if(x1-ult>2)break;}x1=ult;};
   const aba=()=>{let ult=y1;while(y1<=by1&&fil(y1,x,x1)){y1++;if(utilFil(y1-1,x,x1))ult=y1;else if(y1-ult>2)break;}y1=ult;};
   if(horizontalPrimero){der();reinicia();for(let yy=y;yy<y1;yy++)for(let xx=x;xx<x1;xx++)cabe(yy*W+xx);aba();}else{aba();reinicia();for(let yy=y;yy<y1;yy++)for(let xx=x;xx<x1;xx++)cabe(yy*W+xx);der();}
   reinicia();let gan=0;for(let yy=y;yy<y1;yy++)for(let xx=x;xx<x1;xx++){const p=yy*W+xx;cabe(p);if(sucio[p]&&!hecho[p])gan++;}
   return {x0:x,y0:y,x1,y1,gan,I:guarda()};}
  function pasada(porColumnas){const hecho=new Uint8Array(N),out=[];
   const visita=(x,y)=>{const p=y*W+x;if(!sucio[p]||hecho[p])return;const a=crecer(x,y,true,hecho),b=crecer(x,y,false,hecho),r=b.gan>a.gan?b:a;
    for(let yy=r.y0;yy<r.y1;yy++)for(let xx=r.x0;xx<r.x1;xx++)hecho[yy*W+xx]=1;
    // Color: el objetivo exacto si el rectángulo es de un solo color; si no, el centro del intervalo admisible.
    out.push([r.x0,r.y0,r.x1,r.y1,(r.I[0]+r.I[1])>>1,(r.I[2]+r.I[3])>>1,(r.I[4]+r.I[5])>>1]);};
   if(porColumnas){for(let x=bx0;x<=bx1;x++)for(let y=by0;y<=by1;y++)visita(x,y);}else for(let y=by0;y<=by1;y++)for(let x=bx0;x<=bx1;x++)visita(x,y);
   return out;}
  const a=pasada(false),b=pasada(true);return b.length<a.length?b:a;}
 const aOps=rs=>rs.map(r=>[6,0,[hex(r[4],r[5],r[6]),1,10],r[0],r[1],r[2],r[3]]);

 // Huella de los borradores (cualquier cobertura), dilatada «margen» píxeles: la única zona donde el plan se aparta de una
 // publicación normal sin borradores.
 function zonaBorradores(d,margen=2){const m=cv();RENDER.draw(ctx(m),visibles(d).flatMap(c=>opsDe(c).filter(v=>v[0]===2)),false);const M=pix(m),z=new Uint8Array(N);
  for(let p=0;p<N;p++)if(M[p*4+3]){const x=p%W,y=(p-x)/W;for(let dy=-margen;dy<=margen;dy++)for(let dx=-margen;dx<=margen;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<W&&yy<H)z[yy*W+xx]=1;}}return z;}

 // Candidatos de predictor para un borrador: el trazo entero y sus tramos con tinta realmente borrada, cada uno con el color
 // dominante de la composición inferior bajo la tinta que borra (ponderado por cobertura). lower/activa: lienzos antes del borrador.
 function candidatos(v,lower,activa){const pts=[[v[3],v[4]]];for(let i=5;i+1<v.length;i+=2){const q=pts.at(-1);pts.push([q[0]+v[i],q[1]+v[i+1]]);}
  const L=pix(lower),U=pix(activa),w=v[2],r=Math.ceil(w/2)+1;
  const dominante=(a,b)=>{const h=new Map();let tinta=0;for(let k=a;k<=b;k++){const [cx,cy]=pts[k];for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(H-1,Math.ceil(cy+r));y++)for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(W-1,Math.ceil(cx+r));x++){if((x-cx)**2+(y-cy)**2>(w/2+.5)**2)continue;const p=y*W+x,al=U[p*4+3];if(!al)continue;tinta+=al;const key=(L[p*4]<<16)|(L[p*4+1]<<8)|L[p*4+2];h.set(key,(h.get(key)||0)+al);}}
   let best=null,bw=0;for(const [k,x] of h)if(x>bw){bw=x;best=k;}return {tinta,color:best===null?null:hex(best>>16,(best>>8)&255,best&255)};};
  const trazo=(a,b,color)=>{const o=[1,0,[color,w,10],pts[a][0],pts[a][1]];for(let k=a+1;k<=b;k++)o.push(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]);if(a===b)o.push(0,0);return o;};
  const out=[],tot=dominante(0,pts.length-1);if(!tot.color)return out;out.push({tipo:'entero',ops:[trazo(0,pts.length-1,tot.color)]});
  // Tramos: puntos consecutivos cuya vecindad contiene tinta de la capa activa; cada tramo con su color dominante.
  const con=pts.map((_,k)=>dominante(k,k).tinta>0),tramos=[];for(let k=0;k<pts.length;k++){if(!con[k])continue;let j=k;while(j+1<pts.length&&con[j+1])j++;tramos.push([Math.max(0,k-1),Math.min(pts.length-1,j+1)]);k=j;}
  if(tramos.length&&!(tramos.length===1&&tramos[0][0]===0&&tramos[0][1]===pts.length-1)){const ops=tramos.map(([a,b])=>trazo(a,b,dominante(a,b).color)).filter(o=>o[2][0]);if(ops.length)out.push({tipo:'tramos',ops});}
  // Tramos partidos por cambio de color dominante local (ventana de 3 puntos).
  const loc=pts.map((_,k)=>dominante(Math.max(0,k-1),Math.min(pts.length-1,k+1)).color),porColor=[];for(let k=0;k<pts.length;k++){if(!loc[k]||!con[k])continue;let j=k;while(j+1<pts.length&&con[j+1]&&loc[j+1]===loc[k])j++;porColor.push(trazo(Math.max(0,k-1),Math.min(pts.length-1,j+1),loc[k]));k=j;}
  if(porColor.length>1&&porColor.length<=12)out.push({tipo:'por-color',ops:porColor});
  return out;}

 // Construye el plan. modo: 'directo' (sin predictores), 'entero' (predictor de trazo entero siempre, como el prototipo) o 'elegido'
 // (cada borrador prueba sus candidatos y se queda con el que menos operaciones totales da, o con ninguno).
 // soloZona: false (todo el lienzo), true (huella dilatada de los borradores) o 'cambios': exactamente los píxeles donde los
 // borradores cambian la composición local o donde lo añadido por el plan (predictores) cambia la publicación plana sin borradores.
 // Con 'cambios', todo píxel no corregido es idéntico, por construcción, al de publicar el mismo proyecto sin borradores.
 function planificar(d,{tol=0,modo='elegido',soloZona='cambios',margen=2}={}){const t0=performance.now(),T=pix(local(d)),cambios=soloZona==='cambios';
  let zonaT=null,Fsin=null;if(cambios){const Ts=pix(local(d,true));Fsin=pix(flat(visibles(d).flatMap(c=>opsDe(c).filter(v=>v[0]!==2))));zonaT=new Uint8Array(N);for(let p=0;p<N;p++){const i=p*4;if(T[i]!==Ts[i]||T[i+1]!==Ts[i+1]||T[i+2]!==Ts[i+2])zonaT[p]=1;}}
  const zonaFija=soloZona===true?zonaBorradores(d,margen):null;
  const zonaDe=F=>{if(!cambios)return zonaFija;const z=Uint8Array.from(zonaT);for(let p=0;p<N;p++){const i=p*4;if(F[i]!==Fsin[i]||F[i+1]!==Fsin[i+1]||F[i+2]!==Fsin[i+2])z[p]=1;}return z;};
  // Segmentos: operaciones originales en orden de capas; cada borrador es un hueco donde puede ir un predictor.
  const seg=[];let lower=paper();const huecos=[];
  for(const l of visibles(d)){const act=cv();for(const v of opsDe(l)){if(v[0]!==2){seg.push({ops:[v]});RENDER.draw(ctx(act),[v],true);continue;}
    const h={ops:[],cands:candidatos(v,lower,act),elegido:'ninguno'};seg.push(h);huecos.push(h);RENDER.draw(ctx(act),[v],true);}
   const nx=cv(),x=ctx(nx);x.drawImage(lower,0,0);x.globalAlpha=l.opacidad;x.drawImage(act,0,0);lower=nx;}
  const lista=()=>seg.flatMap(s=>s.ops),coste=()=>{const base=lista(),F=pix(flat(base));return base.length+empaquetar(F,T,{tol,zona:zonaDe(F),estricto:cambios}).length;};
  let evaluaciones=0;
  if(modo==='entero')for(const h of huecos){const c=h.cands.find(c=>c.tipo==='entero');if(c){h.ops=c.ops;h.elegido='entero';}}
  // Descenso por coordenadas: se repasan los borradores (máximo 3 vueltas) hasta que ningún cambio de candidato mejora el total.
  else if(modo==='elegido'){let mejor=coste();evaluaciones++;for(let vuelta=0,cambio=true;vuelta<3&&cambio;vuelta++){cambio=false;for(const h of huecos){h.costes=h.costes||{};
     for(const c of [{tipo:'ninguno',ops:[]},...h.cands]){if(c.tipo===h.elegido)continue;const prev=h.ops,pe=h.elegido;h.ops=c.ops;h.elegido=c.tipo;const k=coste();evaluaciones++;h.costes[c.tipo]=k;if(k<mejor){mejor=k;cambio=true;}else{h.ops=prev;h.elegido=pe;}}}}}
  const base=lista(),F0=pix(flat(base)),zona=zonaDe(F0),parches=aOps(empaquetar(F0,T,{tol,zona,estricto:cambios})),plan=base.concat(parches),R=pix(flat(plan));
  const tam={};for(const p of parches){const a=(p[5]-p[3])*(p[6]-p[4]),k=a===1?'1':a<=4?'2-4':a<=16?'5-16':'17+';tam[k]=(tam[k]||0)+1;}
  return {plan,ops:plan.length,originales:base.length-huecos.reduce((n,h)=>n+h.ops.length,0),predictores:huecos.reduce((n,h)=>n+h.ops.length,0),parches:parches.length,parchesPorArea:tam,elegidos:huecos.map(h=>h.elegido),candidatos:huecos.map(h=>({tipos:h.cands.map(c=>c.tipo+':'+c.ops.length),costes:h.costes||null})),
   metricas:diff(T,R,zona),enZona:zona?zona.reduce((a,b)=>a+b,0):null,fueraIgualAPublicacionNormal:cambios?(()=>{for(let p=0;p<N;p++){if(zona[p])continue;const i=p*4;if(R[i]!==Fsin[i]||R[i+1]!==Fsin[i+1]||R[i+2]!==Fsin[i+2])return false;}return true;})():null,
   dentroDeZona:zona?(()=>{let px=0,max=0;for(let p=0;p<N;p++){if(!zona[p])continue;const i=p*4,m=Math.max(Math.abs(T[i]-R[i]),Math.abs(T[i+1]-R[i+1]),Math.abs(T[i+2]-R[i+2]));if(m){px++;if(m>max)max=m;}}return {px,max};})():null,tol,modo,soloZona,evaluaciones,ms:Math.round(performance.now()-t0)};}

 // Referencias: desviación propia de publicar plano un proyecto por capas SIN borradores (redondeo de composición), y el daño de
 // publicar sin corregir nada.
 function referencias(d){const sinB=visibles(d).flatMap(c=>opsDe(c).filter(v=>v[0]!==2)),F=pix(flat(sinB)),zona=zonaBorradores(d,2);
  return {operacionesOriginales:visibles(d).reduce((n,c)=>n+opsDe(c).length,0),borradores:visibles(d).reduce((n,c)=>n+opsDe(c).filter(v=>v[0]===2).length,0),
   planoSinBorradores_vs_localSinBorradores:diff(pix(local(d,true)),F),planoSinBorradores_vs_objetivo:diff(pix(local(d)),F,zona),pixelesZona:zona.reduce((a,b)=>a+b,0)};}
 // Comprobación del modelo plano: capa transparente compuesta sobre blanco frente a dibujo directo sobre blanco.
 function modelos(ops){const a=pix(flat(ops)),c=paper();ctx(c).drawImage(capa(ops),0,0);return diff(a,pix(c));}
 // ── Añadido al envoltorio (2026-11-13), NO cambia el algoritmo: sonda del ráster del navegador. El plan solo vale si el lienzo 2D por
 // defecto pinta igual que el validado en el álbum real y de forma determinista. Medido: con Skia Graphite el mismo dibujo pintado dos
 // veces difiere (no determinista) y con el lienzo sin acelerar el ráster es otro (plan de 353 en vez de 321). huella: FNV-1a de 32 bits de
 // los píxeles de una figura fija (pinceles de varios grosores y opacidades y un rectángulo). modo: 'cpu' si el lienzo por defecto pinta
 // igual que uno de CPU (willReadFrequently), si no 'acelerado'. ops: además, el propio dibujo pintado dos veces debe dar lo mismo.
 const SONDA=[[1,0,['#E02020',28,3],40,40,60,10,60,-10,40,25],[1,0,['#2040E0',18,5],60,100,80,-30,40,20],[1,0,['#20A040',3,10],20,20,150,60,-40,50],[1,0,['#FFD3C9',8,10],100,30,-50,70,30,20],[1,0,['#202020',24,1],200,60,90,40],[6,0,['#7F6F6E',1,10],10,130,30,150]];
 const huellaPix=P=>{let h=0x811c9dc5;for(let i=0;i<P.length;i++){h^=P[i];h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');};
 function sonda(ops=null){const a=huellaPix(pix(flat(SONDA))),b=huellaPix(pix(flat(SONDA)));
  const c=cv(),k=c.getContext('2d',{willReadFrequently:true});k.fillStyle='#fff';k.fillRect(0,0,W,H);RENDER.draw(k,SONDA,false);const enCpu=huellaPix(k.getImageData(0,0,W,H).data);
  let dibujo=null;if(ops){const x=huellaPix(pix(flat(ops))),y=huellaPix(pix(flat(ops)));dibujo={igual:x===y,huella:x};}
  return {huella:a,determinista:a===b&&(!dibujo||dibujo.igual),modo:a===enCpu?'cpu':'acelerado',dibujo,lecturas:lecturas()};}
 // Integridad de las LECTURAS (2026-11-13, medido en Brave: en cualquier web, Shields altera getImageData con ruido determinista que
 // depende del sitio, de la sesión y del contenido; en archivos locales y páginas de la extensión, no). Un rectángulo sólido debe leerse
 // exacto con cualquier ráster, y dos dibujos que solo difieren en una esquina deben leerse iguales fuera de ella. Si no, ninguna
 // predicción por píxeles es fiable (y el «modo» de arriba tampoco).
 function lecturas(){let alteradas=0;for(const o of [undefined,{willReadFrequently:true}]){const c=document.createElement('canvas');c.width=64;c.height=64;const x=c.getContext('2d',o);x.fillStyle='#7F6F6E';x.fillRect(0,0,64,64);
   const d=x.getImageData(0,0,64,64).data;for(let i=0;i<d.length;i+=4)if(d[i]!==127||d[i+1]!==111||d[i+2]!==110||d[i+3]!==255)alteradas++;}
  const pinta=extra=>{const c=document.createElement('canvas');c.width=200;c.height=150;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,200,150);RENDER.draw(x,SONDA.slice(0,3),false);if(extra){x.fillStyle='#000';x.fillRect(180,130,20,20);}return x.getImageData(0,0,200,150).data;};
  const A=pinta(false),B=pinta(true);let dependeDelContenido=0;for(let y=0;y<150;y++)for(let x=0;x<200;x++){if(x>=180&&y>=130)continue;const i=(y*200+x)*4;if(A[i]!==B[i]||A[i+1]!==B[i+1]||A[i+2]!==B[i+2]||A[i+3]!==B[i+3])dependeDelContenido++;}
  return {alteradas,dependeDelContenido,exactas:!alteradas&&!dependeDelContenido};}
 return Object.freeze({planificar,referencias,empaquetar,diff,flat,local,modelos,pix,cpu,sonda});
}
window.GLTCapasRepintado=Object.freeze({crearRepintado});
})();
