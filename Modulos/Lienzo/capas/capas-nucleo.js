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
// ¿Pueden tocarse las operaciones u y v? (conservador)
function tocan(u,v){const A=primitivas(u),B=primitivas(v);
 for(const [a,b,r] of A.caps){for(const [c,d,s] of B.caps)if(segSeg(a,b,c,d)<=r+s)return true;for(const [P,s] of B.pols)if(segPol(a,b,P)<=r+s)return true;}
 for(const [P,r] of A.pols){for(const [c,d,s] of B.caps)if(segPol(c,d,P)<=r+s)return true;for(const [Q,s] of B.pols)if(polPol(P,Q)<=r+s)return true;}
 return false;}
return {primitivas,tocan};})();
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
return {BASE_MS,duracionTurno,restante};})();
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
const copia=x=>JSON.parse(JSON.stringify(x)),sinId=v=>{const w=copia(v);w[1]=0;return JSON.stringify(w);};
const FINALES=new Set(['escrita','verificada','distinta','ausente','cancelada','no_enviada','parcial','incierta']);
class Libro{
 constructor({turno=null,sigRef=7000000}={}){this.turno=turno;this.sigRef=sigRef;this.planes=[];this.ops=new Map();this.anomalias=[];this.huellas=new Set();}
 // Abre un plan (de planificador.planificar). Rechaza: otro turno, huella repetida, operaciones ya presentes en el libro o anomalías.
 abrir(plan){if(plan.turno!==this.turno)throw Error(`Plan del turno ${plan.turno} en el libro del turno ${this.turno}`);
  if(this.anomalias.length)throw Error('Hay anomalías sin resolver: no se publica');if(this.huellas.has(plan.huella))throw Error('Este plan ya se abrió en este turno');
  if(this.planes.some(p=>!p.cerrado))throw Error('Ya hay un plan en curso');
  for(const o of plan.ops)if(this.ops.has(o.local))throw Error('La operación '+o.local+' ya está en el libro ('+this.ops.get(o.local).estado+')');
  const ref=this.sigRef;this.sigRef+=plan.ops.length;const p={huella:plan.huella,turno:plan.turno,abierto:true,cerrado:false,motivo:null,locales:plan.ops.map(o=>o.local)};
  plan.ops.forEach((o,k)=>this.ops.set(o.local,{local:o.local,capa:o.capa,v:copia(o.v),ref:ref+k,estado:'planificada',idGartic:null,paquetes:[]}));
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
 liberar(locales,{confirmado=false}={}){if(!confirmado)throw Error('Liberar operaciones exige confirmación del usuario');const ok=new Set(this.restoPublicable());
  for(const l of locales){if(!ok.has(l))throw Error('La operación '+l+' no se puede volver a publicar ('+this.ops.get(l)?.estado+')');this.ops.delete(l);}}
 estadoDe(local){return this.ops.get(local)?.estado??null;}
 resumen(p=null){const ls=p?p.locales:[...this.ops.keys()],r={};for(const l of ls){const e=this.ops.get(l)?.estado;if(e)r[e]=(r[e]||0)+1;}return {estados:r,anomalias:this.anomalias.length,motivo:p?.motivo??null};}
 exportar(){return copia({schema:'glt-libro-capas-v1',turno:this.turno,sigRef:this.sigRef,planes:this.planes,ops:[...this.ops.values()],anomalias:this.anomalias,huellas:[...this.huellas]});}
 // Al restaurar (recarga), lo que estaba encolado pasa a «incierta»: no se sabe si se escribió. Nunca se reenvía por ello.
 static importar(j){if(j?.schema!=='glt-libro-capas-v1')throw Error('Libro inválido');const l=new Libro({turno:j.turno,sigRef:Number.isInteger(j.sigRef)?j.sigRef:7000000});l.planes=copia(j.planes);l.anomalias=copia(j.anomalias||[]);l.huellas=new Set(j.huellas||[]);
  for(const o of j.ops||[])l.ops.set(o.local,{...copia(o),estado:o.estado==='encolada'?'incierta':o.estado==='planificada'?'no_enviada':o.estado});
  for(const p of l.planes)if(!p.cerrado){p.cerrado=true;p.motivo='restaurado tras recarga';}return l;}
}
return {Libro};})();
// ── planificador.mjs ──
M.planificador=(()=>{
// Núcleo de capas (experimental, puro) · Planificador: plan de abajo arriba, detector conservador, tramas y duración, presupuesto con
// el reloj (E5), preflight sobre una instantánea del emisor y efectos de parada. No envía nada: devuelve decisiones y órdenes que el
// integrador ejecutaría con el emisor existente (GLTStrokeProtocol.event / cancel-pending).
const {tocan}=M.geometria;
const RITMO_MS=138;   // medido en E1-C (135 ms del emisor + temporizadores)
const CUBETA_MS=1400; // separación del emisor para tramas de cubeta
// Huella propia (FNV-1a de 64 bits con BigInt): sin dependencias, igual en Node y en la extensión.
const huella=items=>{let h=0xcbf29ce484222325n;const s=JSON.stringify(items);for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
const copia=x=>JSON.parse(JSON.stringify(x));

// Capas que entran al publicar «hasta» una capa: todas las no publicadas desde la más baja hasta ella (de abajo arriba).
function capasDelPlan(doc,hasta){const i=doc.capas.findIndex(c=>c.id===hasta);if(i<0)throw Error('Capa inexistente');
 const r=[];for(let k=0;k<=i;k++){const c=doc.capas[k];if(c.estado==='publicada'||c.estado==='archivada')continue;r.push(c);}return r;}

// modo: 'estandar' | 'animacion' (sin 6, 7 y 8, REAL) | 'secreto' | 'cadaver' (bloqueados) | otro (no validado: aviso grave).
function planificar(doc,{hasta,modo='estandar',siguienteId=0}={}){const inc=[],grave=(tipo,capa,detalle,local=null)=>inc.push({tipo,capa,local,detalle,grave:true}),aviso=(tipo,capa,detalle)=>inc.push({tipo,capa,local:null,detalle,grave:false});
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
   const v=copia(e.v);
   if(modo==='animacion'&&v[0]>=6&&v[0]<=8)grave('relleno-en-animacion',c.id,'El servidor descarta 6, 7 y 8 en animación',e.local);
   // Borrador: no puede tocar nada que vaya antes en la lista (capas inferiores, lo heredado o lo ya publicado).
   if(v[0]===2){const t=debajo.find(x=>tocan(v,x.v));if(t)grave('borrador-entre-capas',c.id,`Puede borrar contenido de ${t.capa==='heredado'?'lo heredado':'la capa '+t.capa}`,e.local);}
   v[1]=id++;ops.push({v,capa:c.id,local:e.local});}
  for(const e of efect)if(e.v)debajo.push({v:e.v,capa:c.id});}
 const items=ops.map(o=>o.v);return {turno:doc.turno,capas:capas.map(c=>c.id),ops,items,incidencias:inc,compatible:!inc.some(i=>i.grave),huella:huella(items.map(v=>{const w=copia(v);w[1]=0;return w;}))};}

function tramas(plan,{modelo='M2'}={}){let n=0;for(const v of plan.items)n+=modelo==='M1'&&(v[0]===1||v[0]===2)&&v.length>5?2:1;return n;}
function duracionMs(plan,opts){const n=tramas(plan,opts);return n?(n-1)*RITMO_MS:0;}

// Decisión de publicar. estado: instantánea del emisor (status de GLTStrokeProtocol + ruta + visibilidad). reloj: salida de restante().
function decidir({plan,estado,reloj,libro,turnoMs=null,modelo='M2',maxLoteC=20}){const m=[],dur=duracionMs(plan,{modelo});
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
 if(!reloj||reloj.clase==='C'){if(plan.ops.length>maxLoteC)m.push(`tiempo desconocido: como mucho ${maxLoteC} operaciones por lote`);confirmar=true;lote=maxLoteC;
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
window.GLTCapasNucleo=Object.freeze({...M.geometria,...M.reloj,...M.documento,...M.captura,...M.libro,...M.planificador,...M.sincronizar});
})();
