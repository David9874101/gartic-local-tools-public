// GENERADO por Modulos/Lienzo/capas/empaquetar.mjs desde nucleo/*.mjs. NO EDITAR A MANO: se edita el módulo y se regenera.
// Núcleo de capas (experimental): modelo, historiales, captura, reloj, planificador y libro. Sin DOM, temporizadores ni envíos.
(()=>{'use strict';if(window.GLTCapasNucleo)return;const M={};
// ── geometria.mjs ──
M.geometria=(()=>{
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
function primitivas(v){const t=v[0],caps=[],pols=[];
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
function tocan(u,v){const A=preparada(u),B=preparada(v);if(!A.q||!B.q||separadas(A.q,B.q))return false;
 for(const x of A.C){if(separadas(x.q,B.q))continue;const [a,b,r]=[x.a,x.b,x.r];
  for(const y of B.C)if(!separadas(x.q,y.q)&&segSeg(a,b,y.a,y.b)<=r+y.r)return true;
  for(const y of B.Q)if(!separadas(x.q,y.q)&&segPol(a,b,y.P)<=r+y.r)return true;}
 for(const x of A.Q){if(separadas(x.q,B.q))continue;
  for(const y of B.C)if(!separadas(x.q,y.q)&&segPol(y.a,y.b,x.P)<=x.r+y.r)return true;
  for(const y of B.Q)if(!separadas(x.q,y.q)&&polPol(x.P,y.P)<=x.r+y.r)return true;}
 return false;}
// La comparación original sin descartes (referencia de equivalencia para las pruebas; no la usa el producto).
function tocanExhaustivo(u,v){const A=primitivas(u),B=primitivas(v);
 for(const [a,b,r] of A.caps){for(const [c,d,s] of B.caps)if(segSeg(a,b,c,d)<=r+s)return true;for(const [P,s] of B.pols)if(segPol(a,b,P)<=r+s)return true;}
 for(const [P,r] of A.pols){for(const [c,d,s] of B.caps)if(segPol(c,d,P)<=r+s)return true;for(const [Q,s] of B.pols)if(polPol(P,Q)<=r+s)return true;}
 return false;}
return {primitivas,tocan,tocanExhaustivo};})();
// ── reloj.mjs ──
M.reloj=(()=>{
// Núcleo de capas (experimental, puro) · Reloj del turno (E5). Implementación propia del comportamiento observado: el reloj de
// Gartic es del cliente y empieza al recibir el turno; dibujo 150 s y escritura 40 s de base; RÁPIDO (3) ×0,5, LENTO (1) ×2,
// progresivas (5 decreciente, 8 creciente), primer turno ×0,2 (9) o ×2 (10); 4, 6 y 7 con el reloj bloqueado hasta un evento y
// luego ¼. Medido en real: RÁPIDO 75,00 s y LENTO 300,00 s (±10 ms). Nunca se presenta una estimación como certeza.
const BASE_MS=Object.freeze({dibujo:150000,escritura:40000});
const REDUCIDAS=new Set([4,6,7]);
// Duración del turno en ms, o null si no se puede saber (velocidad desconocida o reloj bloqueado).
function duracionTurno({speed,pantalla='dibujo',turnNum=0,turnMax=1,relojIniciado=true}){const r0=BASE_MS[pantalla];if(!r0||!Number.isInteger(speed))return null;
 if(REDUCIDAS.has(speed))return relojIniciado?r0/4:null;
 if(speed===9)return turnNum===0?r0*.2:r0;if(speed===10)return turnNum===0?r0*2:r0;
 if(speed===5||speed===8){if(!(turnMax>0))return null;const t=.2*r0,a=Math.pow((2*r0-t)/100,1/turnMax);return speed===5?t+100*Math.pow(a,turnMax-turnNum):t+100*Math.pow(a,turnNum+1);}
 if(speed===3)return r0*.5;if(speed===1)return r0*2;if(speed===2)return r0;return null;}
// Estimación del tiempo restante. origen del inicio: 'servidor' (elapsedTime al entrar/reconectar), 'evento' (llegada del turno),
// 'ruta' (llegada a /draw, más tarde que el evento: +1 s de margen) o null. Clases: A solo con el dato del servidor y en solitario;
// B estimado en solitario; C desconocido o solo cota superior (multijugador: el turno puede terminar antes).
function restante({speed,pantalla,turnNum,turnMax,relojIniciado=true,inicioMs=null,origen=null,ahoraMs,multijugador=false}){
 const d=duracionTurno({speed,pantalla,turnNum,turnMax,relojIniciado});
 if(d==null||!Number.isFinite(inicioMs)||!Number.isFinite(ahoraMs)||!origen)return {clase:'C',ms:null,cota:false,motivo:d==null?'duración desconocida':'inicio del turno desconocido'};
 const ms=Math.max(0,d-(ahoraMs-inicioMs)-(origen==='ruta'?1000:0));
 if(multijugador)return {clase:'C',ms,cota:true,motivo:'multijugador: el turno puede terminar antes (cota superior)'};
 return {clase:origen==='servidor'?'A':'B',ms,cota:false,motivo:origen==='servidor'?'tiempo transcurrido enviado por el servidor':'estimado desde el inicio observado del turno'};}
// Estado temporal del turno (2026-11-13), tres valores y nada intermedio:
//  · LIMITADO_CONFIRMADO: cuenta atrás conocida (clase A/B de restante()) con una velocidad que no es de reloj detenido.
//  · ILIMITADO_CONFIRMADO: el propio cliente de Gartic muestra su reloj DETENIDO en este turno (bloqueado=true: el reloj de la pantalla
//    de dibujo está «bloqueado»), en solitario, y la velocidad conocida, si la hay, es de reloj detenido. Según el bundle de referencia,
//    el reloj solo se detiene con las velocidades 4, 6 y 7 (OBRA MAESTRA impone 7, «decisión del anfitrión») y arranca al llegar el
//    evento 25; entonces quedan r/4 (37,5 s en dibujo). Mientras siga detenido, el turno no termina por tiempo.
//  · DESCONOCIDO: todo lo demás (multijugador, velocidad o inicio desconocidos, reloj detenido que ya arrancó, señales contradictorias).
// bloqueado: true (reloj detenido visible), false (reloj visible en marcha) o null (no se ve el reloj). No sustituye a restante().
const RELOJ_DETENIDO=Object.freeze([4,6,7]);
function estadoTemporal({reloj=null,speed=null,bloqueado=null,multijugador=false}={}){
 const detenida=Number.isInteger(speed)&&RELOJ_DETENIDO.includes(speed),des=motivo=>({estado:'DESCONOCIDO',reloj:{clase:'C',ms:reloj?.ms??null,cota:!!reloj?.cota,motivo}});
 if(multijugador)return des('multijugador: el turno puede terminar antes');
 if(bloqueado===true)return Number.isInteger(speed)&&!detenida?des(`señales contradictorias: reloj detenido con la velocidad ${speed}`):{estado:'ILIMITADO_CONFIRMADO',reloj:{clase:'I',ms:null,cota:false,motivo:'reloj del turno detenido por Gartic (sin límite mientras no se arranque)'}};
 if(detenida)return des(bloqueado===false?'el reloj detenido ya arrancó en un momento no observado':'velocidad de reloj detenido sin ver el reloj del turno');
 if(reloj&&(reloj.clase==='A'||reloj.clase==='B')&&Number.isFinite(reloj.ms))return {estado:'LIMITADO_CONFIRMADO',reloj};
 return des(reloj?.motivo||'tiempo del turno desconocido');}
return {BASE_MS,duracionTurno,restante,RELOJ_DETENIDO,estadoTemporal};})();
// ── documento.mjs ──
M.documento=(()=>{
// Núcleo de capas (experimental, puro) · Documento: capas con historial propio, capa activa, orden, visibilidad, bloqueo y estado de
// publicación con transiciones explícitas. Cada entrada de historial es una operación del protocolo (id 0 hasta publicar), un
// «vaciar» (borrar toda la capa) o una entrada «sin conversión» (lazo o relleno capturados, aún no publicables). Una entrada por acción
// del pintor, para que deshacer y rehacer de la capa coincidan con los del pintor local.
// Reglas (diseño V1, opción C): publicación de abajo arriba; lo publicado no se edita, deshace, mueve ni elimina; una capa que tiene por
// encima algo publicado deja de admitir trazos (lo nuevo saldría encima); fondo y heredado no son capas editables.
const ESTADOS=Object.freeze(['editable','pendiente','publicando','publicada','parcial','borrador','archivada']);
// Transiciones permitidas del estado de publicación de una capa.
const TRANSICIONES=Object.freeze({editable:['pendiente','borrador'],pendiente:['editable','publicando','borrador'],publicando:['publicada','parcial'],
 parcial:['pendiente','publicada','archivada'],publicada:['archivada'],borrador:['editable','archivada'],archivada:[]});
const HEX=/^#[0-9A-F]{6}$/,ent=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
function validarOp(v){const t=v?.[0];if(!Array.isArray(v))return 'no es una lista';
 if(t===1){if(!Array.isArray(v[2])||!HEX.test(v[2][0])||!ent(v[2][1],1,200)||!ent(v[2][2],1,10)||v.length<5||(v.length-5)%2)return 'pincel inválido';}
 else if(t===2){if(!ent(v[2],1,200)||v.length<5||(v.length-5)%2)return 'borrador inválido';}
 else if(t>=3&&t<=7){if(!Array.isArray(v[2])||!HEX.test(v[2][0])||!ent(v[2][1],1,200)||!ent(v[2][2],1,10)||v.length!==7)return 'forma inválida';}
 else if(t===8){if(!Array.isArray(v[2])||!HEX.test(v[2][0])||!ent(v[2][1],1,10)||(v.length-3)%5)return 'rectángulos inválidos';}
 else return 'herramienta no admitida en una capa: '+t;
 return v.slice(3).every(Number.isInteger)?null:'coordenadas no enteras';}
const copia=x=>JSON.parse(JSON.stringify(x));

class Documento{
 constructor({turno=null,fondo=[],heredado=[]}={}){this.turno=turno;this.fondo=copia(fondo);this.heredado=copia(heredado);this.capas=[];this.activa=null;this.sec=0;}
 capa(id){const c=this.capas.find(c=>c.id===id);if(!c)throw Error('Capa inexistente: '+id);return c;}
 publicadas(c){return c.historial.some(e=>e.publicada);}
 // ¿Hay por encima de c alguna capa con algo publicado? Entonces lo que se añada a c saldría encima de eso en el servidor.
 tapadaPorPublicado(c){return this.capas.slice(this.capas.indexOf(c)+1).some(x=>this.publicadas(x));}
 editable(c){if(c.estado!=='editable')throw Error(`Capa en estado ${c.estado}: no editable`);if(c.bloqueada)throw Error('Capa bloqueada');
  if(this.tapadaPorPublicado(c))throw Error('Hay capas publicadas por encima: lo nuevo se publicaría encima de ellas');}
 crear(nombre='Capa'){const c={id:'c'+(++this.sec),nombre:String(nombre),visible:true,bloqueada:false,opacidad:1,estado:'editable',historial:[],rehacer:[]};this.capas.push(c);this.activa=c.id;return c.id;}
 activar(id){this.capa(id);this.activa=id;}
 renombrar(id,n){this.capa(id).nombre=String(n);}
 visible(id,b){this.capa(id).visible=!!b;}
 bloquear(id,b){this.capa(id).bloqueada=!!b;}
 // La opacidad de capa es de VISTA en V1: con opacidad < 1 la capa no es publicable (el detector lo marca).
 opacidad(id,a){const n=Number(a);if(!Number.isFinite(n))throw Error('Opacidad inválida');this.capa(id).opacidad=Math.max(0,Math.min(1,n));}
 eliminar(id){const c=this.capa(id);if(this.publicadas(c)||c.estado==='publicando')throw Error('La capa tiene operaciones publicadas o en publicación');this.capas.splice(this.capas.indexOf(c),1);if(this.activa===id)this.activa=this.capas.at(-1)?.id??null;}
 // Reordenar: solo capas sin nada publicado, y nunca por debajo de la última capa con algo publicado.
 mover(id,pos){const c=this.capa(id);if(this.publicadas(c)||c.estado!=='editable')throw Error('Solo se reordenan capas editables sin nada publicado');
  const i=this.capas.indexOf(c);this.capas.splice(i,1);let suelo=0;this.capas.forEach((x,k)=>{if(this.publicadas(x))suelo=k+1;});
  if(pos<suelo){this.capas.splice(i,0,c);throw Error('No se puede colocar por debajo de una capa publicada');}this.capas.splice(Math.min(pos,this.capas.length),0,c);}
 // Historial de la capa activa (o de la indicada). Devuelve el id local de la entrada.
 anadir(id,entrada){const c=this.capa(id);this.editable(c);const e={local:'o'+(++this.sec),...copia(entrada),publicada:false};
  if(e.v){const m=validarOp(e.v);if(m)throw Error(m);e.v[1]=0;}c.historial.push(e);c.rehacer.length=0;return e.local;}
 dibujar(id,v){return this.anadir(id,{v});}
 vaciar(id){return this.anadir(id,{vaciar:true});}
 sinConversion(id,origen,motivo){return this.anadir(id,{sinConversion:true,origen,motivo});}
 deshacer(id){const c=this.capa(id);this.editable(c);const e=c.historial.at(-1);if(!e||e.publicada)return false;c.rehacer.push(c.historial.pop());return true;}
 rehacer(id){const c=this.capa(id);this.editable(c);if(!c.rehacer.length)return false;c.historial.push(c.rehacer.pop());return true;}
 // Eventos de la captura (R2) aplicados a la capa activa.
 aplicarCaptura(ev,id=this.activa){if(!id)throw Error('Sin capa activa');
  if(ev.tipo==='op')return this.dibujar(id,ev.v);if(ev.tipo==='deshacer')return this.deshacer(id);if(ev.tipo==='rehacer')return this.rehacer(id);
  if(ev.tipo==='vaciar')return this.vaciar(id);if(ev.tipo==='sin-conversion')return this.sinConversion(id,ev.origen,ev.motivo);throw Error('Evento desconocido: '+ev.tipo);}
 // Contenido efectivo de una capa: lo que queda tras el último «vaciar».
 efectivas(c){const k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true);return c.historial.slice(k+1);}
 transicion(id,a){const c=this.capa(id);if(!(TRANSICIONES[c.estado]||[]).includes(a))throw Error(`Transición no permitida: ${c.estado} → ${a}`);c.estado=a;}
 exportar(){return copia({schema:'glt-capas-nucleo-v1',turno:this.turno,activa:this.activa,sec:this.sec,capas:this.capas,fondo:[],heredado:[]});}
 static importar(j,{fondo=[],heredado=[]}={}){if(j?.schema!=='glt-capas-nucleo-v1'||!Array.isArray(j.capas))throw Error('Proyecto inválido');
  const d=new Documento({turno:j.turno,fondo,heredado});d.sec=Number(j.sec)||0;
  for(const c of j.capas){if(!ESTADOS.includes(c.estado))throw Error('Estado inválido: '+c.estado);for(const e of [...c.historial,...c.rehacer])if(e.v){const m=validarOp(e.v);if(m)throw Error(m);}d.capas.push(copia(c));}
  d.activa=d.capas.some(c=>c.id===j.activa)?j.activa:d.capas.at(-1)?.id??null;return d;}
}
return {ESTADOS,TRANSICIONES,validarOp,Documento};})();
// ── captura.mjs ──
M.captura=(()=>{
// Núcleo de capas (experimental, puro) · R2: captura de trazos LOCALES en formato del protocolo.
// Implementa la MISMA interfaz que el pintor usa con su proxy (beginStroke, moveStroke, endStroke, record, stagePixelChange), de modo
// que un GLTPainter en modo localOnly le entrega sus llamadas con la opción sink (painter.js, R2). Convierte con las mismas reglas que el emisor (ws-protocol-main.js de 810e430):
//  · coordenadas: escala uniforme centrada s=min(GW/w,GH/h), redondeo al entero; puntos fuera de [0,w]×[0,h] se ignoran;
//  · movimientos nulos tras redondear se omiten; grosor = política.wire(tamaño·s) (tamaño 0/no numérico → 6); opacidad
//    = clamp(round(o·10),1,10); color #RRGGBB en mayúsculas o #000000; borrador = [2,id,grosor,…].
// Lazo y relleno: el emisor los convierte en rectángulos (tipo 8) con un algoritmo propio que aún no está separado del emisor; aquí se
// registran como «sin conversión» y el detector los marca como no publicables hasta que esa conversión sea compartida.
// No transmite: entrega eventos a alEvento({tipo:'op'|'deshacer'|'rehacer'|'vaciar'|'sin-conversion', …}).
function crearCaptura({espacio={w:1516,h:848},juego={w:1516,h:848},politica,alEvento}){
 if(!politica||typeof politica.wire!=='function')throw Error('Falta la política de grosores (GLTSizePolicy)');
 const s=Math.min(juego.w/espacio.w,juego.h/espacio.h),ox=(juego.w-espacio.w*s)/2,oy=(juego.h-espacio.h*s)/2;
 const aJuego=p=>[Math.round(ox+p[0]*s),Math.round(oy+p[1]*s)];
 const valido=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=0&&p[0]<=espacio.w&&p[1]>=0&&p[1]<=espacio.h;
 const color=c=>/^#[0-9a-f]{6}$/i.test(c)?c.toUpperCase():'#000000',alfa=o=>{const n=Number.isFinite(Number(o))?Math.max(0,Math.min(1,Number(o))):1;return Math.max(1,Math.min(10,Math.round(n*10)));};
 const grosor=g=>politica.wire((Number(g)||6)*s);
 const vivos=new Map();let sec=0;const emitir=e=>{try{alEvento?.(e);}catch{}};
 return Object.freeze({
  beginStroke({tool,color:c,opacity,size,point}){const id=++sec;
   if(!valido(point)||!['brush','eraser'].includes(tool)){vivos.set(id,{invalido:true});return id;}
   const q=aJuego(point),v=tool==='brush'?[1,0,[color(c),grosor(size),alfa(opacity)],q[0],q[1]]:[2,0,grosor(size),q[0],q[1]];vivos.set(id,{v,x:q[0],y:q[1]});return id;},
  moveStroke(id,points){const t=vivos.get(id);if(!t||t.invalido||!Array.isArray(points))return false;
   for(const p of points){if(!valido(p))continue;const q=aJuego(p),dx=q[0]-t.x,dy=q[1]-t.y;if(!dx&&!dy)continue;t.v.push(dx,dy);t.x=q[0];t.y=q[1];}return true;},
  // Cancelado (pointercancel): el pintor descarta el trazo local; no queda operación.
  endStroke(id,cancel=false){const t=vivos.get(id);vivos.delete(id);if(!t)return false;if(!cancel)emitir(t.invalido?{tipo:'sin-conversion',origen:'trazo',motivo:'inicio fuera del lienzo o herramienta desconocida'}:{tipo:'op',v:t.v});return true;},
  record(op){if(!op||typeof op!=='object')return false;
   if(op.type==='undo')return emitir({tipo:'deshacer'}),true;if(op.type==='redo')return emitir({tipo:'rehacer'}),true;if(op.type==='clear')return emitir({tipo:'vaciar'}),true;
   if(op.type==='shape'){if(![3,4,5,6,7].includes(op.tool)||!Array.isArray(op.points)||op.points.length!==2||!op.points.every(valido))return emitir({tipo:'sin-conversion',origen:'forma',motivo:'puntos fuera del lienzo'}),false;
    const [a,b]=op.points.map(aJuego);return emitir({tipo:'op',v:[op.tool,0,[color(op.color),grosor(op.size),alfa(op.opacity)],a[0],a[1],b[0],b[1]]}),true;}
   if(op.type==='lasso'||op.type==='fill')return emitir({tipo:'sin-conversion',origen:op.type,motivo:'conversión a tipo 8 no compartida con el emisor',datos:{color:op.color,opacity:op.opacity}}),true;
   return false;},
  // Los parches de píxeles son del pintor local: la captura no los necesita.
  stagePixelChange:()=>true});}
return {crearCaptura};})();
// ── libro.mjs ──
M.libro=(()=>{
// Núcleo de capas (experimental, puro) · Libro de publicación persistente: estado de cada operación publicada o intentada, por turno.
// Estados por operación:
//  planificada → encolada (órdenes entregadas al emisor) → escrita (todas sus tramas escritas en el socket; NO es confirmación) |
//  cancelada (retirada de la cola antes de escribirse) | parcial (alguna trama escrita y otra no: solo M1) | no_enviada (nunca se
//  entregó) | incierta (entregada sin saber si llegó a escribirse: recarga, cierre o pérdida del registro) → tras conciliar con una
//  lista del servidor: verificada (está e idéntica) | distinta | ausente (no está en la lista).
// Garantías: una operación local solo puede estar en UN plan vivo; nunca se planifica de nuevo lo escrito, verificado, incierto o
// parcial; el libro jamás reenvía nada: «resto publicable» es una lista para que el usuario decida.
// Referencias (sourceStrokeId/actionId de origen): ÚNICAS y monótonas durante toda la vida de la página, nunca reutilizadas. El
// emisor de RC1 recuerda las canceladas (cancel-pending) sin borrarlas al cambiar de turno: reutilizar una referencia cancelaría la
// publicación nueva. El contador viaja con el libro exportado; el integrador debe compartirlo entre turnos.
// Política R1 (sin reenvío automático): toda escritura de una operación que el libro dio por cancelada, no enviada o ya escrita se
// registra como ANOMALÍA «escritura no solicitada» (p. ej. la resincronización de RC1 tras reconectar) y bloquea nuevas publicaciones.
// Composición (repintado multicapa, 2026-11-13): un plan cuyas operaciones NO son entradas del documento (locales sintéticos) y que
// representa a muchas entradas («cubre»). Se guarda el plan entero CONGELADO. Mientras exista, cada entrada cubierta tiene el estado
// AGREGADO de la composición (escrita solo si todas sus operaciones lo están): cuenta como enviada o intentada para la frontera, deshacer,
// vaciar y planificar. Solo se abre en un libro vacío; su continuación solo reabre lo que el libro liberó (sufijo no escrito).
const copia=x=>JSON.parse(JSON.stringify(x)),sinId=v=>{const w=copia(v);w[1]=0;return JSON.stringify(w);};
const FINALES=new Set(['escrita','verificada','distinta','ausente','cancelada','no_enviada','parcial','incierta']);
// Huella de una lista del servidor (FNV-1a 32 sobre su JSON exacto, ids incluidos): identifica el estado remoto del turno al empezar a
// publicar una composición, sin guardar ningún dato de sala.
const huellaListaServidor=items=>{const s=JSON.stringify(items||[]);let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0')+':'+(items||[]).length;};
class Libro{
 constructor({turno=null,sigRef=7000000}={}){this.turno=turno;this.sigRef=sigRef;this.planes=[];this.ops=new Map();this.anomalias=[];this.huellas=new Set();this.composiciones=[];this.cubiertas=new Map();}
 // Abre un plan (de planificador.planificar). Rechaza: otro turno, huella repetida, operaciones ya presentes en el libro o anomalías.
 abrir(plan){if(plan.turno!==this.turno)throw Error(`Plan del turno ${plan.turno} en el libro del turno ${this.turno}`);
  if(this.anomalias.length)throw Error('Hay anomalías sin resolver: no se publica');if(this.huellas.has(plan.huella))throw Error('Este plan ya se abrió en este turno');
  if(this.planes.some(p=>!p.cerrado))throw Error('Ya hay un plan en curso');
  for(const o of plan.ops)if(this.ops.has(o.local)||this.cubiertas.has(o.local))throw Error('La operación '+o.local+' ya está en el libro ('+this.estadoDe(o.local)+')');
  const pc=plan.composicion;let comp=null;
  if(pc){if(pc.turno!==this.turno)throw Error('Composición de otro turno');
   if(pc.continuacion){comp=this.composiciones.find(c=>c.id===pc.id);if(!comp)throw Error('Continuación de una composición inexistente');
    if(plan.ops.some(o=>!comp.locales.includes(o.local)||JSON.stringify(o.v)!==JSON.stringify(comp.items[comp.locales.indexOf(o.local)])))throw Error('La continuación no coincide con el plan congelado');}
   else{if(this.ops.size||this.planes.length||this.composiciones.length)throw Error('La composición solo se abre en un libro vacío (turno sin nada enviado)');
    if(!Array.isArray(pc.cubre)||!pc.cubre.length||plan.ops.length!==pc.total)throw Error('Composición incompleta');
    for(const l of pc.cubre)if(this.cubiertas.has(l))throw Error('Entrada cubierta dos veces: '+l);}}
  else if(plan.ops.some(o=>this.cubiertas.has(o.local)))throw Error('El plan contiene entradas de una composición');
  if(pc&&!pc.continuacion){comp={id:pc.id,turno:pc.turno,capa:plan.capas[0],total:pc.total,locales:plan.ops.map(o=>o.local),items:plan.ops.map(o=>copia(o.v)),cubre:[...pc.cubre],abierta:plan.huella,base:pc.base&&Number.isInteger(pc.base.n)&&typeof pc.base.huella==='string'?{n:pc.base.n,huella:pc.base.huella}:null,solitario:pc.solitario===true};
   this.composiciones.push(comp);for(const l of comp.cubre)this.cubiertas.set(l,comp.id);}
  const ref=this.sigRef;this.sigRef+=plan.ops.length;const p={huella:plan.huella,turno:plan.turno,abierto:true,cerrado:false,motivo:null,locales:plan.ops.map(o=>o.local)};
  plan.ops.forEach((o,k)=>this.ops.set(o.local,{local:o.local,capa:o.capa,v:copia(o.v),ref:ref+k,estado:'planificada',idGartic:null,paquetes:[],...(comp?{composicion:comp.id,indice:comp.locales.indexOf(o.local)}:{})}));
  this.huellas.add(plan.huella);this.planes.push(p);return p;}
 porRef(ref){for(const o of this.ops.values())if(o.ref===ref)return o;return null;}
 encolada(local){const o=this.ops.get(local);if(!o||o.estado!=='planificada')throw Error('No se puede encolar '+local);o.estado='encolada';}
 // Eventos de despacho del emisor ({stage,d,packetId,ref}). Escribir algo que el libro no esperaba es una anomalía (R1).
 despacho({stage,d,packetId,ref}){const o=this.porRef(ref);if(!o)return;
  if(stage==='scheduled'){if(o.estado!=='encolada'){this.anomalia(o,'trama programada fuera de su publicación');return;}o.paquetes.push({d,id:packetId,stage});o.idGartic=packetId;return;}
  if(stage==='written'&&['cancelada','no_enviada','escrita','verificada','incierta','parcial'].includes(o.estado)&&!o.paquetes.some(p=>p.stage==='scheduled'&&p.id===packetId&&p.d===d)){this.anomalia(o,'escritura no solicitada (posible reenvío automático del emisor)');return;}
  const p=o.paquetes.find(p=>p.stage==='scheduled'&&p.id===packetId&&p.d===d)||o.paquetes.find(p=>p.stage==='scheduled'&&p.id===packetId);if(p)p.stage=stage;
  this.recalcular(o);}
 recalcular(o){if(!['encolada','escrita','parcial','cancelada'].includes(o.estado))return;const P=o.paquetes,w=P.filter(p=>p.stage==='written').length,c=P.filter(p=>p.stage==='cancelled'||p.stage==='error').length,pend=P.filter(p=>p.stage==='scheduled').length;
  o.estado=pend?'encolada':w&&c?'parcial':w?'escrita':c?'cancelada':o.estado;}
 anomalia(o,motivo){this.anomalias.push({local:o.local,ref:o.ref,idGartic:o.idGartic,estado:o.estado,motivo});}
 // Cierre de un plan con información completa (la cola respondió) o sin ella (sinInfo: recarga, cierre, pérdida del registro).
 cerrar(motivo=null,{sinInfo=false}={}){const p=this.planes.find(p=>!p.cerrado);if(!p)return null;p.cerrado=true;p.motivo=motivo;
  for(const l of p.locales){const o=this.ops.get(l);if(o.estado==='planificada')o.estado='no_enviada';else if(o.estado==='encolada'&&sinInfo)o.estado='incierta';
   else if(o.estado==='encolada')o.estado=o.paquetes.some(x=>x.stage==='written')?'parcial':'incierta';}
  return this.resumen(p);}
 // Conciliación con una lista del servidor (estado al reconectar o página del álbum). Nunca cambia nada en el servidor.
 conciliar(lista){const pos=new Map();(lista||[]).forEach(v=>{if(Array.isArray(v)){const a=pos.get(v[1])||[];a.push(v);pos.set(v[1],a);}});
  for(const o of this.ops.values()){if(o.idGartic==null||!FINALES.has(o.estado)&&o.estado!=='encolada')continue;const en=pos.get(o.idGartic)||[];
   if(en.length>1){this.anomalia(o,'duplicada en la lista del servidor');continue;}
   if(['escrita','incierta','verificada','distinta','ausente','parcial','cancelada','no_enviada'].includes(o.estado)){
    if(!en.length){if(['escrita','incierta','verificada','parcial'].includes(o.estado))o.estado='ausente';continue;}
    if(o.estado==='cancelada'||o.estado==='no_enviada'){this.anomalia(o,'presente en el servidor aunque se canceló (reenvío ajeno al plan)');continue;}
    o.estado=sinId(en[0])===sinId(o.v)?'verificada':'distinta';}}
  return this.resumen();}
 // Lo que el usuario PODRÍA volver a publicar (decisión explícita): nunca lo escrito, verificado, incierto, parcial ni distinto.
 restoPublicable(){return [...this.ops.values()].filter(o=>o.estado==='cancelada'||o.estado==='no_enviada'||o.estado==='ausente').map(o=>o.local);}
 // Para reabrir esas operaciones en un plan nuevo se retiran del libro (quedan en la capa como locales). Requiere confirmación.
 // Recuperación EXACTA de una composición interrumpida (tras recargar o reiniciar), con la lista del turno tal como la devuelve el
 // SERVIDOR (no el modelo local). La lista debe empezar EXACTAMENTE por el estado remoto que había al empezar (base: misma huella) y seguir
 // con un PREFIJO del plan congelado, en orden y con el mismo contenido (salvo el id, que asigna el emisor), sin nada más y con ids únicos
 // y coherentes con los anotados. Entonces el prefijo queda «verificada» (con su id) y el resto «ausente» (no está en el servidor: se puede
 // volver a publicar sin duplicar). Cualquier otra cosa no toca el libro y devuelve el motivo. Nada se decide por un contador local.
 reconciliarComposicion(id,lista){const c=this.composiciones.find(x=>x.id===id),no=motivo=>({ok:false,motivo});
  if(!c)return no('composición inexistente');if(!c.base)return no('la publicación no registró el estado del servidor al empezar: no se puede comprobar por contenido');
  if(!Array.isArray(lista)||lista.some(v=>!Array.isArray(v)||!Number.isInteger(v[0])||!Number.isInteger(v[1])))return no('lista del servidor ausente o inválida');
  if(lista.length<c.base.n||huellaListaServidor(lista.slice(0,c.base.n))!==c.base.huella)return no('la lista del servidor no empieza como cuando se empezó a publicar (otro turno, otra sala o cambios remotos)');
  const g=lista.slice(c.base.n);if(g.length>c.items.length)return no(`el servidor tiene ${g.length} operaciones nuevas y el plan solo ${c.items.length}`);
  for(let i=0;i<g.length;i++)if(sinId(g[i])!==sinId(c.items[i]))return no(`la operación ${i+1} del servidor no coincide con la ${i+1}.ª del plan (contenido, orden o trazo incompleto)`);
  const ids=g.map(v=>v[1]);if(new Set(ids).size!==ids.length)return no('ids repetidos en la lista del servidor');
  for(let i=0;i<g.length;i++){const o=this.ops.get(c.locales[i]);if(o?.idGartic!=null&&o.idGartic!==ids[i])return no(`la operación ${i+1} tiene en el servidor un id distinto del anotado`);}
  for(let i=0;i<c.locales.length;i++){const o=this.ops.get(c.locales[i]);if(!o)continue;if(i<g.length){o.estado='verificada';o.idGartic=ids[i];}else o.estado='ausente';}
  return {ok:true,confirmadas:g.length,total:c.items.length,pendientes:c.items.length-g.length};}
 liberar(locales,{confirmado=false}={}){if(!confirmado)throw Error('Liberar operaciones exige confirmación del usuario');const ok=new Set(this.restoPublicable());
  for(const l of locales){if(!ok.has(l))throw Error('La operación '+l+' no se puede volver a publicar ('+this.ops.get(l)?.estado+')');this.ops.delete(l);}}
 estadoDe(local){const o=this.ops.get(local);if(o)return o.estado;const c=this.cubiertas.get(local);return c?this.estadoComposicion(c):null;}
 // Estado agregado de una composición (las operaciones liberadas para continuar cuentan como pendientes).
 estadoComposicion(id){const c=this.composiciones.find(x=>x.id===id);if(!c)return null;const e=c.locales.map(l=>this.ops.get(l)?.estado??'liberada');
  if(e.every(x=>x==='verificada'))return 'verificada';if(e.every(x=>x==='escrita'||x==='verificada'))return 'escrita';
  if(e.some(x=>x==='planificada'||x==='encolada'))return 'encolada';if(e.some(x=>x==='incierta'))return 'incierta';return 'parcial';}
 // La composición sin terminar (alguna operación no escrita): solo puede haber una por libro.
 composicionActiva(){return this.composiciones.find(c=>!['escrita','verificada'].includes(this.estadoComposicion(c.id)))||null;}
 resumenComposicion(id){const c=this.composiciones.find(x=>x.id===id);if(!c)return null;const r={};for(const l of c.locales){const e=this.ops.get(l)?.estado??'liberada';r[e]=(r[e]||0)+1;}
  return {id:c.id,total:c.total,cubre:c.cubre.length,estado:this.estadoComposicion(c.id),estados:r,ids:c.locales.map(l=>this.ops.get(l)?.idGartic??null)};}
 resumen(p=null){const ls=p?p.locales:[...this.ops.keys()],r={};for(const l of ls){const e=this.ops.get(l)?.estado;if(e)r[e]=(r[e]||0)+1;}return {estados:r,anomalias:this.anomalias.length,motivo:p?.motivo??null};}
 exportar(){return copia({schema:'glt-libro-capas-v1',turno:this.turno,sigRef:this.sigRef,planes:this.planes,ops:[...this.ops.values()],anomalias:this.anomalias,huellas:[...this.huellas],...(this.composiciones.length?{composiciones:this.composiciones}:{})});}
 // Al restaurar (recarga), lo que estaba encolado pasa a «incierta»: no se sabe si se escribió. Nunca se reenvía por ello.
 static importar(j){if(j?.schema!=='glt-libro-capas-v1')throw Error('Libro inválido');const l=new Libro({turno:j.turno,sigRef:Number.isInteger(j.sigRef)?j.sigRef:7000000});l.planes=copia(j.planes);l.anomalias=copia(j.anomalias||[]);l.huellas=new Set(j.huellas||[]);
  // Un plan guardado A MITAD de su envío (marca enCurso del integrador) no es una foto del instante de la recarga: lo que constaba
  // «planificada» pudo escribirse después del último guardado. Entonces pasa a «incierta» (nunca se reenvía sin conciliar), no a «no_enviada».
  const aMitad=(j.planes||[]).some(p=>!p.cerrado&&p.enCurso);
  for(const o of j.ops||[])l.ops.set(o.local,{...copia(o),estado:o.estado==='encolada'?'incierta':o.estado==='planificada'?(aMitad?'incierta':'no_enviada'):o.estado});
  for(const p of l.planes)if(!p.cerrado){p.cerrado=true;p.motivo='restaurado tras recarga';}
  for(const c of j.composiciones||[]){if(!c||typeof c.id!=='string'||!Array.isArray(c.locales)||!Array.isArray(c.items)||!Array.isArray(c.cubre)||c.locales.length!==c.items.length)throw Error('Libro inválido: composición');
   l.composiciones.push(copia(c));for(const x of c.cubre)l.cubiertas.set(x,c.id);}
  return l;}
}
return {huellaListaServidor,Libro};})();
// ── planificador.mjs ──
M.planificador=(()=>{
// Núcleo de capas (experimental, puro) · Planificador: plan de abajo arriba, detector conservador, tramas y duración, presupuesto con
// el reloj (E5), preflight sobre una instantánea del emisor y efectos de parada. No envía nada: devuelve decisiones y órdenes que el
// integrador ejecutaría con el emisor existente (GLTStrokeProtocol.event / cancel-pending).
const {tocan}=M.geometria;
const RITMO_MS=138;   // medido en E1-C (135 ms del emisor + temporizadores)
const CUBETA_MS=1400; // separación del emisor para tramas de cubeta
// Huella propia (FNV-1a de 64 bits con BigInt): sin dependencias, igual en Node y en la extensión.
// FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
const huella=items=>{const s=JSON.stringify(items);let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const copia=x=>JSON.parse(JSON.stringify(x));

// Capas que entran al publicar «hasta» una capa: todas las no publicadas desde la más baja hasta ella (de abajo arriba).
function capasDelPlan(doc,hasta){const i=doc.capas.findIndex(c=>c.id===hasta);if(i<0)throw Error('Capa inexistente');
 const r=[];for(let k=0;k<=i;k++){const c=doc.capas[k];if(c.estado==='publicada'||c.estado==='archivada')continue;r.push(c);}return r;}

// modo: 'estandar' | 'animacion' (sin 6, 7 y 8, REAL) | 'secreto' | 'cadaver' (bloqueados) | otro (no validado: aviso grave).
// soloIncidencias (EXP18): para quien solo lee las incidencias y el número de operaciones (panel y detector de composición). No copia las
// operaciones ni construye la lista ni su huella; compara con el objeto original (la memoria de geometría acierta entre pulsos). Mismas incidencias.
function planificar(doc,{hasta,modo='estandar',siguienteId=0,soloIncidencias=false}={}){let nOps=0;const inc=[],grave=(tipo,capa,detalle,local=null)=>inc.push({tipo,capa,local,detalle,grave:true}),aviso=(tipo,capa,detalle)=>inc.push({tipo,capa,local:null,detalle,grave:false});
 if(modo==='secreto'||modo==='cadaver')grave('modo-bloqueado',null,`Publicación por capas bloqueada en ${modo} (adaptador pendiente)`);
 else if(!['estandar','animacion'].includes(modo))grave('modo-no-validado',null,`Modo ${modo} sin validar para publicación por capas`);
 const capas=capasDelPlan(doc,hasta),ops=[];let id=siguienteId;const debajo=[...doc.heredado.map(v=>({v,capa:'heredado'}))];
 for(const c of doc.capas){if(c.estado==='publicada'||c.estado==='archivada')for(const e of doc.efectivas(c))if(e.v)debajo.push({v:e.v,capa:c.id});}
 for(const c of capas){
  if(c.estado!=='editable'){grave('estado',c.id,`Capa en estado ${c.estado}`);continue;}
  if(!c.visible){aviso('capa-oculta',c.id,'Capa oculta: no se publica y quedará por debajo de lo publicado (dejará de admitir trazos)');continue;}
  if(c.opacidad<1){grave('opacidad-de-capa',c.id,'La opacidad de capa es solo de vista en V1: no se publica fielmente');continue;}
  const efect=doc.efectivas(c);
  for(const e of efect){
   if(e.sinConversion){grave('sin-conversion',c.id,`${e.origen}: ${e.motivo}`,e.local);continue;}
   const v=soloIncidencias?e.v:copia(e.v);
   if(modo==='animacion'&&v[0]>=6&&v[0]<=8)grave('relleno-en-animacion',c.id,'El servidor descarta 6, 7 y 8 en animación',e.local);
   // Borrador: no puede tocar nada que vaya antes en la lista (capas inferiores, lo heredado o lo ya publicado).
   if(v[0]===2){const t=debajo.find(x=>tocan(v,x.v));if(t)grave('borrador-entre-capas',c.id,`Puede borrar contenido de ${t.capa==='heredado'?'lo heredado':'la capa '+t.capa}`,e.local);}
   if(soloIncidencias){nOps++;continue;}
   v[1]=id++;ops.push({v,capa:c.id,local:e.local});}
  for(const e of efect)if(e.v)debajo.push({v:e.v,capa:c.id});}
 if(soloIncidencias)return {turno:doc.turno,capas:capas.map(c=>c.id),incidencias:inc,compatible:!inc.some(i=>i.grave),operaciones:nOps};
 const items=ops.map(o=>o.v);return {turno:doc.turno,capas:capas.map(c=>c.id),ops,items,incidencias:inc,compatible:!inc.some(i=>i.grave),huella:huella(items.map(v=>{const w=copia(v);w[1]=0;return w;}))};}

function tramas(plan,{modelo='M2'}={}){let n=0;for(const v of plan.items)n+=modelo==='M1'&&(v[0]===1||v[0]===2)&&v.length>5?2:1;return n;}
function duracionMs(plan,opts){const n=tramas(plan,opts);return n?(n-1)*RITMO_MS:0;}

// Decisión de publicar. estado: instantánea del emisor (status de GLTStrokeProtocol + ruta + visibilidad). reloj: salida de restante().
// sinPresupuesto: solo el preflight (el momento del envío lo decide otra política, p. ej. envio.estadoEnvio con el reloj).
function decidir({plan,estado,reloj,libro,turnoMs=null,modelo='M2',maxLoteC=20,sinPresupuesto=false}){const m=[],dur=duracionMs(plan,{modelo});
 if(!plan.compatible)m.push('composición no publicable: '+[...new Set(plan.incidencias.filter(i=>i.grave).map(i=>i.tipo))].join(', '));
 if(!plan.ops.length)m.push('nada que publicar');
 const s=estado||{};
 if(s.turn!==plan.turno)m.push(`turno ${s.turn} distinto del del plan (${plan.turno})`);if(s.pantalla!=='draw')m.push('fuera de /draw');
 if(!s.enabled)m.push('envío de GLT inactivo');if(!s.socketOpen||!s.roundContext)m.push('sin ronda o socket');if(s.openSockets!==1)m.push('se esperaba un único socket');
 if(s.queued!==0)m.push('cola no vacía');if(s.resync?.state==='resending')m.push('resincronización en curso');if(s.oculta)m.push('pestaña oculta');
 const sp=s.space||{};if(sp.w!==1516||sp.h!==848||sp.scale!==1)m.push('espacio distinto de 1516×848 a escala 1');
 if(!(s.spacingMs>=135))m.push('ritmo por debajo de 135 ms');if(modelo==='M2'&&s.mergeCreate!==true)m.push('M2 requiere mergeCreate activo');
 if(libro){if(libro.turno!==plan.turno)m.push('libro de otro turno');if(libro.anomalias.length)m.push('hay anomalías sin resolver en el libro');if(libro.huellas.has(plan.huella))m.push('este plan ya se publicó en este turno');
  if(plan.ops.some(o=>libro.estadoDe(o.local)!==null))m.push('el plan contiene operaciones ya presentes en el libro');}
 // Presupuesto (E5). B/A: restante − máx(5 s, 10 % del turno) ≥ duración×1,5 + 3 s. C: solo lotes pequeños con confirmación.
 const necesario=dur*1.5+3000;let lote=null,confirmar=false;
 if(sinPresupuesto){}
 else if(!reloj||reloj.clase==='C'){if(plan.ops.length>maxLoteC)m.push(`tiempo desconocido: como mucho ${maxLoteC} operaciones por lote`);confirmar=true;lote=maxLoteC;
  if(reloj?.cota&&reloj.ms!=null&&reloj.ms<necesario)m.push('no cabe ni en la cota superior del tiempo');}
 else{const margen=Math.max(5000,.1*(turnoMs??0));if(reloj.ms-margen<necesario)m.push(`no cabe: restante ≈${(reloj.ms/1000).toFixed(1)} s − margen ${(margen/1000).toFixed(1)} s < ${(necesario/1000).toFixed(1)} s`);}
 return {permitido:!m.length,motivos:m,duracionMs:dur,necesarioMs:necesario,clase:reloj?.clase??'C',confirmar,lote};}

// Órdenes al parar (las ejecuta el integrador). R1: además de retirar lo encolado, el emisor debe OLVIDAR estas operaciones para que
// su resincronización no las reenvíe tras una reconexión (orden propuesta, inexistente en RC1).
function efectosDeParada(libro){const r=[];for(const o of libro.ops.values()){if(o.estado!=='encolada'&&o.estado!=='planificada')continue;
 const forma=o.v[0]>=3&&o.v[0]<=8;r.push({orden:'cancel-pending',...(forma?{actionId:o.ref}:{sourceStrokeId:o.ref})});}
 // Todas, también las escritas: si alguna faltara en la lista tras reconectar, la resincronización la reenviaría por su cuenta.
 const olvidar=[...libro.ops.values()].filter(o=>o.idGartic!=null).map(o=>o.idGartic);
 if(olvidar.length)r.push({orden:'olvidar-intencion',ids:olvidar,requiere:'R1 (cambio en el emisor, no autorizado)'});return r;}
return {RITMO_MS,CUBETA_MS,capasDelPlan,planificar,tramas,duracionMs,decidir,efectosDeParada};})();
// ── sincronizar.mjs ──
M.sincronizar=(()=>{
// Núcleo de capas (experimental, puro) · Puente entre el libro de publicación y el documento: marcar lo publicado, separar lo que no
// llegó a enviarse (solo con confirmación) y cerrar el turno. Nada de esto transmite ni reintenta.
const copia=x=>JSON.parse(JSON.stringify(x));
// Tras cerrar un plan: las entradas escritas o verificadas pasan a publicadas (bloqueadas) y la capa queda «publicada» si todo su
// contenido efectivo lo está, o «parcial» si no.
function aplicarResultado(doc,libro,plan){const porCapa=new Map();for(const o of plan.ops)(porCapa.get(o.capa)||porCapa.set(o.capa,[]).get(o.capa)).push(o.local);
 for(const [id,locales] of porCapa){const c=doc.capa(id);let todas=true;
  for(const e of c.historial){if(!locales.includes(e.local))continue;const st=libro.estadoDe(e.local);if(st==='escrita'||st==='verificada'){e.publicada=true;e.idGartic=libro.ops.get(e.local).idGartic;}else todas=false;}
  if(c.estado==='pendiente')doc.transicion(id,'publicando');doc.transicion(id,todas&&doc.efectivas(c).every(e=>e.publicada||!e.v)?'publicada':'parcial');}}
// «Separar lo no enviado»: las operaciones cancelada/no_enviada/ausente de una capa parcial pasan a una capa NUEVA editable, encima de
// todo; la capa original se queda solo con lo publicado. Las inciertas, parciales o distintas no se mueven (no se sabe qué hay en el servidor).
function separarNoEnviado(doc,libro,capaId,{confirmado=false}={}){if(!confirmado)throw Error('Separar exige confirmación del usuario');
 const c=doc.capa(capaId);if(c.estado!=='parcial')throw Error('Solo se separa una capa parcial');const libres=new Set(libro.restoPublicable());
 const mover=c.historial.filter(e=>e.v&&!e.publicada&&libres.has(e.local)),dudosas=c.historial.filter(e=>e.v&&!e.publicada&&!libres.has(e.local));
 if(dudosas.length)throw Error(`${dudosas.length} operaciones en estado incierto o parcial: concilia con el servidor antes de separar`);
 libro.liberar(mover.map(e=>e.local),{confirmado:true});
 const n=doc.crear(c.nombre+' (no enviado)');for(const e of mover)doc.dibujar(n,copia(e.v));
 c.historial=c.historial.filter(e=>!mover.includes(e));c.rehacer=[];doc.transicion(capaId,'publicada');return n;}
// Fin del turno: lo local pasa a borrador (exportable, nunca se publica en otro turno), lo que se estaba publicando queda parcial y lo
// publicado se archiva.
function cerrarTurno(doc){for(const c of doc.capas){if(c.estado==='editable'||c.estado==='pendiente')c.estado='borrador';else if(c.estado==='publicando')c.estado='parcial';else if(c.estado==='publicada')c.estado='archivada';}}
return {aplicarResultado,separarNoEnviado,cerrarTurno};})();
// ── composicion.mjs ──
M.composicion=(()=>{
// Núcleo de capas (experimental, puro) · Publicación por COMPOSICIÓN (repintado multicapa, 2026-11-13).
// Problema: Gartic no tiene capas; un borrador de una capa superior, enviado tal cual, borraría también lo de las capas de debajo.
// Solución validada en Gartic real (speedpaintFail, 321 operaciones: álbum = predicción, 0 px): publicar la composición entera como una
// lista SIN borradores: los trazos originales en orden de capas, pinceles «predictores» donde un borrador cambia la composición y
// rectángulos tipo 6 opacos que corrigen exactamente la zona que los borradores cambian. El plan lo calcula repintado.mjs (con canvas,
// en el ráster del álbum); aquí solo se decide cuándo aplica, se congela una instantánea y se valida el plan antes de aceptarlo.
// Alcance deliberadamente estrecho (lo único demostrado): turno vacío (nada enviado ni intentado), sin heredado ni fondo, capas visibles al
// 100 %, solo pinceles y borradores, modo estándar. Todo lo demás conserva el bloqueo con su motivo.
// Nada de esto envía: devuelve decisiones y planes que el integrador ejecuta con el emisor existente.
const {validarOp}=M.documento;
const {planificar,RITMO_MS}=M.planificador;
// EXP10 (2026-11-13): maxOps ya no es un tope del plan sino la COMPUERTA «sin verificación en Gartic real» (política prudente vigente; en real
// solo se midieron 321/353): por encima, solo si el usuario lo permite explícitamente, y siempre bajo los límites de capacidad (capacidadPublicacion).
// También es el umbral a partir del cual se aplica el optimizador exacto. maxBorradoresConPredictores: con más borradores la búsqueda de
// predictores (que nunca ganó en las mediciones) se omite; el plan sigue siendo exacto. Ya no hay tope de borradores.
// EXP15: maxOps (400) es el UMBRAL DEL OPTIMIZADOR y de la regla de prueba de validarComposicion (no cambia: cambiaría los planes) y el
// prudencial INICIAL del límite de seguridad. El límite de seguridad vigente y el volumen validado los deriva envio.mjs del registro
// VALIDACIONES_REALES; verificadoReal queda solo como dato informativo, igual al máximo registrado.
const COMPOSICION=Object.freeze({maxOps:400,verificadoReal:1190,maxBorradoresConPredictores:24,maxPredictoresPorBorrador:12,W:1516,H:848});
// Ráster validado en el álbum real (plan de 321, 0 px): huella de la sonda de repintado.mjs en Chrome 157 con el lienzo 2D acelerado
// por Ganesh (D3D11, NVIDIA) del laboratorio. Medido 2026-11-13: sin acelerar → d8324fc3 (plan de 353); Skia Graphite → ea432544 y no
// siempre determinista. Solo se acepta un plan calculado con este ráster, estable antes y después del cálculo.
const RASTER_VALIDADO=Object.freeze(['0745481a']);
// Primero, la integridad de las lecturas: si el navegador altera getImageData (p. ej. Brave Shields en cualquier web), la huella, el modo y
// el determinismo medidos no describen el ráster real, y ninguna predicción por píxeles es fiable.
function validarRaster(r){const m=[];if(!r?.antes||!r?.despues)return ['sin sonda del ráster del navegador'];
 const L=[r.antes.lecturas,r.despues.lecturas];
 if(L.some(x=>!x))m.push('sin comprobación de las lecturas de píxeles');
 else if(L.some(x=>!x.exactas))m.push(`el navegador altera las lecturas de píxeles en esta página (protección contra huellas, p. ej. Brave Shields: ${L[0].alteradas} px de un color sólido alterados, ${L[0].dependeDelContenido} px que cambian con el contenido); la predicción no es fiable`);
 // Ráster no determinista (EXP18, medido 2026-12-08: Chrome 159 y Brave 158 activan Skia Graphite por defecto con GPU NVIDIA; la misma lista
 // pintada dos veces da píxeles distintos con cualquier método de GPU). Es la causa y lo demás son consecuencias (huella sin validar, cambio
 // durante el cálculo): se da un único motivo, con el remedio. Sigue bloqueando igual.
 if(!r.antes.determinista||!r.despues.determinista){m.push('el ráster de este navegador no es determinista: el mismo dibujo pintado dos veces da píxeles distintos (Skia Graphite, activo por defecto en Chrome 159 y Brave 158 con algunas GPU), así que no se puede garantizar una publicación exacta. Para usar la composición: chrome://flags/#skia-graphite (en Brave, brave://flags/#skia-graphite) → «Disabled» y reiniciar el navegador');return m;}
 if(r.antes.huella!==r.despues.huella||r.antes.dibujo?.huella!==r.despues.dibujo?.huella)m.push('el ráster cambió durante el cálculo');
 if(!RASTER_VALIDADO.includes(r.antes.huella))m.push(`ráster sin validar en el álbum real (huella ${r.antes.huella}, ${r.antes.modo}; validado: ${RASTER_VALIDADO.join(', ')})`);
 return m;}
const copia=x=>JSON.parse(JSON.stringify(x));
// FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const sinId=v=>{const w=copia(v);w[1]=0;return w;};
const conContenido=(doc,c)=>doc.efectivas(c).some(e=>e.v||e.sinConversion);
// Instantánea INMUTABLE de lo que se publicaría: capas visibles (de abajo arriba) con su opacidad y sus operaciones efectivas (id 0), las
// entradas locales que cubre y una huella que cambia con cualquier edición (contenido, orden, visibilidad, opacidad o entradas).
function instantaneaDirecta(doc){const capas=[],cubre=[];
 for(const c of doc.capas){if(!c.visible)continue;const ef=doc.efectivas(c).filter(e=>e.v);capas.push({id:c.id,opacidad:c.opacidad,ops:ef.map(e=>sinId(e.v))});for(const e of ef)cubre.push(e.local);}
 const tope=capas.filter(c=>c.ops.length).at(-1)?.id??null;
 const huella=huellaInstantanea({turno:doc.turno,capas,cubre});
 return Object.freeze({turno:doc.turno,capas,cubre,tope,huella,operaciones:capas.reduce((n,c)=>n+c.ops.length,0),borradores:capas.reduce((n,c)=>n+c.ops.filter(v=>v[0]===2).length,0)});}
// Solicitud de plan al servicio oculto de la extensión (chrome.offscreen, 2026-11-13): lo ÚNICO que viaja es la instantánea normalizada.
// solicitudDe la recorta a lo que entra en la huella; validarSolicitudPlan la comprueba de forma estricta en el destino (forma, límites,
// solo pinceles y borradores válidos del protocolo con id 0 y dentro de un margen del lienzo) y RECALCULA la huella: una instantánea
// alterada por el camino no coincide y se rechaza. Devuelve una copia normalizada; nunca reutiliza el objeto recibido.
// Entrada del planificador por PRESUPUESTO, no por número de acciones (EXP10): maxNumeros acota la memoria de la instantánea en el documento
// oculto (4 M números, unos 32 MB como Float64: unas 25 000 acciones como las del proyecto real); el servicio acota además los bytes del mensaje.
const SOLICITUD=Object.freeze({maxCapas:8,maxNumerosPorOp:20005,maxNumeros:4000000,margen:4096});
// Memoria por firma del documento (EXP10): el pulso de la política (cada 400 ms) recalculaba la instantánea, el plan del detector y la
// elegibilidad de todo el proyecto aunque nada hubiera cambiado; con miles de acciones saturaba la página. Las entradas del documento son
// inmutables y cada adición recibe un local creciente (sec); deshacer/rehacer solo mueven entradas entre historial y rehacer. La firma (turno,
// sec, fondo/heredado y, por capa: orden, visibilidad, opacidad, estado, longitud, última entrada, publicadas y rehacer) cambia con cualquier
// mutación que afecte al resultado; si cambia, se recalcula. Mismo resultado que sin memoria.
const MEMO=new WeakMap();
function firmaDocumento(doc){let s=doc.turno+'|'+doc.sec+'|'+(doc.fondo?.length||0)+'|'+(doc.heredado?.length||0)+'|';
 for(const c of doc.capas){let pub=0;for(const e of c.historial)if(e.publicada)pub++;s+=c.id+','+c.visible+','+c.opacidad+','+c.estado+','+c.historial.length+','+(c.historial.at(-1)?.local||'')+','+pub+','+(c.rehacer?.length||0)+';';}
 return s;}
const memo=(doc,clave,fn)=>{if(!doc||typeof doc!=='object')return fn();const f=firmaDocumento(doc);let m=MEMO.get(doc);if(!m||m.f!==f){m={f,v:new Map()};MEMO.set(doc,m);}
 if(!m.v.has(clave))m.v.set(clave,fn());return m.v.get(clave);};
function instantanea(doc){return memo(doc,'instantanea',()=>instantaneaDirecta(doc));}
// EXP18 (perfil con 3000 acciones): el panel (compatibilidad) y el detector recalculaban el plan ordinario entero en cada repintado y en cada
// pulso tras una edición (≈ 600 ms en tres trazos). Depende solo del documento y de {hasta, modo}: misma memoria por firma. Solo para quien LEE
// el plan (incidencias y número de operaciones; sin la lista: soloIncidencias): se congela el resultado para que una mutación falle en vez de contaminar la memoria.
function planificarConMemoria(doc,{hasta,modo='estandar'}={}){return memo(doc,'plan:'+hasta+':'+modo,()=>{const p=planificar(doc,{hasta,modo,soloIncidencias:true});Object.freeze(p.incidencias);return Object.freeze(p);});}
function necesitaComposicion(doc,{modo='estandar'}={}){return memo(doc,'necesita:'+modo,()=>necesitaComposicionDirecta(doc,{modo}));}
function elegible(doc,libro,{modo='estandar'}={}){const kl=libro?libro.ops.size+','+libro.planes.length+','+(libro.composiciones?.length||0):'-';return memo(doc,'elegible:'+modo+':'+kl,()=>elegibleDirecto(doc,libro,{modo}));}
const huellaInstantanea=({turno,capas,cubre})=>fnv(JSON.stringify({turno,capas:capas.map(c=>[c.id,c.opacidad,c.ops]),cubre}));
const solicitudDe=snap=>({huella:snap.huella,turno:snap.turno,capas:snap.capas.map(c=>({id:c.id,opacidad:c.opacidad,ops:copia(c.ops)})),cubre:[...snap.cubre]});
function validarSolicitudPlan(s){const no=motivo=>({ok:false,motivo}),L=SOLICITUD,{W,H}=COMPOSICION;
 if(!s||typeof s!=='object'||Array.isArray(s))return no('la instantánea no es un objeto');
 if(Object.keys(s).some(k=>!['huella','turno','capas','cubre'].includes(k)))return no('la instantánea trae campos no admitidos');
 if(typeof s.huella!=='string'||!/^[0-9a-f]{16}$/.test(s.huella))return no('huella de la instantánea inválida');
 if(s.turno!==null&&!(Number.isInteger(s.turno)&&s.turno>=0&&s.turno<=100000))return no('turno inválido');
 if(!Array.isArray(s.capas)||!s.capas.length||s.capas.length>L.maxCapas)return no('número de capas fuera de rango');
 if(!Array.isArray(s.cubre))return no('lista de entradas cubiertas inválida');
 let ops=0,borr=0,nums=0;const ids=new Set(),capas=[];
 for(const c of s.capas){if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!['id','opacidad','ops'].includes(k)))return no('capa con forma no admitida');
  if(typeof c.id!=='string'||!/^c\d{1,6}$/.test(c.id)||ids.has(c.id))return no('identificador de capa inválido o repetido');ids.add(c.id);
  if(typeof c.opacidad!=='number'||!(c.opacidad>0&&c.opacidad<=1))return no('opacidad de capa inválida');
  if(!Array.isArray(c.ops))return no('operaciones de capa inválidas');
  const lista=[];for(const v of c.ops){++ops;
   if(!Array.isArray(v)||v.length>L.maxNumerosPorOp)return no('operación demasiado larga o inválida');
   const e=validarOp(v);if(e)return no(`operación ${ops}: ${e}`);
   if(v[0]!==1&&v[0]!==2)return no(`operación ${ops}: tipo ${v[0]} no admitido (solo pinceles y borradores)`);
   if(v[1]!==0)return no(`operación ${ops}: id distinto de 0`);
   if(v[0]===1&&(v[2].length!==3||typeof v[2][0]!=='string'))return no(`operación ${ops}: configuración inválida`);
   if(v[0]===2)++borr;
   nums+=v.length;if(nums>L.maxNumeros)return no(`instantánea demasiado grande para el planificador (más de ${L.maxNumeros} números)`);
   let x=v[3],y=v[4];const dentro=()=>x>=-L.margen&&y>=-L.margen&&x<=W+L.margen&&y<=H+L.margen;if(!dentro())return no(`operación ${ops}: fuera del lienzo`);
   for(let i=5;i+1<v.length;i+=2){x+=v[i];y+=v[i+1];if(!dentro())return no(`operación ${ops}: fuera del lienzo`);}
   lista.push(v[0]===1?[1,0,[v[2][0],v[2][1],v[2][2]],...v.slice(3)]:[2,0,v[2],...v.slice(3)]);}
  capas.push({id:c.id,opacidad:c.opacidad,ops:lista});}
 if(!ops)return no('instantánea sin operaciones');
 if(s.cubre.length!==ops)return no('las entradas cubiertas no corresponden a las operaciones');
 const cubre=[];for(const l of s.cubre){if(typeof l!=='string'||!/^o\d{1,9}$/.test(l))return no('entrada cubierta inválida');cubre.push(l);}
 if(new Set(cubre).size!==cubre.length)return no('entradas cubiertas repetidas');
 const snap={turno:s.turno,capas,cubre};snap.huella=huellaInstantanea(snap);
 if(snap.huella!==s.huella)return no('la huella no corresponde al contenido (instantánea modificada)');
 snap.operaciones=ops;snap.borradores=borr;return {ok:true,snap};}
// Forma que espera repintado.mjs (la misma que un documento: capas visibles con historial de entradas {v}).
const documentoDe=snap=>({capas:snap.capas.map(c=>({visible:true,opacidad:c.opacidad,historial:c.ops.map(v=>({v:copia(v)}))}))});
// ¿Hace falta? Solo si el plan ordinario de todo el documento (hasta la capa visible más alta con contenido) choca por borrador entre capas.
function necesitaComposicionDirecta(doc,{modo='estandar'}={}){const tope=[...doc.capas].reverse().find(c=>c.visible&&conContenido(doc,c));if(!tope)return null;
 const p=planificarConMemoria(doc,{hasta:tope.id,modo}),g=p.incidencias.filter(i=>i.grave);
 return g.some(i=>i.tipo==='borrador-entre-capas')?{tope:tope.id,incidencias:g}:null;}
// ¿Se puede publicar como composición? Motivos concretos si no (se conserva el bloqueo). avisos: no bloquean.
function elegibleDirecto(doc,libro,{modo='estandar'}={}){const m=[],avisos=[];
 if(modo!=='estandar')m.push(`modo ${modo} sin validar para la composición`);
 if(doc.heredado?.length||doc.fondo?.length)m.push('el turno trae dibujo heredado o fondo (la composición parte de un lienzo en blanco)');
 if(libro&&(libro.ops.size||libro.planes.length||libro.composiciones?.length))m.push('ya se envió o intentó algo en este turno (la composición solo se publica entera desde un turno vacío)');
 const vis=doc.capas.filter(c=>c.visible);let borr=0;
 for(const c of vis){const ef=doc.efectivas(c);
  if(c.estado!=='editable')m.push(`«${c.nombre}» está en estado ${c.estado}`);
  if(c.opacidad<1&&ef.some(e=>e.v))m.push(`«${c.nombre}» tiene opacidad de capa < 100 % (sin validar)`);
  if(ef.some(e=>e.sinConversion))m.push(`«${c.nombre}» tiene lazo o relleno sin conversión`);
  if(ef.some(e=>e.v&&e.v[0]!==1&&e.v[0]!==2))m.push(`«${c.nombre}» tiene formas geométricas (solo se han validado pinceles y borradores)`);
  borr+=ef.filter(e=>e.v?.[0]===2).length;}
 const iTope=doc.capas.findLastIndex(c=>c.visible&&conContenido(doc,c));
 for(const [i,c] of doc.capas.entries())if(!c.visible&&i<iTope&&conContenido(doc,c))avisos.push(`«${c.nombre}» está oculta: queda fuera de la composición y ya no se enviará`);
 return {ok:!m.length,motivos:[...new Set(m)],avisos,borradores:borr};}
// Validación del resultado de repintado.mjs contra la instantánea. Exige: solo pinceles (1) y rectángulos (6) válidos del protocolo,
// dentro de 1516×848, id 0, rectángulos de grosor 1 y opacidad 10; las operaciones originales (sin borradores) en su orden; predictores
// acotados; tolerancia 0 y fidelidad prevista exacta (0 px en la zona que cambian los borradores; fuera, idéntico a publicar sin borradores).
function validarComposicion(snap,res,{raster=null}={}){const m=[],plan=res?.plan,{W,H}=COMPOSICION;
 m.push(...validarRaster(raster));
 // Ráster no determinista (EXP18): las comprobaciones de fidelidad que siguen no significan nada con él (serían consecuencias): solo esa causa.
 if(raster?.antes&&raster?.despues&&(!raster.antes.determinista||!raster.despues.determinista))return {ok:false,motivos:m};
 if(!Array.isArray(plan)||!plan.length)return {ok:false,motivos:['plan vacío o ausente']};
 // El tamaño del plan ya no lo decide la validación (exactitud): lo deciden la compuerta y las capacidades en la política (capacidadPublicacion).
 let pinceles=0,rect=0;
 for(const [k,v] of plan.entries()){const e=validarOp(v),pre=`operación ${k+1}: `;if(e){m.push(pre+e);break;}if(v[1]!==0){m.push(pre+'id distinto de 0');break;}
  if(v[0]===6){rect++;if(v[2][1]!==1||v[2][2]!==10||!(v[3]>=0&&v[4]>=0&&v[5]<=W&&v[6]<=H&&v[5]>v[3]&&v[6]>v[4])){m.push(pre+'rectángulo fuera de lo validado');break;}continue;}
  if(v[0]!==1){m.push(pre+'tipo '+v[0]+' no admitido en la composición');break;}pinceles++;
  let x=v[3],y=v[4];if(!(x>=0&&y>=0&&x<=W&&y<=H)){m.push(pre+'pincel fuera del lienzo');break;}
  let fuera=false;for(let i=5;i+1<v.length;i+=2){x+=v[i];y+=v[i+1];if(!(x>=0&&y>=0&&x<=W&&y<=H)){fuera=true;break;}}if(fuera){m.push(pre+'pincel fuera del lienzo');break;}}
 // Los originales (todo lo de la instantánea salvo los borradores) deben estar en el plan, en orden y antes de los rectángulos.
 const orig=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)).map(v=>JSON.stringify(v)),txt=plan.map(v=>JSON.stringify(v));let j=0,primerRect=plan.findIndex(v=>v[0]===6);if(primerRect<0)primerRect=plan.length;
 // Emparejamiento en orden: cada pincel del plan es el siguiente original que coincide (saltando los omitidos) o un predictor; j cuenta
 // los originales emparejados. Sin optimización, los saltos no se admiten (j tiene que llegar a todos).
 // Índice de posiciones de cada original (en orden) y búsqueda binaria de la primera ≥ desde: el mismo emparejamiento que indexOf(·,desde),
 // en O(m log n) en vez de O(n·m) (con miles de operaciones, la validación en la página llegaba a cientos de ms; EXP10).
 const pos=new Map();orig.forEach((x,i)=>{const a=pos.get(x);a?a.push(i):pos.set(x,[i]);});
 let desde=0;for(let k=0;k<primerRect;k++){const a=pos.get(txt[k]);if(!a)continue;let lo=0,hi=a.length;while(lo<hi){const mi=(lo+hi)>>1;if(a[mi]<desde)lo=mi+1;else hi=mi;}if(lo<a.length){j++;desde=a[lo]+1;}}
 // Optimización exacta (2026-11-13): solo si el plan base superaba el límite, el documento oculto verificó la MISMA imagen RGBA completa y
 // el plan es una subsecuencia ordenada del plan base (no inventa pinceles). Entonces pueden faltar originales (redundantes: no cambian ni
 // un píxel). Sin esa prueba, faltar un original sigue bloqueando.
 const opt=res.optimizacion&&res.optimizacion.ops<res.optimizacion.base?res.optimizacion:null;
 let optOk=false;if(opt){const pb=Array.isArray(res.planBase)?res.planBase.filter(v=>v[0]===1).map(v=>JSON.stringify(v)):[],pp=txt.slice(0,primerRect);let q=0;for(const x of pb)if(q<pp.length&&x===pp[q])q++;
  optOk=opt.imagenIgual===true&&opt.base>COMPOSICION.maxOps&&opt.ops===plan.length&&Array.isArray(res.planBase)&&res.planBase.length===opt.base&&q===pp.length;
  if(!optOk)m.push('optimización sin prueba válida (imagen idéntica, plan base por encima del límite y subsecuencia del plan base)');}
 if(j!==orig.length&&!optOk)m.push(`faltan operaciones originales o cambió su orden (${j}/${orig.length})`);
 if(plan.slice(primerRect).some(v=>v[0]!==6))m.push('hay pinceles después de los rectángulos');
 const predictores=pinceles-j;if(predictores<0||predictores>snap.borradores*COMPOSICION.maxPredictoresPorBorrador)m.push(`predictores fuera de rango (${predictores})`);
 if(res.tol!==0||res.soloZona!=='cambios')m.push('el plan no es el exacto por zona de cambios (tolerancia 0)');
 if(!res.dentroDeZona||res.dentroDeZona.px!==0)m.push(`la predicción no es exacta en la zona de los borradores (${res.dentroDeZona?.px??'?'} px)`);
 if(res.fueraIgualAPublicacionNormal!==true)m.push('fuera de la zona, la predicción no coincide con publicar sin borradores');
 return {ok:!m.length,motivos:m,raster:raster?{huella:raster.antes?.huella??null,modo:raster.antes?.modo??null,determinista:!!(raster.antes?.determinista&&raster.despues?.determinista),lecturasExactas:!!(raster.antes?.lecturas?.exactas&&raster.despues?.lecturas?.exactas)}:null,operaciones:plan.length,pinceles,rectangulos:rect,originales:orig.length,predictores,optimizacion:opt?{base:opt.base,ops:opt.ops,estrategia:opt.estrategia,pincelesOmitidos:opt.pincelesOmitidos,originalesOmitidos:orig.length-j,valida:optOk,ms:opt.ms}:null,duracionMs:duracionComposicion(plan.length),
  fidelidad:{zonaPx:res.enZona??null,dentroDeZona:res.dentroDeZona??null,fueraIgualAPublicacionNormal:res.fueraIgualAPublicacionNormal??null,frenteALaVistaPorCapas:res.metricas?{px:res.metricas.px,max:res.metricas.max}:null}};}
const duracionComposicion=n=>n?(n-1)*RITMO_MS:0;
// Plan de envío de una composición ya validada (para Libro.abrir y el integrador). Locales sintéticos «m<huella>:<índice>»: no son entradas
// del documento; las entradas que la composición representa van en «cubre».
function planComposicion(snap,items,{sal=''}={}){const id=snap.huella,tope=snap.tope;if(!tope)throw Error('Composición sin contenido');
 const its=items.map(v=>sinId(v)),ops=its.map((v,k)=>({v,capa:tope,local:`m${id.slice(0,12)}:${k}`,indice:k}));
 return {turno:snap.turno,capas:[tope],ops,items:its,incidencias:[],compatible:true,huella:fnv(JSON.stringify(its)+'|'+id+'|'+sal),
  composicion:{id,turno:snap.turno,total:its.length,cubre:[...snap.cubre],continuacion:false}};}
// Continuación de una composición interrumpida: SOLO el sufijo que el libro liberó (no escrito o ausente del servidor, tras reanudable),
// con el plan CONGELADO (nunca se recalcula ni se reenvía lo anterior).
function continuacionComposicion(libro,{sal=''}={}){const c=libro.composicionActiva?.();if(!c)return null;
 const faltan=c.locales.map((l,k)=>({l,k})).filter(x=>!libro.ops.has(x.l));if(!faltan.length)return null;
 const k0=faltan[0].k;if(faltan.some((x,i)=>x.k!==k0+i)||k0+faltan.length!==c.locales.length)throw Error('Lo pendiente de la composición no es un sufijo: no se continúa');
 const ops=faltan.map(x=>({v:copia(c.items[x.k]),capa:c.capa,local:x.l,indice:x.k}));
 return {turno:c.turno,capas:[c.capa],ops,items:ops.map(o=>o.v),incidencias:[],compatible:true,huella:fnv(JSON.stringify(ops.map(o=>o.v))+'|'+c.id+'|continuación '+k0+'|'+sal),
  composicion:{id:c.id,turno:c.turno,total:c.locales.length,continuacion:true,desde:k0}};}
return {COMPOSICION,RASTER_VALIDADO,validarRaster,SOLICITUD,firmaDocumento,instantanea,planificarConMemoria,necesitaComposicion,elegible,huellaInstantanea,solicitudDe,validarSolicitudPlan,documentoDe,validarComposicion,duracionComposicion,planComposicion,continuacionComposicion};})();
// ── envio.mjs ──
M.envio=(()=>{
// Núcleo de capas (experimental, puro) · Envío automático a Gartic SIN botón obligatorio (2026-11-07).
// Gartic no tiene capas y nada de lo enviado puede retirarse: el álbum es la lista de operaciones en el orden en que llegaron. Por eso:
//  · Se envía SIEMPRE de abajo arriba y por capas: la «frontera» es la capa más alta con algo enviado (o intentado). Lo que hay por
//    debajo de la frontera ya no admite trazos (Documento.tapadaPorPublicado) y lo que quedara sin enviar ahí «no se enviará».
//  · La capa frontera queda «en vivo»: lo que se le añade va al final de la lista, encima de lo enviado y debajo de lo que falta: se
//    envía al momento sin alterar el orden.
//  · Las capas por encima de la frontera son LOCALES y totalmente editables hasta que el reloj del turno (E5) obliga a empezar a
//    enviarlas para que quepan: entonces se envía la más baja con contenido (y así sucesivamente). No se usa una pausa del usuario como
//    consentimiento: el plazo es el del turno y la cuenta atrás está a la vista. «Enviar ahora» es opcional.
//  · Sin reloj fiable (clase C: multijugador o tiempo desconocido) no hay envío automático.
//  · Una capa que no se puede reproducir fielmente (opacidad de capa, borrador sobre lo enviado por debajo, operación sin conversión,
//    modo no validado) DETIENE el envío y muestra el motivo: no se salta ni se degrada.
// Nada de esto envía: devuelve decisiones y planes que el integrador ejecuta con el emisor existente (GLTStrokeProtocol.event).
// Composición (repintado multicapa, EXPERIMENTAL, solo con usarComposicion): si en un turno vacío el documento entero solo choca por
// borrador entre capas, se publica la composición completa de una vez (composicion.mjs) en lugar de capa a capa. Exige el reloj del turno
// (A/B) y que quepa con margen: nunca se empieza un envío que previsiblemente quedaría incompleto. Su continuación tras una parada exige
// SIEMPRE la lista del servidor (conciliar), con el plan congelado.
const {tocan}=M.geometria;
const {RITMO_MS}=M.planificador;
const {necesitaComposicion,elegible,instantanea,duracionComposicion,COMPOSICION}=M.composicion;
const copia=x=>JSON.parse(JSON.stringify(x));
// FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
const huellaDe=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const ENVIADA=new Set(['escrita','verificada']);
const enLibro=(libro,local)=>libro?.estadoDe?.(local)!=null;
// Entradas con operación que todavía no se han enviado ni intentado (contenido efectivo: tras el último «vaciar»).
function pendientesDe(doc,c,libro){return doc.efectivas(c).filter(e=>(e.v||e.sinConversion)&&!e.publicada&&!enLibro(libro,e.local));}
function enviadasDe(c,libro){return c.historial.filter(e=>e.v&&(e.publicada||ENVIADA.has(libro?.estadoDe?.(e.local)))).length;}
// Índice de la capa más alta con algo enviado o intentado (−1 si ninguna).
function frontera(doc,libro){let f=-1;doc.capas.forEach((c,i)=>{if(c.historial.some(e=>e.v&&(e.publicada||enLibro(libro,e.local))))f=i;});return f;}
// Plan de envío de lo pendiente de UNA capa (la más baja enviable). Detector conservador; sal distingue una reanudación probada.
function planDe(doc,libro,capaId,{modo='estandar',sal=''}={}){const i=doc.capas.findIndex(c=>c.id===capaId);if(i<0)throw Error('Capa inexistente');const c=doc.capas[i],inc=[];
 const grave=(tipo,detalle,local=null)=>inc.push({tipo,capa:c.id,local,detalle,grave:true});
 if(modo==='secreto'||modo==='cadaver')grave('modo-bloqueado',`Envío de capas bloqueado en ${modo}`);else if(modo!=='estandar')grave('modo-no-validado',`Modo ${modo} sin validar para el envío de capas`);
 if(!c.visible)grave('capa-oculta','Capa oculta: no se envía');if(c.opacidad<1)grave('opacidad-de-capa','La opacidad de capa no existe en Gartic: pon la capa al 100 % u ocúltala');
 if(doc.tapadaPorPublicado(c))grave('debajo-de-lo-enviado','Hay capas enviadas por encima: lo nuevo saldría encima de ellas');
 // Lo que ya hay en la lista por debajo (heredado y lo enviado de las capas inferiores): un borrador de esta capa no puede tocarlo.
 const debajo=[...doc.heredado.map(v=>({v,capa:'heredado'}))];for(let k=0;k<i;k++)for(const e of doc.efectivas(doc.capas[k]))if(e.v&&(e.publicada||enLibro(libro,e.local)))debajo.push({v:e.v,capa:doc.capas[k].id});
 const ops=[];for(const e of pendientesDe(doc,c,libro)){if(e.sinConversion){grave('sin-conversion',`${e.origen}: ${e.motivo}`,e.local);continue;}const v=copia(e.v);
  if(v[0]===2){const t=debajo.find(x=>tocan(v,x.v));if(t){grave('borrador-entre-capas',`El borrador tocaría ${t.capa==='heredado'?'lo heredado':'lo enviado de la capa '+t.capa}: en Gartic lo borraría`,e.local);continue;}}
  if(v[0]===8)grave('relleno','Relleno y lazo no se envían desde capas',e.local);
  v[1]=0;ops.push({v,capa:c.id,local:e.local});}
 const items=ops.map(o=>o.v);return {turno:doc.turno,capas:[c.id],ops,items,incidencias:inc,compatible:!inc.length&&ops.length>0,huella:huellaDe(JSON.stringify(items)+'|'+sal)};}
const duracionDe=n=>n?(n-1)*RITMO_MS:0;
// Decisión de la política. reloj: salida de restante() (clase A/B/C y ms); turnoMs: duración del turno; enCurso: envío activo
// ({capa,total,escritas}); bloqueo: motivo de pausa del integrador (socket, turno, anomalía…); forzar: «Enviar ahora» (opcional).
// Margen de arranque de la composición (cada tick es de 400 ms) y holgura mínima para no empezar algo que no cabe.
const ARRANQUE_COMPOSICION_MS=1500;
// Capacidad de publicación (EXP10/EXP12). Cuatro conceptos DISTINTOS que no se mezclan:
//  1. Límite TÉCNICO (clase 'tecnica'): lo que este navegador y este turno permiten publicar y RECUPERAR, calculado, no supuesto.
//   · recuperación: base + plan deben caber en el registro de la lista del turno del emisor (listaMax); si no, tras un corte no se podría
//     conciliar con el servidor y la publicación no sería recuperable.
//   · persistencia: el estado recuperable MEDIDO (proyecto + libro con el plan abierto + registro de despacho) debe caber en el almacenamiento
//     libre medido; sin checkpoint no hay recuperación. Con exigirPersistencia, sin medida no se publica (no se promete lo que no se sabe).
//   · tiempo: lo decide decidirComposicion con el reloj (limitado: que quepa; ilimitado: aviso del arranque del reloj; desconocido: bloqueado).
//  2. Límite de SEGURIDAD (clase 'seguridad'): por encima, solo con el permiso explícito del usuario. Es el mayor entre el prudencial inicial
//   (COMPOSICION.maxOps = 400, que además es el umbral del optimizador y NO cambia) y el mayor volumen VALIDADO en real y ADMISIBLE: sube
//   SOLO cuando se registra (por commit revisado) una validación real mayor en VALIDACIONES_REALES. La extensión nunca lo sube sola.
//  3. Mayor volumen VALIDADO en Gartic real: HECHOS con su evidencia (VALIDACIONES_REALES), no una capacidad.
//  4. Volumen EXPERIMENTAL: todo lo que supera lo validado. Que la técnica lo admita (o que el simulado lo publique) no lo convierte en probado.
// Registro de validaciones REALES (EXP15, 2026-11-14). Constante del código: solo cambia con un commit revisado; nunca desde el
// almacenamiento, la red, el laboratorio simulado ni la propia extensión. Cada entrada es trazable (commit probado, carpeta de evidencia
// del laboratorio real, método) y declara su resultado; solo las ADMISIBLES cuentan para el límite de seguridad (validacionAdmisible).
// alcance 'publicacion': volumen publicado y comprobado en el álbum. La recuperación tras un corte es otra cosa (RECUPERACION_REAL).
// Entrada del registro: todo explícito (sin valores de éxito por defecto) y congelado, incluido «resultado».
const R=(o)=>Object.freeze({...o,resultado:Object.freeze({...o.resultado})});
const EXACTO=Object.freeze({albumCoincide:true,rgbaPx:0,faltan:0,duplicadas:0,listoAutomatico:false});
const VALIDACIONES_REALES=Object.freeze([
 R({origen:'gartic-real',alcance:'publicacion',ops:321,partidas:1,fecha:'2026-11-12',commit:'777c529',evidencia:'research-tools/results/fidelity/real/multicapa-plan321-20261112-234455',metodo:'lista del evento 9 igual byte a byte; ráster del álbum (lienzo nativo) frente a la predicción: 0 px',modo:'NORMAL SLOW SOLO DRAWING',resultado:EXACTO}),
 R({origen:'gartic-real',alcance:'publicacion',ops:353,partidas:1,fecha:'2026-11-12',commit:'de4a6db',evidencia:'research-tools/results/fidelity/real/multicapa-plan353-20261112-194044',metodo:'lista del evento 9 igual byte a byte; ráster del álbum frente a GLTTurnRender en contexto por defecto: 0 px',modo:'NORMAL SLOW SOLO DRAWING',resultado:EXACTO}),
 R({origen:'gartic-real',alcance:'publicacion',ops:1190,partidas:1,fecha:'2026-11-14',commit:'8bd8d70',evidencia:'research-tools/results/fidelity/real/exp14-1190-20261114-112914',metodo:'verificador EXP14 (álbum «coincide» 1190/1190, RGBA 1516×848 idéntico) + real-album.mjs IDÉNTICA + reconstrucción independiente C=B 0 px; instantánea ec33174046e3e041; ids 116976–118165',modo:'OBRA MAESTRA (reloj detenido)',resultado:EXACTO})]);
// Admisión ESTRICTA (EXP15, endurecida tras la revisión de Codex): cada valor se lee UNA vez como propiedad de DATOS PROPIA de un objeto
// CONGELADO (sin getters, sin herencia, sin ejecutar código ajeno); enteros seguros; fecha de calendario válida; evidencia = una carpeta
// concreta del laboratorio real con su sello de fecha (nombre-AAAAMMDD-HHMMSS: ni «.», ni «..», ni subcarpetas); método y resultado
// explícitos y exactos. Devuelve una copia congelada de los datos leídos, o null. La EXISTENCIA de la carpeta no se puede comprobar en el
// navegador: la exige la prueba Node del registro (tests/capas-nucleo/capacidad.test.mjs, K19).
const propia=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&'value' in d?d.value:undefined;};
const fechaValida=f=>{if(typeof f!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(f))return false;const t=Date.parse(f+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===f;};
const VOLUMEN_MAX_REGISTRABLE=100000;
function datosValidacion(v){try{
 if(!v||typeof v!=='object'||Array.isArray(v)||!Object.isFrozen(v))return null;const r=propia(v,'resultado');if(!r||typeof r!=='object'||!Object.isFrozen(r))return null;
 const x={origen:propia(v,'origen'),alcance:propia(v,'alcance'),ops:propia(v,'ops'),partidas:propia(v,'partidas'),fecha:propia(v,'fecha'),commit:propia(v,'commit'),evidencia:propia(v,'evidencia'),metodo:propia(v,'metodo'),
  albumCoincide:propia(r,'albumCoincide'),rgbaPx:propia(r,'rgbaPx'),faltan:propia(r,'faltan'),duplicadas:propia(r,'duplicadas'),listoAutomatico:propia(r,'listoAutomatico')};
 const ok=x.origen==='gartic-real'&&x.alcance==='publicacion'&&Number.isSafeInteger(x.ops)&&x.ops>0&&x.ops<=VOLUMEN_MAX_REGISTRABLE&&Number.isSafeInteger(x.partidas)&&x.partidas>=1&&fechaValida(x.fecha)
  &&typeof x.commit==='string'&&/^[0-9a-f]{7,40}$/.test(x.commit)&&typeof x.evidencia==='string'&&/^research-tools\/results\/fidelity\/real\/[a-z0-9][a-z0-9-]*-\d{8}-\d{6}$/.test(x.evidencia)
  &&typeof x.metodo==='string'&&x.metodo.trim().length>=10&&x.albumCoincide===true&&x.rgbaPx===0&&x.faltan===0&&x.duplicadas===0&&x.listoAutomatico===false;
 return ok?Object.freeze(x):null;}catch{return null;}}
const validacionAdmisible=v=>datosValidacion(v)!==null;
// Límite de seguridad derivado de las validaciones ADMISIBLES, con los valores leídos una sola vez (puro: lo usan las pruebas).
const limiteSeguridadDe=(validaciones,prudencial=COMPOSICION.maxOps)=>{let m=prudencial;for(const v of Array.isArray(validaciones)?validaciones:[]){const d=datosValidacion(v);if(d&&d.ops>m)m=d.ops;}return m;};
const admisibles=VALIDACIONES_REALES.map(datosValidacion).filter(Boolean),mayorValidada=admisibles.reduce((a,v)=>v.ops>a.ops?v:a);
const VALIDADO_REAL=Object.freeze({ops:mayorValidada.ops,fecha:mayorValidada.fecha,evidencia:mayorValidada.evidencia,commit:mayorValidada.commit});
const LIMITE_SEGURIDAD=limiteSeguridadDe(VALIDACIONES_REALES);
// Recuperación tras un corte o una recarga: capacidad SEPARADA del volumen publicado. No probada en Gartic real (solo simulado).
const RECUPERACION_REAL=Object.freeze({validada:false,motivo:'la reanudación tras un corte o una recarga no se ha probado en Gartic real (solo en Gartic simulado)'});
const RELOJ_ARRANCADO_MS=37500;
// Cota SUPERIOR de lo que crece el libro serializado al ABRIR una composición (Libro.abrir con planComposicion): un registro por operación
// (local, capa, v, ref, estado, idGartic, paquetes, composicion, indice), la composición congelada (items, locales, cubre) y el plan
// (locales). Se calcula sin copiar el libro ni serializar el proyecto (lo que costaba ≈48 ms con el proyecto de referencia en cada
// composición nueva); tests/capas-nucleo/capacidad.test.mjs la compara con la apertura real. snap: instantánea (huella, tope, cubre).
const REGISTRO_FIJO=JSON.stringify({local:'',capa:'',v:0,ref:0,estado:'planificada',idGartic:null,paquetes:[],composicion:'',indice:0}).length+1;
function cotaAperturaComposicion(snap,items,{sigRef=0}={}){const L=13+String(items.length).length+3,C=JSON.stringify(String(snap.tope||'')).length,H=JSON.stringify(String(snap.huella||'')).length,dR=String(Math.max(0,sigRef)+items.length).length;
 let n=0;for(let k=0;k<items.length;k++){const v=items[k],lv=JSON.stringify(v).length-String(v[1]).length+1;n+=2*lv+1+REGISTRO_FIJO+3*L+C+H+dR+String(k).length;}
 for(const l of snap.cubre||[])n+=JSON.stringify(String(l)).length+1;return n+1024;}
function capacidadPublicacion({ops,permitirSinVerificar=false,listaMax=null,baseN=0,bytesNecesarios=null,bytesDisponibles=null,exigirPersistencia=false}={}){const limites=[],motivos=[];
 permitirSinVerificar=permitirSinVerificar===true;// solo un true explícito es permiso (una cadena «false» no lo es)
 const lim=(clase,nombre,ok,valor,maximo,fuente,motivo)=>{limites.push({nombre,clase,ok,valor,maximo,fuente});if(!ok)motivos.push(motivo);};
 if(listaMax!=null)lim('tecnica','recuperacion',baseN+ops<=listaMax,baseN+ops,listaMax,'registro de la lista del turno del emisor',`la lista del turno quedaría en ${baseN+ops} elementos y el registro de recuperación admite ${listaMax}: tras un corte no se podría comprobar con el servidor`);
 if(bytesNecesarios!=null&&bytesDisponibles!=null)lim('tecnica','persistencia',bytesNecesarios<=bytesDisponibles,bytesNecesarios,bytesDisponibles,'estado recuperable medido frente al almacenamiento libre medido',`el estado recuperable (${(bytesNecesarios/1e6).toFixed(1)} MB) no cabe en el almacenamiento libre (${(bytesDisponibles/1e6).toFixed(1)} MB): el progreso no sería recuperable`);
 else if(exigirPersistencia)lim('tecnica','persistencia',false,bytesNecesarios,bytesDisponibles,'estado recuperable medido frente al almacenamiento libre medido','midiendo el estado recuperable y el almacenamiento libre: todavía no se puede prometer la recuperación');
 lim('seguridad','verificacion-real',ops<=LIMITE_SEGURIDAD||permitirSinVerificar,ops,permitirSinVerificar?null:LIMITE_SEGURIDAD,`límite de seguridad ${LIMITE_SEGURIDAD}; validado en Gartic real: ${VALIDADO_REAL.ops} (${VALIDADO_REAL.fecha})`,
  `${ops} operaciones superan lo que se publica sin verificación en Gartic real (límite de seguridad ${LIMITE_SEGURIDAD}; validado en real: ${VALIDADO_REAL.ops}). Solo para pruebas: activa «Permitir publicaciones mayores que lo verificado en Gartic real»`);
 const tec=limites.filter(l=>l.clase==='tecnica');
 const estado=ops<=VALIDADO_REAL.ops?'dentro-de-lo-validado':ops<=LIMITE_SEGURIDAD?'sobre-lo-validado-dentro-del-limite':permitirSinVerificar?'sin-validar-con-permiso':'sin-validar-bloqueado';
 const experimental=ops>VALIDADO_REAL.ops;
 return {ok:!motivos.length,limites,motivos,tecnica:{ok:tec.every(l=>l.ok),limites:tec},
  seguridad:{limite:LIMITE_SEGURIDAD,prudencialInicial:COMPOSICION.maxOps,ok:ops<=LIMITE_SEGURIDAD||permitirSinVerificar,superado:ops>LIMITE_SEGURIDAD,permiso:permitirSinVerificar===true},
  validado:{mayor:VALIDADO_REAL.ops,fecha:VALIDADO_REAL.fecha,validaciones:admisibles.map(v=>({ops:v.ops,fecha:v.fecha,partidas:v.partidas,commit:v.commit})),recuperacion:{...RECUPERACION_REAL}},
  experimental:{es:experimental,ops:experimental?ops:0,sinValidarEnReal:experimental},
  validacion:{ops,validadoReal:VALIDADO_REAL.ops,fecha:VALIDADO_REAL.fecha,evidencia:VALIDADO_REAL.evidencia,limitePrudencial:LIMITE_SEGURIDAD,estado,probado:estado==='dentro-de-lo-validado'}};}
const cabeComposicion=(dur,reloj,turnoMs)=>{const margen=Math.max(5000,.1*(turnoMs||0));return {margen,necesario:dur*1.5+3000+margen,minimo:dur*1.2+3000+margen,envioEnMs:reloj.ms-(dur*1.5+3000+margen)};};
// Decisión de la composición (turno vacío). composicion: lo que el integrador calculó ({snapshot,estado:'lista'|'bloqueada',motivo,duracionMs,…}).
function decidirComposicion(base,{doc,libro,reloj,turnoMs,forzar,automatico,modo,composicion,capacidad=null}){
 const el=elegible(doc,libro,{modo});base.avisos.push(...el.avisos);
 if(!el.ok)return {...base,estado:'pausado',motivo:'Borrador entre capas: no se puede publicar como composición ('+el.motivos.join(' · ')+'). No se envía nada.',accion:null,composicion:{estado:'bloqueada',motivos:el.motivos}};
 const snap=instantanea(doc);
 if(!composicion||composicion.snapshot!==snap.huella)return {...base,estado:'local',motivo:'Preparando la composición por capas…',accion:{tipo:'calcular-composicion',snapshot:snap.huella},composicion:{estado:'calculando',snapshot:snap.huella}};
 if(composicion.estado!=='lista')return {...base,estado:'pausado',motivo:'Composición no publicable: '+(composicion.motivo||'motivo desconocido')+'. No se envía nada.',accion:null,composicion:{estado:'bloqueada',snapshot:snap.huella,motivos:[composicion.motivo]}};
 const dur=composicion.duracionMs,info={estado:'lista',snapshot:snap.huella,operaciones:composicion.operaciones,duracionMs:dur,fidelidad:composicion.fidelidad??null};
 const b={...base,duracionMs:dur,composicion:info};
 // Turno sin límite confirmado: no hay plazo que obligue a enviar (tampoco con el automático); solo «Enviar ahora».
 // Capacidad (EXP10): sin ella no se publica, ni siquiera con «Enviar ahora».
 if(capacidad&&!capacidad.ok)return {...b,estado:'pausado',motivo:'Composición no publicable: '+capacidad.motivos.join(' · ')+'. No se envía nada.',accion:null,capacidad,composicion:{...info,estado:'bloqueada',motivos:capacidad.motivos}};
 if(capacidad)b.capacidad=capacidad;
 if(reloj?.clase==='I'&&dur>RELOJ_ARRANCADO_MS)b.avisos=[...b.avisos,`Si el anfitrión arranca el reloj quedan ≈37 s (≈${Math.floor(RELOJ_ARRANCADO_MS/RITMO_MS)} operaciones): lo que falte quedará como publicación interrumpida, recuperable con «Comprobar y reanudar»`];
 if(reloj?.clase==='I'){if(forzar)return {...b,estado:'preparando',motivo:'Envío de la composición solicitado (turno sin límite)',accion:{tipo:'enviar-composicion',snapshot:snap.huella},envioEnMs:0,ilimitado:true};
  return {...b,estado:'local',motivo:`Turno sin límite (reloj detenido por Gartic): composición lista (${composicion.operaciones} operaciones, ≈${Math.ceil(dur/1000)} s). Se envía solo con «Enviar ahora».`,accion:null,ilimitado:true};}
 if(!reloj||reloj.clase==='C'||!Number.isFinite(reloj.ms))return {...b,estado:'pausado',motivo:'Tiempo del turno desconocido'+(reloj?.motivo?` (${reloj.motivo})`:'')+': la composición se envía entera de una vez y necesita el reloj del turno (partida individual con velocidad conocida).',accion:null,sinReloj:true};
 const t=cabeComposicion(dur,reloj,turnoMs);
 if(reloj.ms<t.minimo)return {...b,estado:'pausado',motivo:`No cabe: la composición necesita ≈${Math.ceil(t.minimo/1000)} s y quedan ≈${Math.floor(reloj.ms/1000)} s. No se inicia un envío que quedaría incompleto.`,accion:null,noCabe:true,necesarioMs:t.minimo};
 // El aviso de «automático desactivado» va DESPUÉS de comprobar el tiempo (EXP10): si no cabe o el tiempo es desconocido, se dice eso.
 if(!automatico&&!forzar)return {...b,estado:'local',motivo:'Envío automático desactivado (composición lista)',accion:null};
 if(forzar||t.envioEnMs<=ARRANQUE_COMPOSICION_MS)return {...b,estado:'preparando',motivo:forzar?'Envío de la composición solicitado':'Hay que empezar a enviar la composición para que quepa en el turno',accion:{tipo:'enviar-composicion',snapshot:snap.huella},envioEnMs:0,necesarioMs:t.necesario};
 return {...b,estado:'local',motivo:`Composición lista (${composicion.operaciones} operaciones, ≈${Math.ceil(dur/1000)} s): envío automático en ${Math.ceil(t.envioEnMs/1000)} s`,accion:null,envioEnMs:t.envioEnMs,necesarioMs:t.necesario};}
// Composición interrumpida: continuar SOLO el sufijo liberado (tras conciliar con la lista del servidor), si cabe.
function decidirContinuacion(base,{libro,reloj,turnoMs,comp,automatico=true,forzar=false}){const r=libro.resumenComposicion(comp.id),faltan=comp.locales.filter(l=>!libro.ops.has(l)).length,info={...r,estadoLibro:r.estado,estado:'parcial',faltan};// estado del resumen aparte: no debe pisar «parcial»
 if(!faltan)return {...base,estado:'pausado',motivo:`Publicación interrumpida (${(r.estados.escrita||0)+(r.estados.verificada||0)}/${r.total} escritas, ${r.estados.verificada||0} comprobadas): pulsa «Comprobar y reanudar» para comprobarla con la lista del servidor; nada se reanuda solo`,accion:null,composicion:info,interrumpida:true};
 // Continuar también es enviar: sin el automático, solo por una acción explícita («Comprobar y reanudar» o «Enviar ahora»).
 if(!automatico&&!forzar)return {...base,estado:'pausado',motivo:`Envío parcial de la composición: faltan ${faltan} de ${r.total}. Envío automático desactivado: no se continúa sin una acción tuya.`,accion:null,composicion:info};
 const dur=duracionComposicion(faltan);if(reloj?.clase==='I')return {...base,estado:'preparando',motivo:`Continuando la composición (turno sin límite): faltan ${faltan} de ${r.total}`,accion:{tipo:'continuar-composicion'},composicion:info,duracionMs:dur};
 if(!reloj||reloj.clase==='C'||!Number.isFinite(reloj.ms))return {...base,estado:'pausado',motivo:'Envío parcial de la composición: tiempo del turno desconocido, no se continúa',accion:null,composicion:info,sinReloj:true};
 const t=cabeComposicion(dur,reloj,turnoMs);if(reloj.ms<t.minimo)return {...base,estado:'pausado',motivo:`Envío parcial de la composición: lo que falta (${faltan} operaciones) ya no cabe en el turno. Lo enviado se queda en Gartic.`,accion:null,composicion:info,noCabe:true};
 return {...base,estado:'preparando',motivo:`Continuando la composición: faltan ${faltan} de ${r.total}`,accion:{tipo:'continuar-composicion'},composicion:info,duracionMs:dur};}
function estadoEnvio({doc,libro,reloj=null,turnoMs=null,enCurso=null,bloqueo=null,forzar=false,modo='estandar',automatico=true,usarComposicion=false,composicion=null,capacidad=null}){
 const f=frontera(doc,libro),filas=[],avisos=[];
 doc.capas.forEach((c,i)=>{const pend=pendientesDe(doc,c,libro).length,env=enviadasDe(c,libro);let tipo;
  if(i<f)tipo=pend?'excluida':'enviada';else if(i===f)tipo=pend?'en-vivo-pendiente':'en-vivo';else tipo=!pend?'vacia':c.visible?'local':'oculta';
  filas.push({id:c.id,nombre:c.nombre,tipo,pendientes:pend,enviadas:env,visible:c.visible});});
 for(const r of filas){if(r.tipo==='excluida')avisos.push(`«${r.nombre}»: ${r.pendientes} operación(es) por debajo de lo enviado: no se enviarán`);
  if((r.tipo==='enviada'||r.tipo==='en-vivo')&&!r.visible)avisos.push(`«${r.nombre}» está oculta aquí pero ya está en Gartic`);}
 const cand=filas.filter((r,i)=>i>=f&&r.pendientes>0),vis=cand.filter(r=>r.visible);const pendientes=vis.reduce((a,r)=>a+r.pendientes,0);
 const sin=libro?[...libro.ops.values()]:[],escritas=sin.filter(o=>ENVIADA.has(o.estado)).length,verificadas=sin.filter(o=>o.estado==='verificada').length;
 const base={filas,avisos,pendientes,escritas,verificadas,frontera:f,duracionMs:duracionDe(pendientes)};
 if(libro?.anomalias?.length)return {...base,estado:'error',motivo:'Anomalía en el envío: '+libro.anomalias[0].motivo,accion:null};
 // Divergencia: algo enviado ya no está en el contenido local (p. ej. se vació la capa). Gartic lo conserva: no se sigue enviando.
 const perdida=doc.capas.find(c=>{const ef=new Set(doc.efectivas(c));return c.historial.some(e=>e.v&&(e.publicada||enLibro(libro,e.local))&&!ef.has(e));});
 if(perdida)return {...base,estado:'error',motivo:`«${perdida.nombre}»: se quitó en local contenido que ya está en Gartic (no se puede retirar del álbum)`,accion:null};
 if(enCurso)return {...base,estado:'enviando',motivo:enCurso.composicion?`Enviando la composición: ${enCurso.escritas}/${enCurso.total} escritas en el socket${enCurso.lotes>1?` · lote ${enCurso.lote}/${enCurso.lotes}`:''}`:`Enviando «${doc.capa(enCurso.capa).nombre}»: ${enCurso.escritas}/${enCurso.total} escritas en el socket`,accion:null,...(enCurso.composicion?{composicion:{estado:'enviando'}}:{})};
 const comp=libro?.composicionActiva?.()||null;
 if(bloqueo)return {...base,estado:'pausado',motivo:bloqueo,accion:null,...(comp?{composicion:(r=>({...r,estadoLibro:r.estado,estado:'parcial'}))(libro.resumenComposicion(comp.id))}:{})};
 if(comp)return decidirContinuacion(base,{libro,reloj,turnoMs,comp,automatico,forzar});
 const hecha=libro?.composiciones?.at?.(-1);if(hecha)base.composicion={...libro.resumenComposicion(hecha.id),estado:'enviada'};
 if(!vis.length)return {...base,estado:escritas?(verificadas===escritas?'verificado':'verificacion'):'local',motivo:escritas?(verificadas===escritas?'Todo lo enviado está en la lista del servidor':`${escritas} operación(es) escritas en el socket; la comprobación final es el álbum`):'Nada que enviar todavía',accion:null};
 const L=vis[0],hiddenDebajo=cand.filter(r=>!r.visible&&doc.capas.findIndex(c=>c.id===r.id)<doc.capas.findIndex(c=>c.id===L.id));
 for(const r of hiddenDebajo)avisos.push(`«${r.nombre}» está oculta: al enviar las de encima quedará fuera`);
 if(usarComposicion&&f<0&&!libro?.ops.size&&!libro?.planes.length&&necesitaComposicion(doc,{modo}))return decidirComposicion(base,{doc,libro,reloj,turnoMs,forzar,automatico,modo,composicion,capacidad});
 const plan=planDe(doc,libro,L.id,{modo});
 if(!plan.compatible)return {...base,estado:'pausado',motivo:`«${L.nombre}» no se puede enviar fielmente: `+[...new Set(plan.incidencias.map(x=>x.detalle))].join(' · '),accion:null,plan,incompatible:L.id};
 const enVivo=doc.capas.findIndex(c=>c.id===L.id)===f;
 if(forzar)return {...base,estado:'preparando',motivo:'Envío solicitado',accion:{tipo:'enviar',capa:L.id,motivo:'manual'},plan};
 // La capa en vivo también obedece al ajuste: sin el automático, lo nuevo espera a «Enviar ahora».
 if(!automatico)return {...base,estado:'local',motivo:enVivo?`Envío automático desactivado: lo nuevo de «${L.nombre}» (capa en vivo) espera a «Enviar ahora»`:'Envío automático desactivado',accion:null};
 if(enVivo)return {...base,estado:'preparando',motivo:'Capa en vivo: lo nuevo se envía al momento',accion:{tipo:'enviar',capa:L.id,motivo:'en-vivo'},plan};
 if(reloj?.clase==='I')return {...base,estado:'local',motivo:'Turno sin límite (reloj detenido por Gartic): nada obliga a enviar; usa «Enviar ahora» cuando termines',accion:null,ilimitado:true};
 if(!reloj||reloj.clase==='C'||!Number.isFinite(reloj.ms))return {...base,estado:'pausado',motivo:'Tiempo del turno desconocido'+(reloj?.motivo?` (${reloj.motivo})`:'')+': el envío automático necesita el reloj del turno. Puedes usar «Enviar ahora».',accion:null,sinReloj:true};
 const margen=Math.max(5000,.1*(turnoMs||0)),necesario=base.duracionMs*1.5+3000+margen,envioEnMs=reloj.ms-necesario;
 if(envioEnMs<=0)return {...base,estado:'preparando',motivo:'Hay que empezar a enviar para que quepa en el turno',accion:{tipo:'enviar',capa:L.id,motivo:'tiempo'},plan,envioEnMs:0,necesarioMs:necesario};
 return {...base,estado:'local',motivo:`Envío automático en ${Math.ceil(envioEnMs/1000)} s`,accion:null,envioEnMs,necesarioMs:necesario};}
// Lo enviado (escrito o verificado) queda marcado en el documento: no se deshace, mueve ni elimina (reglas del Documento).
// Entradas cubiertas por una composición: se marcan cuando TODA la composición está escrita (estado agregado); sin id propio.
function marcarEnviadas(doc,libro){let n=0;for(const c of doc.capas)for(const e of c.historial){if(!e.v||e.publicada)continue;const o=libro.ops.get(e.local);if(o&&ENVIADA.has(o.estado)){e.publicada=true;e.idGartic=o.idGartic;n++;continue;}
  const comp=libro.cubiertas?.get(e.local);if(comp&&ENVIADA.has(libro.estadoComposicion(comp))){e.publicada=true;e.composicion=comp;n++;}}return n;}
// ¿Se puede reanudar sin duplicados ni desorden? Solo si lo que no está confirmado es un SUFIJO de lo intentado y cada operación de ese
// sufijo se sabe no escrita (cancelada o no entregada) o ausente de la lista del servidor (tras conciliar). Si se puede, se liberan
// (vuelven a ser pendientes) y el plan siguiente lleva otra sal; si no, se dice por qué y no se reanuda.
function reanudable(doc,libro,{conLista=false}={}){const ops=[...libro.ops.values()].sort((a,b)=>a.ref-b.ref);
 if(libro.anomalias.length)return {ok:false,motivo:'Hay anomalías en el libro'};
 // Composición sin terminar: solo con la lista del servidor (estado observado), nunca por el despacho local.
 if(!conLista&&libro.composicionActiva?.())return {ok:false,motivo:'Envío parcial de la composición: se necesita la lista del servidor para saber qué llegó'};
 const seguras=new Set(conLista?['cancelada','no_enviada','ausente']:['cancelada','no_enviada']),firmes=new Set(conLista?['verificada']:['escrita','verificada']);
 const k=ops.findIndex(o=>!firmes.has(o.estado));if(k<0)return {ok:true,liberadas:[]};
 const resto=ops.slice(k);const mala=resto.find(o=>!seguras.has(o.estado));
 if(mala)return {ok:false,motivo:mala.estado==='incierta'||mala.estado==='encolada'?'Hay operaciones en estado incierto: se necesita la lista del servidor para saber si llegaron':`Orden no reproducible: una operación posterior está ${mala.estado}`};
 libro.liberar(resto.map(o=>o.local),{confirmado:true});for(const c of doc.capas)for(const e of c.historial)if(resto.some(o=>o.local===e.local)){e.publicada=false;delete e.idGartic;}
 return {ok:true,liberadas:resto.map(o=>o.local)};}
// Antes de «Listo»: ¿queda algo sin enviar o en curso? (el integrador pregunta al usuario; nunca se pulsa «Listo» por esto).
function antesDeListo(est){if(!est)return null;const r=[];if(est.estado==='enviando')r.push(est.motivo);if(est.pendientes)r.push(`${est.pendientes} operación(es) sin enviar`);
 if(est.sinReloj)r.push('el envío automático no está disponible (tiempo del turno desconocido)');else if(est.estado==='pausado'||est.estado==='error')r.push('envío detenido: '+est.motivo.replace(/\.$/,''));const ex=est.filas.filter(f=>f.tipo==='excluida').reduce((a,f)=>a+f.pendientes,0);if(ex)r.push(`${ex} operación(es) que no se enviarán (debajo de lo enviado)`);
 return r.length?{motivos:r,enviando:est.estado==='enviando',pendientes:est.pendientes}:null;}
return {enLibro,pendientesDe,enviadasDe,frontera,planDe,duracionDe,ARRANQUE_COMPOSICION_MS,VALIDACIONES_REALES,VOLUMEN_MAX_REGISTRABLE,datosValidacion,validacionAdmisible,limiteSeguridadDe,VALIDADO_REAL,LIMITE_SEGURIDAD,RECUPERACION_REAL,RELOJ_ARRANCADO_MS,cotaAperturaComposicion,capacidadPublicacion,estadoEnvio,marcarEnviadas,reanudable,antesDeListo};})();
// ── verificacion.mjs ──
M.verificacion=(()=>{
// Núcleo de capas · Verificación de una publicación con lo que Gartic YA entrega (2026-11-14): la lista del turno (estado del servidor
// tras reconectar o recargar, ya conciliada en el libro) y las páginas del álbum (evento 9, capturadas de forma pasiva por el emisor).
// Funciones puras y sin efectos: no envían nada, no modifican el libro ni el documento.
// Tres estados distintos que nunca se mezclan:
//  · socket: escrita en el socket (transporte). No prueba que el servidor la guardara.
//  · lista:  confirmada en la lista del turno del servidor (conciliación por id y contenido, EXP9).
//  · album:  comparada con la página del álbum: cantidad, orden, contenido, ausentes, duplicadas y ajenas (por id y contenido).
// Sin evidencia: «no-verificable» con su motivo, nunca un aprobado.
const {huellaListaServidor}=M.libro;
const sinId=v=>JSON.stringify([v[0],...v.slice(2)]);
// Lo que se publicó, según el libro exportado: las operaciones que salieron al socket (con su id de Gartic), en el orden de los ids,
// asociadas a la instantánea (composición) y al plan exacto que las originó.
function esperadoDeLibro(lb){if(!lb||typeof lb!=='object'||!Array.isArray(lb.ops))return null;
 const salidas=lb.ops.filter(o=>Number.isInteger(o.idGartic)&&Array.isArray(o.v)&&!['planificada','encolada','cancelada','no_enviada'].includes(o.estado)).sort((a,b)=>a.idGartic-b.idGartic);
 const comp=(lb.composiciones||[]).at(-1)||null,estados={};for(const o of lb.ops)estados[o.estado]=(estados[o.estado]||0)+1;
 const ops=salidas.map(o=>{const v=o.v.slice();v[1]=o.idGartic;return v;});
 // Composición COMPLETA (EXP15, D3): todas las operaciones de su plan CONGELADO constan en el libro y salieron al socket. Liberar el
 // sufijo pendiente (reanudación) las quita del libro, pero el plan sigue teniéndolas: nunca rebaja el total.
 const salioLocal=new Set(salidas.map(o=>o.local)),locales=Array.isArray(comp?.locales)?comp.locales:[],pendientesPlan=comp?locales.filter(l=>!salioLocal.has(l)).length+Math.max(0,(comp.total||0)-locales.length):0;
 return {turno:lb.turno??null,composicion:comp?{id:comp.id,total:comp.total,huellaPlan:huellaListaServidor((comp.items||[]).map(v=>JSON.parse(sinId(v)))),pendientes:pendientesPlan,completa:pendientesPlan===0}:null,
  ids:ops.map(v=>v[1]),ops,huella:huellaListaServidor(ops.map(v=>JSON.parse(sinId(v)))),total:lb.ops.length,estados};}
// Compara lo publicado con una lista del servidor (página del álbum o lista del turno). Asociación por id; el contenido se compara sin id.
function compararLista(esp,lista,{max=10}={}){
 if(!esp||!esp.ops.length)return {estado:'no-verificable',motivo:'no hay operaciones publicadas que comprobar'};
 if(!Array.isArray(lista))return {estado:'no-verificable',motivo:'no hay lista del servidor'};
 const porId=new Map();for(const [i,v] of lista.entries()){if(!Array.isArray(v)||!Number.isInteger(v[1]))continue;const a=porId.get(v[1]);if(a)a.push(i);else porId.set(v[1],[i]);}
 const esperados=new Set(esp.ids);let presentes=0;const faltan=[],distintas=[],duplicadas=[],pos=[];
 for(const v of esp.ops){const k=porId.get(v[1]);if(!k){faltan.push(v[1]);continue;}presentes++;if(k.length>1)duplicadas.push(v[1]);pos.push(k[0]);if(sinId(lista[k[0]])!==sinId(v))distintas.push(v[1]);}
 if(!presentes)return {estado:'no-verificable',motivo:'la lista no contiene ninguna operación de esta publicación',recibidas:lista.length,esperadas:esp.ops.length};
 const ajenas=lista.filter(v=>Array.isArray(v)&&!esperados.has(v[1])).length;
 let desorden=0;for(let i=1;i<pos.length;i++)if(pos[i]<pos[i-1])desorden++;
 const sub=esp.ops.filter(v=>porId.has(v[1])).map(v=>JSON.parse(sinId(lista[porId.get(v[1])[0]])));
 const ok=!faltan.length&&!distintas.length&&!duplicadas.length&&!ajenas&&!desorden&&lista.length===esp.ops.length;
 return {estado:ok?'coincide':'difiere',esperadas:esp.ops.length,recibidas:lista.length,presentes,faltan:faltan.length,distintas:distintas.length,duplicadas:duplicadas.length,ajenas,desorden,
  huellaEsperada:esp.huella,huellaRecibida:huellaListaServidor(sub),ejemplos:{faltan:faltan.slice(0,max),distintas:distintas.slice(0,max),duplicadas:duplicadas.slice(0,max)}};}
// Página del álbum que corresponde a la publicación: la que contiene más ids publicados (en partidas de varios jugadores el orden de
// las páginas no basta; la asociación es por id). Sin ninguna coincidencia: null («no verificable»).
function paginaDe(esp,paginas){if(!esp||!Array.isArray(paginas))return null;const ids=new Set(esp.ids);let mejor=null,n=0;
 for(const [i,p] of paginas.entries()){if(!p||!Array.isArray(p.ops))continue;let k=0;for(const v of p.ops)if(ids.has(v[1]))k++;if(k>n){n=k;mejor={indice:i,coincidentes:k,pagina:p};}}return mejor;}
// Estado de verificación completo y compacto (hashes, conteos y diferencias; sin listas). rgba: resultado de la comparación de píxeles del
// documento oculto, si se hizo ({canales,px,max}) o null.
function verificarPublicacion(lb,{paginas=null,rgba=null}={}){const esp=esperadoDeLibro(lb);
 if(!esp||!esp.ops.length)return {publicacion:null,socket:{estado:'no-verificable',motivo:'no hay operaciones publicadas en el libro'},lista:{estado:'no-verificable',motivo:'nada publicado'},album:{estado:'no-verificable',motivo:'nada publicado'},rgba:{estado:'no-verificable',motivo:'nada publicado'},veredicto:'no-verificable'};
 const e=esp.estados,escritas=(e.escrita||0)+(e.verificada||0)+(e.parcial||0)+(e.incierta||0),verificadas=e.verificada||0;
 // Completo solo si salió todo lo del libro Y, si hay composición, todo su plan congelado (D3: un sufijo liberado sigue pendiente).
 const pendPlan=esp.composicion?esp.composicion.pendientes:0,socket={estado:escritas===esp.total&&pendPlan===0?'escrito':'parcial',escritas,total:esp.total+(esp.composicion&&esp.total<esp.composicion.total?esp.composicion.total-esp.total:0),...(pendPlan?{pendientesDelPlan:pendPlan}:{})};
 const lista=verificadas===esp.total?{estado:'confirmado',confirmadas:verificadas,total:esp.total}:verificadas>0?{estado:'parcial',confirmadas:verificadas,total:esp.total,motivo:'solo parte de la publicación consta en la lista del turno recibida'}:{estado:'no-verificable',confirmadas:0,total:esp.total,motivo:'no se ha recibido la lista del turno del servidor después de publicar (solo llega al reconectar o recargar)'};
 const pg=paginaDe(esp,paginas);let album,r;
 if(!Array.isArray(paginas)||!paginas.length)album={estado:'no-verificable',motivo:'no se ha recibido ninguna página del álbum (evento 9)'};
 else if(!pg)album={estado:'no-verificable',motivo:'ninguna página del álbum recibida contiene operaciones de esta publicación',paginas:paginas.length};
 else{const c=compararLista(esp,pg.pagina.ops),om=pg.pagina.omitidas||0;album={...c,pagina:pg.indice,omitidasPorElCanal:om};
  // Elementos de la página que el canal no pudo leer (no son operaciones de dibujo válidas): lo leído puede coincidir, pero la página
  // ENTERA no se ha comprobado. Nunca un aprobado: «no-verificable» (si ya difiere, se mantiene «difiere»).
  if(album.estado==='coincide'&&om>0)album={...album,estado:'no-verificable',motivo:`la página del álbum trae ${om} elemento(s) que no se pudieron leer: no se puede comprobar entera`};
  if(pg.pagina.overflow)album={estado:'no-verificable',motivo:'página del álbum demasiado grande para copiarla'};}
 if(album.estado!=='coincide'&&album.estado!=='difiere')r={estado:'no-verificable',motivo:'sin página del álbum asociada'};
 else if(!rgba)r={estado:'no-verificable',motivo:'comparación de píxeles pendiente o no disponible'};
 else if(rgba.error)r={estado:'no-verificable',motivo:'comparación de píxeles: '+rgba.error};
 else r={estado:rgba.canales===0?'identico':'difiere',canales:rgba.canales,px:rgba.px,max:rgba.max,W:rgba.W,H:rgba.H};
 // Veredicto global (EXP15): «verificada» SOLO si todo lo publicado salió (socket completo), el álbum coincide y los píxeles son idénticos.
 // Una publicación incompleta (interrumpida y no reanudada) nunca se declara verificada, aunque lo que salió coincida.
 const veredicto=socket.estado!=='escrito'?'parcial':album.estado==='difiere'||r.estado==='difiere'?'difiere':album.estado==='coincide'&&r.estado==='identico'?'verificada':'no-verificable';
 return {publicacion:{turno:esp.turno,composicion:esp.composicion,ids:esp.ids.length?[esp.ids[0],esp.ids.at(-1)]:null,huella:esp.huella},socket,lista,album,rgba:r,veredicto};}
return {esperadoDeLibro,compararLista,paginaDe,verificarPublicacion};})();
window.GLTCapasNucleo=Object.freeze({...M.geometria,...M.reloj,...M.documento,...M.captura,...M.libro,...M.planificador,...M.sincronizar,...M.composicion,...M.envio,...M.verificacion});
})();
