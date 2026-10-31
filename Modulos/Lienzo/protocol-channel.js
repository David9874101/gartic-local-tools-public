// GLT · Canal privado del protocolo, lado del MUNDO AISLADO (document_start, antes que cualquier script de la página).
// Crea un elemento que nunca se conecta al DOM y lo ofrece al mundo principal con un único MouseEvent (relatedTarget)
// sobre document; vale en los dos órdenes de inyección (si el principal llega después, emite 'hello' y se repite la
// oferta). La escucha de 'hello' se retira al emparejarse o en la primera tarea: si el principal no llega, no hay canal.
// Después todo el tráfico son CustomEvent sobre ese elemento, que la página no tiene. Lo que llega del mundo principal se
// valida con GLTProtocolContract (sobre, secuencia, tamaño y forma) y se entrega como copia: siempre es dato no confiable.
(()=>{'use strict';if(window.GLTProtocolChannel)return;
 const C=window.GLTProtocolContract;if(!C)return;
 const E=C.EVENTS,ch=document.createElement('glt-protocol-channel'),handlers=new Map(),stats={received:0,rejected:0,sent:0,lastReject:''};
 let paired=false,closed=false,inSeq=0,outSeq=0;
 const offer=()=>document.dispatchEvent(new MouseEvent(E.offer,{relatedTarget:ch}));
 const onHello=()=>{if(!paired&&!closed)offer();};
 const close=()=>{if(closed)return;closed=true;document.removeEventListener(E.hello,onHello,true);};
 ch.addEventListener(E.toIso,e=>{
  let m,data;try{m=C.envelope(e.detail,inSeq,C.FROM_MAIN);data=C.fromMain[m.kind](m.data);}catch(err){stats.rejected++;stats.lastReject=String(err.message||err).slice(0,80);return;}
  inSeq=m.seq;stats.received++;if(!paired){paired=true;close();}
  for(const fn of handlers.get(m.kind)||[]){try{fn(data);}catch{}}
 });
 document.addEventListener(E.hello,onHello,true);offer();setTimeout(close,0);
 const send=(kind,data)=>{if(!paired)return false;stats.sent++;ch.dispatchEvent(new CustomEvent(E.toMain,{detail:{v:C.V,seq:++outSeq,kind,data}}));return true;};
 Object.defineProperty(window,'GLTProtocolChannel',{configurable:false,writable:false,value:Object.freeze({
  get paired(){return paired;},
  command:op=>send('command',op),
  query:()=>send('query',null),
  on(kind,fn){if(!C.FROM_MAIN.has(kind)||typeof fn!=='function')return ()=>{};if(!handlers.has(kind))handlers.set(kind,new Set());handlers.get(kind).add(fn);return ()=>handlers.get(kind)?.delete(fn);},
  stats:()=>({...stats,paired,inSeq,outSeq}),
 })});
})();
