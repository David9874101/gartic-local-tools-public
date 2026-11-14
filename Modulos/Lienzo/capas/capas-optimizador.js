// GENERADO por Modulos/Lienzo/capas/empaquetar.mjs desde optimizar.mjs. NO EDITAR A MANO: se edita el módulo y se regenera.
(()=>{'use strict';if(window.GLTCapasOptimizador)return;
// Capas · Optimizador EXACTO del plan de composición (EXPERIMENTAL, 2026-11-13). Implementación propia; el laboratorio de Codex
// (laboratorio/pubopt en exp/glt-capas-publicacion-optim, c3d840d) solo sirvió de referencia de resultados: omitir pinceles que no cambian
// la imagen y reempaquetar los parches contra la imagen del plan base reduce operaciones sin cambiar ni un píxel.
// Se ejecuta en el documento oculto de la extensión, DESPUÉS del planificador (repintado.mjs), con su mismo ráster (flat/pix). No
// envía nada. Contrato: el plan resultante produce EXACTAMENTE la misma imagen RGBA (4 canales, 1516×848) que el plan base; si la
// verificación completa encuentra un solo píxel distinto, se devuelve el plan base sin cambios.
//  1. Omisión: de atrás hacia delante, un pincel se quita si la región de su caja envolvente (conservadora) queda idéntica al redibujar
//     solo las operaciones que tocan esa caja, en su orden. Fuera de la caja el pincel no pinta: la región basta.
//  2. Reempaquetado: los píxeles donde los pinceles restantes difieren de la imagen base se cubren con rectángulos opacos (tipo 6) de
//     su color final; un rectángulo solo cubre píxeles cuyo color base es el suyo (por eso el orden entre rectángulos no importa).
//  3. Verificación completa y elección del menor plan exacto (base, o la versión optimizada).
function crearOptimizador(RP){
 const W=1516,H=848,N=W*H,AA=3;
 // Caja conservadora de una operación (como la geometría del detector: radio = grosor/2 + L/4 + antialias, ampliado).
 function caja(v){const t=v[0];if(t===6||t===4||t===5||t===7||t===3){const [x1,y1,x2,y2]=v.slice(3,7),g=t===6?0:(v[2][1]/2+AA);return [Math.min(x1,x2)-g-1,Math.min(y1,y2)-g-1,Math.max(x1,x2)+g+1,Math.max(y1,y2)+g+1];}
  if(t!==1)return [0,0,W,H];const w=v[2][1];let x=v[3],y=v[4],x0=x,y0=y,x1=x,y1=y,L=0;
  for(let i=5;i+1<v.length;i+=2){const nx=x+v[i],ny=y+v[i+1];L=Math.max(L,Math.hypot(v[i],v[i+1]));x=nx;y=ny;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  const r=w/2+L/4+AA+1;return [Math.floor(x0-r),Math.floor(y0-r),Math.ceil(x1+r),Math.ceil(y1+r)];}
 const recorta=b=>[Math.max(0,b[0]),Math.max(0,b[1]),Math.min(W,b[2]),Math.min(H,b[3])];
 const cruzan=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
 // Lectura de una región con la misma ruta que pix(): copia a un lienzo de CPU (sin escalar) y getImageData.
 let lienzo=null,lector=null;
 function region(ops,b){if(!lienzo){lienzo=document.createElement('canvas');lienzo.width=W;lienzo.height=H;lector=document.createElement('canvas');}
  const x=lienzo.getContext('2d');x.globalCompositeOperation='source-over';x.globalAlpha=1;x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,ops,false);
  const w=b[2]-b[0],h=b[3]-b[1];lector.width=w;lector.height=h;const y=lector.getContext('2d',{willReadFrequently:true});y.globalCompositeOperation='copy';y.drawImage(lienzo,b[0],b[1],w,h,0,0,w,h);return y.getImageData(0,0,w,h).data;}
 const igualRegion=(P,R,b)=>{const w=b[2]-b[0];for(let yy=b[1];yy<b[3];yy++){let i=(yy*W+b[0])*4,j=(yy-b[1])*w*4;for(let k=0;k<w*4;k++)if(P[i+k]!==R[j+k])return false;}return true;};
 const igual=(A,B)=>{if(A.length!==B.length)return false;for(let i=0;i<A.length;i++)if(A[i]!==B[i])return false;return true;};
 const hex=(r,g,b)=>'#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
 // Reempaquetado exacto contra la imagen P (opaca): rectángulos monocromos voraces en las dos direcciones; se queda el que más cubre.
 function parches(F,P){const sucio=new Uint8Array(N),hecho=new Uint8Array(N);let n=0;
  for(let p=0;p<N;p++){const i=p*4;if(F[i]!==P[i]||F[i+1]!==P[i+1]||F[i+2]!==P[i+2]||F[i+3]!==P[i+3]){sucio[p]=1;n++;}}
  const out=[];const mismo=(p,c)=>P[p*4]===P[c*4]&&P[p*4+1]===P[c*4+1]&&P[p*4+2]===P[c*4+2]&&P[p*4+3]===P[c*4+3];
  const crecer=(x,y,c,primero)=>{let w=1,h=1;const fila=(yy,w)=>{for(let xx=x;xx<x+w;xx++)if(!mismo(yy*W+xx,c))return false;return true;},col=(xx,h)=>{for(let yy=y;yy<y+h;yy++)if(!mismo(yy*W+xx,c))return false;return true;};
   if(primero==='x'){while(x+w<W&&mismo(y*W+x+w,c))w++;while(y+h<H&&fila(y+h,w))h++;}else{while(y+h<H&&mismo((y+h)*W+x,c))h++;while(x+w<W&&col(x+w,h))w++;}return [w,h];};
  const cuenta=(x,y,w,h)=>{let k=0;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const q=yy*W+xx;if(sucio[q]&&!hecho[q])k++;}return k;};
  for(let p=0;p<N;p++){if(!sucio[p]||hecho[p])continue;const x=p%W,y=(p-x)/W;if(P[p*4+3]!==255)return null;// solo imagen opaca
   const a=crecer(x,y,p,'x'),b=crecer(x,y,p,'y'),[w,h]=cuenta(x,y,...a)>=cuenta(x,y,...b)?a:b;
   for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)hecho[yy*W+xx]=1;out.push([6,0,[hex(P[p*4],P[p*4+1],P[p*4+2]),1,10],x,y,x+w,y+h]);}
  return {rect:out,sucios:n};}
 // reloj: fuente de tiempo (solo las pruebas la sustituyen, para cortar de forma determinista en una fase concreta).
 // Presupuesto (EXP10): de trabajo (pruebas de región, DETERMINISTA) y de tiempo TOTAL (presupuestoMs: omisión, reempaquetado y verificación).
 // Si se agota cualquiera de ellos se devuelve el PLAN BASE (válido y con sus píxeles exactos), anotado en presupuestoAgotado: nunca un
 // resultado a medias ni un cálculo que supere el límite del servicio y deje el proyecto bloqueado. La optimización es solo una mejora.
 // Cooperativo (EXP10): cede el control cada ~12 ms (setTimeout 0). Así una cancelación (cerrar el documento oculto) surte efecto enseguida y su
 // trabajo con la GPU se intercala con los fotogramas de la página. El resultado no cambia (el presupuesto es de trabajo, no de tiempo).
 async function optimizar(planBase,{maxOps=Infinity,presupuestoPruebas=Infinity,presupuestoTrabajo=Infinity,presupuestoMs=Infinity,reloj=()=>performance.now()}={}){const t0=reloj();let agotado=null,trabajo=0,respiro=reloj();
  const P=RP.pix(RP.flat(planBase)),cajas=new Map(),c=v=>{let b=cajas.get(v);if(!b){b=recorta(caja(v));cajas.set(v,b);}return b;};
  let ops=planBase.slice(),pruebas=0;
  // 1. Omisión de pinceles, de atrás hacia delante (los rectángulos base se mantienen durante esta fase).
  for(let k=ops.length-1;k>=0;k--){if(reloj()-respiro>12){await new Promise(r=>setTimeout(r,0));respiro=reloj();}if(pruebas>=presupuestoPruebas){agotado='pruebas';break;}if(trabajo>=presupuestoTrabajo){agotado='trabajo';break;}if(reloj()-t0>presupuestoMs){agotado='tiempo';break;}const v=ops[k];if(v[0]!==1)continue;const b=c(v);if(b[2]<=b[0]||b[3]<=b[1]){continue;}
   const resto=ops.filter((o,i)=>i!==k&&cruzan(c(o),b));pruebas++;trabajo+=resto.length;
   if(igualRegion(P,region(resto,b),b))ops.splice(k,1);}
  const tarde=()=>reloj()-t0>presupuestoMs;
  const alBase=motivo=>({plan:planBase,estrategia:'base',base:planBase.length,ops:planBase.length,pincelesOmitidos:0,rectangulos:{base:planBase.filter(v=>v[0]===6).length,final:planBase.filter(v=>v[0]===6).length},
   imagenIgual:true,verificados:[],pruebasRegion:pruebas,trabajo,presupuestoAgotado:motivo,cabe:planBase.length<=maxOps,ms:Math.round(reloj()-t0)});
  if(agotado)return alBase(agotado);if(tarde())return alBase('tiempo');
  // 2. Reempaquetado de los parches contra P con los pinceles que quedan.
  const pinceles=ops.filter(v=>v[0]!==6),F=RP.pix(RP.flat(pinceles)),r=parches(F,P);
  if(tarde())return alBase('tiempo');const candidatos=[{nombre:'base',plan:planBase},{nombre:'omision',plan:ops}];if(r)candidatos.push({nombre:'omision+reempaquetado',plan:pinceles.concat(r.rect)});
  // 3. Verificación completa: cada candidato debe dar EXACTAMENTE P; gana el más corto.
  let mejor={nombre:'base',plan:planBase};const verificados=[];
  for(const x of candidatos){if(x.nombre==='base')continue;if(tarde())return alBase('tiempo');await new Promise(r=>setTimeout(r,0));const ok=igual(P,RP.pix(RP.flat(x.plan)));verificados.push({nombre:x.nombre,ops:x.plan.length,igual:ok});if(ok&&x.plan.length<mejor.plan.length)mejor=x;}
  return {plan:mejor.plan,estrategia:mejor.nombre,base:planBase.length,ops:mejor.plan.length,pincelesOmitidos:planBase.filter(v=>v[0]===1).length-mejor.plan.filter(v=>v[0]===1).length,rectangulos:{base:planBase.filter(v=>v[0]===6).length,final:mejor.plan.filter(v=>v[0]===6).length},
   imagenIgual:true,verificados,pruebasRegion:pruebas,trabajo,presupuestoAgotado:agotado,cabe:mejor.plan.length<=maxOps,ms:Math.round(reloj()-t0)};}
 return Object.freeze({optimizar,caja});}
window.GLTCapasOptimizador=Object.freeze({crearOptimizador});
})();
