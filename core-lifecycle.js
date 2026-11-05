// Core · Ciclo de vida de módulos: orquesta cuándo se carga, activa, desactiva y descarga cada módulo; no conoce su lógica.
// En Manifest V3 un script inyectado no se puede retirar: «descargar» significa dejarlo inactivo y sin recursos.
// Diseño: docs/architecture/MODULE_LIFECYCLE.md.
(()=>{'use strict';
 if(window.GLTLifecycle)return;
 const STEP_MS=10000,HISTORY=50;
 // Ámbito de recursos de una fase. Todo lo que el módulo adquiere se registra aquí y se libera en orden inverso; un fallo
 // liberando un recurso se anota y no impide liberar los demás. Solo se toca lo registrado: nunca recursos ajenos.
 function createScope(){
  const ac=new AbortController(),items=new Set();let released=false;
  // Se comprueba antes de adquirir el recurso: una llamada tardía no debe dejar nada vivo.
  const open=()=>{if(released)throw Error('ámbito liberado');};
  const track=(kind,undo)=>{open();const it={kind,undo};items.add(it);return it;};
  const drop=it=>items.delete(it);
  const res={
   get signal(){return ac.signal;},
   listen(target,type,fn,opts={}){const o=typeof opts==='boolean'?{capture:opts}:opts;track('listener',()=>target.removeEventListener(type,fn,o));target.addEventListener(type,fn,{...o,signal:ac.signal});},
   bus(type,fn,target=window.GLTCore?.events){res.listen(target,type,fn);},
   observe(observer,...args){track('observer',()=>observer.disconnect());if(args.length)observer.observe(...args);return observer;},
   timeout(fn,ms){open();let it=null;const h=setTimeout(()=>{drop(it);fn();},ms);it=track('timer',()=>clearTimeout(h));return h;},
   interval(fn,ms){open();const h=setInterval(fn,ms);const it=track('timer',()=>clearInterval(h));return {clear(){clearInterval(h);drop(it);}};},
   raf(fn){open();let it=null;const h=requestAnimationFrame(t=>{drop(it);fn(t);});it=track('frame',()=>cancelAnimationFrame(h));return h;},
   node(el){track('node',()=>el.remove());return el;},
   style(el){track('style',()=>el.remove());return el;},
   objectUrl(blob){open();const url=URL.createObjectURL(blob);const it=track('url',()=>URL.revokeObjectURL(url));return {url,revoke(){URL.revokeObjectURL(url);drop(it);}};},
   abortable(){open();const c=new AbortController();track('task',()=>c.abort());return c;},
   port(p){track('port',()=>p.disconnect());return p;},
   restore(fn){track('restore',fn);},
   release(fn){track('release',fn);},
  };
  return {res,abort(){ac.abort();},get released(){return released;},
   counts(){const c={};for(const it of items)c[it.kind]=(c[it.kind]||0)+1;return c;},
   async releaseAll(){if(released)return [];released=true;const failures=[];ac.abort();
    for(const it of [...items].reverse()){items.delete(it);try{await it.undo();}catch(e){failures.push(it.kind+': '+String(e?.message||e).slice(0,120));}}
    return failures;}};
 }
 function createManager({log=()=>{},emit=()=>{},persist=async()=>{},alive=()=>true,onInvalid=()=>{},now=()=>Date.now(),stepMs=STEP_MS}={}){
  const mods=new Map();let invalidated=null;
  const get=id=>{const r=mods.get(id);if(!r)throw Error('Módulo no definido: '+id);return r;};
  function setState(r,state,why=''){const from=r.state;r.state=state;const t={at:now(),from,to:state,why:String(why).slice(0,160)};r.last=t;r.history.push(t);if(r.history.length>HISTORY)r.history.shift();
   try{emit({id:r.id,state,from,why:t.why});}catch{}}
  // Una fase con tiempo límite. Si vence, el paso se da por fallido: lo que termine después queda fuera de su generación.
  function run(fn,ctx){let timer;return Promise.race([Promise.resolve().then(()=>fn?.(ctx)),new Promise((_,ko)=>{timer=setTimeout(()=>ko(Error('tiempo límite')),stepMs);})]).finally(()=>clearTimeout(timer));}
  const context=(r,scope)=>{const generation=r.generation;return {id:r.id,generation,res:scope.res,signal:scope.res.signal,isCurrent:()=>generation===r.generation&&!scope.released,log:m=>log('info',r.id,m)};};
  async function finish(r,scope){if(!scope)return;const failures=await scope.releaseAll();if(failures.length){r.cleanupFailures=failures;log('warn',r.id,'Limpieza incompleta: '+failures.join('; '));}}
  async function doLoad(r){setState(r,'LOADING');const scope=r.loadScope=createScope();
   try{await run(r.spec.load,context(r,scope));setState(r,'LOADED');}
   catch(e){await finish(r,scope);r.loadScope=null;fail(r,e);}}
  async function doEnable(r){setState(r,'ENABLING');r.generation++;const scope=r.enableScope=createScope();
   try{await run(r.spec.enable,context(r,scope));setState(r,'ACTIVE');}
   catch(e){const cancelled=!r.desired||scope.res.signal.aborted;await finish(r,scope);r.enableScope=null;if(cancelled)setState(r,'LOADED','activación cancelada');else fail(r,e);}}
  async function doDisable(r,why){setState(r,'DISABLING',why);r.quiesced=false;const scope=r.enableScope;r.generation++;let error=null;
   try{await run(r.spec.disable,context(r,scope));}catch(e){error=e;}
   await finish(r,scope);r.enableScope=null;if(error)fail(r,error);else setState(r,'LOADED',why);}
  async function doUnload(r){setState(r,'UNLOADING');const scope=r.loadScope;let error=null;
   try{await run(r.spec.unload,context(r,scope));}catch(e){error=e;}
   await finish(r,scope);r.loadScope=null;if(error)fail(r,error);else setState(r,'UNLOADED');}
  function fail(r,e){r.error=String(e?.message||e).slice(0,200);setState(r,'ERROR',r.error);log('error',r.id,r.error);}
  // Persigue el estado deseado, una operación cada vez. Pedir lo mismo no hace nada; con cambios rápidos solo cuenta el último.
  function settle(r){if(r.running)return r.running;
   // La primera espera garantiza que r.running quede asignado antes de que el finally lo limpie.
   r.running=(async()=>{await null;try{for(;;){const {state,desired,unload,restart}=r;
      if(state==='ERROR'||(r.pendingSets>0&&!invalidated))break;
      if(restart&&state==='ACTIVE'){r.restart=false;await doDisable(r,'reinicio');continue;}
      if(desired&&state==='UNLOADED'){await doLoad(r);continue;}
      if(desired&&state==='LOADED'){r.restart=false;await doEnable(r);continue;}
      if(!desired&&state==='ACTIVE'){await doDisable(r,invalidated||'desactivado');continue;}
      if(unload&&!desired&&state==='LOADED'){r.unload=false;await doUnload(r);continue;}
      break;}}finally{r.running=null;}})();
   return r.running;}
  // Preparación reversible opcional. La escritura y su reconciliación comparten una cola por módulo;
  // la intención puede cambiar mientras se guarda, pero ninguna desactivación se confirma con escrituras pendientes.
  function resolveTransaction(r,mode,reason){const t=r.transaction;if(!t)return;
   t.phase=mode==='commit'?'COMMITTING_DISABLE':mode==='rollback'?'ROLLING_BACK':'SESSION_ENDED';
   t.handle?.[mode]?.({requestId:t.requestId,reason});r.transaction=null;r.quiesced=false;}
  async function transactionalSet(r,on,save,{restart=false,unload=false}={}){
   const ticket=++r.ticket,retry=save&&on&&r.state==='ERROR';let saveFailed=false;r.desired=on;
   if(!on&&r.state==='ENABLING')r.enableScope?.abort();
   if(!on&&(r.state==='ACTIVE'||r.state==='ENABLING')&&!r.transaction){
    try{r.transaction={requestId:ticket,phase:'PREPARING_DISABLE',persistence:save?'pending':'not-requested',handle:r.spec.prepareDisable({requestId:ticket})};r.transaction.phase='WAITING_STORAGE';}
    catch(e){fail(r,e);return {...api.status(r.id),saveFailed:false};}}
   r.pendingSets++;
   const job=r.saving.then(async()=>{
    try{if(save)await persist(r.id,on,r.spec.alsoSave?.(on));r.saved=on;}
    catch(e){saveFailed=true;log('warn',r.id,'No se pudo guardar el cambio: '+String(e?.message||e).slice(0,120));
     if(!api.checkContext()&&!invalidated&&ticket===r.ticket)r.desired=r.saved??!on;}
    finally{r.pendingSets--;}
    if(restart&&ticket===r.ticket&&!invalidated)r.restart=true;
    if(unload&&ticket===r.ticket)r.unload=true;
    if(!r.pendingSets){let resolutionFailed=false;
     try{if(invalidated)resolveTransaction(r,'abandon','context-lost');
      else resolveTransaction(r,r.desired?'rollback':'commit',saveFailed?'save-failed':r.desired?'superseded':'saved');}
     catch(e){resolutionFailed=true;fail(r,e);}
     if(!invalidated&&retry&&!saveFailed&&!resolutionFailed&&r.state==='ERROR'){r.error=null;r.cleanupFailures=[];setState(r,r.loadScope?'LOADED':'UNLOADED','reintento');}
     if(!invalidated)await settle(r);
    }
   });
   r.saving=job.catch(e=>{fail(r,e);});await r.saving;
   while(r.pendingSets)await r.saving;
   if(!invalidated)await settle(r);
   return {...api.status(r.id),saveFailed};
  }
  const api={
   define(spec){if(!spec||typeof spec.id!=='string'||!spec.id)throw Error('Módulo inválido');if(mods.has(spec.id))return api.status(spec.id);
    mods.set(spec.id,{id:spec.id,spec,state:'UNLOADED',desired:false,unload:false,restart:false,quiesced:false,transaction:null,pendingSets:0,saved:undefined,saving:Promise.resolve(),ticket:0,generation:0,loadScope:null,enableScope:null,error:null,cleanupFailures:[],last:null,history:[],running:null});return api.status(spec.id);},
   // persist=true cuando lo pide el usuario; el arranque aplica lo guardado sin volver a escribirlo.
   async set(id,on,{persist:save=false}={}){const r=get(id);api.checkContext();if(invalidated)return api.status(id);on=!!on;
    if(r.spec.prepareDisable)return transactionalSet(r,on,save);
    const ticket=++r.ticket;let saveFailed=false;
    if(r.desired!==on){r.desired=on;if(!on&&r.state==='ENABLING')r.enableScope?.abort();
     // Corte inmediato, sin esperar a guardar ni a la cola de operaciones. Si se anula antes de desactivar, hay que rehacer la activación.
     if(!on&&r.state==='ACTIVE'&&r.spec.quiesce){r.quiesced=true;try{r.spec.quiesce();}catch(e){log('error',r.id,String(e?.message||e).slice(0,200));}}
     if(on&&r.quiesced&&r.state==='ACTIVE')r.restart=true;}
    if(!save)r.saved=on;
    // Si no se puede guardar, el módulo vuelve a lo guardado: interruptor, módulo y configuración deben decir lo mismo.
    // Los guardados van de uno en uno y en orden. Solo revierte la orden más reciente: cualquier petición posterior (set, restart
    // o unload) deja obsoleta la reversión. El corte de quiesce() se deshace con un reinicio del módulo.
    else try{const job=r.saving.then(()=>persist(id,on,r.spec.alsoSave?.(on)));r.saving=job.catch(()=>{});await job;r.saved=on;}catch(e){saveFailed=true;log('warn',r.id,'No se pudo guardar el cambio: '+String(e?.message||e).slice(0,120));
     // Si el contexto murió justo ahora, ya no se reactiva nada: lo cortado termina de desactivarse.
     if(api.checkContext()||invalidated){if(on)r.desired=false;}
     else if(ticket===r.ticket){r.desired=r.saved??!on;if(r.desired&&r.quiesced&&r.state==='ACTIVE')r.restart=true;}}
    // Volver a activar a petición del usuario también saca del estado ERROR.
    if(save&&!saveFailed&&on&&r.state==='ERROR'){r.error=null;r.cleanupFailures=[];setState(r,r.loadScope?'LOADED':'UNLOADED','reintento');}
    await settle(r);return {...api.status(id),saveFailed};},
   // Reinicio de un módulo: solo a petición, sin bucles automáticos. También saca del estado ERROR.
   async restart(id){const r=get(id);api.checkContext();if(invalidated)return api.status(id);if(r.pendingSets&&r.spec.prepareDisable)return transactionalSet(r,true,false,{restart:true});r.ticket++;r.desired=true;r.cleanupFailures=[];
    if(r.state==='ERROR'){r.error=null;setState(r,r.loadScope?'LOADED':'UNLOADED','reintento');}else r.restart=true;await settle(r);return api.status(id);},
   async unload(id){const r=get(id);if(r.pendingSets&&r.spec.prepareDisable)return transactionalSet(r,false,false,{unload:true});r.ticket++;r.desired=false;r.unload=true;await settle(r);return api.status(id);},
   // Extensión recargada: esta página ya no puede hablar con la extensión. Nada vuelve a activarse ni se escribe, y cada
   // módulo decide con contextLost cómo termina: 'stop' (por defecto) al momento, 'drain' al acabar lo que tenga en curso
   // y 'keep' si no depende de la extensión, hasta que se recargue la página.
   checkContext(){if(invalidated||alive())return false;invalidated='contexto de la extensión invalidado';log('warn','Core','Extensión recargada: hace falta recargar la página de Gartic');
    for(const r of mods.values()){try{resolveTransaction(r,'abandon','context-lost');}catch(e){log('error',r.id,String(e?.message||e).slice(0,120));}const how=r.spec.contextLost||'stop',stop=()=>{r.desired=false;settle(r);};if(how==='keep')continue;
     if(how==='drain'&&r.state==='ACTIVE'&&r.spec.drain){try{r.spec.drain(stop);}catch(e){log('error',r.id,String(e?.message||e).slice(0,200));stop();}}else stop();}
    try{onInvalid();}catch{}return true;},
   get invalidated(){return invalidated;},
   whenIdle:async id=>{const r=get(id);while(r.pendingSets)await r.saving;await r.running;},
   // Riesgo de desactivar ahora, declarado por el módulo: none, round, stroke o unknown. Core solo lo muestra; si no se puede saber, no se supone seguro.
   guard(id){const r=get(id),text=l=>r.spec.guardText?.[l]||'';if(!r.spec.guard||r.state==='LOADED'||r.state==='UNLOADED')return {level:'none',text:text('none')};
    if(r.state!=='ACTIVE')return {level:'unknown',text:text('unknown')};
    let level='unknown';try{const g=r.spec.guard();if(['none','round','stroke','unknown'].includes(g))level=g;}catch{}return {level,text:text(level)};},
   status(id){const r=get(id);let detail=null;try{detail=r.spec.status?.()??null;}catch{detail={phase:'error de estado'};}
    return {id,title:r.spec.title||id,transition:r.transaction?{requestId:r.transaction.requestId,phase:r.transaction.phase,persistence:r.transaction.persistence}:null,state:r.state,desired:r.desired,generation:r.generation,error:r.error,cleanupFailures:[...r.cleanupFailures],last:r.last,detail,resources:{load:r.loadScope?.counts()||{},enable:r.enableScope?.counts()||{}}};},
   list:()=>[...mods.keys()].map(api.status),
   diagnostics:()=>({invalidated,modules:[...mods.values()].map(r=>({...api.status(r.id),history:r.history.slice()}))}),
  };
  return Object.freeze(api);
 }
 const Core=window.GLTCore;
 // Solo se fusiona «enabled»: el resto de la configuración del módulo se conserva.
 const persist=async(id,enabled,also)=>{const key='glt:module:'+id+':config',d=await chrome.storage.local.get(key);await chrome.storage.local.set({...also,[key]:{...(d[key]&&typeof d[key]==='object'?d[key]:{}),enabled}});};
 // No promete que se pueda terminar el dibujo: desde una pestaña huérfana no se sabe qué llega al servidor.
 const CONTEXT_NOTICE='GLT perdió el contexto de la extensión y algunas funciones pueden dejar de funcionar. Los trazos pendientes podrían no sincronizarse, y finalizar la ronda no garantiza que se hayan enviado todos. Recarga Gartic cuando sea seguro hacerlo.';
 const contextWatch=new AbortController();
 const manager=createManager({log:(level,mod,msg)=>Core?.log(level,mod,msg),emit:d=>Core?.events.dispatchEvent(new CustomEvent('glt:module-lifecycle',{detail:d})),persist,alive:()=>{try{return !!chrome.runtime?.id;}catch{return false;}},
  onInvalid(){contextWatch.abort();Core?.ui.notice('context',CONTEXT_NOTICE);Core?.events.dispatchEvent(new CustomEvent('glt:context-lost'));}});
 // Chrome no avisa a la página de que la extensión se recargó. Se comprueba al volver a la pestaña y al usarla, sin temporizadores.
 const checkContext=()=>manager.checkContext();
 for(const type of ['pointerdown','keydown','focus','pageshow'])window.addEventListener(type,checkContext,{capture:true,passive:true,signal:contextWatch.signal});
 document.addEventListener('visibilitychange',checkContext,{signal:contextWatch.signal});
 Object.defineProperty(window,'GLTLifecycle',{value:Object.freeze({...manager,get invalidated(){return manager.invalidated;},contextNotice:CONTEXT_NOTICE,createManager,createScope}),configurable:false,writable:false});
})();
