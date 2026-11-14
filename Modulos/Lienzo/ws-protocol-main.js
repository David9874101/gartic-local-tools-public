// GLT protocol bridge. Runs in MAIN at document_start to observe the page WebSocket.
// No external connections, no message forwarding except opt-in draw TOOL commands.
(()=>{'use strict';if(window.__gltProtocolMain)return;window.__gltProtocolMain=true;
 // Canal privado con el mundo aislado (S4 b, contrato v1). Las funciones nativas que usa el canal se guardan aquí, antes de
 // que se ejecute ningún script de la página, y se invocan con Reflect.apply. Chrome no inyecta dos veces el mismo archivo en
 // un marco aunque sea en otro mundo, así que este lado lleva su propia copia mínima del contrato (protocol-contract.js es
 // del mundo aislado); tests/protocol-channel-regression.cjs comprueba que las dos coinciden.
 // Ruta de PÁGINA de Gartic (location.pathname), nunca la URL del WebSocket. El sitio usa el i18n de Next.js: el idioma por
 // defecto va sin prefijo (/draw) y los demás con /<idioma>/ (/es/draw, /zh-CN/draw): estructura, no lista de idiomas.
 // kind: 'round' (dibujo o memoria), 'other' (pantalla conocida del juego: salir de ella termina la ronda) o 'unknown'
 // (prefijo malformado o pantalla que GLT no conoce: no es ronda, pero tampoco prueba que la ronda haya terminado).
 // Copia de protocol-contract.js (mismo motivo que CONTRACT); tests/locale-routes-regression.cjs exige que coincidan.
 const GAME_SCREENS=new Set(['','book','draw','lobby','memory','mod','rank','redirecting','reply','start','waiting','write']);
 const gameRoute=p=>{const m=/^(?:\/([a-z]{2}(?:-[a-z]{2})?))?(?:\/([a-z]*))?\/?$/i.exec(String(p||'')),screen=(m?.[2]||'').toLowerCase(),known=!!m&&GAME_SCREENS.has(screen);return {locale:m?.[1]||null,screen:known?screen:null,kind:!known?'unknown':screen==='draw'||screen==='memory'?'round':'other'};};
 const CONTRACT={V:1,EVENTS:{offer:'glt-protocol:offer',hello:'glt-protocol:hello',toMain:'glt-protocol:to-main',toIso:'glt-protocol:to-iso'},
  COMMANDS:new Set(['start','move','end','lasso','fill','shape','bootstrap','enable','ready','space','scheduler','snapshot','remote-undo','remote-redo','cancel-pending','mode','turnlog','album'])};
 const isIntC=Number.isInteger,isArrC=Array.isArray,optIntC=x=>x===null||x===undefined||isIntC(x),reqIdC=/^[\w-]{1,64}$/;
 // Sobre (versión, secuencia creciente y tipo) y cabecera de la orden; los campos de cada orden los valida command().
 const envelopeIn=m=>!!m&&typeof m==='object'&&m.v===CONTRACT.V&&isIntC(m.seq)&&m.seq>inSeq&&(m.kind==='command'||m.kind==='query');
 const headerOk=op=>!!op&&typeof op==='object'&&!isArrC(op)&&CONTRACT.COMMANDS.has(op.kind)&&['strokeId','sourceStrokeId','actionId','expectedWritten'].every(k=>!(k in op)||optIntC(op[k]))&&(!('capas' in op)||typeof op.capas==='boolean')
  &&(!('requestId' in op)||(typeof op.requestId==='string'&&reqIdC.test(op.requestId)))&&['points','runs'].every(k=>!(k in op)||op[k]==null||isArrC(op[k]));
 const R=Reflect.apply,ETP=EventTarget.prototype,addL=ETP.addEventListener,remL=ETP.removeEventListener,dispE=ETP.dispatchEvent,CEv=CustomEvent;
 const getDetail=Object.getOwnPropertyDescriptor(CEv.prototype,'detail')?.get,getRelated=typeof MouseEvent==='function'?Object.getOwnPropertyDescriptor(MouseEvent.prototype,'relatedTarget')?.get:null,later=setTimeout;
 let channel=null,outSeq=0,inSeq=0;
 const toIso=(kind,data)=>{if(channel)R(dispE,channel,[new CEv(CONTRACT.EVENTS.toIso,{detail:{v:CONTRACT.V,seq:++outSeq,kind,data}})]);};
 const Native=window.WebSocket, sockets=new Set();let selected=null, observed=null, nextId=100000+Math.floor(Math.random()*100000), live=new Map(), enabled=false;
 let lastError='', sent=0, captured=0, experiment='drawbot-live', samples=[], attempts=[], invalidFrames=0;let reverseCount=0,reverseSamples=[];let fillCapture=[];let bootstrap={attempted:0,sent:0,lastError:'',method:'native-event-required',assumedTurn:null};let bootstrappedSockets=new WeakSet();let tool8Audit={scheduled:0,written:0,cancelled:0,errors:0,samples:[]};let strokeIntegrity={rejectedSegments:0,splitStrokes:0,completed:0,nonFinite:0,maxAcceptedJump:0,recent:[]};
 function parseFrame(raw){if(typeof raw!=='string')return null;
  // Socket.IO packet: numeric header followed by JSON array, e.g. 42... or 42...id...
  const at=raw.indexOf('[');if(at<1||at>24)return null;
  try{const data=JSON.parse(raw.slice(at));if(!Array.isArray(data)||data.length<3||data[1]!==7||!data[2]||typeof data[2]!=='object')return null;
   const payload=data[2];if(!Number.isInteger(payload.t)||!Number.isInteger(payload.d)||!Array.isArray(payload.v))return null;
   return {prefix:raw.slice(0,at),packet:data,payload};
  }catch{return null;}
 }
 let snapshotTransfer=null;
 // GPMod native history: TOOL d=2 uses scalar stroke ID; redo d=1 uses the full original stroke.
 const remoteGroups=new Map();const historyAudit={undoRequested:0,redoRequested:0,undoWritten:0,redoWritten:0,missingGroups:0,emptyGroups:0,failures:0,lastError:'',samples:[]};
 const groupKey=meta=>Number.isInteger(meta?.actionId)?'a:'+meta.actionId:Number.isInteger(meta?.sourceStrokeId)?'s:'+meta.sourceStrokeId:null;
 function rememberPacket(d,v,meta){const key=groupKey(meta);if(!key||!Array.isArray(v)||!Number.isInteger(v[1]))return;
  let group=remoteGroups.get(key);if(!group){group={key,strokes:new Map(),undone:false};remoteGroups.set(key,group);}
  let entry=group.strokes.get(v[1]);if(!entry){entry={id:v[1],tool:v[0],first:null,last:null,segments:[],written:false,undone:false};group.strokes.set(v[1],entry);}
  if(d===1)entry.first=v.slice();if(d===3){entry.segments.push(v.slice());}if(d===3||d===1)entry.last=v.slice();entry.written=true;
 }
 // Clave del grupo: la que ya conoce MAIN (escrito o descartado de la cola). Un trazo en vivo se agrupa por su id (s:N); el
 // historial llega con actionId (a:N): si sus paquetes se descartaron antes de salir, el rehacer debe encontrar s:N (T2).
 function nativeHistory(op){const actionKey=Number.isInteger(op.actionId)?'a:'+op.actionId:null;const strokeKey=Number.isInteger(op.sourceStrokeId)?'s:'+op.sourceStrokeId:null;const known=k=>remoteGroups.has(k)||droppedGroups.has(k);const key=(actionKey&&known(actionKey)?actionKey:null)||(strokeKey&&known(strokeKey)?strokeKey:null)||actionKey||strokeKey;if(!key)return false;
  const undo=op.kind==='remote-undo';const group=remoteGroups.get(key);intendHistory(key,undo);
  // Rehacer pedido con los paquetes aún en cola: se retira la cancelación ya, antes de que la cola los descarte.
  if(!undo){if(Number.isInteger(op.actionId))cancelledActions.delete(op.actionId);if(Number.isInteger(op.sourceStrokeId))cancelledStrokes.delete(op.sourceStrokeId);}if(undo){historyAudit.undoRequested++;if(Number.isInteger(op.actionId))cancelledActions.add(op.actionId);if(Number.isInteger(op.sourceStrokeId))cancelledStrokes.add(op.sourceStrokeId);}else historyAudit.redoRequested++;
  const epoch=sendEpoch,socket=selected,turn=observed?.turn,prefix=observed?.prefix;
  queue=queue.catch(()=>{}).then(async()=>{
   if(!enabled||epoch!==sendEpoch||socket!==selected||socket?.readyState!==1||turn!==observed?.turn){historyAudit.failures++;historyAudit.lastError='Turno o conexión cambió durante el historial';publish();return;}
   // Rehacer de algo que la cola ya descartó (deshecho antes de salir): se envía completo desde el registro de intención.
   if(!undo&&!remoteGroups.get(key)&&droppedGroups.has(key)){droppedGroups.delete(key);const lost=[...intended.values()].filter(e=>e.key===key&&!e.undone);for(const e of lost)pacedEmit(1,e.v,{...e.meta,resync:true});if(lost.length){historyAudit.redoWritten++;publish();return;}}
   const current=remoteGroups.get(key);if(!current){if(op.expectedWritten>0){historyAudit.missingGroups++;historyAudit.lastError='Grupo remoto perdido con '+op.expectedWritten+' paquetes escritos: '+key;}else historyAudit.emptyGroups++;if(!undo){if(op.actionId!=null)cancelledActions.delete(op.actionId);if(op.sourceStrokeId!=null)cancelledStrokes.delete(op.sourceStrokeId);}publish();return;}
   const entries=[...current.strokes.values()].filter(e=>e.written);if(!entries.length){if(op.expectedWritten>0){historyAudit.missingGroups++;historyAudit.lastError='Grupo remoto sin trazos, esperados '+op.expectedWritten+': '+key;}else historyAudit.emptyGroups++;if(!undo){if(op.actionId!=null)cancelledActions.delete(op.actionId);if(op.sourceStrokeId!=null)cancelledStrokes.delete(op.sourceStrokeId);}publish();return;}
   if(undo)entries.reverse();
   let ok=true;
   for(const entry of entries){if(undo&&entry.undone||!undo&&!entry.undone)continue;
    // Rehacer nativo observado (REA_FINDINGS, sesión real): UN solo d:1 cuyo v es idéntico al último
    // d:3 (trazo acumulado completo). Para Tool 8 el último v es el propio d:1 original.
    const full=intended.get(entry.id)?.v,lastV=entry.last||entry.first;const packets=undo?[{d:2,v:entry.id}]:[{d:1,v:full&&(!lastV||full.length>lastV.length)?full:lastV}];
    if(packets.some(p=>p.d!==2&&!Array.isArray(p.v))){ok=false;historyAudit.failures++;historyAudit.lastError='Faltan datos originales para rehacer '+entry.id;break;}
    try{for(const packet of packets){
      // Avoid flooding the native history with bursts of Tool 8 commands.
      const delay=Math.max(0,35-(Date.now()-lastSendAt));if(delay)await new Promise(r=>setTimeout(r,delay));
      if(!enabled||epoch!==sendEpoch||socket!==selected||socket?.readyState!==1||turn!==observed?.turn)throw new Error('Conexión cambió durante la reversión');
      const payload={t:turn,d:packet.d,v:packet.v};
      Native.prototype.send.call(socket,prefix+JSON.stringify([...observed.packet.slice(0,2),payload]));sent++;confirmedSocketWrites++;lastSendAt=Date.now();wireLog(payload,'g');
     }entry.undone=undo;
     if(undo)historyAudit.undoWritten++;else historyAudit.redoWritten++;
     if(historyAudit.samples.length<16)historyAudit.samples.push({kind:undo?'undo':'redo',tool:entry.tool,strokeId:entry.id,d:undo?2:1,fieldType:undo?'number':'object'});
     toIso('history',{stage:'written',kind:undo?'undo':'redo',key,packetId:entry.id,actionId:op.actionId??null,sourceStrokeId:op.sourceStrokeId??null});
    }catch(err){ok=false;historyAudit.failures++;historyAudit.lastError=String(err?.message||err);break;}
   }
   if(ok){current.undone=undo;if(!undo){cancelledActions.delete(op.actionId);cancelledStrokes.delete(op.sourceStrokeId);}}
   publish();
  });publish();return true;
 }

 function status(){checkRoute();ensureRoundContext();return {space:{...space,scale:xf().s,game:{...GAME}},serverTurn,urlTurn:urlTurn(),roundContext:!!observed&&selected?.readyState===1,roundSource,roundsEnded,staleRouteIgnored,route:lastRoute,ready:{...readyState,queued},scheduler:{...sched,...schedStats,queued,pendingEstimateMs:queued*sched.spacingMs},resync:{...resync,intended:intended.size},openSockets:[...sockets].filter(s=>s.readyState===1).length,inferred:!!observed?.inferred,nativeHistory:historyAudit,snapshotTransfer,queued,confirmedSocketWrites,reverseCount,reverseSamples,observed:!!observed,enabled,turn:observed?.turn??null,strokeId:nextId,observedTool:observed?.sampleTool??null,sent,captured,lastError,experiment,samples,attempts,invalidFrames,socketOpen:selected?.readyState===1,lasso:lassoStats,nativeFillCapture:fillCapture,bootstrap,tool8Audit,connectedFill:fillStats,strokeIntegrity,cancelledPending,rejectedGiantFills,capas:{...capasStats,refs:capasRefs.size,ultimoRechazo:capasUltimoRechazo},reloj:{...turnClock}};}
 function publish(){toIso('status',status());}
 // Deshacer nativo ({t,d:2,v:id}, v entero): parseFrame lo descarta, pero el registro del turno debe retirar ese elemento.
 function nativeUndo(raw){if(typeof raw!=='string')return null;const at=raw.indexOf('[');if(at<1||at>24||!raw.includes('"d":2'))return null;
  try{const data=JSON.parse(raw.slice(at)),p=data?.[2];return Array.isArray(data)&&data[1]===7&&p&&Number.isInteger(p.t)&&p.d===2&&Number.isInteger(p.v)?p:null;}catch{return null;}}
 function onOutbound(ws,raw){const parsed=parseFrame(raw);if(!parsed){const u=/^wss?:/.test(ws.url)?nativeUndo(raw):null;if(u)wireLog(u,'n');else if(typeof raw==='string'&&raw.includes('['))invalidFrames++;return;}
  if(!/^wss?:/.test(ws.url))return;
  if(snapshotTransfer?.state==='sending'){snapshotTransfer.state='failed';snapshotTransfer.error='Operación nativa durante el envío';sendEpoch++;}
  selected=ws;captured++;if(parsed.packet?.[1]===7)wireLog(parsed.payload,'n');if(samples.length<8)samples.push({kind:'native',prefix:parsed.prefix,packetHeader:parsed.packet.slice(0,2),payloadKeys:Object.keys(parsed.payload),d:parsed.payload.d,tool:parsed.payload.v[0],fields:parsed.payload.v.slice(0,9).map((x,i)=>i===2&&Array.isArray(x)?'array('+x.length+')':x),length:parsed.payload.v.length});
  // Capturar solamente la forma y muestras acotadas de operaciones reales de la cubeta.
  // No guardar WebSocket íntegro, identificadores de sala ni información personal.
  if(parsed.payload.v?.[0]===8&&fillCapture.length<12){
    const v=parsed.payload.v;
    fillCapture.push({d:parsed.payload.d,tool:v[0],valueLength:v.length,
      types:v.slice(0,20).map(x=>Array.isArray(x)?`array(${x.length})`:typeof x),
      sample:v.slice(0,24).map(x=>typeof x==='number'?x:Array.isArray(x)?x.slice(0,6):typeof x==='string'?x.slice(0,20):null),
      tailTypes:v.slice(-8).map(x=>Array.isArray(x)?'array':typeof x)});
  }
  const {prefix,packet,payload}=parsed;
  changeTurn(payload.t);outboundSeen=true;
  observed={prefix,packet,turn:payload.t,sampleTool:payload.v[0]};roundSource='trazo nativo';
  if(Number.isInteger(payload.v[1]))nextId=Math.max(nextId,100000,payload.v[1]+1);
  publish();
 }
 // Estado del juego que envía el servidor por el mismo evento con que el cliente dibuja (42[2,<código>,{…turnNum…}]).
 // Permite activar GLT sin un punto nativo de calibración y sin fabricar nada: canal y turno son los del servidor.
 let serverTurn=null,outboundSeen=false,gameSocket=null,roundSource=null;
 // «Listo» (bundle: botón de dibujo → emit(ili=15, true|false) por el evento 2; sin datos del dibujo). El cliente nativo
 // lo deshabilita mientras su propia lista de trazos está vacía, y no ve los trazos GLT. GLT lo envía SOLO a petición del
 // usuario, con el mismo formato, en la cola (tras todos los trazos pendientes) y en el turno y socket de la ronda.
 const READY_CODE=15;const readyState={value:false,requested:0,sent:0,lastSentAt:0,turn:null,lastAck:null,lastError:''};
 // Lo que el servidor debería tener de GLT en este turno (último v de cada id, en orden, y si está deshecho). Se anota
 // aunque el socket esté caído, para recuperar tras reconectar lo que no llegó. Solo datos del propio usuario.
 const TURNLOG_MAX=4000;let turnLog=[],turnLogRev=0,turnLogOverflow=false,lastSocketCloseAt=null;
 // Páginas del álbum (evento 9 ENTRANTE, 2026-11-14): captura pasiva y de solo lectura para verificar publicaciones. De cada página solo
 // se copia la lista de operaciones de dibujo («data»); nunca «user» ni ningún otro campo (nombres, avatares). Las páginas «load»
 // (marcador del cliente) y las que no traen lista se ignoran. Acotado: 16 páginas y 4 M de números; no se envía nada.
 const ALBUM_PAGINAS=16,ALBUM_NUMEROS=4000000;let albumPages=[],albumRev=0;
 function learnAlbum(raw){if(typeof raw!=='string'||!raw.startsWith('42[2,9,'))return;let d;try{d=JSON.parse(raw.slice(2));}catch{return;}
  const p=Array.isArray(d)?d[2]:null;if(!p||typeof p!=='object'||p.load||!Array.isArray(p.data))return;
  const fin=x=>typeof x==='number'&&Number.isFinite(x),ops=[];let nums=0,omitidas=0,overflow=false;
  for(const v of p.data){if(!Array.isArray(v)||v.length<3||v.length>40000||!Number.isInteger(v[0])||(v[0]<1||v[0]>8)&&v[0]!==10||!Number.isInteger(v[1])){omitidas++;continue;}
   const c=v[2];let cfg;if(Array.isArray(c)&&c.length<=4&&c.every(y=>typeof y==='string'?/^#[0-9a-f]{6}$/i.test(y):fin(y)))cfg=c.slice();else if(fin(c))cfg=c;else if(c===null&&v[0]===10)cfg=null;else{omitidas++;continue;}
   let ok=true;const o=[v[0],v[1],cfg];for(let i=3;i<v.length;i++){if(!fin(v[i])){ok=false;break;}o.push(v[i]);}if(!ok){omitidas++;continue;}
   if((nums+=o.length)>ALBUM_NUMEROS){overflow=true;break;}ops.push(o);}
  albumPages.push({at:Date.now(),n:p.data.length,omitidas,overflow,ops:overflow?null:ops});if(albumPages.length>ALBUM_PAGINAS)albumPages.shift();albumRev++;}
 // Modelo de la lista del servidor del turno: la última lista draw recibida del servidor (origen s; lo propio que ya estaba conserva
 // g/n) y, después, las escrituras propias (d:1 añade, d:3 sustituye, d:2 retira por id). turnFloor: elementos anteriores a la
 // última marca [11,id] (dibujo heredado), que ni el deshacer nativo ni GLT pueden retirar.
 let turnFloor=0;
 const sameItem=(x,o)=>x.o===o||x.o==='s';
 function wireLog(p,o){if(!p||!Number.isInteger(p.d))return;const v=p.v;
  if(p.d===2){if(!Number.isInteger(v))return;for(let i=turnLog.length-1;i>=turnFloor;i--)if(sameItem(turnLog[i],o)&&turnLog[i].v[1]===v){turnLog.splice(i,1);turnLogRev++;return;}return;}
  if(!Array.isArray(v)||!Number.isInteger(v[0])||!Number.isInteger(v[1]))return;
  if(p.d===3){for(let i=turnLog.length-1;i>=turnFloor;i--)if(sameItem(turnLog[i],o)&&turnLog[i].v[1]===v[1]){turnLog[i]={o,v:v.slice()};turnLogRev++;return;}}
  if(p.d!==1&&p.d!==3)return;if(turnLog.length>=TURNLOG_MAX){turnLogOverflow=true;return;}turnLog.push({o,v:v.slice()});turnLogRev++;}
 function clearTurnLog(){if(turnLog.length||turnLogOverflow||turnBase){turnLog=[];turnLogOverflow=false;turnBase=null;turnFloor=0;turnLogRev++;}}
 // Estado del turno que envía el servidor (al empezarlo y al reconectar o recargar): la lista draw (con el dibujo anterior de KEEP
 // DRAWING antes de una marca [11,id]; tras recargar, también lo ya dibujado en el turno) y la lista background (fondo de DIBUJOS
 // CON FONDO, en su propio canvas bajo el de dibujo). Solo lectura: nunca se reenvía ni se escribe en los canvas de Gartic.
 const BASE_MAX=20000;let turnBase=null;
 const findState=(o,d)=>{if(!o||typeof o!=='object'||d>3)return undefined;if(Number.isInteger(o.turnNum)&&!Array.isArray(o))return o;for(const v of Object.values(o)){const r=findState(v,d+1);if(r!==undefined)return r;}return undefined;};
 const baseOps=a=>Array.isArray(a)?a.filter(v=>Array.isArray(v)&&Number.isInteger(v[0])&&v[0]>=1&&v[0]<=8&&Number.isInteger(v[1])).map(v=>v.slice()):[];
 // Solo el primer estado con listas del turno en cada socket (inicio, reconexión o recarga): otro posterior por la misma conexión
 // no sustituye la lista (podría no incluir escrituras en vuelo).
 function learnBase(st,turn,ws){const lists=Array.isArray(st.draw)||Array.isArray(st.background);if(turnBase?.turn===turn&&(!lists||(turnBase.ws===ws&&turnBase.lists)))return;
  const background=baseOps(st.background),bgOver=background.length>BASE_MAX;turnBase={turn,ws,lists,overflow:bgOver,marks:0,background:bgOver?[]:background,at:Date.now()};
  if(Array.isArray(st.draw)){const draw=st.draw;let cut=-1;for(let i=draw.length-1;i>=0;i--)if(Array.isArray(draw[i])&&draw[i][0]===11){cut=i;break;}
   const floor=baseOps(draw.slice(0,Math.max(0,cut))).length,list=baseOps(draw);turnBase.marks=draw.filter(v=>Array.isArray(v)&&v[0]===11).length;
   if(list.length>TURNLOG_MAX){turnLogOverflow=true;turnBase.overflow=true;}
   else{const own=new Map(turnLog.filter(x=>x.o!=='s').map(x=>[JSON.stringify(x.v),x.o]));turnLog=list.map(v=>({o:own.get(JSON.stringify(v))||'s',v}));turnFloor=floor;turnLogOverflow=false;}
   // Ids: los nuevos van por encima del mayor que ya tiene el servidor en el turno (tras recargar, nextId es aleatorio y podía repetir uno).
   let maxId=0;for(const v of list)if(v[1]>maxId)maxId=v[1];if(maxId)nextId=Math.max(nextId,maxId+1);}
  turnLogRev++;}
 const intended=new Map(),droppedGroups=new Set();let intendedTurn=null,pendingResync=null;const resync={state:'idle',checks:0,missing:0,resent:0,undoResent:0,lastReason:'',serverItems:null};
 // Las publicaciones experimentales de capas (meta.capas) no se anotan: tras reconectar no se reenvían solas (R1-a); su
 // propio libro decide qué hacer con lo que falte. meta no viaja en la trama: el servidor recibe solo {t,d,v}.
 function intend(d,v,meta){intendedTurn=observed?.turn??intendedTurn;if(!Array.isArray(v)||!Number.isInteger(v[1])||meta?.snapshot||meta?.capas)return;if(d!==1&&d!==3)return;const e=intended.get(v[1]);
  if(e){e.v=v.slice();e.undone=false;}else intended.set(v[1],{id:v[1],v:v.slice(),undone:false,key:groupKey(meta),meta:meta?{sourceStrokeId:meta.sourceStrokeId,actionId:meta.actionId,bucketFill:meta.bucketFill}:null});}
 function intendHistory(key,undo){for(const e of intended.values())if(e.key===key)e.undone=undo;}
 // Lista de trazos que el servidor tiene del turno (campo draw del estado de la ronda; bundle: e.draw=s.draw||[]).
 const findDraw=(o,d)=>{if(!o||typeof o!=='object'||d>3)return undefined;if(Array.isArray(o.draw)&&Number.isInteger(o.turnNum))return o.draw;for(const v of Object.values(o)){const r=findDraw(v,d+1);if(r!==undefined)return r;}return undefined;};
 // Tras reconectar: reenvía al final solo lo que falta, con los mismos datos e ids (d:1 completo, como el rehacer nativo;
 // d:3 si el último quedó a medias; d:2 si lo deshecho sigue al final). Si el orden no cuadra, no envía nada y lo informa.
 // Cambio al socket nuevo tras perder el anterior: lo pendiente del viejo se cancela (queda en intended) y se espera el estado.
 let awaitingResync=null;function switchSocket(ws){selected=ws;sendEpoch++;if(intended.size)awaitingResync=ws;resyncLog('socket nuevo; esperando estado del servidor ('+intended.size+' trazos GLT en el turno)');}
 const resyncLog=m=>{(resync.log??=[]).push(m);if(resync.log.length>12)resync.log.shift();};
 function resyncWith(list){resync.checks++;resync.serverItems=list.length;
  const server=list.filter(v=>Array.isArray(v)&&Number.isInteger(v[1])),pos=new Map(server.map((v,i)=>[v[1],i]));
  const mine=[...intended.values()],ops=[];let tail=server.length;
  // Deshechos que siguen en el servidor: solo si forman la cola de la lista (LIFO, como el deshacer nativo).
  const undoneHere=mine.filter(e=>e.undone&&pos.has(e.id)).sort((a,b)=>pos.get(b.id)-pos.get(a.id));
  for(const e of undoneHere){if(pos.get(e.id)!==tail-1){resync.state='skipped';resync.lastReason='trazo deshecho fuera del final de la lista del servidor';publish();return;}ops.push({d:2,v:e.id,meta:e.meta});tail--;}
  const live=mine.filter(e=>!e.undone);const present=live.filter(e=>pos.has(e.id)),missing=live.filter(e=>!pos.has(e.id));
  const lastPresent=present.reduce((m,e)=>Math.max(m,live.indexOf(e)),-1);
  if(missing.some(e=>live.indexOf(e)<lastPresent)){resync.state='skipped';resync.lastReason='faltan trazos intermedios; el orden no se puede restaurar sin reescribir';resync.missing=missing.length;publish();return;}
  // d:3 sustituye el último elemento de la lista (semántica nativa): primero se completa el último y luego se añaden los ausentes.
  const last=present.find(e=>pos.get(e.id)===tail-1);if(last&&server[tail-1].length<last.v.length)ops.push({d:3,v:last.v,meta:last.meta});
  if(present.some(e=>e!==last&&server[pos.get(e.id)].length<e.v.length)){resync.lastReason='algún trazo intermedio quedó incompleto (no se reescribe)';}
  for(const e of missing)ops.push({d:1,v:e.v,meta:e.meta});
  resync.missing=missing.length;resync.state=ops.length?'resending':'complete';
  for(const o of ops){if(o.d===2){resync.undoResent++;pacedEmit(2,o.v,{...o.meta,resync:true});}else{pacedEmit(o.d,o.v,{...o.meta,resync:true});resync.resent++;}}
  if(ops.length)resync.state='complete';publish();}
 // Contexto de ronda = socket del juego + turno. Fuentes legítimas: eventos Socket.IO del servidor con turnNum (42[…] o
 // binarios 45n-[…]) y la ruta /draw?N que el propio cliente fija como turnNum+1. Nunca se fabrica ningún paquete.
 const urlTurn=()=>{const p=globalThis.location?.pathname||'',q=/^\?(\d+)/.exec(globalThis.location?.search||'');return gameRoute(p).kind==='round'&&q?Number(q[1])-1:null;};
 function ensureRoundContext(){const ut=urlTurn();
  const open=[...sockets].filter(s=>s.readyState===1),sock=selected?.readyState===1?selected:gameSocket?.readyState===1?gameSocket:open.length===1?open[0]:null;
  if(!observed){const turn=Number.isInteger(ut)&&Number.isInteger(serverTurn)?Math.max(ut,serverTurn):Number.isInteger(ut)?ut:serverTurn;if(sock&&Number.isInteger(turn)){selected=sock;roundSource=Number.isInteger(ut)&&turn===ut?'ruta':'servidor';observed={prefix:'42',packet:[2,7,{}],turn,sampleTool:null,inferred:true};if(intended.size&&turn===intendedTurn)awaitingResync=sock;else intended.clear();}}
  else{// Socket del juego reconectado: el canal pasa al socket abierto que recibe el estado del servidor.
   if(selected?.readyState!==1&&sock&&sock!==selected)switchSocket(sock);
   if(Number.isInteger(ut)&&ut>observed.turn){changeTurn(ut);observed={...observed,turn:ut};}else if(Number.isInteger(ut)&&ut<observed.turn)staleRouteIgnored++;}}
 // Fin de la ronda por navegación: fuera de /draw o /memory (lobby, álbum, inicio u otra sala) no queda nada de la ronda.
 // Una partida nueva vuelve a empezar en el turno 0: sin esto, historial, registro de reenvío y «listo» de la partida
 // anterior seguirían vivos con el mismo turno. El canal se vuelve a deducir al entrar en la próxima ronda de dibujo.
 let lastRoute=null,roundsEnded=0,staleRouteIgnored=0;
 function endRound(why){if(!observed&&!intended.size&&!remoteGroups.size&&serverTurn===null)return;sendEpoch++;remoteGroups.clear();live.clear();intended.clear();clearTurnLog();droppedGroups.clear();
  pendingResync=null;awaitingResync=null;observed=null;enabled=false;serverTurn=null;readyState.value=false;readyState.turn=null;nextId=100000+Math.floor(Math.random()*100000);roundsEnded++;lastError='';resyncLog('ronda terminada: '+why);publish();}
 function checkRoute(){const r=(globalThis.location?.pathname||'')+(globalThis.location?.search||'');if(r===lastRoute)return;const prev=lastRoute;lastRoute=r;const kind=gameRoute(globalThis.location?.pathname||'').kind;
  // Llegada a una ronda; llegadaCarga: la página se cargó ya dentro de ella (el inicio por evento sería el de la carga, no el del turno).
  if(kind==='round'){turnClock.llegada=globalThis.performance?.now?.()??null;turnClock.llegadaRuta=urlTurn();turnClock.llegadaCarga=prev===null;}
  if(prev!==null&&kind==='other')endRound('ruta '+r);else if(prev!==null)publish();}
 if(typeof setInterval==='function')setInterval(checkRoute,250);
 function changeTurn(turn){if(observed&&observed.turn!==turn){readyState.value=false;readyState.turn=null;sendEpoch++;remoteGroups.clear();live.clear();intended.clear();clearTurnLog();droppedGroups.clear();pendingResync=null;awaitingResync=null;Object.assign(resync,{state:'idle',missing:0,resent:0,undoResent:0,lastReason:'',serverItems:null});nextId=100000+Math.floor(Math.random()*100000);}}
 const findTurn=(o,d)=>{if(!o||typeof o!=='object'||d>3)return undefined;if(Number.isInteger(o.turnNum))return o.turnNum;for(const v of Object.values(o)){const r=findTurn(v,d+1);if(r!==undefined)return r;}return undefined;};
 // Reloj del turno (solo lectura, experimental, capas): Gartic cuenta el turno en el cliente desde que recibe su estado; aquí se anota
 // ese mismo instante (performance.now, mismo origen que el mundo aislado). Si algún estado trae configs.speed o elapsedTime junto a
 // turnNum (al entrar o reconectar, según el bundle; SIN VERIFICAR en tramas reales) se anotan también. No decide nada: quien lo usa
 // clasifica el tiempo como estimado o desconocido. No cambia el flujo.
 // «0 s» con velocidad válida en el Chrome del usuario (exp8): con pantalla draw y turno de 75 s, el inicio no podía ser el del turno
 // visible. Mecanismo demostrado en vm: el inicio solo se anotaba si cambiaba el NÚMERO de turno y toda partida empieza en el turno 0,
 // así que una segunda partida en la misma página heredaba el de la primera (hipótesis más probable; un estado con turnNum en el
 // vestíbulo produciría lo mismo y lo delata la comprobación de la llegada).
 // Ahora el inicio pertenece a la ronda (roundsEnded) y se olvida al tocar ajustes del vestíbulo. llegada:
 // instante en que la ruta entró en la ronda, para que quien lo use compruebe que el inicio es de esta llegada.
 const turnClock={turno:null,ronda:null,inicio:null,origen:null,llegada:null,llegadaRuta:null,llegadaCarga:null,speed:null,speedVisto:null,speedFuente:null};
 function forgetTurnStart(){if(turnClock.inicio===null&&turnClock.turno===null&&turnClock.llegada===null)return;Object.assign(turnClock,{turno:null,ronda:null,inicio:null,origen:null,llegada:null,llegadaRuta:null,llegadaCarga:null});}
 // Ajustes de la sala (real, 2026-11-09): el estado inicial con configs llega por polling HTTP antes del WebSocket y aquí no se ve.
 // Por el socket pasan el cambio de ajuste 18 ({speed}; el servidor no lo devuelve al anfitrión) y el de modo 26 (0 = personalizado,
 // conserva los ajustes; otro valor = preset, que los sustituye: la velocidad pasa a desconocida). Solo lectura.
 function noteConfig(raw,dir){if(typeof raw!=='string'||!/^42\[2,(18|26),/.test(raw))return;let code,v;try{[,code,v]=JSON.parse(raw.slice(2));}catch{return;}const now=globalThis.performance?.now?.()??null;
  if(code===18&&v&&typeof v==='object'&&Object.prototype.hasOwnProperty.call(v,'speed')){if(Number.isInteger(v.speed)){turnClock.speed=v.speed;turnClock.speedFuente='ajuste 18 '+(dir==='out'?'enviado':'recibido');}else{turnClock.speed=null;turnClock.speedFuente='ajuste 18 con velocidad no válida';}turnClock.speedVisto=now;}
  else if(code===26&&v!==0){turnClock.speed=null;turnClock.speedVisto=now;turnClock.speedFuente='preset '+v+': velocidad no observada';}
  // Un ajuste solo se cambia en el vestíbulo: no hay turno en curso.
  forgetTurnStart();publish();}
 const findKey=(o,k,d)=>{if(!o||typeof o!=='object'||d>4)return undefined;if(Object.prototype.hasOwnProperty.call(o,k))return o;for(const v of Object.values(o)){const r=findKey(v,k,d+1);if(r!==undefined)return r;}return undefined;};
 function noteClock(data,turn){try{const now=performance.now(),cf=findKey(data,'configs',0)?.configs;if(Number.isInteger(cf?.speed)){turnClock.speed=cf.speed;turnClock.speedVisto=now;turnClock.speedFuente='estado del servidor';}
  const el=findKey(data,'elapsedTime',0);if(el&&Number.isInteger(el.turnNum)&&el.turnNum===turn&&Number.isFinite(el.elapsedTime)&&el.elapsedTime>=0&&el.elapsedTime<1e7){turnClock.turno=turn;turnClock.ronda=roundsEnded;turnClock.inicio=now-el.elapsedTime;turnClock.origen='servidor';return;}
  if(turnClock.turno!==turn||turnClock.ronda!==roundsEnded){turnClock.turno=turn;turnClock.ronda=roundsEnded;turnClock.inicio=now;turnClock.origen='evento';}}catch{}}
 function learnServerState(ws,raw){if(typeof raw!=='string'||!/^4[25]/.test(raw))return;gameSocket=ws;
  if(raw.startsWith('42[2,'+READY_CODE+',')){try{const d=JSON.parse(raw.slice(2))[2];readyState.lastAck={at:Date.now(),ready:d&&typeof d==='object'?d.ready??null:d};publish();}catch{}}
  const at=raw.indexOf('[');if(at<2||at>24||!raw.includes('"turnNum"'))return;let data;try{data=JSON.parse(raw.slice(at));}catch{return;}if(!Array.isArray(data)||data[0]!==2)return;
  const turn=findTurn(data,0);if(!Number.isInteger(turn))return;serverTurn=turn;noteClock(data,turn);
  if(!observed){selected=ws;roundSource='servidor';observed={prefix:'42',packet:[2,7,{}],turn,sampleTool:null,inferred:true};if(intended.size&&turn===intendedTurn){awaitingResync=ws;resyncLog('socket nuevo tras cierre, mismo turno '+turn+'; '+intended.size+' trazos GLT en el registro');}else if(intended.size){intended.clear();}}
  else if(observed.turn!==turn){changeTurn(turn);observed={...observed,turn};if(observed.inferred)selected=ws;}
  else if(ws!==selected&&selected?.readyState!==1)switchSocket(ws);
  if(observed?.turn===turn){const st=findState(data,0);if(st)learnBase(st,turn,ws);}
  // Primer estado del servidor en el socket nuevo: se compara su lista de trazos con lo que GLT envió en este turno.
  if(awaitingResync)resyncLog('estado del servidor: socket '+(ws===awaitingResync?'nuevo':'otro')+', turno '+turn+'/'+observed?.turn+', envío '+(enabled?'activo':'inactivo'));
  if(ws===awaitingResync&&ws===selected&&observed?.turn===turn){awaitingResync=null;const list=findDraw(data,0);if(!Array.isArray(list)){resync.state='skipped';resync.lastReason='reconexión sin lista de trazos del servidor';}else if(enabled)resyncWith(list);else{pendingResync=list;resync.state='pending';}}
  publish();}
 class TrackedWebSocket extends Native{
  constructor(...args){super(...args);sockets.add(this);if(/\/socket\.io\//.test(String(args[0]))){turnClock.speed=null;turnClock.speedVisto=null;turnClock.speedFuente='socket nuevo: ajustes no observados';}
   // El estado (socketOpen) se publica al cerrarse o abrirse el socket, no solo con la cola: el mundo aislado pausa el dibujo
   // mientras Gartic se reconecta (T1).
   this.addEventListener('close',()=>publish());this.addEventListener('open',()=>publish());this.addEventListener('message',e=>{if(typeof e.data!=='string')return;noteConfig(e.data,'in');learnServerState(this,e.data);learnAlbum(e.data);const frame=parseFrame(e.data);if(!frame)return;reverseCount++;if(reverseSamples.length<24){const v=frame.payload.v;reverseSamples.push({direction:'incoming',prefixLength:frame.prefix.length,event:frame.packet[1],t:frame.payload.t,d:frame.payload.d,tool:v[0],fieldTypes:v.slice(0,9).map(x=>Array.isArray(x)?'array':typeof x),valueCount:v.length,coordinatesPreview:v.slice(3,7).map(x=>typeof x==='number'?Math.round(x*100)/100:typeof x)});}publish();});this.addEventListener('close',()=>{lastSocketCloseAt=Date.now();sockets.delete(this);if(selected===this){selected=null;observed=null;enabled=false;publish();}});}
  send(data){noteConfig(data,'out');onOutbound(this,data);return super.send(data)}
 }
 Object.setPrototypeOf(TrackedWebSocket,Native);window.WebSocket=TrackedWebSocket;
 function fail(message){lastError=message;publish();}
 function emit(d,v){if(experiment==='observe'){if(attempts.length<20)attempts.push({mode:experiment,d,preview:v.slice(0,10),length:v.length,notSent:true});publish();return true;}if(!enabled||!observed||!selected||selected.readyState!==1){fail('No se ha calibrado una conexión activa');return false;}
  if(!Array.isArray(v)||!Number.isInteger(d)){fail('Operación inválida');return false;}
  const message=observed.packet.slice();message[2]={...observed.packet[2],t:observed.turn,d,v};
  try{Native.prototype.send.call(selected,observed.prefix+JSON.stringify(message));sent++;wireLog(message[2],'g');if(attempts.length<20)attempts.push({mode:experiment,d,preview:v.slice(0,10),length:v.length,notSent:false});publish();return true;}
  catch(err){fail(String(err?.message||err));return false;}
 }
 // Capas (experimental, R1-a): cada operación lleva una referencia entera (sourceStrokeId o actionId) usada UNA sola vez en la vida
 // de la página; una referencia repetida o ya cancelada se rechaza (si no, la orden nueva heredaría la cancelación anterior).
 const capasRefs=new Set(),capasStats={aceptadas:0,rechazadas:0,programadas:0,escritas:0,canceladas:0,consolidadas:0,errores:0};let capasUltimoRechazo='';
 function capasRef(ref,cancelados){const motivo=!Number.isInteger(ref)?'referencia no entera':capasRefs.has(ref)?'referencia ya usada':cancelados.has(ref)?'referencia cancelada':capasRefs.size>=50000?'límite de referencias':null;
  if(motivo){capasStats.rechazadas++;capasUltimoRechazo=motivo;publish();return false;}capasRefs.add(ref);capasStats.aceptadas++;return true;}
 const capasEtapa={scheduled:'programadas',written:'escritas',cancelled:'canceladas',coalesced:'consolidadas',error:'errores'};
 let queue=Promise.resolve(),lastSendAt=0, queued=0, confirmedSocketWrites=0;let sendEpoch=0;const cancelledActions=new Set(),cancelledStrokes=new Set();let cancelledPending=0;let rejectedGiantFills=0;let lassoStats={attempted:0,accepted:0,lastError:"",segments:0};
 // Planificador de envío. Separación mínima entre paquetes sin cambios (135 ms; 1400 ms antes de una cubeta): nunca más
 // rápido que antes. Consolida actualizaciones acumulativas redundantes del mismo trazo mientras esperan en la cola:
 // - coalesce: un d:3 pendiente se omite si detrás hay otro d:3 del mismo id (los d:3 son acumulativos; entre ambos no
 //   puede haber paquetes de otro trazo porque solo hay un trazo vivo a la vez).
 // - mergeCreate (activo; PENDIENTE de validar la aceptación en Gartic real): si el d:1 aún está en cola cuando ya hay
 //   un d:3, se envía un único d:1 con el trazo completo (forma que usa el rehacer nativo) y se omiten esos d:3.
 const sched={coalesce:true,mergeCreate:true,spacingMs:135,fillSpacingMs:1400};
 const schedStats={scheduled:0,written:0,coalesced:0,merged:0,cancelledFast:0,maxQueued:0,maxWaitMs:0,lastWaitMs:0};
 let packetSeq=0;const strokeQueue=new Map();// id → {lastSeq, lastV, coveredSeq}
 const liveTool=v=>Array.isArray(v)&&(v[0]===1||v[0]===2)&&Number.isInteger(v[1]);
 function pacedEmit(d,v,meta){
  ensureRoundContext();
  if(enabled&&observed&&!meta?.resync)intend(d,v,meta);
  if(!enabled||!observed||!selected||selected.readyState!==1)return false;
  const socket=selected, turn=observed.turn,prefix=observed.prefix,epoch=sendEpoch;
  const payload={t:turn,d,v:Array.isArray(v)?v.slice():v};
  const publishPacket=stage=>{if(meta?.capas&&capasEtapa[stage])capasStats[capasEtapa[stage]]++;if(meta?.snapshot&&snapshotTransfer?.state==='sending'){if(stage==='written'){snapshotTransfer.written++;if(snapshotTransfer.written===snapshotTransfer.total)snapshotTransfer.state='complete';}else if(stage==='cancelled'||stage==='error'){snapshotTransfer.state='failed';snapshotTransfer.error=stage==='error'?'Error de escritura WebSocket':'Cambio de turno, conexión o cancelación';sendEpoch++;}}if(!meta)return;toIso('dispatch',{stage,d,tool:v[0],packetId:v[1],sourceStrokeId:meta.sourceStrokeId??null,actionId:meta.actionId??null});};
  publishPacket('scheduled');
  // Serial dispatch of independent protocol operations. Never mutate a queued packet.
  queued++;schedStats.scheduled++;schedStats.maxQueued=Math.max(schedStats.maxQueued,queued);
  const seq=++packetSeq,at=Date.now(),track=(d===1||d===3)&&liveTool(payload.v)&&!meta?.snapshot;
  if(track){const e=strokeQueue.get(payload.v[1])||{lastSeq:0,lastV:null,coveredSeq:0};e.lastSeq=seq;e.lastV=payload.v;strokeQueue.set(payload.v[1],e);}
  const isCancelled=()=>(meta?.actionId!=null&&cancelledActions.has(meta.actionId))||(meta?.sourceStrokeId!=null&&cancelledStrokes.has(meta.sourceStrokeId));
  queue=queue.catch(()=>{}).then(()=>new Promise(resolve=>{
   // Consolidación al llegar a la cabeza de la cola (sin espera): lo omitido ya va incluido en un paquete posterior.
   if(track&&epoch===sendEpoch&&!isCancelled()){const e=strokeQueue.get(payload.v[1]);
    if(e&&d===3&&(seq<=e.coveredSeq||(sched.coalesce&&e.lastSeq>seq))){queued--;schedStats.coalesced++;publishPacket('coalesced');if(e.lastSeq===seq)strokeQueue.delete(payload.v[1]);publish();resolve();return;}
    if(e&&d===1&&sched.mergeCreate&&e.lastSeq>seq&&Array.isArray(e.lastV)&&e.lastV.length>payload.v.length){payload.v=e.lastV.slice();e.coveredSeq=e.lastSeq;schedStats.merged++;}}
   // Cancelado (deshecho antes de salir): se descarta sin consumir la separación entre paquetes.
   const delay=epoch!==sendEpoch||isCancelled()?0:Math.max(0,(meta?.bucketFill?sched.fillSpacingMs:sched.spacingMs)-(Date.now()-lastSendAt));if(!delay&&isCancelled())schedStats.cancelledFast++;setTimeout(()=>{
    queued--;if(track){const e=strokeQueue.get(payload.v[1]);if(e&&e.lastSeq===seq)strokeQueue.delete(payload.v[1]);}
    if((meta?.actionId!=null&&cancelledActions.has(meta.actionId))||(meta?.sourceStrokeId!=null&&cancelledStrokes.has(meta.sourceStrokeId))){cancelledPending++;const gk=groupKey(meta);if(gk)droppedGroups.add(gk);if(payload.v[0]===8)tool8Audit.cancelled++;publishPacket('cancelled');publish();resolve();return;}
    if(!enabled||epoch!==sendEpoch||selected!==socket||selected.readyState!==1||observed?.turn!==turn){if(payload.v[0]===8)tool8Audit.cancelled++;publishPacket('cancelled');fail('Cola cancelada por cambio de conexión o turno');resolve();return;}
    try{Native.prototype.send.call(socket,prefix+JSON.stringify([...observed.packet.slice(0,2),payload]));sent++;confirmedSocketWrites++;lastSendAt=Date.now();wireLog(payload,'g');schedStats.written++;schedStats.lastWaitMs=lastSendAt-at;schedStats.maxWaitMs=Math.max(schedStats.maxWaitMs,schedStats.lastWaitMs);rememberPacket(d,payload.v,meta);publishPacket('written');if(payload.v[0]===8){tool8Audit.written++;if(tool8Audit.samples.length<12)tool8Audit.samples.push({stage:'written',d:payload.d,id:payload.v[1],length:payload.v.length,head:payload.v.slice(0,13)});}}
    catch(err){if(payload.v[0]===8)tool8Audit.errors++;publishPacket('error');fail(String(err?.message||err));}
    publish();resolve();
   },delay);
  }));publish();return true;
 }
 // Espacio de juego = canvas nativo de 1516×848 (medido en el álbum, REA_FINDINGS). El lienzo local (800×480 en el
 // laboratorio) se proyecta con escala UNIFORME centrada: antes x e y se escalaban por separado (×1.895 / ×1.767) y los
 // círculos llegaban como elipses. El tamaño del pincel usa la misma escala (antes se enviaba sin escalar).
 let GAME={w:1516,h:848};let space={w:800,h:480};
 const xf=()=>{const s=Math.min(GAME.w/space.w,GAME.h/space.h);return {s,ox:(GAME.w-space.w*s)/2,oy:(GAME.h-space.h*s)/2};};
 const toGameX=x=>{const t=xf();return t.ox+x*t.s;},toGameY=y=>{const t=xf();return t.oy+y*t.s;};
 const toLocalX=x=>{const t=xf();return (x-t.ox)/t.s;},toLocalY=y=>{const t=xf();return (y-t.oy)/t.s;};
 // Grosor en la trama: siempre entero entre 1 y 200 (GLTSizePolicy, misma regla que el pintor). Referencia guardada al arrancar.
 const SIZE_POLICY=window.GLTSizePolicy,sizeToGame=v=>SIZE_POLICY.wire(v*xf().s);
 const pointToGame=p=>[Math.round(toGameX(p[0])),Math.round(toGameY(p[1]))];
 function validPoint(p){return Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=0&&p[0]<=space.w&&p[1]>=0&&p[1]<=space.h;}
 function clamp(n,lo,hi){return Math.max(lo,Math.min(hi,n));}
 // GLT Lazo híbrido: validación geométrica previa, contorno Tool 1 y relleno Tool 8.
 // Modo conservador: una sola región conectada; fallamos sin transmitir si hay ramas ambiguas.
 const fillStats={attempted:0,queuedPackets:0,regions:0,rejected:0,lastError:'',method:'outline-tool1-fill-tool8-d1-d3',color:null,opacity:null};
 function connectedFill(points,color,opacity,asBucket=false,meta=null){
  fillStats.attempted++;
  const reject=reason=>{fillStats.rejected++;fillStats.lastError=reason;publish();return false;};
  if(asBucket){if(!Array.isArray(points)||!points.length||points.length>500000||points.some(r=>!Array.isArray(r)||r.length!==3||!r.every(Number.isFinite)||r[0]<0||r[0]>=space.h||r[1]<0||r[2]>space.w||r[2]<=r[1]))return reject('Máscara de cubeta inválida');}
  else if(!Array.isArray(points)||points.length<3||points.length>8000||points.some(p=>!validPoint(p)))return reject('Lazo inválido');
  if(!enabled||!observed||selected?.readyState!==1)return reject('Proxy desconectado');
  const col=/^#[0-9a-f]{6}$/i.test(color)?color.toUpperCase():null,opac=Number(opacity);
  if(!col||!Number.isFinite(opac)||opac<=0||opac>1)return reject('Color u opacidad inválidos');
  const alpha=clamp(Math.round(opac*10),1,10),polygon=asBucket?null:points.map(pointToGame);
  // Paso GPMod: rasterizar el contorno en una máscara de celdas; no aproximar con pinceladas.
  const step=2,W=758,H=424,mask=new Uint8Array(W*H);
  let cellCount=0;
  if(asBucket){
   const rowRuns=new Map();for(const [y,x0,x1] of points){const k=Math.floor(y);if(!rowRuns.has(k))rowRuns.set(k,[]);rowRuns.get(k).push([x0,x1]);}
   // Muestrear la máscara local en los centros de las celdas nativas 2x2.
   // Misma transformación uniforme usada por el lazo (local -> 1516×848).
   for(let y=0;y<H;y++){const yy=Math.floor(toLocalY(y*step+1)),segments=rowRuns.get(yy);if(!segments)continue;
    for(let x=0;x<W;x++){const xx=toLocalX(x*step+1);
     if(segments.some(([a,b])=>xx>=a&&xx<b)){mask[y*W+x]=1;cellCount++;}
    }
    // Grosor minimo: recuperar exclusivamente tramos presentes en origen que no ocupan ninguna celda.
    for(const [a,b] of segments){let covered=false;for(let x=0;x<W;x++){const xx=toLocalX(x*step+1);if(xx>=a&&xx<b&&mask[y*W+x]){covered=true;break;}}if(!covered&&b>a){const middle=(a+b)/2;const gx=clamp(Math.floor(toGameX(middle)/step),0,W-1);if(!mask[y*W+gx]){mask[y*W+gx]=1;cellCount++;}}}
   }
  }else{

  for(let y=0;y<H;y++){
   const yy=y*step+1,xx=[];
   for(let i=0;i<polygon.length;i++){const q=polygon[i],z=polygon[(i+1)%polygon.length];if((q[1]<=yy&&z[1]>yy)||(z[1]<=yy&&q[1]>yy))xx.push([q[0]+(yy-q[1])*(z[0]-q[0])/(z[1]-q[1]),z[1]>q[1]?1:-1]);}
   xx.sort((a,b)=>a[0]-b[0]);
   // Regla nonzero, igual que ctx.fill() en el pintor local: un lazo que se autocruza (estrella) rellena también
   // su interior. El emparejamiento par/impar anterior dejaba huecos (estrella: 69 % del área local).
   const spans=[];let wind=0,from=0;for(const [x,dir] of xx){const was=wind;wind+=dir;if(was===0&&wind!==0)from=x;else if(was!==0&&wind===0)spans.push(from,x);}
   for(let i=0;i+1<spans.length;i+=2){let x0=clamp(Math.ceil(spans[i]/step),0,W),x1=clamp(Math.floor(spans[i+1]/step),0,W);if(x1<=x0&&spans[i+1]>spans[i]){const mid=clamp(Math.floor((spans[i]+spans[i+1])/(2*step)),0,W-1);x0=mid;x1=mid+1;}for(let x=x0;x<x1;x++){if(!mask[y*W+x]){mask[y*W+x]=1;cellCount++;}}}
  }
  }
  if(!cellCount)return reject('Región vacía');
  // Cubeta casi completa: se transmite (el nativo lo hace) y se puede deshacer con d:2. Solo se contabiliza.
  if(asBucket&&cellCount>=W*H*.80)rejectedGiantFills++;
  // GPMod: máscara -> segmentos horizontales; Auto Draw: grafo de adyacencia
  // con DFS y referencias de padre, sin obligar a que cada segmento toque la fila anterior.
  const rects=[],rows=[];
  for(let y=0;y<H;y++){
   const row=[];
   for(let x=0;x<W;){if(!mask[y*W+x]){x++;continue;}const left=x;while(x<W&&mask[y*W+x])x++;
    const rect={x:left*step,y:y*step,w:(x-left)*step,h:step,neighbors:[],parent:null};
    rects.push(rect);row.push(rect);
   }
   rows.push(row);
  }
  if(rects.length>8000)return reject('Demasiados rectángulos: '+rects.length);
  let edgeCount=0;
  for(let y=1;y<H;y++)for(const cur of rows[y])for(const above of rows[y-1]){
   const overlap=Math.min(cur.x+cur.w,above.x+above.w)-Math.max(cur.x,above.x);
   if(overlap>0){cur.neighbors.push(above);above.neighbors.push(cur);edgeCount++;}
  }
  // Cada componente utiliza un único paquete d:1 con sus rectángulos, como Auto Draw.
  // Cada componente utiliza su propia operación Tool 8. Evitamos puentes invisibles
  // hasta poder verificar el formato y las reglas geométricas del juego.
  const visited=new Set(),components=[];
  for(const root of rects){if(visited.has(root))continue;
   const ordered=[],stack=[root];visited.add(root);root.parent=null;
   while(stack.length){const node=stack.pop();ordered.push(node);
    for(const adj of node.neighbors){if(visited.has(adj))continue;visited.add(adj);adj.parent=node;stack.push(adj);}
   }
   components.push(ordered);
  }
  if(components.length>32)return reject('Demasiadas regiones desconectadas: '+components.length);
  for(const part of components){
   const seen=new Map(part.map((node,index)=>[node,index]));
   if(part.some((n,i)=>i>0&&(!n.parent||!seen.has(n.parent))))return reject('Referencia de padre inválida');
   if(part.some((n,i)=>i>0&&!(Math.min(n.x+n.w,n.parent.x+n.parent.w)>Math.max(n.x,n.parent.x)&&Math.abs(n.y-n.parent.y)===step)))return reject('Rectángulos sin contacto válido');
  }
  const packets=[];
  // Lazos son superficies, NO pinceladas. El contorno Tool 1 adicional
  // se acumulaba como tinta sobre cada selección y oscurecía las capas.
  // Enviar exclusivamente regiones Tool 8, manteniendo su formato d:1.
  for(const part of components){const id=nextId++,header=[8,id,[col,alpha]],payload=[...header];
   const indices=new Map(part.map((node,index)=>[node,index]));
   for(const rr of part)payload.push(rr.x,rr.y,rr.w,rr.h,rr.parent===null?0:indices.get(rr.parent)*5);
   packets.push({d:1,v:payload});
  }
  if(!packets.every(p=>p.v.length<32000))return reject('Paquete demasiado grande');
  for(const packet of packets)if(packet.v[0]===8){tool8Audit.scheduled++;if(tool8Audit.samples.length<12)tool8Audit.samples.push({stage:'scheduled',d:packet.d,id:packet.v[1],length:packet.v.length,head:packet.v.slice(0,13)});}if(!packets.every(p=>pacedEmit(p.d,p.v,asBucket?{...meta,bucketFill:true}:meta)))return reject('No se pudo encolar');
  fillStats.queuedPackets+=packets.length;fillStats.regions+=components.length;
  fillStats.color=col;fillStats.opacity=opac;fillStats.lastError='';
  fillStats.method=asBucket?'bucket-mask+drawbot-dfs-tool8-single-d1':'lasso-mask-tool8-no-extra-outline';
  fillStats.rectangles=rects.length;fillStats.components=components.length;fillStats.graphEdges=edgeCount;
  publish();return true;
 }
 // La activación sólo se considera válida al observar una operación NATIVA.
 // No inventar el turno t=0 ni enviar una capa blanca que pudiera tapar el dibujo.
 function bootstrapWhite(){bootstrap.attempted++;bootstrap.lastError='Esperando un paquete auténtico del juego para detectar canal y turno';publish();return false;}
 function command(op){if(!op||typeof op!=='object')return false;
  if(op.kind==='mode')return false;
  // Consulta de solo lectura del registro del turno. rev permite no repetir la copia si nada cambió.
  if(op.kind==='turnlog'){if(typeof op.requestId!=='string'||!/^[\w-]{1,64}$/.test(op.requestId))return false;const same=Number.isInteger(op.rev)&&op.rev===turnLogRev;
   // at: cuándo se aprendió la lista del servidor; cierre: último cierre de socket observado; max: capacidad del registro (EXP10, solo lectura).
   const base=!same&&turnBase&&turnBase.turn===observed?.turn?{overflow:turnBase.overflow,marks:turnBase.marks,floor:turnFloor,background:turnBase.background.map(v=>v.slice()),at:turnBase.at??null,cierre:lastSocketCloseAt,max:TURNLOG_MAX}:null;
   toIso('turnlog',{requestId:op.requestId,turn:observed?.turn??null,rev:turnLogRev,overflow:turnLogOverflow,same,items:same?[]:turnLog.map(x=>({o:x.o,v:x.v.slice()})),base});return true;}
  // Consulta de solo lectura de las páginas del álbum capturadas (rev evita repetir la copia si no llegó ninguna nueva).
  if(op.kind==='album'){if(typeof op.requestId!=='string'||!/^[\w-]{1,64}$/.test(op.requestId))return false;const same=Number.isInteger(op.rev)&&op.rev===albumRev;
   toIso('album',{requestId:op.requestId,rev:albumRev,same,pages:same?[]:albumPages.map(p=>({at:p.at,n:p.n,omitidas:p.omitidas,overflow:p.overflow,ops:p.ops?p.ops.map(v=>v.slice()):null}))});return true;}
 // Tamaño del lienzo local que emite los puntos (laboratorio 800×480 o lienzo integrado). Solo con la cola vacía.
 if(op.kind==='space'){const w=Number(op.w),h=Number(op.h);if(!Number.isInteger(w)||!Number.isInteger(h)||w<100||h<100||w>4096||h>4096||queued||live.size)return false;
  // game: tamaño intrínseco del canvas de juego medido en la página (1516×848, 848×848 o 1272×848 según el modo).
  const gw=Number(op.gameW??GAME.w),gh=Number(op.gameH??GAME.h);if(!Number.isInteger(gw)||!Number.isInteger(gh)||gw<100||gh<100||gw>4096||gh>4096)return false;
  space={w,h};GAME={w:gw,h:gh};publish();return true;}
  if(op.kind==='bootstrap')return bootstrapWhite();
  if(op.kind==='remote-undo'||op.kind==='remote-redo')return nativeHistory(op);
  if(op.kind==='cancel-pending'){if(Number.isInteger(op.actionId))cancelledActions.add(op.actionId);if(Number.isInteger(op.sourceStrokeId))cancelledStrokes.add(op.sourceStrokeId);if(cancelledActions.size>2000||cancelledStrokes.size>2000){cancelledActions.clear();cancelledStrokes.clear();}publish();return true;}
  // Configuración del planificador (laboratorio y ajustes): solo interruptores de consolidación y separaciones iguales o
  // mayores que las mínimas actuales; nunca se acepta un envío más rápido.
  if(op.kind==='ready'){const value=!!op.value;readyState.requested++;readyState.lastError='';ensureRoundContext();
   const ut=urlTurn();if(!observed||!selected||selected.readyState!==1||!Number.isInteger(observed.turn)||(Number.isInteger(ut)&&ut!==observed.turn)||gameRoute(globalThis.location?.pathname||'').screen!=='draw'){readyState.lastError='sin ronda de dibujo activa';publish();return false;}
   const socket=selected,turn=observed.turn,prefix=observed.prefix,event=observed.packet[0],epoch=sendEpoch;
   queue=queue.catch(()=>{}).then(()=>{if(socket!==selected||socket.readyState!==1||observed?.turn!==turn||epoch!==sendEpoch){readyState.lastError='turno o conexión cambiaron antes de enviar «listo»';publish();return;}
    try{Native.prototype.send.call(socket,prefix+JSON.stringify([event,READY_CODE,value]));readyState.value=value;readyState.sent++;readyState.lastSentAt=Date.now();readyState.turn=turn;readyState.lastError='';sent++;}
    catch(err){readyState.lastError=String(err?.message||err);}publish();});
   return true;}
  if(op.kind==='scheduler'){if(typeof op.coalesce==='boolean')sched.coalesce=op.coalesce;if(typeof op.mergeCreate==='boolean')sched.mergeCreate=op.mergeCreate;
   if(Number.isFinite(op.spacingMs))sched.spacingMs=Math.max(135,op.spacingMs);if(Number.isFinite(op.fillSpacingMs))sched.fillSpacingMs=Math.max(1400,op.fillSpacingMs);publish();return true;}
  if(op.kind==='enable'){if(!op.value)sendEpoch++;else ensureRoundContext();enabled=!!op.value&&!!observed&&selected?.readyState===1;if(enabled&&pendingResync&&observed.turn===intendedTurn){const l=pendingResync;pendingResync=null;resyncWith(l);}else if(!op.value)pendingResync=null;if(!enabled&&op.value)fail('Primero dibuja una línea directamente en Gartic');else publish();return enabled;}
  if(!enabled)return false;
  if(op.kind==='snapshot'){
   if(queued||snapshotTransfer?.state==='sending'){fail('Ya hay un envío pendiente');return false;}
   let plan;try{plan=window.GLTSnapshot.plan(op.payload);}catch(err){fail(String(err.message||err));return false;}
   // Full preflight above: no white/background packet can escape a rejected plan.
   snapshotTransfer={state:'sending',written:0,total:plan.total,error:''};lastError='';
   for(const packet of plan.packets){
    const v=[8,nextId++,[packet.color,10],...packet.rects.flat()];
    if(!pacedEmit(1,v,{snapshot:true})){snapshotTransfer.state='failed';snapshotTransfer.error='No se pudo encolar';sendEpoch++;publish();return false;}
    tool8Audit.scheduled++;
   }
   publish();return true;
  }
  // Formas nativas: [tool,id,[color,grosor,alpha],x1,y1,x2,y2] en un único d:1 al soltar, como el cliente de Gartic.
 if(op.kind==='shape'){if(![3,4,5,6,7].includes(op.tool)||!Array.isArray(op.points)||op.points.length!==2||!op.points.every(validPoint))return false;
  const capas=op.capas===true;if(capas&&!capasRef(op.actionId,cancelledActions))return false;
  const col=/^#[0-9a-f]{6}$/i.test(op.color)?op.color.toUpperCase():'#000000',alpha=clamp(Math.round((Number.isFinite(Number(op.opacity))?Number(op.opacity):1)*10),1,10);
  const [a,b]=op.points.map(pointToGame);return pacedEmit(1,[op.tool,nextId++,[col,sizeToGame(Number(op.size)||6),alpha],a[0],a[1],b[0],b[1]],{actionId:op.actionId,...(capas?{capas:true}:{})});}
 if(op.kind==='lasso')return connectedFill(op.points,op.color,op.opacity,false,{actionId:op.actionId});
  if(op.kind==='fill')return connectedFill(op.runs,op.color,op.opacity,true,{actionId:op.actionId});
  if(op.kind==='start'){
   if(!validPoint(op.point)||!['brush','eraser'].includes(op.tool)||live.has(op.strokeId))return false;
   const capas=op.capas===true;if(capas&&!capasRef(op.sourceStrokeId,cancelledStrokes))return false;
   const id=nextId++;const tool=op.tool==='brush'?1:2;const start=experiment==='drawbot-live'?pointToGame(op.point):op.point;
   const normalizedColor=/^#[0-9a-f]{6}$/i.test(op.color)?op.color.toUpperCase():'#000000';
   const normalizedOpacity=Number.isFinite(Number(op.opacity))?clamp(Number(op.opacity),0,1):1;
   const config=tool===1?[normalizedColor,sizeToGame(Number(op.size)||6),clamp(Math.round(normalizedOpacity*10),1,10)]:sizeToGame(Number(op.size)||6);
   const data=[tool,id,config,start[0],start[1]];live.set(op.strokeId,{id,tool,config,x:start[0],y:start[1],data,lastFlush:Date.now(),sourceX:op.point[0],sourceY:op.point[1],capas});
   return experiment==='drawbot-live'?pacedEmit(1,data,{sourceStrokeId:op.sourceStrokeId,...(capas?{capas:true}:{})}):experiment==='end-only'?true:emit(1,data);
  }
  if(op.kind==='move'){
   const stroke=live.get(op.strokeId);if(!stroke||!Array.isArray(op.points))return false;
   const increment=[];
   for(const rawPoint of op.points){if(!validPoint(rawPoint))continue;const pt=experiment==='drawbot-live'?pointToGame(rawPoint):rawPoint;const dx=pt[0]-stroke.x,dy=pt[1]-stroke.y;
    if(!dx&&!dy)continue;
    // La distancia entre muestras no decide nada aquí: un trazo rápido es legítimo y debe llegar igual que se pintó. Quien cierra
    // un trazo perdido (foco, captura, botón soltado) es el pintor, para que lo local y lo enviado no puedan divergir.
    const jump=Math.hypot(rawPoint[0]-stroke.sourceX,rawPoint[1]-stroke.sourceY);
    strokeIntegrity.maxAcceptedJump=Math.max(strokeIntegrity.maxAcceptedJump,Math.round(jump));
    increment.push(dx,dy);stroke.data.push(dx,dy);stroke.x=pt[0];stroke.y=pt[1];stroke.sourceX=rawPoint[0];stroke.sourceY=rawPoint[1];}
   if(!increment.length)return true;
   // GPMod streaming tool uses full stroke coords at progress with d=3.
   if(experiment==='drawbot-live'){
    // Ritmo nativo medido (bundle: setInterval 1000 ms; captura real: 1,1 d:3 por trazo). Con 135 ms GLT enviaba ≈3× más.
    if(Date.now()-stroke.lastFlush>=1000&&queued<5){stroke.lastFlush=Date.now();stroke.sentLength=stroke.data.length;return pacedEmit(3,stroke.data,{sourceStrokeId:op.sourceStrokeId,...(stroke.capas?{capas:true}:{})});}
    return true;
   }
   return experiment==='original'?emit(3,stroke.data):true;
  }
  if(op.kind==='end'){
   const stroke=live.get(op.strokeId);if(!stroke)return false;live.delete(op.strokeId);
   strokeIntegrity.completed++;
   // Cancelado (pointercancel): el pintor descarta el trazo local; retirar también lo ya escrito para no dejar
   // un trazo parcial remoto. Reutiliza el deshacer nativo (d:2 por id), que además cancela lo que siga en cola.
   if(op.cancel){if(stroke.capas){if(Number.isInteger(op.sourceStrokeId))cancelledStrokes.add(op.sourceStrokeId);publish();return true;}if(experiment==='drawbot-live'&&enabled&&Number.isInteger(op.sourceStrokeId))nativeHistory({kind:'remote-undo',sourceStrokeId:op.sourceStrokeId,expectedWritten:0});return true;}
   // El nativo no repite d:3 idénticos: si el último flush ya contenía todos los puntos, no hay nada que enviar.
   if(experiment==='drawbot-live'&&stroke.sentLength===stroke.data.length)return true;
   return experiment==='drawbot-live'?pacedEmit(3,stroke.data,{sourceStrokeId:op.sourceStrokeId,...(stroke.capas?{capas:true}:{})}):emit(3,stroke.data);
  }
  return false;
 }
 // Órdenes del mundo aislado: sobre y cabecera según el contrato; los campos los valida command(). Sin canal no hay órdenes.
 function onInbound(e){const m=R(getDetail,e,[]);if(!envelopeIn(m))return;inSeq=m.seq;
  if(m.kind==='query'){publish();return;}
  const op=m.data;if(!headerOk(op))return;let ok=false;try{ok=command(op)===true;}catch(err){fail(String(err.message||err));}
  if(typeof op.requestId==='string')toIso('result',{requestId:op.requestId,ok});}
 function onOffer(e){const t=getRelated?R(getRelated,e,[]):null;if(!t||channel)return;channel=t;R(remL,document,[CONTRACT.EVENTS.offer,onOffer,true]);R(addL,channel,[CONTRACT.EVENTS.toMain,onInbound]);publish();}
 if(getDetail&&getRelated){R(addL,document,[CONTRACT.EVENTS.offer,onOffer,true]);R(dispE,document,[new CEv(CONTRACT.EVENTS.hello)]);
  later(()=>{if(!channel)R(remL,document,[CONTRACT.EVENTS.offer,onOffer,true]);},0);}
})();
