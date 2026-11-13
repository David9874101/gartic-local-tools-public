// Núcleo de capas (experimental, puro: sin DOM, canvas ni temporizadores) · Geometría CONSERVADORA para el detector.
// Cada operación se describe como cápsulas (segmentos con radio) y polígonos convexos inflados. Si dos operaciones PUEDEN tocarse,
// se dice que se tocan: el detector puede dar falsos positivos (bloquea algo publicable) pero no falsos negativos.
// Margen del pincel: Gartic pinta curvas cuadráticas entre puntos medios; la curva se aparta del polígono de control como mucho
// L/4 (L = segmento más largo), y se añade 1,5 px por el antialias.
const AA=1.5;
const pts=v=>{const p=[[v[3],v[4]]];for(let i=5;i+1<v.length;i+=2){const q=p[p.length-1];p.push([q[0]+v[i],q[1]+v[i+1]]);}return p;};
const elipse=(x1,y1,x2,y2,n=32)=>{const cx=(x1+x2)/2,cy=(y1+y2)/2,rx=Math.abs(x2-x1)/2,ry=Math.abs(y2-y1)/2;return Array.from({length:n},(_,i)=>[cx+rx*Math.cos(i/n*2*Math.PI),cy+ry*Math.sin(i/n*2*Math.PI)]);};
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
// Primitivas de una operación: {c:[[a,b,r],…]} cápsulas y {p:[[poligono,r],…]} polígonos convexos.
export function primitivas(v){const t=v[0],caps=[],pols=[];
 if(t===1||t===2){const p=pts(v),w=t===1?v[2][1]:v[2];let L=0;for(let i=1;i<p.length;i++)L=Math.max(L,Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
  const r=w/2+L/4+AA;if(p.length===1)caps.push([p[0],p[0],r]);for(let i=1;i<p.length;i++)caps.push([p[i-1],p[i],r]);}
 else if(t>=3&&t<=7){const [x1,y1,x2,y2]=v.slice(3,7),r=v[2][1]/2+AA;
  if(t===3)caps.push([[x1,y1],[x2,y2],r]);
  else if(t===4||t===5){const poly=t===4?rect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)):elipse(x1,y1,x2,y2);poly.forEach((a,i)=>caps.push([a,poly[(i+1)%poly.length],r]));}
  else pols.push([t===6?rect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)):elipse(x1,y1,x2,y2),AA+1]);}
 else if(t===8)for(let i=3;i+3<v.length;i+=5)pols.push([rect(v[i],v[i+1],v[i+2],v[i+3]),AA]);
 return {caps,pols};}
const d2=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
const cruza=(a,b,c,d)=>{const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));return o(a,b,c)!==o(a,b,d)&&o(c,d,a)!==o(c,d,b);};
const segSeg=(a,b,c,d)=>cruza(a,b,c,d)?0:Math.min(d2(a,c,d),d2(b,c,d),d2(c,a,b),d2(d,a,b));
const dentro=(p,poly)=>{let s=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],c=(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);if(c){if(s&&Math.sign(c)!==s)return false;s=Math.sign(c);}}return true;};
const segPol=(a,b,poly)=>dentro(a,poly)||dentro(b,poly)?0:Math.min(...poly.map((p,i)=>segSeg(a,b,p,poly[(i+1)%poly.length])));
const polPol=(P,Q)=>P.some(p=>dentro(p,Q))||Q.some(q=>dentro(q,P))?0:Math.min(...P.map((p,i)=>segPol(p,P[(i+1)%P.length],Q)));
// Rendimiento (2026-11-13): el detector se evalúa en cada decisión de la política (cada 400 ms) con todos los borradores contra todo lo de
// debajo; con proyectos grandes saturaba el hilo de la página. Dos medidas que NO cambian ningún resultado:
//  · Descarte por cajas: cada primitiva lleva la caja de su núcleo ampliada con su radio. Si dos cajas están separadas en un eje por más
//    de EPS, la distancia entre las primitivas supera r+s y la comparación original habría dado «no se tocan» para ese par. EPS (1e-6)
//    absorbe el redondeo, muy por encima del error de las sumas y muy por debajo de cualquier distancia del lienzo.
//  · Memoria de primitivas por operación (WeakMap sobre el propio array, que el núcleo no modifica tras crearlo; se comprueba una clave
//    de forma por si acaso). Las copias nuevas simplemente se recalculan.
const EPS=1e-6,MEMO=new WeakMap();
const cajaDe=(ps,r)=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of ps){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<y0)y0=p[1];if(p[1]>y1)y1=p[1];}return [x0-r,y0-r,x1+r,y1+r];};
const separadas=(p,q)=>p[0]-q[2]>EPS||q[0]-p[2]>EPS||p[1]-q[3]>EPS||q[1]-p[3]>EPS;
const claveForma=v=>v.length+'|'+v[0]+'|'+(Array.isArray(v[2])?v[2][1]:v[2])+'|'+v[3]+'|'+v[4]+'|'+v[v.length-2]+'|'+v[v.length-1];
function preparada(v){const k=claveForma(v),m=MEMO.get(v);if(m&&m.k===k)return m;const {caps,pols}=primitivas(v);
 const C=caps.map(([a,b,r])=>({a,b,r,q:cajaDe([a,b],r)})),Q=pols.map(([P,r])=>({P,r,q:cajaDe(P,r)}));
 let t=null;for(const x of [...C,...Q])t=t?[Math.min(t[0],x.q[0]),Math.min(t[1],x.q[1]),Math.max(t[2],x.q[2]),Math.max(t[3],x.q[3])]:x.q.slice();
 const o={k,C,Q,q:t};MEMO.set(v,o);return o;}
// ¿Pueden tocarse las operaciones u y v? (conservador; mismo resultado que la comparación de todas las parejas)
export function tocan(u,v){const A=preparada(u),B=preparada(v);if(!A.q||!B.q||separadas(A.q,B.q))return false;
 for(const x of A.C){if(separadas(x.q,B.q))continue;const [a,b,r]=[x.a,x.b,x.r];
  for(const y of B.C)if(!separadas(x.q,y.q)&&segSeg(a,b,y.a,y.b)<=r+y.r)return true;
  for(const y of B.Q)if(!separadas(x.q,y.q)&&segPol(a,b,y.P)<=r+y.r)return true;}
 for(const x of A.Q){if(separadas(x.q,B.q))continue;
  for(const y of B.C)if(!separadas(x.q,y.q)&&segPol(y.a,y.b,x.P)<=x.r+y.r)return true;
  for(const y of B.Q)if(!separadas(x.q,y.q)&&polPol(x.P,y.P)<=x.r+y.r)return true;}
 return false;}
// La comparación original sin descartes (referencia de equivalencia para las pruebas; no la usa el producto).
export function tocanExhaustivo(u,v){const A=primitivas(u),B=primitivas(v);
 for(const [a,b,r] of A.caps){for(const [c,d,s] of B.caps)if(segSeg(a,b,c,d)<=r+s)return true;for(const [P,s] of B.pols)if(segPol(a,b,P)<=r+s)return true;}
 for(const [P,r] of A.pols){for(const [c,d,s] of B.caps)if(segPol(c,d,P)<=r+s)return true;for(const [Q,s] of B.pols)if(polPol(P,Q)<=r+s)return true;}
 return false;}
