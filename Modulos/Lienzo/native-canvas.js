// GLT Native Canvas: monta el motor del laboratorio (GLTPainter + GLTCanvasProxy + GLTStrokeProtocol) sobre el canvas
// original de Gartic, dentro de su propia interfaz. No es un segundo motor y no modifica ni elimina nodos nativos:
// añade una superposición alineada que se retira por completo al desactivarse.
(()=>{'use strict';
 const STORE='gltNativeCanvas';
 // Tamaños por índice del selector nativo si no se puede medir su indicador (px del canvas de juego). PENDIENTE de medir.
 const SIZE_FALLBACK=[4,8,12,24,40];
 let wanted=false,moduleOn=true,session=null,watch=null;
 const proto=()=>window.GLTStrokeProtocol,proxy=()=>window.GLTCanvasProxy;
 const labOpen=()=>window.GLTCanvasLab?.isOpen?.()===true;
 const target=()=>{const r=window.GLTNativeDOM?.resolve?.();return r?.canvas&&r.root?r:null;};
 const control=(el,root)=>{for(let n=el;n&&n!==root;n=n.parentElement){if(n.matches?.('.tool,button,[role="button"],.pen,.ers,.fil,.dropper,.undo,.redo,.size,.thickness,.color,[data-tool]'))return n;}return null;};
 const kindOf=el=>{const s=String(el.className)+' '+['title','aria-label','data-tool','data-tooltip'].map(k=>el.getAttribute(k)||'').join(' ');
  return /\bundo\b|deshacer/i.test(s)?'undo':/\bredo\b|rehacer/i.test(s)?'redo':/\bers\b|eraser|borrador|goma/i.test(s)?'eraser':/\bfil\b|fill|bucket|cubeta|relleno/i.test(s)?'fill':
   /\bdropper\b|picker|cuentagotas/i.test(s)?'picker':/\bpen\b|brush|pencil|pincel|l[aá]piz/i.test(s)?'brush':/\b(size|thickness)\b/i.test(s)?'size':null;};
 const hex=c=>{const m=String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);if(!m||(m[4]!==undefined&&Number(m[4])<.9))return null;return '#'+[m[1],m[2],m[3]].map(v=>Number(v).toString(16).padStart(2,'0')).join('');};

 function mount(t){
  const native=t.canvas,root=t.root,ac=new AbortController(),on=(o,type,fn,opt={})=>o.addEventListener(type,fn,{...opt,signal:ac.signal});
  const host=document.createElement('div');host.id='glt-native-canvas';host.dataset.state='calibrating';
  host.style.cssText='position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;pointer-events:none;touch-action:none;';
  const mk=cls=>{const c=document.createElement('canvas');c.width=native.width;c.height=native.height;c.className=cls;c.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none;';return c;};
  const surface=mk('glt-native-surface'),preview=mk('glt-native-surface glt-lasso-preview');preview.style.pointerEvents='none';
  const badge=document.createElement('div');badge.className='glt-native-badge';badge.textContent='GLT: dibuja un punto en el lienzo para activar';
  badge.style.cssText='position:absolute;right:6px;bottom:6px;padding:3px 8px;border-radius:8px;font:12px sans-serif;background:rgba(30,40,60,.85);color:#fff;pointer-events:none;';
  host.append(surface,preview,badge);document.documentElement.append(host);
  const painter=new window.GLTPainter(surface);painter.preview=preview;
  // Coordenadas de puntero → píxeles intrínsecos del canvas nativo (independiente del zoom del navegador y del CSS).
  painter.viewport={toCanvas:(x,y)=>{const r=surface.getBoundingClientRect();return {x:(x-r.left)*surface.width/r.width,y:(y-r.top)*surface.height/r.height};}};
  const align=()=>{if(!native.isConnected)return release('canvas nativo retirado');const r=native.getBoundingClientRect();Object.assign(host.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});};
  const ro=new ResizeObserver(align);ro.observe(native);on(window,'resize',align);on(window,'scroll',align,{capture:true});
  const mo=new MutationObserver(()=>{if(!native.isConnected||native.closest('.ready'))release('ronda terminada');});mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  // Importa lo ya visible en el canvas nativo (incluido el punto de calibración) para que la superposición no lo oculte.
  const importNative=()=>{const ctx=painter.ctx;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,surface.width,surface.height);
   for(const c of [...(native.parentElement?.querySelectorAll('canvas')||[native])].filter(c=>c.width===native.width&&c.height===native.height&&!c.closest('#glt-native-canvas')))try{ctx.drawImage(c,0,0);}catch{}ctx.restore();};
  // Calibración: GLT solo puede emitir tras observar una trama nativa del turno actual (ws-protocol-main.js:201-209).
  const capturedAtMount=proto()?.status?.()?.captured??0;let active=false;
  const activate=()=>{if(active)return;active=true;importNative();proto()?.setSpace?.(surface.width,surface.height);proxy()?.setMirrorEnabled?.(true);
   host.style.pointerEvents='auto';host.dataset.state='active';badge.textContent='GLT Native Canvas';setTimeout(()=>{if(session?.host===host)badge.hidden=true;},2500);};
  const unsub=proto()?.subscribe?.(st=>{if(!active&&st?.observed&&st.socketOpen&&(st.captured??0)>capturedAtMount)activate();});
  // Controles nativos: la herramienta se aplica al motor GLT y el clic sigue su curso (la interfaz original refleja la
  // selección). Deshacer y rehacer se desvían al historial único de GLT: el cliente nativo no conoce esos trazos.
  on(root,'click',e=>{if(!active)return;const el=control(e.target,root);if(!el)return;const k=kindOf(el);
   if(k==='undo'||k==='redo'){e.preventDefault();e.stopImmediatePropagation();painter[k]();return;}
   if(k==='brush'||k==='eraser'||k==='fill'||k==='picker'){painter.setTool(k);return;}
   if(k==='size'){const items=[...el.parentElement.children].filter(c=>kindOf(c)==='size');const i=items.indexOf(el);const dot=el.firstElementChild||el;const r=dot.getBoundingClientRect(),s=native.getBoundingClientRect();
    const measured=Math.max(r.width,r.height)*native.width/(s.width||native.width);painter.setSize(measured>0&&measured<200&&dot!==el?measured:SIZE_FALLBACK[Math.max(0,Math.min(4,i))]);return;}},{capture:true});
  // Paleta: un clic sobre una muestra de color opaca y pequeña fija el color del pincel GLT.
  on(root,'click',e=>{if(!active)return;for(let n=e.target,d=0;n&&n!==root&&d<3;n=n.parentElement,d++){if(n.tagName==='CANVAS')return;const r=n.getBoundingClientRect();const c=hex(getComputedStyle(n).backgroundColor);
   if(c&&r.width<=64&&r.height<=64&&[...(n.parentElement?.children||[])].filter(s=>hex(getComputedStyle(s).backgroundColor)).length>=6){painter.setColor(c);if(painter.tool==='eraser')painter.setTool('brush');return;}}},{capture:true});
  align();
  const s={host,surface,painter,isActive:()=>active,dispose(){try{painter.finishActive(false);}catch{}painter.dispose?.();ac.abort();ro.disconnect();mo.disconnect();try{unsub?.();}catch{}host.remove();
   if(active){proto()?.setSpace?.(800,480);}}};
  return s;
 }
 function release(reason){if(!session)return;const s=session;session=null;s.dispose();window.dispatchEvent(new CustomEvent('glt:native-canvas',{detail:{active:false,reason}}));}
 // Montaje: cuando el modo está activo, Lienzo habilitado y el laboratorio flotante cerrado, en cuanto exista un canvas nativo.
 let scheduled=false;
 function tick(){scheduled=false;if(!wanted||!moduleOn||labOpen()){release('modo desactivado');return;}if(session)return;const t=target();if(!t)return;
  session=mount(t);window.dispatchEvent(new CustomEvent('glt:native-canvas',{detail:{active:true}}));}
 const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(tick);}};
 function setWatching(on){if(on&&!watch){watch=new MutationObserver(schedule);watch.observe(document.documentElement,{childList:true,subtree:true});schedule();}
  else if(!on&&watch){watch.disconnect();watch=null;release('modo desactivado');}}
 function setWanted(v,persist=true){wanted=!!v;if(persist)try{chrome.storage.local.set({[STORE]:wanted});}catch{}setWatching(wanted&&moduleOn);syncToggle();}
 // Acciones de atajos (canvas-shortcuts.js) mientras el lienzo nativo está activo.
 function execute(action){const p=session?.isActive()?session.painter:null;if(!p)return false;
  if(['brush','eraser','picker','fill','lasso'].includes(action)){window.GLTCanvasTools?.execute?.(action);return p.setTool(action);}
  if(action==='undo')return p.undo();if(action==='redo')return p.redo();
  if(action==='smaller'||action==='larger'){p.setSize(p.size*(action==='smaller'?.8:1.25));return true;}
  if(/^size[1-5]$/.test(action)){p.setSize(SIZE_FALLBACK[Number(action.at(-1))-1]);return true;}return false;}
 // Control discreto en la sección de ajustes del lienzo del Core.
 let toggle=null;function syncToggle(){if(toggle)toggle.checked=wanted;}
 function mountToggle(){const h=document.getElementById('glt-canvas-module-settings');if(!h||!moduleOn||h.querySelector('#glt-native-canvas-toggle'))return;
  const label=document.createElement('label');label.id='glt-native-canvas-toggle-row';toggle=document.createElement('input');toggle.type='checkbox';toggle.id='glt-native-canvas-toggle';toggle.checked=wanted;
  toggle.addEventListener('change',()=>setWanted(toggle.checked));label.append(toggle,' GLT Native Canvas (dibujar en el lienzo original)');h.append(label);}
 const settingsObserver=new MutationObserver(mountToggle);
 function setModule(on){moduleOn=on;if(on){settingsObserver.observe(document.documentElement,{childList:true,subtree:true});mountToggle();setWatching(wanted);}
  else{settingsObserver.disconnect();setWatching(false);document.getElementById('glt-native-canvas-toggle-row')?.remove();toggle=null;}}
 window.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 try{chrome.storage.local.get([STORE,'glt:module:Lienzo:config'],d=>{if(d?.['glt:module:Lienzo:config']?.enabled===false)setModule(false);setWanted(d?.[STORE]===true,false);});}catch{}
 setModule(true);
 window.GLTNativeCanvas=Object.freeze({get active(){return !!session?.isActive()},get mounted(){return !!session},setEnabled:v=>setWanted(v),release:()=>release('laboratorio abierto'),execute,
  diagnostics:()=>({wanted,moduleOn,mounted:!!session,active:!!session?.isActive(),size:session?[session.surface.width,session.surface.height]:null,tool:session?.painter.tool??null,brushSize:session?.painter.size??null,color:session?.painter.color??null})});
})();
