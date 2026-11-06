// Núcleo de capas · Utilidades de prueba: arnés mínimo, trazos y una COLA SIMULADA (paso a paso, sin temporizadores) que imita el
// contrato del emisor de RC1: ids, cola, mergeCreate, despacho scheduled/written/coalesced/cancelled, cancel-pending, cambio de turno,
// corte de socket y la resincronización al reconectar (reenvía lo «intentado» que falte al final de la lista; se salta si faltan
// intermedios). Con r1:true modela la política R1 propuesta: lo publicado por capas no entra en lo «intentado». Es un modelo: el
// comportamiento real se midió en E1 (Gartic) y en E1-0/E3 (extensión real con Gartic simulado).
export let fallos=0,total=0;
export function ok(nombre,cond,detalle=''){total++;if(!cond)fallos++;console.log(`${cond?'PASS':'FAIL'} ${nombre}${detalle?' · '+(typeof detalle==='string'?detalle:JSON.stringify(detalle)).slice(0,300):''}`);}
export const lanza=fn=>{try{fn();return false;}catch{return true;}};
const delta=p=>[p[0][0],p[0][1],...p.slice(1).flatMap((q,i)=>[q[0]-p[i][0],q[1]-p[i][1]])];
export const P=(c,g,a,pts)=>[1,0,[c,g,a],...delta(pts)],B=(g,pts)=>[2,0,g,...delta(pts)],F=(t,c,g,a,x1,y1,x2,y2)=>[t,0,[c,g,a],x1,y1,x2,y2];
export const recta=(x0,y0,x1,y1,n=8)=>Array.from({length:n+1},(_,i)=>[Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n)]);
export const abs=v=>{const p=[[v[3],v[4]]];for(let i=5;i+1<v.length;i+=2){const q=p.at(-1);p.push([q[0]+v[i],q[1]+v[i+1]]);}return p;};
// Órdenes que el integrador daría al emisor para una operación (las mismas que el pintor: start/move/end o shape).
export const eventos=(v,ref)=>v[0]===1||v[0]===2?(()=>{const p=abs(v);return [{type:'stroke:start',strokeId:ref,tool:v[0]===1?'brush':'eraser',color:v[0]===1?v[2][0]:null,size:v[0]===1?v[2][1]:v[2],opacity:v[0]===1?v[2][2]/10:1,point:p[0]},{type:'stroke:move',strokeId:ref,points:p.slice(1)},{type:'stroke:end',strokeId:ref}];})()
 :[{type:'shape',tool:v[0],points:[[v[3],v[4]],[v[5],v[6]]],color:v[2][0],size:v[2][1],opacity:v[2][2]/10,actionId:ref}];

export class ColaSimulada{
 constructor({mergeCreate=true,r1=false,turno=1,alDespacho}={}){Object.assign(this,{mergeCreate,r1,turno,alDespacho});this.nextId=100000;this.cola=[];this.servidor=[];this.wire=[];this.intentadas=new Map();this.vivos=new Map();this.canc=new Set();this.socket=true;this.enabled=true;}
 disp(e){this.alDespacho?.(e);}
 status(){return {turn:this.turno,enabled:this.enabled,socketOpen:this.socket,roundContext:this.socket,openSockets:this.socket?1:0,queued:this.cola.length,resync:{state:'idle'},space:{w:1516,h:848,scale:1},spacingMs:135,mergeCreate:this.mergeCreate,pantalla:'draw',oculta:false};}
 encolar(d,v,ref,capas){const p={d,v:v.slice(),ref,turno:this.turno,capas};this.cola.push(p);if(!(this.r1&&capas))this.intentadas.set(v[1],{v:v.slice(),ref});this.disp({stage:'scheduled',d,packetId:v[1],ref});}
 event(ev,{capas=true}={}){if(!this.enabled)return false;
  if(ev.type==='stroke:start'){const v=ev.tool==='brush'?[1,this.nextId++,[ev.color,ev.size,Math.round(ev.opacity*10)],...ev.point]:[2,this.nextId++,ev.size,...ev.point];this.vivos.set(ev.strokeId,{v,x:ev.point[0],y:ev.point[1]});this.encolar(1,v,ev.strokeId,capas);return true;}
  if(ev.type==='stroke:move'){const s=this.vivos.get(ev.strokeId);for(const q of ev.points){const dx=q[0]-s.x,dy=q[1]-s.y;if(!dx&&!dy)continue;s.v.push(dx,dy);s.x=q[0];s.y=q[1];}return true;}
  if(ev.type==='stroke:end'){const s=this.vivos.get(ev.strokeId);this.vivos.delete(ev.strokeId);this.encolar(3,s.v,ev.strokeId,capas);return true;}
  if(ev.type==='shape'){const [a,b]=ev.points;this.encolar(1,[ev.tool,this.nextId++,[ev.color,ev.size,Math.round(ev.opacity*10)],a[0],a[1],b[0],b[1]],ev.actionId,capas);return true;}return false;}
 cancelPending(r){this.canc.add(r.sourceStrokeId??r.actionId);}
 escribir(p){if(p.d===1)this.servidor.push(p.v.slice());else{const i=this.servidor.findIndex(v=>v[1]===p.v[1]);if(i>=0)this.servidor[i]=p.v.slice();}this.wire.push({d:p.d,v:p.v.slice(),turno:this.turno});}
 // Un paso de la cola: escribe (o descarta) la trama de cabeza.
 paso(){const p=this.cola.shift();if(!p)return false;
  if(this.canc.has(p.ref)||p.turno!==this.turno||!this.socket||!this.enabled){this.disp({stage:'cancelled',d:p.d,packetId:p.v[1],ref:p.ref});return true;}
  const d3=this.mergeCreate&&p.d===1?this.cola.find(q=>q.d===3&&q.v[1]===p.v[1]&&!this.canc.has(q.ref)):null;if(d3){p.v=d3.v.slice();this.cola.splice(this.cola.indexOf(d3),1);}
  this.escribir(p);this.disp({stage:'written',d:p.d,packetId:p.v[1],ref:p.ref});if(d3)this.disp({stage:'coalesced',d:3,packetId:p.v[1],ref:p.ref});return true;}
 vaciar(){while(this.paso());}
 cambioTurno(){this.turno++;this.intentadas.clear();}
 cortarSocket(){this.socket=false;}
 // Reconexión en el mismo turno con la lista que guardó el servidor: resincronización como en RC1.
 reconectar(){this.socket=true;const pos=new Map(this.servidor.map((v,i)=>[v[1],i])),mine=[...this.intentadas.values()];
  const presentes=mine.filter(e=>pos.has(e.v[1])),faltan=mine.filter(e=>!pos.has(e.v[1])),ult=presentes.reduce((m,e)=>Math.max(m,mine.indexOf(e)),-1);
  if(faltan.some(e=>mine.indexOf(e)<ult))return {estado:'skipped',reenviadas:0};
  for(const e of faltan){this.cola.push({d:1,v:e.v.slice(),ref:e.ref,turno:this.turno,resync:true});this.disp({stage:'scheduled',d:1,packetId:e.v[1],ref:e.ref});}
  return {estado:faltan.length?'resending':'complete',reenviadas:faltan.length};}
}
// Publicador paso a paso (como e1-publicador.js, sin temporizadores): ventana de 2, parada por predicado, efectos de parada.
export function publicar({plan,libro,cola,efectos,parar=()=>null,ventana=2}){libro.abrir(plan);let motivo=null;
 const pend=()=>[...libro.ops.values()].filter(o=>o.estado==='encolada').length;
 for(const o of plan.ops){
  while(pend()>=ventana&&!(motivo=parar())){if(!cola.paso())break;}
  if(motivo||(motivo=parar()))break;
  const e=libro.ops.get(o.local);libro.encolada(o.local);for(const ev of eventos(o.v,e.ref))cola.event(ev);}
 if(!motivo)while(pend()&&!(motivo=parar()))if(!cola.paso())break;
 if(motivo){for(const x of efectos(libro))if(x.orden==='cancel-pending')cola.cancelPending(x);cola.vaciar();}
 return libro.cerrar(motivo);}
