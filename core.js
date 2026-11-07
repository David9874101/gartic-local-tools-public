// Core de Gartic Local Tools: servicios compartidos, sin modificar el lienzo.
(() => {
'use strict';
if (window.GLTCore) return;
const registry=new Map(),memoryLogs=[];
// Bus privado de los eventos internos de GLT. Vive en el mundo aislado: los scripts de la página no pueden escucharlo
// ni emitir en él, a diferencia de window/document, que se comparten con la página.
const events=new EventTarget();
const safeName=n=>/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(n);
// Nombres que eligen los usuarios o llegan de importaciones (paletas, conjuntos…): nunca claves que alteren prototipos ni
// caracteres de control. Los diccionarios de esos nombres se crean sin prototipo (Object.create(null)).
const RESERVED_KEYS=new Set(['__proto__','constructor','prototype']);
const safeKey=(k,max=64)=>typeof k==='string'&&k.length>0&&k.length<=max&&!RESERVED_KEYS.has(k)&&!/[\u0000-\u001f\u007f]/.test(k);
const copy=v=>structuredClone(v);
function log(level,module,message){
 const event={time:new Date().toLocaleTimeString(),level,module,message:String(message)};
 memoryLogs.push(event);if(memoryLogs.length>300)memoryLogs.shift();
 if(logView){const line=document.createElement('div');line.className='glt-core-log-'+level;line.textContent=`${event.time} [${module}] ${event.message}`;logView.append(line);while(logView.children.length>150)logView.firstElementChild.remove();logView.scrollTop=logView.scrollHeight;}
 events.dispatchEvent(new CustomEvent('glt:log',{detail:event}));return event;
}
let logView=null;
// El Core publica los mismos tokens visuales para ventanas fuera de #glt-root.
const visualTokens=['bg','surface','bar','accent','accent-text','edge','text','muted','canvas','tile'];
function syncTheme(){
 const source=document.getElementById('glt-root');if(!source)return;
 const computed=getComputedStyle(source);
 for(const token of visualTokens){
  const value=computed.getPropertyValue('--glt-'+token).trim();
  if(value)document.documentElement.style.setProperty('--glt-'+token,value);
 }
 document.documentElement.dataset.gltTheme=source.dataset.gltTheme||'gartic';
}
events.addEventListener('glt:theme-change',syncTheme);
function createWindow({id,title,parent=document.documentElement,tag='section',className='',hidden=true}={}){
 if(!id||!/^glt-[a-z0-9-]+$/.test(id))throw Error('ID de ventana inválido');
 let el=document.getElementById(id);if(el)return el;
 el=document.createElement(tag);el.id=id;el.className=['glt-core-window',className].filter(Boolean).join(' ');el.setAttribute('aria-label',title||id);el.hidden=hidden;syncTheme();
 const header=document.createElement('header');header.className='glt-core-window-head';
 const heading=document.createElement('strong');heading.textContent=title||id;
 const close=document.createElement('button');close.type='button';close.textContent='×';close.title='Cerrar';close.addEventListener('click',()=>el.hidden=true);
 header.append(heading,close);el.append(header);parent.append(el);return el;
}
// Aviso no bloqueante: una sola fila por clave, sin capturar la entrada salvo sus botones. Sin texto, se retira.
// action={label,run} añade un botón que ejecuta run una sola vez; cada llamada sin action lo quita.
let regionAvisos=null;
function notice(key,text,{level='warn',action=null}={}){
 let box=document.getElementById('glt-notices'),row=box?[...box.children].find(x=>x.dataset.key===key):null;
 if(!text){row?.remove();if(box&&!box.children.length){box.remove();regionAvisos?.();regionAvisos=null;}return;}
 if(!box){box=document.createElement('div');box.id='glt-notices';syncTheme();document.documentElement.append(box);}
 // Región protegida transitoria del gestor de ventanas: se evita al colocar; crítica solo mientras haya un aviso con acción.
 if(!regionAvisos&&window.GLTCore?.windows){const b=box;regionAvisos=window.GLTCore.windows.protect('core:avisos',{owner:'Core',transitoria:true,critical:()=>!!b.querySelector('.glt-notice-action'),rects:()=>b.isConnected&&b.getClientRects().length?[b.getBoundingClientRect()]:[]});}
 if(!row){row=document.createElement('div');row.dataset.key=key;row.setAttribute('role','alert');
  const body=document.createElement('span'),close=document.createElement('button');close.type='button';close.textContent='×';close.title='Cerrar aviso';close.setAttribute('aria-label','Cerrar aviso');close.addEventListener('click',()=>notice(key,null));row.append(body,close);box.append(row);}
 row.className='glt-notice glt-notice-'+(level==='error'?'error':'warn');row.firstChild.textContent=text;
 let act=row.querySelector('.glt-notice-action');
 if(!action||typeof action.run!=='function'){act?.remove();return;}
 if(!act){act=document.createElement('button');act.type='button';act.className='glt-notice-action';row.insertBefore(act,row.lastChild);}
 act.textContent=String(action.label||'Aceptar').slice(0,40);act.onclick=()=>{act.onclick=null;act.disabled=true;try{action.run();}catch(e){log('error','Core','Acción de aviso: '+String(e?.message||e).slice(0,120));}};
}
function registerModule(name,{defaults={},start=()=>{},stop=()=>{}}={}){
 if(!safeName(name))throw Error('Nombre de módulo inválido');if(registry.has(name))return registry.get(name);
 const key='glt:module:'+name+':config';let state=copy(defaults);
 const service={name,get config(){return copy(state)},
 async load(){try{const x=await chrome.storage.local.get(key);if(x[key]&&typeof x[key]==='object'&&!Array.isArray(x[key]))state={...state,...x[key]};}catch(e){log('error',name,'No se pudo leer configuración: '+e.message);}return copy(state)},
 async update(patch){if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Configuración inválida');state={...state,...copy(patch)};
 // El interruptor del módulo lo escribe el administrador: la copia en memoria puede estar obsoleta y no debe pisarlo.
 if(!('enabled' in patch)){const x=await chrome.storage.local.get(key);if(typeof x[key]?.enabled==='boolean')state.enabled=x[key].enabled;}
 await chrome.storage.local.set({[key]:state});log('info',name,'Configuración guardada');return copy(state)},
 log:(msg,level='info')=>log(level,name,msg),createWindow:opts=>createWindow(opts),
 async start(){await service.load();await start(service);log('info',name,'Módulo iniciado')},async stop(){await stop(service);log('info',name,'Módulo detenido')}
 };registry.set(name,service);return service;
}
// Gestor único de posiciones físicas (mouse y Windows Ink). No mueve el cursor del SO.
// No intercepta ni transforma eventos que Gartic usa para dibujar.
const pointerState={mouse:null,pen:null,touch:null,active:null,zone:null};
const POINTER_FRESH_MS=5000;
function zoneFor(node){
 if(node?.closest?.('#glt-viewer'))return 'referencias';
 if(node?.closest?.('.drawingContainer,.draw'))return 'lienzo';
 return null;
}
function rememberPointer(e){
 const kind=e.pointerType;
 if(!['mouse','pen','touch'].includes(kind)||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
 const zone=zoneFor(e.target);if(!zone)return;
 const time=performance.now();
 pointerState[kind]={x:e.clientX,y:e.clientY,time,zone,id:e.pointerId};
 // Windows Ink puede generar un movimiento de mouse sintético justo tras el lápiz.
 // Esa notificación no debe cambiar el dispositivo activo.
 const recentPen=pointerState.pen&&time-pointerState.pen.time<850;
 if(kind!=='mouse'||!recentPen||e.type==='pointerdown'){
  pointerState.active=kind;pointerState.zone=zone;
 }
}
for(const type of ['pointerover','pointerdown','pointermove','pointerrawupdate'])
 document.addEventListener(type,rememberPointer,{capture:true,passive:true});
function pointFor(zone,rect,fallback){
 const now=performance.now();
 const inside=p=>p&&p.zone===zone&&now-p.time<POINTER_FRESH_MS&&
  (!rect||(p.x>=rect.left&&p.x<=rect.right&&p.y>=rect.top&&p.y<=rect.bottom));
 const pen=pointerState.pen, mouse=pointerState.mouse;
 // La última interacción de lápiz en esta zona prevalece sobre el mouse fantasma.
 if(inside(pen)&&(!inside(mouse)||pen.time>=mouse.time-850))return {x:pen.x,y:pen.y,type:'pen'};
 const active=pointerState[pointerState.active];
 if(inside(active))return {x:active.x,y:active.y,type:pointerState.active};
 if(inside(mouse))return {x:mouse.x,y:mouse.y,type:'mouse'};
 if(inside(pen))return {x:pen.x,y:pen.y,type:'pen'};
 return fallback?{x:fallback.x,y:fallback.y,type:'event'}:null;
}
// El zoom nativo conserva sus WheelEvent de confianza. No emitir eventos sintéticos:
// TourBox y Windows Ink pueden estar en posiciones distintas y Gartic puede ignorar eventos artificiales.
const pointer={get:(zone,rect,fallback)=>pointFor(zone,rect,fallback),
 last:(kind)=>pointerState[kind]?{...pointerState[kind]}:null,
 active:()=>pointerState.active,
 resetZone(zone){for(const kind of ['pen','mouse','touch'])if(pointerState[kind]?.zone===zone)pointerState[kind]=null;
  if(pointerState.zone===zone){pointerState.zone=null;pointerState.active=null;}}
};
const Core={registerModule,modules:registry,pointer,log,events,safeKey,ui:{createWindow,syncTheme,notice},get lifecycle(){return window.GLTLifecycle;},
 config:{get:async(name)=>{const m=registry.get(name);if(!m)throw Error('Módulo no registrado');return m.load()},set:async(name,patch)=>{const m=registry.get(name);if(!m)throw Error('Módulo no registrado');return m.update(patch)}},
 console:{events:()=>copy(memoryLogs),attach(element){logView=element;for(const e of memoryLogs){const row=document.createElement('div');row.textContent=`${e.time} [${e.module}] ${e.message}`;logView.append(row);}},clear(){memoryLogs.length=0;if(logView)logView.replaceChildren();}}
};Object.defineProperty(window,'GLTCore',{value:Core,configurable:false,writable:false});
log('info','Core','Servicios centrales disponibles');
})();
