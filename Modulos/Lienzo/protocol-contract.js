// GLT · Contrato v1 del canal del protocolo entre el mundo principal (ws-protocol-main.js) y el mundo aislado
// (protocol-channel.js). Se carga en los dos mundos: cada uno guarda sus propias funciones al arrancar.
// Sobre: {v:1, seq, kind, data}. seq es estrictamente creciente por sentido. Todo lo que llega del mundo principal se trata
// como dato no confiable: se copia a objetos nuevos solo con datos planos, con límites de tamaño, y cada tipo de mensaje
// tiene su validación. Ningún mensaje del mundo principal autoriza por sí solo una operación privilegiada.
(()=>{'use strict';if(window.GLTProtocolContract)return;
 const V=1,isInt=Number.isInteger,fin=Number.isFinite,isArr=Array.isArray,keys=Object.keys,protoOf=Object.getPrototypeOf,freeze=Object.freeze;
 const optInt=x=>x===null||x===undefined||isInt(x);
 // Copia profunda de datos planos con presupuesto. «Plano»: prototipo nulo o un Object.prototype de cualquier entorno
 // (el clon entre mundos y los contextos vm de las pruebas tienen el suyo). Lanza si hay tipos no planos o se supera algún límite.
 function plain(value,{nodes=20000,depth=8,str=1000,arr=2000}={}){let n=0;
  const walk=(x,d)=>{if(++n>nodes)throw Error('demasiados nodos');if(d>depth)throw Error('demasiada profundidad');
   if(x===null||x===undefined||typeof x==='boolean')return x??null;
   if(typeof x==='number')return fin(x)?x:null;
   if(typeof x==='string'){if(x.length>str)throw Error('texto demasiado largo');return x;}
   if(isArr(x)){if(x.length>arr)throw Error('lista demasiado larga');const out=new Array(x.length);for(let i=0;i<x.length;i++)out[i]=walk(x[i],d+1);return out;}
   if(typeof x==='object'){const p=protoOf(x);if(p!==null&&protoOf(p)!==null)throw Error('objeto no plano');const out={};for(const k of keys(x)){if(k.length>64)throw Error('clave demasiado larga');out[k]=walk(x[k],d+1);}return out;}
   throw Error('tipo no admitido: '+typeof x);};
  return walk(value,0);}
 const STAGES=new Set(['scheduled','coalesced','written','cancelled','error']);
 // Validación de lo que llega DEL MUNDO PRINCIPAL. Devuelve una copia nueva o lanza.
 // Operación del protocolo de dibujo (registro del turno y páginas del álbum): herramientas 1–8 y la nota (10) del modo animación
 // (trazo libre con configuración null, medido en real), id entero, configuración acotada y coordenadas finitas. Copia solo eso.
 const opDibujo=v=>{if(!isArr(v)||v.length<3||v.length>40000)throw Error('registro: elemento');
  if(!isInt(v[0])||(v[0]<1||v[0]>8)&&v[0]!==10||!isInt(v[1]))throw Error('registro: herramienta');
  const c=v[2];let cfg;if(isArr(c)){if(c.length>4)throw Error('registro: config');cfg=c.map(y=>typeof y==='string'?(/^#[0-9a-f]{6}$/i.test(y)?y:(()=>{throw Error('registro: color')})()):fin(y)?y:(()=>{throw Error('registro: config')})());}else if(fin(c))cfg=c;else if(c===null&&v[0]===10)cfg=null;else throw Error('registro: config');
  const out=[v[0],v[1],cfg];for(let i=3;i<v.length;i++){if(!fin(v[i]))throw Error('registro: coordenada');out.push(v[i]);}return out;};
 const fromMain={
  status(d){const s=plain(d,{nodes:20000,depth:8,str:1000,arr:2000});if(!s||typeof s!=='object'||isArr(s))throw Error('estado no válido');
   for(const k of ['observed','enabled','socketOpen'])if(typeof s[k]!=='boolean')throw Error('estado: '+k);
   if(!optInt(s.turn)||!isInt(s.queued)||s.queued<0||!isInt(s.sent)||!isInt(s.captured))throw Error('estado: contadores');
   if(typeof s.lastError!=='string')throw Error('estado: lastError');return s;},
  result(d){if(!d||typeof d!=='object'||typeof d.requestId!=='string'||!/^[\w-]{1,64}$/.test(d.requestId)||typeof d.ok!=='boolean')throw Error('resultado no válido');return {requestId:d.requestId,ok:d.ok};},
  dispatch(d){if(!d||typeof d!=='object'||!STAGES.has(d.stage)||!isInt(d.packetId)||!isInt(d.d)||!optInt(d.sourceStrokeId)||!optInt(d.actionId))throw Error('envío no válido');
   return {stage:d.stage,d:d.d,tool:isInt(d.tool)?d.tool:null,packetId:d.packetId,sourceStrokeId:d.sourceStrokeId??null,actionId:d.actionId??null};},
  // Páginas del álbum (evento 9) capturadas de forma pasiva: solo listas de operaciones de dibujo, sin ningún otro campo.
  album(d){if(!d||typeof d!=='object'||typeof d.requestId!=='string'||!/^[\w-]{1,64}$/.test(d.requestId)||!isInt(d.rev)||typeof d.same!=='boolean'||!isArr(d.pages)||d.pages.length>16)throw Error('álbum no válido');
   let total=0;const pages=d.pages.map(p=>{if(!p||typeof p!=='object'||!isInt(p.at)||!isInt(p.n)||p.n<0||!isInt(p.omitidas)||p.omitidas<0||typeof p.overflow!=='boolean'||(p.ops!==null&&(!isArr(p.ops)||p.ops.length>p.n)))throw Error('álbum: página');
    const ops=p.ops===null?null:p.ops.map(v=>{total+=isArr(v)?v.length:0;if(total>4000000)throw Error('álbum demasiado grande');return opDibujo(v);});
    return {at:p.at,n:p.n,omitidas:p.omitidas,overflow:p.overflow,ops};});
   return {requestId:d.requestId,rev:d.rev,same:d.same,pages};},
  // Registro del turno para la reconstrucción visual: operaciones del protocolo de dibujo, sin otros campos.
  turnlog(d){if(!d||typeof d!=='object'||typeof d.requestId!=='string'||!/^[\w-]{1,64}$/.test(d.requestId)||!optInt(d.turn)||!isInt(d.rev)||typeof d.overflow!=='boolean'||typeof d.same!=='boolean'||!isArr(d.items)||d.items.length>4000)throw Error('registro no válido');
   let total=0;const op=v=>{total+=isArr(v)?v.length:0;if(total>2000000)throw Error('registro demasiado grande');return opDibujo(v);};
   // Origen: g (GLT), n (cliente nativo) o s (lista del servidor: dibujo heredado o anterior a una recarga).
   const items=d.items.map(x=>{if(!x||(x.o!=='g'&&x.o!=='n'&&x.o!=='s'))throw Error('registro: elemento');return {o:x.o,v:op(x.v)};});
   // Base del turno según el servidor: fondo (hasta 20 000 operaciones), marcas [11] y cuántos elementos son dibujo heredado.
   let base=null;if(d.base!=null){const b=d.base;if(typeof b!=='object'||typeof b.overflow!=='boolean'||!isInt(b.marks)||!isInt(b.floor)||b.floor<0||b.floor>items.length||!isArr(b.background)||b.background.length>20000)throw Error('registro: base');
    // EXP10: instante en que se aprendió la lista, último cierre de socket (ms de época o null) y capacidad del registro; solo lectura.
    const ms=x=>x==null?null:isInt(x)&&x>=0?x:(()=>{throw Error('registro: tiempo')})();if(b.max!=null&&(!isInt(b.max)||b.max<0))throw Error('registro: capacidad');
    total=0;base={overflow:b.overflow,marks:b.marks,floor:b.floor,background:b.background.map(op),at:ms(b.at),cierre:ms(b.cierre),max:b.max??null};}
   return {requestId:d.requestId,turn:d.turn??null,rev:d.rev,overflow:d.overflow,same:d.same,items,base};},
  history(d){if(!d||typeof d!=='object'||d.stage!=='written'||(d.kind!=='undo'&&d.kind!=='redo')||typeof d.key!=='string'||d.key.length>64||!isInt(d.packetId)||!optInt(d.actionId)||!optInt(d.sourceStrokeId))throw Error('historial no válido');
   return {stage:'written',kind:d.kind,key:d.key,packetId:d.packetId,actionId:d.actionId??null,sourceStrokeId:d.sourceStrokeId??null};},
 };
 // Validación de cabecera de lo que llega DEL MUNDO AISLADO al principal. Los campos de cada orden los valida además
 // command() en ws-protocol-main.js (rangos de coordenadas, tamaños, colores, límites de puntos y tramos).
 const COMMANDS=new Set(['start','move','end','lasso','fill','shape','bootstrap','enable','ready','space','scheduler','snapshot','remote-undo','remote-redo','cancel-pending','mode','turnlog','album']);
 function toMain(op){if(!op||typeof op!=='object'||isArr(op)||!COMMANDS.has(op.kind))throw Error('orden no válida');
  for(const k of ['strokeId','sourceStrokeId','actionId','expectedWritten'])if(k in op&&!optInt(op[k]))throw Error('orden: '+k);
  if('capas' in op&&typeof op.capas!=='boolean')throw Error('orden: capas');
  if('requestId' in op&&(typeof op.requestId!=='string'||!/^[\w-]{1,64}$/.test(op.requestId)))throw Error('orden: requestId');
  for(const k of ['points','runs'])if(k in op&&op[k]!=null&&!isArr(op[k]))throw Error('orden: '+k);
  return op;}
 // Sobre: versión, secuencia estrictamente creciente y tipo conocido.
 function envelope(m,lastSeq,kinds){if(!m||typeof m!=='object'||m.v!==V||!isInt(m.seq)||m.seq<=lastSeq||!kinds.has(m.kind))throw Error('sobre no válido');return m;}
 // Ruta de PÁGINA de Gartic (location.pathname), nunca la URL del WebSocket. El sitio usa el i18n de Next.js: el idioma por
 // defecto va sin prefijo (/draw) y los demás con /<idioma>/ (/es/draw, /zh-CN/draw): estructura, no lista de idiomas.
 // kind: 'round' (dibujo o memoria), 'other' (pantalla conocida del juego: salir de ella termina la ronda) o 'unknown'
 // (prefijo malformado o pantalla que GLT no conoce: no es ronda, pero tampoco prueba que la ronda haya terminado).
 const GAME_SCREENS=new Set(['','book','draw','lobby','memory','mod','rank','redirecting','reply','start','waiting','write']);
 const gameRoute=p=>{const m=/^(?:\/([a-z]{2}(?:-[a-z]{2})?))?(?:\/([a-z]*))?\/?$/i.exec(String(p||'')),screen=(m?.[2]||'').toLowerCase(),known=!!m&&GAME_SCREENS.has(screen);return {locale:m?.[1]||null,screen:known?screen:null,kind:!known?'unknown':screen==='draw'||screen==='memory'?'round':'other'};};
 const contract=freeze({V,plain,gameRoute,fromMain:freeze(fromMain),toMain,envelope,
  EVENTS:freeze({offer:'glt-protocol:offer',hello:'glt-protocol:hello',toMain:'glt-protocol:to-main',toIso:'glt-protocol:to-iso'}),
  FROM_MAIN:freeze(new Set(['status','result','dispatch','history','turnlog','album'])),TO_MAIN:freeze(new Set(['command','query']))});
 Object.defineProperty(window,'GLTProtocolContract',{value:contract,configurable:false,writable:false,enumerable:false});
})();
