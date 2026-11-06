// Núcleo de capas (experimental, puro) · Documento: capas con historial propio, capa activa, orden, visibilidad, bloqueo y estado de
// publicación con transiciones explícitas. Cada entrada de historial es una operación del protocolo (id 0 hasta publicar), un
// «vaciar» (borrar toda la capa) o una entrada «sin conversión» (lazo o relleno capturados, aún no publicables). Una entrada por acción
// del pintor, para que deshacer y rehacer de la capa coincidan con los del pintor local.
// Reglas (diseño V1, opción C): publicación de abajo arriba; lo publicado no se edita, deshace, mueve ni elimina; una capa que tiene por
// encima algo publicado deja de admitir trazos (lo nuevo saldría encima); fondo y heredado no son capas editables.
export const ESTADOS=Object.freeze(['editable','pendiente','publicando','publicada','parcial','borrador','archivada']);
// Transiciones permitidas del estado de publicación de una capa.
export const TRANSICIONES=Object.freeze({editable:['pendiente','borrador'],pendiente:['editable','publicando','borrador'],publicando:['publicada','parcial'],
 parcial:['pendiente','publicada','archivada'],publicada:['archivada'],borrador:['editable','archivada'],archivada:[]});
const HEX=/^#[0-9A-F]{6}$/,ent=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
export function validarOp(v){const t=v?.[0];if(!Array.isArray(v))return 'no es una lista';
 if(t===1){if(!Array.isArray(v[2])||!HEX.test(v[2][0])||!ent(v[2][1],1,200)||!ent(v[2][2],1,10)||v.length<5||(v.length-5)%2)return 'pincel inválido';}
 else if(t===2){if(!ent(v[2],1,200)||v.length<5||(v.length-5)%2)return 'borrador inválido';}
 else if(t>=3&&t<=7){if(!Array.isArray(v[2])||!HEX.test(v[2][0])||!ent(v[2][1],1,200)||!ent(v[2][2],1,10)||v.length!==7)return 'forma inválida';}
 else if(t===8){if(!Array.isArray(v[2])||!HEX.test(v[2][0])||!ent(v[2][1],1,10)||(v.length-3)%5)return 'rectángulos inválidos';}
 else return 'herramienta no admitida en una capa: '+t;
 return v.slice(3).every(Number.isInteger)?null:'coordenadas no enteras';}
const copia=x=>JSON.parse(JSON.stringify(x));

export class Documento{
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
