// D6: desactivar Lienzo con operaciones en cola. La entrada se bloquea al momento y la cola se vacía a su ritmo antes de
// cortar, con un tiempo máximo, un «Desactivar ya» voluntario y la reactivación como salidas. Lifecycle real; motor, proxy,
// protocolo y avisos simulados.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const src=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function env({queued=0,pendiente=queued,alive=()=>true}={}){
 const log=[],notices=new Map(),timers=new Set();
 const box={setTimeout:(f,ms)=>{const t=setTimeout(()=>{timers.delete(t);f();},ms);timers.add(t);return t;},clearTimeout:t=>{timers.delete(t);clearTimeout(t);},
  setInterval:(f,ms)=>{const t=setInterval(f,ms);timers.add(t);return t;},clearInterval:t=>{timers.delete(t);clearInterval(t);}};
 const window=new EventTarget(),events=new EventTarget(),ctx={window,document:new EventTarget(),console,Promise,Error,Map,Set,Object,String,Date,AbortController,CustomEvent:class extends Event{constructor(t,o){super(t);this.detail=o?.detail;}},queueMicrotask,...box};
 const lc={window:new EventTarget(),document:new EventTarget(),console,Promise,Error,Map,Set,Object,String,Date,AbortController,...box};vm.createContext(lc);vm.runInContext(src('core-lifecycle.js'),lc);
 const L=lc.window.GLTLifecycle.createManager({alive,stepMs:10000});vm.createContext(ctx);
 const q={queued,pendiente};
 const NC={state:'ACTIVE',mounted:true,lastEnd:null,halted:false,
  halt(){if(this.halted)return;log.push('halt');this.halted=true;},resume(){if(!this.halted)return;log.push('resume');this.halted=false;},drain(){},guard:()=>'round'};
 events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name!=='Lienzo')return;log.push('show:'+e.detail.enabled);
  if(e.detail.enabled!==false){NC.mounted=true;NC.state='ACTIVE';}else if(NC.mounted){NC.mounted=false;NC.state='INACTIVE';NC.lastEnd={kind:'manual',why:'modo desactivado'};}});
 Object.assign(window,{GLTLifecycle:L,GLTNativeCanvas:NC,
  GLTCanvasProxy:{setMirrorEnabled(v){log.push('mirror:'+v+':q'+q.queued);if(!v){q.lost=q.queued;q.queued=0;q.pendiente=0;}},delivery:()=>({total:0,local:0,pendiente:q.pendiente,enviado:0,noEnviado:0,parcial:0})},
  GLTStrokeProtocol:{status:()=>({queued:q.queued})},
  GLTCore:{events,log(){},ui:{notice(key,text,o={}){if(text)notices.set(key,{text,...o});else notices.delete(key);}}}});
 vm.runInContext(process.env.LIENZO_MODULE?fs.readFileSync(process.env.LIENZO_MODULE,'utf8'):src('Modulos/Lienzo/lienzo-module.js'),ctx);
 return {L,NC,q,log,notices,timers,ctx};}
const activate=async e=>{await e.L.set('Lienzo',true);e.log.length=0;assert.strictEqual(e.L.status('Lienzo').state,'ACTIVE');};
const cut=e=>e.log.find(x=>x.startsWith('mirror:false'));
const T=[],test=(n,f)=>T.push([n,f]);
test('sin cola: desactivar es inmediato',async()=>{const e=env();await activate(e);const t=Date.now();await e.L.set('Lienzo',false);
 assert(Date.now()-t<300,'tardó '+(Date.now()-t)+' ms');assert.strictEqual(e.L.status('Lienzo').state,'LOADED');assert.deepStrictEqual([e.log[0],cut(e)],['halt','mirror:false:q0']);});
test('con cola: la entrada se bloquea al momento y no se corta mientras la cola avanza',async()=>{const e=env({queued:3});await activate(e);
 const p=e.L.set('Lienzo',false);assert.strictEqual(e.log[0],'halt','bloqueo inmediato');await sleep(150);
 assert(!cut(e),'cortó con cola: '+e.log.join(' '));assert(e.log.indexOf('show:false')<0,'liberó con cola');
 e.q.queued=1;await sleep(150);assert(!cut(e),'cortó con cola');e.q.queued=0;e.q.pendiente=0;await p;
 assert.strictEqual(cut(e),'mirror:false:q0','corta con la cola vacía');assert(e.log.indexOf('show:false')>e.log.indexOf(cut(e)),'libera después del corte');
 assert.strictEqual(e.L.status('Lienzo').state,'LOADED');});
test('aviso durante el vaciado con «Desactivar ya»; se retira al terminar',async()=>{const e=env({queued:4});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);
 const n=e.notices.get('lienzo-drain');assert(n&&/Enviando 4 operaciones/.test(n.text),'aviso: '+JSON.stringify(n));assert(n.action&&n.action.label==='Desactivar ya'&&typeof n.action.run==='function','sin botón');
 e.q.queued=0;e.q.pendiente=0;await p;assert(!e.notices.has('lienzo-drain'),'aviso residual');});
test('«Desactivar ya»: corte inmediato y aviso de lo descartado aparte',async()=>{const e=env({queued:5});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);
 const t=Date.now();e.notices.get('lienzo-drain').action.run();await p;assert(Date.now()-t<400,'tardó '+(Date.now()-t));assert.strictEqual(cut(e),'mirror:false:q5');assert.strictEqual(e.q.lost,5);
 assert.strictEqual(e.L.status('Lienzo').state,'LOADED');assert(!e.notices.has('lienzo-drain'));});
test('tiempo máximo: con la cola atascada corta a los 5 s y Lifecycle no queda en DISABLING',async()=>{const e=env({queued:9});await activate(e);const t=Date.now();await e.L.set('Lienzo',false);const dt=Date.now()-t;
 assert(dt>=4800&&dt<6000,'duración '+dt);assert.strictEqual(cut(e),'mirror:false:q9');assert.strictEqual(e.L.status('Lienzo').state,'LOADED');});
test('reactivar durante el vaciado: no corta, no libera, desbloquea y sigue activo',async()=>{const e=env({queued:3});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);
 const r=e.L.set('Lienzo',true);await Promise.all([p,r]);assert(!cut(e),'cortó: '+e.log.join(' '));assert(e.log.indexOf('show:false')<0,'liberó');assert.strictEqual(e.NC.halted,false,'entrada sigue bloqueada');
 assert.strictEqual(e.L.status('Lienzo').state,'ACTIVE');assert.strictEqual(e.q.queued,3,'la cola no se toca');assert(!e.notices.has('lienzo-drain'));
 e.q.queued=0;await e.L.set('Lienzo',false);assert.strictEqual(cut(e),'mirror:false:q0','la siguiente desactivación funciona');});
test('segunda desactivación durante el vaciado: un solo vaciado',async()=>{const e=env({queued:3});await activate(e);const p=e.L.set('Lienzo',false);await sleep(100);const p2=e.L.set('Lienzo',false);await sleep(100);
 e.q.queued=0;e.q.pendiente=0;await Promise.all([p,p2]);assert.strictEqual(e.log.filter(x=>x==='halt').length,1);assert.strictEqual(e.log.filter(x=>x.startsWith('mirror:false')).length,1);assert.strictEqual(e.log.filter(x=>x==='show:false').length,1);});
test('cierre de ronda durante el vaciado: termina al momento',async()=>{const e=env({queued:6});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);
 const t=Date.now();e.NC.mounted=false;e.NC.state='WAITING';e.NC.lastEnd={kind:'round'};e.q.queued=0;await p;assert(Date.now()-t<400,'tardó '+(Date.now()-t));assert.strictEqual(e.L.status('Lienzo').state,'LOADED');});
test('contexto invalidado durante el vaciado: termina, sin reactivar ni guardar',async()=>{let ok=true;const e=env({queued:2,alive:()=>ok});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);
 ok=false;e.L.checkContext();await e.L.set('Lienzo',true);await sleep(100);assert(!cut(e),'cortó antes de vaciar');e.q.queued=0;e.q.pendiente=0;await p;await e.L.whenIdle('Lienzo');
 assert.strictEqual(cut(e),'mirror:false:q0');assert.strictEqual(e.L.status('Lienzo').state,'LOADED');assert.strictEqual(e.NC.halted,true,'no se reactiva');});
test('sin recursos residuales: temporizadores y avisos',async()=>{const e=env({queued:2});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);e.q.queued=0;e.q.pendiente=0;await p;await sleep(50);
 assert.strictEqual(e.timers.size,0,'temporizadores vivos: '+e.timers.size);assert.strictEqual(e.notices.size,0);});
// Aviso de entrega (D1c) tras desactivar a mano: cuenta lo que quedó sin enviar, como al cerrar una ronda.
function delivery(kind,lost,cancelledStroke){const notices=new Map(),el={hidden:true,remove(){},append(){}},feature={};
 const ctx={window:{},document:{createElement:()=>({...el}),head:{append(){}}},console,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,JSON};vm.createContext(ctx);
 Object.assign(ctx.window,{GLTNativeCanvas:{registerFeature:f=>Object.assign(feature,f),mounted:true,lastEnd:null},
  GLTCanvasProxy:{deliveryMark:()=>9,delivery:()=>({total:lost+1,local:0,pendiente:0,enviado:1,noEnviado:lost,parcial:0})},GLTStrokeProtocol:{status:()=>({queued:0}),subscribe:()=>()=>{}},
  GLTCore:{log(){},ui:{notice(key,text){if(text)notices.set(key,text);else notices.delete(key);}}}});
 vm.runInContext(src('Modulos/Lienzo/delivery-status.js'),ctx);const ac=new AbortController();feature.mount({stage:el,signal:ac.signal,roundMark:0});
 ctx.window.GLTNativeCanvas.mounted=false;ctx.window.GLTNativeCanvas.lastEnd={kind,...(cancelledStroke?{cancelledStroke:true}:{})};ac.abort();return notices;}
test('desactivar a mano con pérdidas: aviso con la cifra exacta',async()=>{const n=delivery('manual',3);await sleep(400);assert(/^3 operaciones .* al desactivar Lienzo/.test(n.get('lienzo-delivery')||''),'aviso: '+n.get('lienzo-delivery'));});
test('textos: el aviso de vaciado habla de operaciones pendientes',async()=>{const e=env({queued:4});await activate(e);const p=e.L.set('Lienzo',false);await sleep(150);
 const n=e.notices.get('lienzo-drain');e.q.queued=0;e.q.pendiente=0;await p;assert(/^Enviando 4 operaciones pendientes /.test(n?.text||''),'aviso: '+n?.text);});
test('textos: con un trazo a medias cancelado, el aviso lo separa de las pendientes perdidas',async()=>{const n=delivery('manual',2,true);await sleep(400);const t=n.get('lienzo-delivery')||'';
 assert(/^2 operaciones pendientes .* al desactivar Lienzo/.test(t)&&/trazo a medias .*a propósito/.test(t),'aviso: '+t);});
test('textos: sin trazo cancelado no se menciona',async()=>{const n=delivery('manual',2,false);await sleep(400);const t=n.get('lienzo-delivery')||'';assert(t&&!/trazo a medias/.test(t),'aviso: '+t);});
test('desactivar a mano sin pérdidas: sin aviso',async()=>{const n=delivery('manual',0);await sleep(400);assert(!n.has('lienzo-delivery'));});
(async()=>{let bad=0;for(const [n,f] of T){try{await f();console.log('  ok   '+n);}catch(err){bad++;console.log('  FALLO '+n+' · '+String(err.message).split('\n')[0]);}}
 console.log(`${T.length-bad}/${T.length} correctas`);process.exit(bad?1:0);})();
