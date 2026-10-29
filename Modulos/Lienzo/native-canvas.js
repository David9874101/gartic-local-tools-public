// GLT Native Canvas: el motor del laboratorio (GLTPainter + GLTCanvasProxy + GLTStrokeProtocol + GLTLabViewport) montado
// sobre la superficie de dibujo original de Gartic. La interfaz nativa es la fuente de verdad (herramienta, grosor,
// opacidad, color); GLT solo añade una superposición que se retira por completo. No modifica nodos nativos.
// Estructura nativa verificada en el bundle de Gartic (REA): button.tool.<icono> con .sel, .thickness (4/12/20/28/36),
// .bxopacity input[type=range] 1–10, .colors .color con .sel; la entrada nativa escucha mousedown en .drawingContainer.
(()=>{'use strict';
 const STORE='gltNativeCanvas';
 const THICKNESS=[4,12,20,28,36];
 const GAME_SIZES=['1516x848','848x848','1272x848'];
 const ICONS={pen:'brush',ers:'eraser',fil:'fill',dropper:'picker',lin:3,reb:4,ellb:5,rec:6,ell:7};
 const UNSUPPORTED={note:'Notas'};
 const STATES=['INACTIVE','WAITING','READY','ACTIVE','ERROR','DISPOSING'];
 let state='INACTIVE',reason='',wanted=false,moduleOn=true,session=null,watch=null,scheduled=false,errors=0,readyTries=0;
 const READY_LIMIT=40; // 40 × 250 ms: sin contexto de ronda en 10 s → ERROR y Gartic sigue con su lienzo original.
 // Funciones complementarias (native-extras.js): se montan con cada sesión y se liberan con ella.
 const features=[];
 function mountFeature(s,f){try{const off=f.mount(s.api);if(typeof off==='function')s.features.push(off);}catch(err){console.warn('GLT Native Canvas: función '+(f.id||'?')+' no montada',err);}}
 const proto=()=>window.GLTStrokeProtocol,proxy=()=>window.GLTCanvasProxy;
 const labOpen=()=>window.GLTCanvasLab?.isOpen?.()===true;
 const own=el=>!!el?.closest?.('#glt-native-canvas,#glt-painter-lab,#glt-root');
 const setState=(s,why='')=>{if(!STATES.includes(s))return;if(s!==state||why!==reason){state=s;reason=why;window.dispatchEvent(new CustomEvent('glt:native-canvas',{detail:{state,reason}}));}};
 const hex=c=>{const m=String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);if(!m||(m[4]!==undefined&&Number(m[4])<.9))return null;return '#'+[m[1],m[2],m[3]].map(v=>Number(v).toString(16).padStart(2,'0')).join('').toUpperCase();};

 // Superficie de dibujo activa: .drawingContainer sin .ready (Gartic la marca .ready al terminar o desactivarse).
 function surfaceTarget(){
  // Primer contenedor visible con capas de canvas (un contenedor vacío no es una superficie de dibujo).
  const container=[...document.querySelectorAll('.drawingContainer:not(.ready)')].find(c=>!own(c)&&c.getClientRects().length&&c.querySelector('canvas'));
  if(!container)return null;
  const layers=[...container.querySelectorAll('canvas')].filter(c=>!own(c));
  // Las capas de dibujo comparten el tamaño del juego; cursor y rejilla tienen el doble del tamaño CSS.
  const main=layers.find(c=>GAME_SIZES.includes(c.width+'x'+c.height))||layers.sort((a,b)=>b.width*b.height-a.width*a.height)[0];
  return main?{container,main,layers}:null;}
 const protocolReady=()=>{const s=proto()?.status?.();return !!(s?.observed&&s.socketOpen);};

 // GLTLabViewport reutilizado: el lienzo conserva su tamaño intrínseco y la escala base lo ajusta a la superficie nativa.
 function makeViewport(stage,surface){
  const Base=window.GLTLabViewport;
  class NativeViewport extends Base{
   fit(rect){const base=rect.width/this.canvas.width||1,atBase=!this.touched;this.base=base;this.minZoom=base;
    Object.assign(this.canvas.style,{left:(this.viewport.clientWidth-this.canvas.width)/2+'px',top:(this.viewport.clientHeight-this.canvas.height)/2+'px'});
    const p=this.canvas.nextElementSibling;if(p?.classList.contains('glt-lasso-preview'))Object.assign(p.style,{left:this.canvas.style.left,top:this.canvas.style.top});
    if(atBase){this.zoom=base;this.x=0;this.y=0;this.rotation=this.rotation||0;}this.render();}
   zoomAt(f,cx,cy){this.touched=true;const anchor=this.toCanvas(cx,cy);this.zoom=Math.max(this.minZoom,Math.min(this.minZoom*8,this.zoom*f));const after=this.clientFromCanvas(anchor);this.x+=cx-after.x;this.y+=cy-after.y;this.render();}
   rotate(d){this.touched=true;super.rotate(d);}
   reset(){this.touched=false;this.zoom=this.base;this.rotation=0;this.x=0;this.y=0;this.render();}
   get percent(){return Math.round(this.zoom/(this.base||1)*100);}
  }
  return new NativeViewport(stage,surface);}

 function mount(t){
  const {container,main}=t,W=main.width,H=main.height,ac=new AbortController(),on=(o,type,fn,opt={})=>o.addEventListener(type,fn,{...opt,signal:ac.signal});
  // host cubre el área interactiva (contenedor ∪ canvas); stage coincide con el canvas nativo y recorta la vista.
  const host=document.createElement('div');host.id='glt-native-canvas';host.dataset.state='mounting';
  host.style.cssText='position:fixed;z-index:2147483000;touch-action:none;cursor:crosshair;';
  const stage=document.createElement('div');stage.className='glt-native-stage';stage.style.cssText='position:absolute;overflow:hidden;touch-action:none;';
  const mk=cls=>{const c=document.createElement('canvas');c.width=W;c.height=H;c.className=cls;c.style.cssText=`position:absolute;width:${W}px;height:${H}px;touch-action:none;`;return c;};
  const surface=mk('glt-native-surface'),preview=mk('glt-native-surface glt-lasso-preview');preview.style.pointerEvents='none';
  const bar=document.createElement('div');bar.className='glt-native-bar';
  // Fuera de la superficie (encima del borde superior): las cuatro esquinas del lienzo deben quedar accesibles.
  bar.style.cssText='position:absolute;right:0;bottom:100%;margin-bottom:3px;display:flex;gap:3px;align-items:center;font:11px sans-serif;opacity:.6;z-index:2;';
  const btn=(label,title,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.style.cssText='font:11px sans-serif;padding:1px 5px;border:1px solid rgba(48,26,107,.5);border-radius:5px;background:rgba(255,255,255,.85);color:#301a6b;cursor:pointer;';
   on(b,'pointerdown',e=>e.stopPropagation(),{capture:true});on(b,'click',e=>{e.stopPropagation();fn();});return b;};
  const zoomLabel=document.createElement('span');zoomLabel.style.cssText='padding:0 3px;color:#301a6b;text-shadow:0 0 2px #fff;';
  const notice=document.createElement('div');notice.className='glt-native-notice';notice.hidden=true;
  notice.style.cssText='position:absolute;left:6px;bottom:6px;padding:3px 8px;border-radius:8px;font:12px sans-serif;background:rgba(48,26,107,.88);color:#fff;pointer-events:none;z-index:2;';
  stage.append(surface,preview);host.append(stage,bar,notice);document.documentElement.append(host);
  document.documentElement.dataset.gltNativeCanvas='on';
  const painter=new window.GLTPainter(surface);painter.preview=preview;
  // Pintor activo y destino de la entrada (la capa de boceto puede sustituirlos temporalmente).
  let activeP=painter,inputTarget=surface;const cur=()=>activeP;
  const viewport=makeViewport(stage,surface);viewport.isOpen=()=>state==='ACTIVE';painter.viewport=viewport;
  bar.append(btn('Lazo','Lazo con relleno (GLT)',()=>{painter.setTool('lasso');sync.forceTool='lasso';}),btn('↶','Girar 15° a la izquierda',()=>viewport.rotate(-15)),btn('↷','Girar 15° a la derecha',()=>viewport.rotate(15)),btn('100%','Restablecer vista',()=>viewport.reset()),zoomLabel);
  const say=(msg,ms=2500)=>{notice.textContent=msg;notice.hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>notice.hidden=true,ms);};
  // Lo que ya muestra Gartic (fondo y dibujo; no la capa de referencia translúcida) pasa al lienzo GLT.
  const importNative=()=>{const ctx=painter.ctx;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
   for(const c of t.layers)if(c.width===W&&c.height===H&&Number(getComputedStyle(c).opacity)>=.99&&getComputedStyle(c).display!=='none')try{ctx.drawImage(c,0,0);}catch{}ctx.restore();};
  importNative();
  // Entrada fuera del canvas pero dentro del área interactiva: se reenvía al lienzo GLT (el pintor recorta al borde).
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])on(host,type,e=>{if(e.target!==host&&e.target!==stage)return;if(type==='pointerdown'&&e.button!==0&&e.pointerType==='mouse')return;
   inputTarget.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary,button:e.button,buttons:e.buttons,clientX:e.clientX,clientY:e.clientY,pressure:e.pressure}));e.preventDefault();},{capture:true});
  // Botones nativos de deshacer/rehacer: su efecto en Gartic sería un pop remoto del último elemento sin que GLT lo sepa.
  // Se desvían al historial único de GLT (una operación por clic).
  on(document,'click',e=>{const b=e.target?.closest?.('.tools .tool.undo,.tools .tool.redo');if(!b||own(b)||state!=='ACTIVE')return;e.preventDefault();e.stopImmediatePropagation();b.classList.contains('undo')?cur().undo():cur().redo();},{capture:true});
  // Sincronización desde la interfaz nativa (fuente de verdad). Solo se aplica lo que cambia.
  const sync={tool:null,thickness:null,opacity:null,color:null,forceTool:null,blocked:false};
  // Herramienta nativa sin equivalente GLT: no se dibuja nada (ni GLT ni Gartic) y se informa; nunca se finge soporte.
  on(host,'pointerdown',e=>{if(!sync.blocked||e.target.closest?.('.glt-native-bar'))return;e.preventDefault();e.stopImmediatePropagation();say('Herramienta nativa no compatible con GLT Native Canvas',2500);},{capture:true});
  const nativeTool=()=>{const sel=document.querySelector('.tools .tool.sel');if(!sel||own(sel))return null;for(const k of [...Object.keys(ICONS),...Object.keys(UNSUPPORTED)])if(sel.classList.contains(k))return k;return null;};
  function applySync(){
   const icon=nativeTool();
   if(icon&&icon!==sync.tool){sync.tool=icon;sync.forceTool=null;const m=ICONS[icon];
    sync.blocked=!m;if(typeof m==='number')cur().setShape(m);else if(m)cur().setTool(m);else say((UNSUPPORTED[icon]||icon)+': herramienta nativa todavía no compatible con GLT Native Canvas (no se dibuja)',4000);}
   const th=[...document.querySelectorAll('.thickness')].filter(e=>!own(e));const i=th.findIndex(e=>e.classList.contains('sel'));
   const thickness=i>=0?THICKNESS[i]??null:null;
   if(thickness&&(thickness!==sync.thickness||cur()._syncedTool!==cur().tool)){sync.thickness=thickness;cur()._syncedTool=cur().tool;
    // El cliente nativo envía el borrador con el doble del grosor seleccionado (bundle: case c50: l=2*i).
    cur().setSize(cur().tool==='eraser'?thickness*2:thickness);}
   const range=document.querySelector('.bxopacity input[type=range]');const op=range?Number(range.value):NaN;
   if(Number.isFinite(op)&&op!==sync.opacity){sync.opacity=op;cur().setOpacity(Math.max(1,Math.min(10,op))/10);}
   // Solo la paleta nativa (no las muestras propias del historial). Un cambio nativo anula el color personalizado.
   const c=document.querySelector('.colors .colorslist:not([data-glt-recent]) .color.sel');const col=c&&!own(c)?hex(getComputedStyle(c).backgroundColor):null;
   if(col&&col!==sync.color){const first=sync.color===null;sync.color=col;if(!first||!document.documentElement.dataset.gltCustomColor){cur().setColor(col);delete document.documentElement.dataset.gltCustomColor;}}
  }
  // Alineación por frame: sigue resize, scroll, zoom del navegador, DevTools y pantalla completa sin depender de eventos.
  let last='',raf=0,frame=0;
  const step=()=>{if(!main.isConnected||main.closest('.ready')){release('ronda terminada');return false;}
   const c=container.getBoundingClientRect(),m=main.getBoundingClientRect();
   const L=Math.min(c.left,m.left),T=Math.min(c.top,m.top),R=Math.max(c.right,m.right),B=Math.max(c.bottom,m.bottom);
   const key=[L,T,R,B,m.left,m.top,m.width,m.height].map(v=>v.toFixed(2)).join();
   if(key!==last){last=key;Object.assign(host.style,{left:L+'px',top:T+'px',width:(R-L)+'px',height:(B-T)+'px'});
    Object.assign(stage.style,{left:(m.left-L)+'px',top:(m.top-T)+'px',width:m.width+'px',height:m.height+'px'});viewport.fit(m);}
   return true;};
  const align=()=>{raf=requestAnimationFrame(align);if(!step())return;
   if(++frame%6===0)applySync();zoomLabel.textContent=viewport.percent!==100||viewport.rotation?`${viewport.percent}% ${viewport.rotation}°`:'';};
  // Además del bucle por frame (que el navegador pausa con la pestaña oculta), se realinea ante cambios de tamaño.
  const ro=new ResizeObserver(()=>{last='';align.step?.();});ro.observe(main);ro.observe(container);on(window,'resize',()=>{last='';align.step?.();});
  align.step=step;align();applySync();
  proto()?.setSpace?.(W,H,W,H);proxy()?.setMirrorEnabled?.(true);
  const s={host,surface,painter,viewport,sync,applySync,say,features:[],active:cur,
   dispose(){for(const off of s.features.splice(0))try{off();}catch{}cancelAnimationFrame(raf);ro.disconnect();try{painter.finishActive(false);}catch{}painter.dispose?.();viewport.dispose?.();ac.abort();host.remove();delete document.documentElement.dataset.gltNativeCanvas;delete document.documentElement.dataset.gltCustomColor;
    proxy()?.setMirrorEnabled?.(false);proto()?.setSpace?.(800,480);}};
  s.api={host,stage,surface,preview,painter,viewport,say,signal:ac.signal,W,H,own,bar,applySync,
   // Color elegido fuera de la paleta nativa (historial, rueda): se aplica al motor; la paleta nativa vuelve a mandar en su próximo cambio.
   setColor(c){if(!/^#[0-9a-f]{6}$/i.test(c))return;cur().setColor(c.toUpperCase());document.documentElement.dataset.gltCustomColor=c.toUpperCase();},
   getColor(){return cur().color;},
   setInputTarget(c){inputTarget=c||surface;},setActivePainter(p){activeP=p||painter;Object.assign(sync,{tool:null,thickness:null,opacity:null,color:null});applySync();const cc=document.documentElement.dataset.gltCustomColor;if(cc)activeP.setColor(cc);}};
  for(const f of features)mountFeature(s,f);
  host.dataset.state='active';
  return s;
 }
 function release(why){if(!session)return;const s=session;session=null;setState('DISPOSING',why);try{s.dispose();}catch(err){console.warn('GLT Native Canvas: error al desmontar',err);}
  setState(wanted&&moduleOn?'WAITING':'INACTIVE',why);schedule();}
 // Transiciones: un único montaje por superficie; sin semiactivaciones (si algo falla, se desmonta y pasa a ERROR).
 function tick(){scheduled=false;
  if(!wanted||!moduleOn){if(session)release('modo desactivado');else setState('INACTIVE');return;}
  if(labOpen()){if(session)release('laboratorio flotante abierto');setState('WAITING','laboratorio flotante abierto');return;}
  if(session)return;
  const t=surfaceTarget();if(!t){setState('WAITING','sin superficie de dibujo');return;}
  if(!protocolReady()){
   // MAIN evalúa el contexto de ronda (socket del juego + turno del servidor o de la ruta /draw?N) al publicar su estado.
   document.dispatchEvent(new Event('glt:protocol-query'));
   if(++readyTries>READY_LIMIT){readyTries=0;setState('ERROR','sin contexto de ronda (canal y turno) tras 10 s; se mantiene el lienzo original');setTimeout(schedule,2000);return;}
   setState('READY','superficie encontrada; esperando canal y turno de la ronda');setTimeout(schedule,250);return;}
  readyTries=0;
  try{session=mount(t);
   // Sin semiactivaciones: si la transmisión no quedó habilitada, se desmonta y Gartic recupera su lienzo.
   if(proxy()?.enabled!==true){const s=session;session=null;s.dispose();throw new Error('la transmisión no se habilitó');}
   errors=0;setState('ACTIVE');}
  catch(err){try{session?.dispose();}catch{}session=null;document.getElementById('glt-native-canvas')?.remove();delete document.documentElement.dataset.gltNativeCanvas;
   errors++;setState('ERROR',String(err?.message||err));if(errors<5)setTimeout(schedule,1000);}}
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(tick);}}
 function setWatching(on){if(on&&!watch){watch=new MutationObserver(schedule);watch.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});schedule();}
  else if(!on&&watch){watch.disconnect();watch=null;if(session)release('modo desactivado');setState('INACTIVE');}}
 function setWanted(v,persist=true){wanted=!!v;if(persist)try{chrome.storage.local.set({[STORE]:wanted});}catch{}setWatching(wanted&&moduleOn);syncToggle();if(!wanted)setState('INACTIVE');}
 const clickNative=sel=>{const el=[...document.querySelectorAll(sel)].find(e=>!own(e));if(!el)return false;el.click();return true;};
 // Acciones de canvas-shortcuts.js: herramientas y grosores se aplican pulsando el control nativo (un único estado).
 function execute(action){const s=session;if(!s||state!=='ACTIVE')return false;const p=s.active();
  const tools={brush:'.tools .tool.pen',eraser:'.tools .tool.ers',fill:'.tools .tool.fil',picker:'.tools .tool.dropper'};
  if(tools[action]){if(!clickNative(tools[action]))p.setTool(action);s.sync.tool=null;setTimeout(s.applySync,30);return true;}
  if(action==='lasso'){p.setTool('lasso');s.sync.forceTool='lasso';return true;}
  if(action==='undo')return p.undo();if(action==='redo')return p.redo();
  const th=[...document.querySelectorAll('.thickness')].filter(e=>!own(e));const cur=th.findIndex(e=>e.classList.contains('sel'));
  if(/^size[1-5]$/.test(action)){const el=th[Number(action.at(-1))-1];if(!el)return false;el.click();setTimeout(s.applySync,30);return true;}
  if(action==='smaller'||action==='larger'){const el=th[Math.max(0,Math.min(th.length-1,(cur<0?1:cur)+(action==='smaller'?-1:1)))];if(!el)return false;el.click();setTimeout(s.applySync,30);return true;}
  if(action==='rotateLeft'){s.viewport.rotate(-15);return true;}if(action==='rotateRight'){s.viewport.rotate(15);return true;}if(action==='resetView'){s.viewport.reset();return true;}
  return false;}
 // Teclas nativas que actuarían sobre el historial o la vista de Gartic (que no conoce los trazos GLT).
 // Se llama desde el único despachador de atajos (canvas-shortcuts.js). Devuelve true si la tecla se consumió.
 function handleKey(e){const s=session;if(!s||state!=='ACTIVE'||e.ctrlKey||e.metaKey||e.altKey)return false;
  const k=e.keyCode;
  if(k===90){s.active().undo();return true;}          // Z: deshacer nativo
  if(k===88){s.active().redo();return true;}          // X: rehacer nativo
  const r=s.viewport.viewport.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  if(k===187||k===107){s.viewport.zoomAt(1.25,cx,cy);return true;} // + : zoom nativo → vista GLT
  if(k===189||k===109){s.viewport.zoomAt(.8,cx,cy);return true;}   // -
  if(k===48||k===96){s.viewport.reset();return true;}               // 0
  return false;}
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
 const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:+r.left.toFixed(1),y:+r.top.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1)};};
 window.GLTNativeCanvas=Object.freeze({get active(){return state==='ACTIVE'},get mounted(){return !!session},get state(){return state},setEnabled:v=>setWanted(v),release:()=>release('laboratorio abierto'),execute,handleKey,
  registerFeature(f){if(!f||typeof f.mount!=='function'||features.includes(f))return false;features.push(f);if(session)mountFeature(session,f);return true;},
  remountFeatures(){if(!session)return;for(const off of session.features.splice(0))try{off();}catch{}for(const f of features)mountFeature(session,f);},
  diagnostics:()=>{const t=surfaceTarget(),p=session?.painter;return {state,reason,wanted,moduleOn,errors,
   surface:session?[session.surface.width,session.surface.height]:null,tool:p?.tool??null,shape:p?.tool==='shape'?p.shapeKind:null,brushSize:p?.size??null,opacity:p?.opacity??null,color:p?.color??null,
   view:session?{zoom:session.viewport.percent,rotation:session.viewport.rotation}:null,
   rects:{drawing:rect(document.querySelector('.drawing')),container:rect(t?.container),canvas:rect(t?.main),host:rect(session?.host),stage:rect(session?.host?.firstElementChild),surface:rect(session?.surface)},
   layers:t?t.layers.map(c=>({w:c.width,h:c.height,css:rect(c),opacity:getComputedStyle(c).opacity})):null};}});
})();
