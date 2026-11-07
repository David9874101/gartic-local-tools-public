// GLT Native Canvas: el motor del laboratorio (GLTPainter + GLTCanvasProxy + GLTStrokeProtocol + GLTLabViewport) montado
// sobre la superficie de dibujo original de Gartic. La interfaz nativa es la fuente de verdad (herramienta, grosor,
// opacidad, color); GLT solo añade una superposición que se retira por completo. No modifica nodos nativos.
// Estructura nativa verificada en el bundle de Gartic (REA): button.tool.<icono> con .sel, .thickness (4/12/20/28/36),
// .bxopacity input[type=range] 1–10, .colors .color con .sel; la entrada nativa escucha mousedown en .drawingContainer.
(()=>{'use strict';
 const THICKNESS=[4,12,20,28,36];
 // Grosores de GLT (px del lienzo de juego), no lineales: pasos de 0,5 px abajo y cada vez mayores arriba; incluyen los cinco
 // nativos. Mínimo 1: por debajo el trazo sale discontinuo y semitransparente (results/brush-sizes/thin-strokes.json).
 // Máximo 200: el tope que GLT ya aplicaba al enviar (ws-protocol-main.js, clamp .2–200); el renderizador de Gartic no
 // limita el grosor (lineWidth = grosor × densidad). El borrador usa el doble, como en Gartic, con el mismo tope de 200:
 // así lo que se dibuja en local es siempre lo que se envía. Por encima de 36 (el máximo nativo) falta validarlo en Gartic real.
 // Escala fina: solo grosores enteros (GLTSizePolicy). Gartic descarta en silencio los trazos con grosor no entero; la escala
 // anterior incluía 1,5 y 2,5 px y esos trazos se perdían en el álbum (partida real 2026-11-05).
 const SP=window.GLTSizePolicy,SIZES=[1,2,3,4,5,6,7,8,10,12,14,16,18,20,24,28,32,36,42,48,56,64,72,80,96,112,128,144,160,180,200],SIZE_MIN=SP.MIN,SIZE_MAX=SP.MAX,WIRE_MAX=SP.MAX;
 const GAME_SIZES=['1516x848','848x848','1272x848'];
 const ICONS={pen:'brush',ers:'eraser',fil:'fill',dropper:'picker',lin:3,reb:4,ellb:5,rec:6,ell:7};
 // Herramientas nativas sin equivalente GLT, con el aviso que se muestra al elegirlas. Notas (modo animación, herramienta 10): Gartic
 // las muestra solo con esa herramienta elegida y siempre en el álbum; GLT no las dibuja ni las muestra (limitación conocida).
 const UNSUPPORTED={note:'Notas: GLT no las dibuja ni las muestra; Gartic las guarda y se ven en el álbum. Desactiva Lienzo para usarlas'};
 const STATES=['INACTIVE','WAITING','READY','ACTIVE','ERROR','DISPOSING'];
 // Iconos propios (trazo blanco, 24×24) para los controles GLT dentro del grupo con estilo nativo. Sin emojis.
 const SVG={
  lasso:'<path d="M12 4c5 0 8 2.2 8 5s-3 5-8 5-8-2.2-8-5 3-5 8-5z" stroke-dasharray="3 2"/><path d="M8 13.5c-1 1.5-.5 3.5 1.5 4l-1 2.5"/>',
  rotl:'<path d="M5 9a7 7 0 1 1 1.5 7.5"/><path d="M5 4v5h5"/>',
  picker:'<path d="M17 3.5l3.5 3.5-2.5 2.5-1-1-7.5 7.5-3.5 1 1-3.5 7.5-7.5-1-1z"/><path d="M4 20l2-2"/>',
  rotr:'<path d="M19 9a7 7 0 1 0-1.5 7.5"/><path d="M19 4v5h-5"/>',
  fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2"/>',
  grid:'<path d="M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>',
  sketch:'<path d="M5 19l2-6 8.5-8.5a2.1 2.1 0 0 1 3 3L10 16z" stroke-dasharray="3 2"/><path d="M5 19l5-3"/>',
  wipe:'<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  move:'<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'};
 const svgIcon=k=>`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 1px 0 rgba(0,0,0,.35));pointer-events:none">${SVG[k]||''}</svg>`;

 let state='INACTIVE',reason='',moduleOn=false,session=null,watch=null,scheduled=false,errors=0,readyTries=0;
 const READY_LIMIT=40; // 40 × 250 ms: sin contexto de ronda en 10 s → ERROR y Gartic sigue con su lienzo original.
 // Funciones complementarias (native-extras.js): se montan con cada sesión y se liberan con ella.
 const features=[],actions=new Map();
 // Cada montaje de una función recibe su propia señal (ligada a la de la sesión): al volver a montarlas (cambio de ajustes)
// o al cerrar la sesión se abortan sus listeners, en lugar de acumularse hasta el final de la ronda.
function mountFeature(s,f){const ctl=new AbortController(),end=()=>ctl.abort();s.api.signal.addEventListener('abort',end,{once:true});
 const api=Object.create(s.api,{signal:{get:()=>ctl.signal}});
 try{const off=f.mount(api);s.features.push(()=>{s.api.signal.removeEventListener('abort',end);ctl.abort();if(typeof off==='function')off();});}catch(err){ctl.abort();console.warn('GLT Native Canvas: función '+(f.id||'?')+' no montada',err);}}
 const proto=()=>window.GLTStrokeProtocol,proxy=()=>window.GLTCanvasProxy;
 const labOpen=()=>window.GLTCanvasLab?.isOpen?.()===true;
 const own=el=>!!el?.closest?.('#glt-native-canvas,#glt-painter-lab,#glt-root');
 // Registro local y acotado de transiciones (solo memoria; nunca se envía): ruta, estado y contexto de ronda de MAIN.
 const trace=[];const traceAdd=(s,why)=>{const p=proto()?.status?.()||{};trace.push({at:Math.round(performance.now()),route:location.pathname+location.search,state:s,why,observed:!!p.observed,socketOpen:!!p.socketOpen,enabled:!!p.enabled,turn:p.turn??null,serverTurn:p.serverTurn??null,urlTurn:p.urlTurn??null,source:p.roundSource??null,openSockets:p.openSockets??null,proxy:proxy()?.enabled??null});if(trace.length>60)trace.shift();};
 const setState=(s,why='')=>{if(!STATES.includes(s))return;if(s!==state||why!==reason){traceAdd(s,why);state=s;reason=why;showState();window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:native-canvas',{detail:{state,reason}}));}};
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
 const protocolReady=()=>{window.GLTProtocolChannel?.query();const s=proto()?.status?.();return !!(s?.observed&&s.socketOpen);};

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
  // Grupo de herramientas GLT: caja clonada de la caja nativa de herramientas (mismo fondo, borde y sombra) y botones
  // clonados de los nativos, con iconos SVG propios. Va debajo del grupo nativo; nunca dentro del lienzo.
  let group=null;
  const addToolButton=(icon,title,onClick)=>{const ref=document.querySelector('.tools .tool.undo,.tools .tool.redo');if(!ref)return null;
   if(!group){group=ref.parentElement.cloneNode(false);group.classList.add('glt-tool-group');group.style.height='auto';group.style.marginTop='12px';ref.parentElement.after(group);}
   const b=ref.cloneNode(false);for(const c of [...b.classList])if(!c.startsWith('jsx-')&&c!=='tool')b.classList.remove(c);b.classList.add('glt-extra');b.removeAttribute('disabled');b.type='button';b.title=title;b.innerHTML=svgIcon(icon);
   b.style.alignItems='center';b.style.justifyContent='center';on(b,'click',e=>{e.preventDefault();e.stopImmediatePropagation();onClick(b);});group.append(b);return b;};
  const zoomLabel=document.createElement('div');zoomLabel.className='glt-native-zoom';
  zoomLabel.style.cssText='position:absolute;right:10px;bottom:10px;color:#000;font:bold 11px sans-serif;opacity:.35;pointer-events:none;z-index:2;text-shadow:#fff 1px 0 0,#fff -1px 0 0,#fff 0 1px 0,#fff 0 -1px 0;';
  const notice=document.createElement('div');notice.className='glt-native-notice';notice.hidden=true;
  notice.style.cssText='position:absolute;left:6px;bottom:6px;padding:3px 8px;border-radius:8px;font:12px sans-serif;background:rgba(48,26,107,.88);color:#fff;pointer-events:none;z-index:2;';
  // Fondo neutro fuera del dibujo: solo visible al rotar o desplazar la vista; no forma parte de lo transmitido.
  stage.style.background='#8a8a93';
  stage.append(surface,preview,zoomLabel);host.append(stage,notice);document.documentElement.append(host);
  document.documentElement.dataset.gltNativeCanvas='on';
  // Barrera de entrada con la sesión detenida. El lienzo y los controles de GLT, siempre: ni trazos nuevos ni entrada que
  // contamine la cola. Los controles nativos de Gartic (herramientas, colores, opciones y Listo), solo durante la espera
  // reversible del guardado; en el vaciado ya confirmado siguen disponibles, como en D6.
  const blockInput=e=>{if(!session?.halted)return;const target=e.target,reversible=!!disableTransaction&&disableTransaction.session===session;
   if(!host.contains(target)&&!container.contains(target)&&!target?.closest?.(reversible?'.tools,.options,.colors,.content-button,.glt-tool-group,.glt-ready':'.glt-tool-group,.glt-ready'))return;
   e.preventDefault();e.stopImmediatePropagation();};
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup','click','wheel','input','change'])on(window,type,blockInput,{capture:true,passive:false});
  const painter=new window.GLTPainter(surface);painter.preview=preview;
  // Pintor activo y destino de la entrada (la capa de boceto puede sustituirlos temporalmente).
  let activeP=painter,inputTarget=surface;const cur=()=>activeP;
  const viewport=makeViewport(stage,surface);viewport.isOpen=()=>state==='ACTIVE';painter.viewport=viewport;
  // Controles propios de la interfaz (grupo de herramientas, funciones y «Listo»): se reinstalan si React sustituye sus
  // nodos de anclaje, sin tocar el dibujo. Cada montaje tiene su propia señal: al reinstalar no se duplican handlers.
  let ctl=new AbortController(),lassoBtn=null,pickerBtn=null,anchors=null,controlsRemounts=0;
  // Cuentagotas propio solo cuando Gartic no tiene el suyo (en su modo normal el botón no existe; solo aparece en el modo
  // con «fillBlock», como la animación, en lugar de la cubeta).
  const nativeDropper=()=>[...document.querySelectorAll('.tools .tool.dropper')].find(e=>!own(e)&&!e.classList.contains('glt-extra'))||null;
  // Modo con «fillBlock» (animación): Gartic oculta el rectángulo y la elipse rellenos y la cubeta, y el servidor descarta esas
  // operaciones (6, 7 y 8; medido en real: el álbum solo conserva el resto). El lazo y la cubeta de GLT se envían como 8, así que
  // en ese modo no se ofrecen: se verían en local y no en Gartic. Se detecta por la barra nativa, que ya refleja el modo y el turno.
  const fillBlocked=()=>{const t=[...document.querySelectorAll('.tools .tool')].filter(e=>!own(e)&&!e.classList.contains('glt-extra'));
   return t.some(e=>e.classList.contains('pen'))&&!t.some(e=>e.classList.contains('fil')||e.classList.contains('rec')||e.classList.contains('ell'));};
  const FILL_BLOCKED='Relleno y lazo no disponibles: en este modo Gartic no guarda los rellenos';
  const allowFill=()=>{if(!fillBlocked())return true;say(FILL_BLOCKED,3000);return false;};
  const mountCore=()=>{lassoBtn=addToolButton('lasso','Lazo con relleno (GLT)',()=>{if(!allowFill())return;cur().setTool('lasso');sync.forceTool='lasso';});
   pickerBtn=nativeDropper()?null:addToolButton('picker','Cuentagotas (GLT) · I · Esc cancela',()=>startPicker());if(pickerBtn)pickerBtn.dataset.gltTool='picker';
  addToolButton('rotl','Girar 15° a la izquierda',()=>viewport.rotate(-15));addToolButton('rotr','Girar 15° a la derecha',()=>viewport.rotate(15));addToolButton('fit','Restablecer vista (100 %, 0°)',()=>viewport.reset());};
  const say=(msg,ms=2500)=>{notice.textContent=msg;notice.hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>notice.hidden=true,ms);};
  // «Listo» GLT. Gartic deshabilita su botón mientras su propia lista de trazos está vacía (bundle: disabled=!s.length) y no
  // ve los trazos GLT. Con su botón deshabilitado, GLT muestra uno propio en su lugar que, a petición del usuario, envía el
  // mismo evento (ws-protocol-main: tras todos los trazos pendientes). Si Gartic habilita el suyo, manda el suyo.
  // Con «listo» enviado se bloquea el dibujo, como hace Gartic; «Editar» lo desbloquea.
  // Con Lienzo desactivándose (vaciado), «Listo» queda inactivo: no añade nada a la cola ni cierra la ronda. Es estado de esta
  // sesión: una sesión nueva empieza sin bloqueo y, al liberarla, el botón GLT desaparece con ella.
  const ready={mine:false,pending:false,blocked:false,seen:0,wrap:null,btn:null,cont:null};
  const READY_TITLE='Enviar «listo» desde GLT (Gartic no ve los trazos GLT y deja su botón deshabilitado)',READY_BLOCKED='Lienzo se está desactivando: «Listo» no está disponible hasta que termine o se reactive Lienzo';
  const nativeReadyBtn=()=>[...document.querySelectorAll('.content-button button')].find(b=>!own(b)&&!b.closest('.glt-ready')&&(b.getClientRects().length||ready.cont?.contains(b)));
  const readyLabel=()=>{if(!ready.btn)return;const q=proto()?.status?.()?.ready?.queued||0;ready.btn.querySelector('strong').textContent=ready.pending?(q?'Enviando '+q+'…':'Enviando…'):ready.mine?'Editar (GLT)':'Listo (GLT)';ready.btn.disabled=ready.pending||ready.blocked;ready.btn.classList.toggle('glt-ready-blocked',ready.blocked);ready.btn.title=ready.blocked?READY_BLOCKED:READY_TITLE;};
  function syncReady(){
   // React sustituyó la barra inferior: el botón GLT anterior se descarta y se vuelve a crear junto al nuevo.
   if(ready.wrap&&(!ready.wrap.isConnected||!ready.cont?.isConnected)){ready.wrap.remove();if(ready.cont?.isConnected)ready.cont.style.visibility='';ready.wrap=ready.btn=ready.cont=null;}
   const nb=nativeReadyBtn(),st=proto()?.status?.()?.ready;
   if(ready.pending&&st&&(st.sent>ready.seen||st.lastError)){ready.pending=false;if(st.sent>ready.seen){ready.seen=st.sent;}else{ready.mine=!ready.mine;say('No se pudo enviar «listo»: '+st.lastError,4000);}}// error en cola (turno o conexión cambiaron)
   const needed=!!nb&&(nb.disabled||ready.mine||ready.pending);
   if(!needed){if(ready.wrap){ready.wrap.remove();ready.wrap=null;ready.btn=null;if(ready.cont)ready.cont.style.visibility='';}return;}
   if(!ready.wrap){const cont=nb.closest('.content-button')||nb.parentElement;ready.cont=cont;
    ready.wrap=cont.cloneNode(false);ready.wrap.classList.add('glt-ready');const span=nb.parentElement.cloneNode(false);const b=nb.cloneNode(false);b.removeAttribute('disabled');b.disabled=false;b.type='button';b.title=READY_TITLE;
    const s=document.createElement('strong');for(const c of nb.querySelector('strong')?.classList||[])s.classList.add(c);b.append(s);span.append(b);ready.wrap.append(span);ready.btn=b;
    b.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();if(ready.pending||ready.blocked)return;try{cur().finishActive?.(false);}catch{}
     // Capas (experimental): antes de marcar «listo», si queda dibujo de capas sin enviar o un envío en curso, se avisa y no se envía nada.
     // Nunca se pulsa ni se envía «listo» por esto: «Marcar listo igualmente» es una decisión explícita del usuario.
     if(!ready.mine&&!ready.forzar){const g=window.GLTCapas?.antesDeListo?.();if(g){window.GLTCore?.ui?.notice?.('capas-listo','«Listo» en espera: '+g.motivos.join(' · ')+'. Lo que no se haya enviado no llegará al álbum.',{level:'warn',action:{label:'Marcar listo igualmente',run:()=>{ready.forzar=true;try{b.click();}finally{ready.forzar=false;}}}});return;}}
     window.GLTCore?.ui?.notice?.('capas-listo',null);
     ready.mine=!ready.mine;ready.pending=true;const before=proto()?.status?.()?.ready?.sent??0;ready.seen=before;proto()?.ready?.(ready.mine);
     // El comando es síncrono: si MAIN lo rechaza, el error ya está publicado y no se espera nada.
     const now=proto()?.status?.()?.ready;if(now?.lastError){ready.mine=!ready.mine;ready.pending=false;say('No se pudo enviar «listo»: '+now.lastError,4000);readyLabel();return;}readyLabel();if(ready.mine)say('«Listo» se envía después de los trazos pendientes. Si todos están listos (o juegas solo), la ronda termina.',4500);},{signal:ac.signal});
    cont.style.visibility='hidden';cont.after(ready.wrap);}
   readyLabel();}
  // Con «listo» enviado no se dibuja (Gartic hace lo mismo con su lienzo); tampoco con atajos de historial.
  on(host,'pointerdown',e=>{if(!ready.mine&&!ready.pending)return;e.preventDefault();e.stopImmediatePropagation();say('Estás listo: pulsa «Editar (GLT)» para seguir dibujando',2500);},{capture:true});
  // Sin conexión con Gartic (socket cerrado durante una reconexión) no se empieza a dibujar: Gartic muestra su aviso de
  // reconexión y bloquea su lienzo; GLT hace lo mismo en lugar de dejar trazos solo locales o reenviarlos después (T1).
  // La sesión solo existe con un socket observado y abierto: socketOpen=false significa conexión perdida (al cerrarse,
  // MAIN también deja de considerarlo observado, así que no se exige observed).
  const link={offline:false};
  const offLink=proto()?.subscribe?.(st=>{const off=st.socketOpen===false;if(off===link.offline)return;link.offline=off;host.classList.toggle('glt-native-offline',off);
   if(off)say('Conexión con Gartic perdida: el dibujo queda en pausa hasta que se reconecte',4000);});
  if(offLink)ctl.signal.addEventListener('abort',offLink,{once:true});
  on(host,'pointerdown',e=>{if(!link.offline||e.target.closest?.('.glt-native-bar'))return;e.preventDefault();e.stopImmediatePropagation();say('Reconectando con Gartic: espera a que vuelva la conexión',2500);},{capture:true});
  // Lienzo original: lo que Gartic ya muestra en sus capas de juego (fondo y dibujo anterior en modos por turnos, trazos que
  // el servidor restaura tras recargar o reconectar). Ya está en el servidor: se pinta como base local, sin historial y
  // sin transmitir. Gartic no ve los trazos GLT, así que solo se reimporta mientras GLT no tenga cambios propios (el
  // dibujo anterior puede cargarse un momento después de montar).
  const imports={count:0,layers:0,reference:0,last:0,rebuilt:null,repaints:0,skipped:0,pending:false};
  // Huella barata de las capas nativas copiadas: miniatura compartida, sin conservar píxeles entre llamadas.
  const thumb=document.createElement('canvas');thumb.width=48;thumb.height=27;
  const layerSig=ls=>{const x=thumb.getContext('2d',{willReadFrequently:true});x.clearRect(0,0,48,27);for(const c of ls)try{x.drawImage(c,0,0,48,27);}catch{}
   const d=x.getImageData(0,0,48,27).data;let h=2166136261;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619);return ls.length+':'+(h>>>0);};
  const visibleLayers=()=>t.layers.filter(c=>c.isConnected&&c.width===W&&c.height===H&&!own(c)&&getComputedStyle(c).display!=='none');
  // Continuidad visual (P1, prototipo): si el registro del turno de MAIN tiene trazos GLT (Lienzo se desactivó y se reactiva en
  // la misma ronda), la base se reconstruye desde esa lista en su orden, sin historial ni transmisión. Si la lista incluye trazos
  // nativos no se copian las capas nativas (ya están en la lista y se pintarían dos veces); si no, se copian debajo. Sin registro,
  // de otro turno o desbordado, se mantiene la copia de las capas nativas.
  // Con el estado del turno del servidor (registro = su lista: dibujo heredado, lo anterior a una recarga y lo escrito después; y
  // el fondo aparte) la reconstrucción es solo de datos y respeta las capas nativas: fondo y, encima, la lista con el borrador
  // quitando alfa. Misma revisión: no se repinta.
  // Primer renderizado de listas grandes: la reconstrucción va por tramos (GLTTurnRender.job, ≈8 ms por fotograma) sobre un lienzo
  // aparte con los mismos atributos que el pintor; al terminar se copia entero al pintor y la capa de la lista se compone directamente
  // sobre él, como antes: la imagen es la misma que haciéndolo de una vez.
  // Si no cabe en el primer tramo, la superficie muestra mientras tanto las capas nativas y no admite trazos. Otro turno u otra
  // revisión del registro reinician el trabajo; un trazo, deshacer o la sesión que termina lo descartan sin tocar la superficie.
  const REBUILD_MS=8;let pending=null;
  const paintBase=(ctx,layers)=>{ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
   for(const c of layers)try{ctx.drawImage(c,0,0);}catch{}ctx.restore();};
  const stepRebuild=()=>{const p=pending;if(!p)return true;
   if(painter.undoStack.length||painter.redoStack.length||painter.active!==null){pending=null;imports.pending=false;return true;}
   const t0=performance.now(),end=p.job.step(REBUILD_MS);p.ms+=performance.now()-t0;p.steps++;if(!end)return false;
   pending=null;p.off.width=0;
   imports.rebuilt={items:p.job.count,...p.meta,key:p.key,sig:p.sig,ms:Math.round(p.ms),steps:p.steps};imports.repaints++;
   imports.count++;imports.layers=p.layers;imports.last=Math.round(performance.now());imports.pending=false;return true;};
  const importNative=()=>{if(painter.undoStack.length||painter.redoStack.length||painter.active!==null){pending=null;imports.pending=false;return false;}
   let log=null;try{log=window.GLTTurnRender?proto()?.turnLog?.():null;}catch{}
   const rebuild=!!log&&log.glt>0&&!log.overflow&&log.turn!==null&&log.turn===proto()?.status?.()?.turn;
   const base=rebuild&&log.base&&!log.base.overflow&&typeof window.GLTTurnRender.compose==='function'?log.base:null;
   // Caché de la reconstrucción: misma revisión del registro, mismo turno y mismo modo → la superficie ya es esa imagen. Si el modo
   // copia capas nativas (sin estado del servidor ni trazos nativos), además la misma huella de esas capas (miniatura 48×27).
   const layers=visibleLayers().filter(c=>Number(getComputedStyle(c).opacity)>=.99),copies=!base&&(!rebuild||!log.native);
   const key=rebuild?log.turn+'|'+log.rev+'|'+(base?'b':log.native?'n':'l'):null,sig=rebuild&&copies?layerSig(layers):'';
   if(key&&pending?.key===key&&pending.sig===sig)return true;
   if(key&&imports.rebuilt?.key===key&&imports.rebuilt.sig===sig){imports.skipped++;return true;}
   pending=null;imports.pending=false;
   if(!rebuild){paintBase(painter.ctx,copies?layers:[]);imports.rebuilt=null;imports.count++;imports.layers=layers.length;imports.last=Math.round(performance.now());return true;}
   const off=document.createElement('canvas');off.width=W;off.height=H;const ox=off.getContext('2d',{alpha:painter.ctx.getContextAttributes?.().alpha??true,willReadFrequently:true});
   paintBase(ox,copies?layers:[]);
   pending={key,sig,off,ms:0,steps:0,layers:layers.length,job:window.GLTTurnRender.job(ox,base?{background:base.background,items:log.items}:{items:log.items},{flush:true,into:painter.ctx}),
    meta:base?{glt:log.glt,native:log.native,server:log.server,rev:log.rev,turn:log.turn,nativeLayers:false,base:{background:base.background.length,inherited:base.floor,marks:base.marks}}
     :{glt:log.glt,native:log.native,rev:log.rev,turn:log.turn,nativeLayers:!log.native,base:null}};
   if(!stepRebuild()){paintBase(painter.ctx,layers);imports.pending=true;say('Reconstruyendo el dibujo de la ronda…',2000);}
   return true;};
  on(host,'pointerdown',e=>{if(!pending||e.target.closest?.('.glt-native-bar'))return;e.preventDefault();e.stopImmediatePropagation();say('Reconstruyendo el dibujo de la ronda: un momento',1500);},{capture:true});
  // Capa de referencia translúcida de Gartic (p. ej. el dibujo anterior como guía): se muestra encima, solo visual.
  const reference=mk('glt-native-reference');Object.assign(reference.style,{pointerEvents:'none'});
  const syncReference=()=>{const refs=visibleLayers().filter(c=>Number(getComputedStyle(c).opacity)<.99),x=reference.getContext('2d');x.clearRect(0,0,W,H);
   for(const c of refs){x.globalAlpha=Number(getComputedStyle(c).opacity)||0;try{x.drawImage(c,0,0);}catch{}}x.globalAlpha=1;reference.hidden=!refs.length;imports.reference=refs.length;};
  // Va tras la vista previa del lazo (que debe seguir siendo el hermano siguiente de la superficie) y copia su transformación.
  // Borrador sobre fondo (DIBUJOS CON FONDO): en Gartic el borrador quita alfa de la capa de dibujo y deja ver el fondo, que vive
  // en su propia capa. La superficie GLT es opaca: el borrador pinta con la imagen del fondo (blanco + lista background del estado
  // del servidor) en vez de blanco. Solo local: lo transmitido no cambia. Sin fondo, blanco como siempre.
  let eraserKey='';const eraserBase=document.createElement('canvas');
  const syncEraser=()=>{let log=null;try{log=proto()?.turnLog?.();}catch{}const bg=log?.base&&!log.base.overflow?log.base.background:null,key=bg?.length?log.turn+'|'+bg.length+'|'+W+'x'+H:'';
   if(key===eraserKey)return;eraserKey=key;if(!key||!window.GLTTurnRender){painter.eraserPaint=null;return;}
   eraserBase.width=W;eraserBase.height=H;const x=eraserBase.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,bg);painter.eraserPaint=eraserBase;};
  stage.insertBefore(reference,zoomLabel);importNative();syncReference();syncEraser();
  // Entrada fuera del canvas pero dentro del área interactiva: se reenvía al lienzo GLT (el pintor recorta al borde).
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])on(host,type,e=>{if(e.target!==host&&e.target!==stage)return;if(type==='pointerdown'&&e.button!==0&&e.pointerType==='mouse')return;
   inputTarget.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary,button:e.button,buttons:e.buttons,clientX:e.clientX,clientY:e.clientY,pressure:e.pressure}));e.preventDefault();},{capture:true});
  // Botones nativos de deshacer/rehacer: su efecto en Gartic sería un pop remoto del último elemento sin que GLT lo sepa.
  // Se desvían al historial único de GLT (una operación por clic).
  on(document,'click',e=>{const b=e.target?.closest?.('.tools .tool.undo,.tools .tool.redo');if(!b||own(b)||state!=='ACTIVE')return;e.preventDefault();e.stopImmediatePropagation();if(ready.mine||ready.pending){say('Estás listo: pulsa «Editar (GLT)» para seguir dibujando',2500);return;}b.classList.contains('undo')?cur().undo():cur().redo();},{capture:true});
  // Sincronización desde la interfaz nativa (fuente de verdad). Solo se aplica lo que cambia.
  const sync={tool:null,thickness:null,opacity:null,color:null,forceTool:null,blocked:false,touched:-1e9,reflected:false,size:null,applied:null,echo:[]};
  // Estado canónico del color activo: el color del motor GLT, reflejado en el selector nativo. El input type=color de Gartic
  // guarda siempre su color activo (bundle: value=t); un color elegido en GLT (rueda, conjuntos, recientes, cuentagotas) se
  // escribe en él igual que si el usuario lo eligiera allí, y Gartic muestra ese mismo color: un solo indicador.
  // sync.color se fija antes de escribir, así applySync no lo devuelve al motor (sin ciclos). Solo cambia el color.
  const VALUE=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
  const nativeInput=()=>[...document.querySelectorAll('.colors input[type=color]')].find(x=>!own(x)&&!x.disabled)||null;
  const colorSync={reflected:0,unchanged:0,noInput:0,reverted:0,fromNative:0,last:null};
  // Una interacción con los colores nativos anterior a este reflejo ya no justifica un cambio nativo posterior.
  const reflectColor=c=>{sync.color=c;sync.touched=-1e9;const ci=nativeInput();
   if(!ci){document.documentElement.dataset.gltCustomColor=c;colorSync.noInput++;colorSync.last='sin-selector';return false;}
   sync.reflected=true;delete document.documentElement.dataset.gltCustomColor;
   if(ci.value.toUpperCase()===c){colorSync.unchanged++;colorSync.last='igual';return true;}
   sync.prevNative=ci.value.toUpperCase();VALUE.call(ci,c.toLowerCase());ci.dispatchEvent(new Event('input',{bubbles:true}));ci.dispatchEvent(new Event('change',{bubbles:true}));
   colorSync.reflected++;colorSync.last='reflejado';return true;};
  // Interacción real del usuario con los colores nativos (no con los controles GLT insertados en ese panel). Distingue
  // un cambio elegido en Gartic de uno que el juego hace por su cuenta (p. ej. React restaurando un valor no aceptado).
  // Vale para el siguiente cambio nativo: applySync la consume y reflectColor la anula.
  const touch=e=>{if(e.isTrusted&&e.target?.closest?.('.colors')&&!e.target.closest('.glt-colors-extra,.glt-wheel')&&!own(e.target))sync.touched=performance.now();};
  for(const t of ['pointerdown','input','change','keydown'])on(document,t,touch,{capture:true});
  // Cuentagotas: el color muestreado pasa a ser el color activo y se refleja en el selector nativo como cualquier otro.
  // Cuentagotas: muestrea lo que se ve en el lienzo GLT (el lienzo de Gartic no contiene lo dibujado con GLT, así que su
  // cuentagotas nativo tomaría un color equivocado). El color se entrega por el selector nativo, como cualquier otro, y
  // después se vuelve a la herramienta anterior (la nativa si se usó el botón de Gartic) sin tocar grosor ni opacidad.
  // Sin botón nativo, la herramienta se fija con forceTool para que la sincronización con la herramienta nativa (que
  // sigue siendo el pincel) no la deshaga: esa era la causa del fallo en Gartic real.
  let picking=null;
  const nativeIcon=()=>{const sel=document.querySelector('.tools .tool.sel');if(!sel||own(sel)||sel.classList.contains('glt-extra'))return null;for(const k of Object.keys(ICONS))if(sel.classList.contains(k))return k;return null;};
  const clickTool=icon=>{const b=[...document.querySelectorAll('.tools .tool.'+icon)].find(e=>!own(e)&&!e.classList.contains('glt-extra'));if(!b)return false;b.click();return true;};
  function startPicker(){const p=cur();if(p.tool==='picker')return true;
   picking={tool:p.tool,shape:p.shapeKind,force:sync.forceTool,native:nativeIcon()};
   const nb=nativeDropper();if(nb){nb.click();sync.tool=null;setTimeout(applySync,30);}else{p.setTool('picker');sync.forceTool='picker';}
   return true;}
  function endPicker(){const k=picking;picking=null;if(!k)return;const p=cur();
   if(nativeIcon()==='dropper'&&k.native&&k.native!=='dropper'&&clickTool(k.native)){sync.tool=null;setTimeout(applySync,30);return;}
   sync.forceTool=k.force==='lasso'?'lasso':null;if(k.tool==='shape')p.setShape(k.shape);else p.setTool(k.tool&&k.tool!=='picker'?k.tool:'brush');}
  painter.onPick=c=>{reflectColor(String(c).toUpperCase());endPicker();};
  // Esc cancela el cuentagotas; pulsar de verdad otra herramienta nativa también lo termina.
  on(document,'keydown',e=>{if(e.key!=='Escape'||!picking||cur().tool!=='picker')return;e.preventDefault();e.stopImmediatePropagation();endPicker();},{capture:true});
  on(document,'click',e=>{const b=e.target?.closest?.('.tools .tool');if(!b||!e.isTrusted||!picking||own(b)||b.classList.contains('glt-extra')||b.classList.contains('dropper'))return;
   picking=null;sync.forceTool=null;sync.tool=null;setTimeout(applySync,30);},{capture:true});
  // Muestra nativa que ya estaba seleccionada: pulsarla no cambia nada en Gartic (ni su input ni su clase), así que el motor
  // conservaría el color personalizado. Se aplica aquí, antes de que Gartic procese el clic.
  on(document,'click',e=>{const sw=e.target?.closest?.('.colors .colorslist:not([data-glt-recent]) .color');if(!sw||own(sw)||state!=='ACTIVE'||!sw.classList.contains('sel')||!document.documentElement.dataset.gltCustomColor)return;
   const c=hex(getComputedStyle(sw).backgroundColor);if(c){cur().setColor(c);reflectColor(c);}},{capture:true});
  // Herramienta nativa sin equivalente GLT: no se dibuja nada (ni GLT ni Gartic) y se informa; nunca se finge soporte.
  on(host,'pointerdown',e=>{if(!sync.blocked||e.target.closest?.('.glt-native-bar'))return;e.preventDefault();e.stopImmediatePropagation();say('Herramienta nativa no compatible con GLT Native Canvas',2500);},{capture:true});
  const nativeTool=()=>{const sel=document.querySelector('.tools .tool.sel');if(!sel||own(sel))return null;for(const k of [...Object.keys(ICONS),...Object.keys(UNSUPPORTED)])if(sel.classList.contains(k))return k;return null;};
  let disposed=false;
  // Una tarea tardía (setTimeout de un atajo o de un clic) no debe tocar una sesión ya destruida.
  function applySync(){if(disposed||session?.halted)return;
   const icon=nativeTool();
   // Botón nativo de cuentagotas pulsado directamente: se recuerda la herramienta a la que volver.
   if(icon==='dropper'&&sync.tool&&sync.tool!=='dropper'&&!picking)picking={tool:cur().tool,shape:cur().shapeKind,force:sync.forceTool,native:sync.tool};
   if(icon&&icon!==sync.tool){sync.tool=icon;sync.forceTool=null;const m=ICONS[icon];
    sync.blocked=!m;if(typeof m==='number')cur().setShape(m);else if(m)cur().setTool(m);else say(UNSUPPORTED[icon]||icon+': herramienta nativa todavía no compatible con GLT Native Canvas (no se dibuja)',5000);}
   const th=[...document.querySelectorAll('.thickness')].filter(e=>!own(e));const i=th.findIndex(e=>e.classList.contains('sel'));
   const thickness=i>=0?THICKNESS[i]??null:null;
   // Un grosor fino de GLT (sync.size) manda hasta que el grosor nativo cambia a otro valor. Gartic marca el botón que pulsa GLT
   // en un renderizado posterior: si el nuevo grosor nativo es uno de los que GLT acaba de pulsar (sync.echo), es ese eco y no
   // una elección del usuario; tomarlo por elección devolvía el grosor a ese botón y perdía las pulsaciones de después.
   if(thickness!==sync.thickness){const k=sync.echo.indexOf(thickness);if(k>=0)sync.echo.splice(0,k+1);
    else if(sync.thickness!==null&&thickness!==null&&sync.size!==null&&thickness!==sync.size)setFineSize(null,false);sync.thickness=thickness;}
   const base=sync.size??thickness;
   if(base&&(base!==sync.applied||cur()._syncedTool!==cur().tool)){sync.applied=base;cur()._syncedTool=cur().tool;
    // El cliente nativo envía el borrador con el doble del grosor seleccionado (bundle: case c50: l=2*i).
    cur().setSize(cur().tool==='eraser'?Math.min(WIRE_MAX,base*2):base);}
   const range=document.querySelector('.bxopacity input[type=range]');const op=range?Number(range.value):NaN;
   if(Number.isFinite(op)&&op!==sync.opacity){sync.opacity=op;cur().setOpacity(Math.max(1,Math.min(10,op))/10);}
   // Solo la paleta nativa (no las muestras propias del historial). Un cambio nativo anula el color personalizado.
   // Color nativo actual: el input type=color de Gartic refleja siempre su estado (bundle: value=t), sea de la paleta,
   // de sus marcas o del cuadro personalizado. Sin input (o deshabilitado), la muestra seleccionada de la paleta.
   const ci=[...document.querySelectorAll('.colors input[type=color]')].find(x=>!own(x)&&!x.disabled);
   const c=document.querySelector('.colors .colorslist:not([data-glt-recent]) .color.sel');
   const col=ci&&/^#[0-9a-f]{6}$/i.test(ci.value)?ci.value.toUpperCase():c&&!own(c)?hex(getComputedStyle(c).backgroundColor):null;
   // Si, tras reflejar un color GLT, el selector nativo vuelve justo al valor que tenía antes y el usuario no ha tocado los
   // colores de Gartic, el juego no aceptó el valor y lo restauró: GLT conserva su color y vuelve a su propio indicador
   // (nunca un salto de color). Cualquier otro cambio nativo es una elección en Gartic y manda.
   if(col&&col!==sync.color){const first=sync.color===null,user=performance.now()-sync.touched<1500,back=sync.prevNative===col;sync.color=col;sync.touched=-1e9;sync.prevNative=null;
    if(sync.reflected&&!first&&!user&&back&&cur().color!==col){colorSync.reverted++;colorSync.last='restaurado-por-gartic';document.documentElement.dataset.gltCustomColor=cur().color;}
    else if(!first||!document.documentElement.dataset.gltCustomColor){cur().setColor(col);delete document.documentElement.dataset.gltCustomColor;colorSync.fromNative++;}}
  }
  // Grosor fino: si coincide con uno nativo se pulsa ese botón (Gartic lo marca); si no, html[data-glt-custom-size] indica
  // que el botón nativo marcado no es el grosor activo. Pulsar de verdad un grosor nativo vuelve a dejar mandar a Gartic.
  function setFineSize(v,apply=true){const d=document.documentElement.dataset;
   if(v===null){sync.size=null;sync.echo.length=0;delete d.gltCustomSize;}
   else{v=SP.wire(v);if(v===null)return null;sync.size=v;
    const k=THICKNESS.indexOf(v),el=k>=0?[...document.querySelectorAll('.thickness')].filter(e=>!own(e))[k]:null;
    if(el){delete d.gltCustomSize;if(!el.classList.contains('sel')){el.click();sync.echo=sync.echo.filter(x=>x!==v).concat(v).slice(-THICKNESS.length);}}else d.gltCustomSize=String(v);}
   if(apply)applySync();return sync.size;}
  const fineSize=()=>sync.size??sync.thickness;
  const stepSize=dir=>{const now=fineSize()??SIZES[0];const next=dir<0?[...SIZES].reverse().find(x=>x<now-1e-6):SIZES.find(x=>x>now+1e-6);return setFineSize(next??now);};
  on(document,'click',e=>{const b=e.target?.closest?.('.thickness');if(!b||own(b)||!e.isTrusted)return;sync.echo.length=0;if(sync.size===null)return;setFineSize(null,false);setTimeout(applySync,30);},{capture:true});
  // Alineación por frame: sigue resize, scroll, zoom del navegador, DevTools y pantalla completa sin depender de eventos.
  let controlsCheck=null,last='',raf=0,frame=0,mountTurn=null,resyncSeen=proto()?.status?.()?.resync?.checks??0;
  const step=()=>{if(!main.isConnected||main.closest('.ready')){release('ronda terminada','round');return false;}
   // En otra pantalla conocida del juego (lobby, álbum, otra sala), con o sin idioma, la sesión no sigue aunque React reutilice
   // el canvas. Una ruta desconocida no la termina: la superficie sigue siendo la que confirman el DOM y el protocolo.
   if(window.GLTProtocolContract?.gameRoute(location.pathname).kind==='other'){release('fuera de la ronda','exit');return false;}
   const c=container.getBoundingClientRect(),m=main.getBoundingClientRect();
   const L=Math.min(c.left,m.left),T=Math.min(c.top,m.top),R=Math.max(c.right,m.right),B=Math.max(c.bottom,m.bottom);
   const key=[L,T,R,B,m.left,m.top,m.width,m.height].map(v=>v.toFixed(2)).join();
   if(key!==last){last=key;Object.assign(host.style,{left:L+'px',top:T+'px',width:(R-L)+'px',height:(B-T)+'px'});
    Object.assign(stage.style,{left:(m.left-L)+'px',top:(m.top-T)+'px',width:m.width+'px',height:m.height+'px'});viewport.fit(m);}
   return true;};
  const align=()=>{raf=requestAnimationFrame(align);if(!step())return;if(pending&&!session?.halted)stepRebuild();
   // Turno nuevo sin pasar por «Listo» (fin por tiempo): la sesión no se arrastra; se desmonta y se vuelve a montar limpia.
   if(frame%30===0){if(!session?.halted){controlsCheck?.();importNative();syncReference();syncEraser();}syncReady();
    // Aviso tras reconectar: qué se recuperó del turno o por qué no se pudo (lo decide ws-protocol-main).
    const rs=proto()?.status?.()?.resync;if(rs&&rs.checks!==resyncSeen&&rs.state!=='pending'){resyncSeen=rs.checks;say(rs.state==='skipped'?'Reconectado: no se pudo restaurar automáticamente ('+rs.lastReason+')':rs.resent||rs.undoResent?'Reconectado: '+(rs.resent+rs.undoResent)+' operación(es) reenviadas al servidor':'Reconectado: el servidor ya tenía todo el dibujo',5000);}}
   if(!reference.hidden&&reference.style.transform!==surface.style.transform)Object.assign(reference.style,{transform:surface.style.transform,left:surface.style.left,top:surface.style.top});
   if(++frame%6===0){const tn=proto()?.status?.()?.turn;if(Number.isInteger(tn)){if(mountTurn===null)mountTurn=tn;else if(tn!==mountTurn){release('ronda nueva','round');return;}}applySync();const fb=fillBlocked();if(lassoBtn&&(lassoBtn.style.display==='none')!==fb)lassoBtn.style.display=fb?'none':'';
    if(fb){const p=cur();if(p.tool==='lasso'||p.tool==='fill'||p.tool==='shape'&&(p.shapeKind===6||p.shapeKind===7)){p.setTool('brush');sync.forceTool=null;say(FILL_BLOCKED,3000);}}
    lassoBtn?.classList.toggle('sel',cur().tool==='lasso');pickerBtn?.classList.toggle('sel',cur().tool==='picker');}zoomLabel.textContent=viewport.percent!==100||viewport.rotation?`${viewport.percent}%${viewport.rotation?' · '+viewport.rotation+'°':''}`:'';};
  // Además del bucle por frame (que el navegador pausa con la pestaña oculta), se realinea ante cambios de tamaño.
  const ro=new ResizeObserver(()=>{last='';align.step?.();});ro.observe(main);ro.observe(container);on(window,'resize',()=>{last='';align.step?.();});
  align.step=step;align();applySync();
  proto()?.setSpace?.(W,H,W,H);proxy()?.setMirrorEnabled?.(true);
  const s={host,nativeMain:main,surface,painter,viewport,sync,startPicker,colorSync,nativeInput,applySync,say,stepSize,setFineSize,features:[],active:cur,imports,importNative,ready,syncReady,allowFill,
   blockReady(on){ready.blocked=!!on;readyLabel();},
   dispose(kind){disposed=true;unmountControls();ctl.abort();cancelAnimationFrame(raf);ro.disconnect();try{if(kind==='manual')cur().finishActive(true);painter.finishActive(kind==='manual');}catch{}painter.dispose?.();viewport.dispose?.();ac.abort();host.remove();delete document.documentElement.dataset.gltNativeCanvas;delete document.documentElement.dataset.gltCustomColor;delete document.documentElement.dataset.gltCustomSize;
    proxy()?.setMirrorEnabled?.(false);proto()?.setSpace?.(800,480);}};
  s.api={host,stage,surface,preview,painter,viewport,say,get signal(){return ctl.signal;},W,H,own,applySync,addToolButton,roundMark:proxy()?.deliveryMark?.()??0,
   // Color elegido en GLT (historial, rueda, conjuntos): pasa a ser el color activo y se refleja en el selector nativo.
   setColor(c){if(!/^#[0-9a-f]{6}$/i.test(c))return;c=c.toUpperCase();cur().setColor(c);reflectColor(c);},
   // Vista previa mientras se arrastra la rueda: solo el motor (el selector nativo se actualiza al soltar, no a cada paso).
   previewColor(c){if(!/^#[0-9a-f]{6}$/i.test(c))return;c=c.toUpperCase();cur().setColor(c);document.documentElement.dataset.gltCustomColor=c;},
   getColor(){return cur().color;},
   // Grosor fino (1–36 px; el borrador dibuja el doble). sizes: la escala de pasos.
   sizes:SIZES,setBrushSize:v=>setFineSize(v),getBrushSize:fineSize,stepBrushSize:stepSize,
   get activePainter(){return cur();},
   setInputTarget(c){inputTarget=c||surface;},setActivePainter(p){activeP=p||painter;if(activeP!==painter){activeP.onPick=painter.onPick;activeP.under=painter;}Object.assign(sync,{tool:null,thickness:null,opacity:null,color:null,applied:null});applySync();const cc=document.documentElement.dataset.gltCustomColor;if(cc)activeP.setColor(cc);}};
  const anchorNodes=()=>({tools:[...document.querySelectorAll('.tools')].find(e=>!own(e)&&e.querySelector('.tool:not(.glt-extra)'))||null,
   list:document.querySelector('.colors .colorslist:not([data-glt-recent])'),bottom:nativeReadyBtn()?.closest('.content-button')||null});
  const mountControls=()=>{mountCore();for(const f of features)mountFeature(s,f);anchors=anchorNodes();};
  const unmountControls=()=>{for(const off of s.features.splice(0))try{off();}catch{}group?.remove();group=null;lassoBtn=null;pickerBtn=null;
   ready.wrap?.remove();if(ready.cont)ready.cont.style.visibility='';ready.wrap=ready.btn=ready.cont=null;ctl.abort();ctl=new AbortController();};
  // ¿React sustituyó algún nodo de anclaje (o apareció uno que faltaba)? Solo entonces se reinstalan los controles.
  s.checkControls=()=>{const now=anchorNodes(),lost=group&&!group.isConnected;
   const changed=lost||['tools','list','bottom'].some(k=>now[k]!==anchors[k]&&(now[k]||anchors[k]&&!anchors[k].isConnected));
   if(changed){unmountControls();mountControls();controlsRemounts++;s.controlsRemounts=controlsRemounts;}return changed;};
  controlsCheck=s.checkControls;
  s.remountControls=()=>{unmountControls();mountControls();controlsRemounts++;s.controlsRemounts=controlsRemounts;};
  mountControls();
  host.dataset.state='active';
  return s;
 }
 // Motivo del cierre: 'manual' (módulo desactivado en Core), 'round', 'exit', 'lab' o 'error'.
 // Solo 'manual' cancela el trazo en curso, sin enviar nada; los demás flujos terminan el trazo como siempre. Una desconexión
 // no cierra la sesión: la pausa la gestiona el Lienzo sin pasar por aquí.
 let lastEnd=null,draining=null,disableTransaction=null;
 function release(why,kind='exit'){if(!session)return;const s=session;if(disableTransaction?.session===s)disableTransaction.endSession();session=null;lastEnd={kind,why};if(kind==='manual'&&s.cancelledStroke)lastEnd.cancelledStroke=true;setState('DISPOSING',why);try{s.dispose(kind);}catch(err){lastEnd.error=String(err?.message||err).slice(0,160);console.warn('GLT Native Canvas: error al desmontar',err);}
  setState(moduleOn?'WAITING':'INACTIVE',why);schedule();}
 // Transiciones: un único montaje por superficie; sin semiactivaciones (si algo falla, se desmonta y pasa a ERROR).
 function tick(){scheduled=false;
  if(!moduleOn){if(session)release('modo desactivado','manual');else setState('INACTIVE');return;}
  // Con el contexto invalidado no se abre ninguna sesión: la que estaba en curso termina con su ronda.
  if(!session)window.GLTLifecycle?.checkContext();
  if(draining&&!session){const done=draining;draining=null;done();return;}
  if(disableTransaction&&!session){setState('WAITING','Guardando desactivación');return;}
  if(labOpen()){if(session)release('laboratorio flotante abierto','lab');setState('WAITING','laboratorio flotante abierto');return;}
  if(session)return;
  const t=surfaceTarget();if(!t){setState('WAITING','sin superficie de dibujo');return;}
  if(!protocolReady()){
   // MAIN evalúa el contexto de ronda (socket del juego + turno del servidor o de la ruta /draw?N) al publicar su estado.
   window.GLTProtocolChannel?.query();
   if(++readyTries>READY_LIMIT){readyTries=0;setState('ERROR','sin contexto de ronda (canal y turno) tras 10 s; se mantiene el lienzo original');setTimeout(schedule,2000);return;}
   setState('READY','superficie encontrada; esperando canal y turno de la ronda');setTimeout(schedule,250);return;}
  readyTries=0;
  try{session=mount(t);
   // Sin semiactivaciones: si la transmisión no quedó habilitada, se desmonta y Gartic recupera su lienzo.
   if(proxy()?.enabled!==true){const s=session;session=null;lastEnd={kind:'error',why:'la transmisión no se habilitó'};s.dispose('error');throw new Error('la transmisión no se habilitó');}
   errors=0;setState('ACTIVE');}
  catch(err){try{session?.dispose('error');}catch{}session=null;document.getElementById('glt-native-canvas')?.remove();delete document.documentElement.dataset.gltNativeCanvas;
   errors++;setState('ERROR',String(err?.message||err));if(errors<5)setTimeout(schedule,1000);}}
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(tick);}}
 function setWatching(on){if(on&&!watch){watch=new MutationObserver(schedule);watch.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});schedule();}
  else if(!on&&watch){watch.disconnect();watch=null;if(session)release('modo desactivado','manual');setState('INACTIVE');}}
 const clickNative=sel=>{const el=[...document.querySelectorAll(sel)].find(e=>!own(e));if(!el)return false;el.click();return true;};
 // Acciones de canvas-shortcuts.js: herramientas y grosores se aplican pulsando el control nativo (un único estado).
 function execute(action){const s=session;if(!s||state!=='ACTIVE'||s.halted)return false;const p=s.active();
  const tools={brush:'.tools .tool.pen',eraser:'.tools .tool.ers',fill:'.tools .tool.fil',picker:'.tools .tool.dropper'};
  if(action==='picker')return s.startPicker();
  if(tools[action]){if(!clickNative(tools[action])){if(action==='fill'&&!s.allowFill())return true;p.setTool(action);}s.sync.tool=null;setTimeout(s.applySync,30);return true;}
  if(action==='lasso'){if(!s.allowFill())return true;p.setTool('lasso');s.sync.forceTool='lasso';return true;}
  if(['undo','undoAlt','redo','redoAlt'].includes(action)&&(s.ready.mine||s.ready.pending)){s.say('Estás listo: pulsa «Editar (GLT)» para seguir dibujando',2500);return true;}
  if(action==='undo'||action==='undoAlt')return p.undo();if(action==='redo'||action==='redoAlt')return p.redo();
  // Formas: el botón nativo si existe (un único estado); las rellenas no existen en el modo «fillBlock» (animación).
  const shapes={shapeLine:['lin',3],shapeRect:['reb',4],shapeEllipse:['ellb',5],shapeRectFill:['rec',6],shapeEllipseFill:['ell',7]};
  if(shapes[action]){const [cls,kind]=shapes[action];if(clickNative('.tools .tool.'+cls)){s.sync.tool=null;setTimeout(s.applySync,30);return true;}
   if(kind>=6&&!s.allowFill())return true;p.setShape(kind);return true;}
  if(action==='zoomIn'||action==='zoomOut'){const r=s.viewport.viewport.getBoundingClientRect();s.viewport.zoomAt(action==='zoomIn'?1.25:.8,r.left+r.width/2,r.top+r.height/2);return true;}
  const th=[...document.querySelectorAll('.thickness')].filter(e=>!own(e));const cur=th.findIndex(e=>e.classList.contains('sel'));
  // Grosor 1–5: los cinco nativos. Disminuir/Aumentar: la escala fina de GLT (también para TourBox, que envía teclas).
  if(/^size[1-5]$/.test(action)){if(!th[Number(action.at(-1))-1])return false;s.setFineSize(THICKNESS[Number(action.at(-1))-1]);return true;}
  if(action==='smaller'||action==='larger'){if(cur<0&&s.sync.size===null)return false;s.stepSize(action==='smaller'?-1:1);return true;}
  if(action==='rotateLeft'){s.viewport.rotate(-15);return true;}if(action==='rotateRight'){s.viewport.rotate(15);return true;}if(action==='resetView'){s.viewport.reset();return true;}
  // Acciones registradas por funciones complementarias (p. ej. el selector de color flotante); solo con la sesión activa.
  const h=actions.get(action);return h?h(s.api)===true:false;}
 // Atajos de una letra del propio Gartic (bundle: B E R O U C L F I N H). Con el lienzo nativo activo tienen prioridad
 // sobre un atajo GLT distinto (p. ej. L=lazo o R=girar en GLT frente a línea y rectángulo en Gartic); si la acción GLT
 // es la misma herramienta, se ejecuta pulsando el botón nativo y no hay conflicto.
 const NATIVE_LETTERS={KeyB:'brush',KeyE:'eraser',KeyR:'shape',KeyO:'shape',KeyU:'shape',KeyC:'shape',KeyL:'shape',KeyF:'fill',KeyI:'picker',KeyN:'note',KeyH:'hide'};
 function yieldsToNative(chord,action){if(state!=='ACTIVE')return false;const tool=NATIVE_LETTERS[chord];return !!tool&&tool!==action&&!(tool==='shape'&&shapeCode(action)===chord);}
 // Teclas nativas que actuarían sobre el historial o la vista de Gartic (que no conoce los trazos GLT).
 // Se llama desde el único despachador de atajos (canvas-shortcuts.js). Devuelve true si la tecla se consumió.
 function handleKey(e){const s=session;
  // Con «listo» enviado: ni deshacer ni rehacer (Z, X, Ctrl+Z, Ctrl+Y).
  if(s&&state==='ACTIVE'&&(s.ready.mine||s.ready.pending)&&[90,88,89].includes(e.keyCode)){s.say('Estás listo: pulsa «Editar (GLT)» para seguir dibujando',2500);return true;}
  if(!s||state!=='ACTIVE'||s.halted||e.ctrlKey||e.metaKey||e.altKey)return false;
  const k=e.keyCode;
  if(k===90){s.active().undo();return true;}          // Z: deshacer nativo
  if(k===88){s.active().redo();return true;}          // X: rehacer nativo
  const r=s.viewport.viewport.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  if(k===187||k===107){s.viewport.zoomAt(1.25,cx,cy);return true;} // + : zoom nativo → vista GLT
  if(k===189||k===109){s.viewport.zoomAt(.8,cx,cy);return true;}   // -
  if(k===48||k===96){s.viewport.reset();return true;}               // 0
  return false;}
 // Para el configurador de atajos (canvas-shortcuts.js): qué haría el despachador con una combinación, con la misma lógica que
 // handleKey (keyCode, como Gartic: depende de la distribución del teclado; Shift no cuenta) y yieldsToNative (letra sin modificadores). Devuelve null si la
 // acción se ejecutaría, o el motivo si la tecla la consume GLT para Gartic o se cede a una herramienta nativa distinta.
 const HANDLED={90:['undo','deshacer de Gartic (Z)'],88:['redo','rehacer de Gartic (X)'],187:['zoomIn','acercar de Gartic (+)'],107:['zoomIn','acercar de Gartic (Num +)'],
  189:['zoomOut','alejar de Gartic (−)'],109:['zoomOut','alejar de Gartic (Num −)'],48:['resetView','vista 100 % de Gartic (0)'],96:['resetView','vista 100 % de Gartic (Num 0)']};
 const NATIVE_NAMES={brush:'lápiz',eraser:'borrador',shape:'una forma',fill:'cubeta',picker:'cuentagotas',note:'notas',hide:'ocultar'};
 function keyConflict({code,keyCode,ctrl,shift,alt,meta},action){if(ctrl||alt||meta)return null;const h=HANDLED[keyCode];
  if(h&&h[0]!==action)return 'GLT la reserva para el '+h[1];const tool=!shift&&NATIVE_LETTERS[code];if(tool&&tool!==action&&!(tool==='shape'&&/^shape/.test(action)&&shapeCode(action)===code))return 'Gartic la usa para '+NATIVE_NAMES[tool]+' con el lienzo nativo';return null;}
 const shapeCode=a=>({shapeLine:'KeyL',shapeRect:'KeyR',shapeEllipse:'KeyO',shapeRectFill:'KeyU',shapeEllipseFill:'KeyC'})[a];
 // Estado visible en la sección de ajustes del lienzo: si GLT no se activa, se sabe (y Gartic conserva su lienzo).
 function mountStatus(){const h=document.getElementById('glt-canvas-module-settings');if(!h||!moduleOn||h.querySelector('#glt-native-canvas-status'))return;
  const st=document.createElement('small');st.id='glt-native-canvas-status';st.style.display='block';st.style.opacity='.8';h.append(st);showState();}
 const STATE_TEXT={INACTIVE:'',WAITING:'Esperando una ronda de dibujo',READY:'Preparando la ronda…',ACTIVE:'Activo en esta ronda',ERROR:'Sin activar',DISPOSING:''};
 function showState(){const el=document.getElementById('glt-native-canvas-status');if(!el)return;el.textContent=STATE_TEXT[state]+(state==='ERROR'&&reason?': '+reason:'');el.title=reason||'';}
 const settingsObserver=new MutationObserver(mountStatus);
 // Quien decide es el interruptor de Core a través de lienzo-module.js: sin esa orden, el lienzo no vigila nada.
 function setModule(on){moduleOn=on;if(on){settingsObserver.observe(document.documentElement,{childList:true,subtree:true});mountStatus();setWatching(true);}
  else{settingsObserver.disconnect();setWatching(false);document.getElementById('glt-native-canvas-status')?.remove();}}
 window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 const rect=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:+r.left.toFixed(1),y:+r.top.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1)};};
 window.GLTNativeCanvas=Object.freeze({get active(){return state==='ACTIVE'},get mounted(){return !!session},get state(){return state},release:()=>release('laboratorio abierto','lab'),
  // Riesgo de desactivar ahora, para el aviso de Core. Un estado de transición no se da por seguro.
  guard(){const s=session;if(!s)return state==='INACTIVE'||state==='WAITING'?'none':'unknown';if(state!=='ACTIVE')return 'unknown';return s.active().active!==null?'stroke':'round';},
  get inputBlocked(){return !!session?.halted;},
  // Preparar no termina el trazo ni toca la cola. El resultado queda ligado a esta sesión y ronda,
  // y cada resolución es idempotente: una respuesta tardía solo levanta la espera de nuevas sesiones.
  prepareDisable({requestId}={}){
   if(disableTransaction)return disableTransaction.handle;
   const s=session,turn=proto()?.status?.()?.turn,ps=s?[...new Set([s.active(),s.painter])]:[];
   const t={session:s,turn,requestId,phase:'PREPARING_DISABLE',resolved:false,hadStroke:ps.some(p=>p.active!==null)};
   const valid=()=>!!s&&session===s&&s.host.isConnected&&s.nativeMain.isConnected&&window.GLTProtocolContract?.gameRoute(location.pathname).kind!=='other'&&proto()?.status?.()?.turn===turn;
   const notice=text=>window.GLTCore?.ui.notice('lienzo-persist',text);
   const finish=(cancel,reason)=>{if(t.resolved)return;t.resolved=true;
    try{if(!valid()&&s&&session===s)t.endSession();if(valid()){t.phase=cancel?'COMMITTING_DISABLE':'ROLLING_BACK';if(cancel)s.cancelledStroke=t.hadStroke;
      for(const p of ps)p.resolveSuspended(cancel);
      if(!cancel){s.halted=false;s.host.style.pointerEvents='';s.blockReady(false);if(s.remountPending){s.remountPending=false;queueMicrotask(()=>{if(session===s&&!s.halted)window.GLTNativeCanvas.remountFeatures();});}
       if(t.hadStroke&&reason==='save-failed')window.GLTCore?.ui.notice('lienzo-preserved','No se desactivó Lienzo: se conservó y cerró el tramo dibujado. Inicia un contacto nuevo para seguir dibujando.');}}}
    finally{if(disableTransaction===t)disableTransaction=null;notice(null);schedule();}};
   t.endSession=()=>{if(t.phase==='SESSION_ENDED')return;t.phase='SESSION_ENDED';for(const p of ps)p.resolveSuspended(false);t.session=null;};
   // Extensión recargada antes de saber si se guardó: no se presume ni éxito ni fallo. La sesión vuelve a admitir entrada, igual
   // que tras un rollback, y termina con su ronda (contextLost 'drain'); así Lienzo no queda bloqueado el resto de la ronda.
   t.handle={commit:({reason}={})=>finish(true,reason),rollback:({reason}={})=>finish(false,reason),abandon:({reason}={})=>finish(false,reason||'context-lost')};
   disableTransaction=t;
   if(s){s.halted=true;s.host.style.pointerEvents='none';s.blockReady(true);for(const p of ps)p.suspendInput();}
   t.phase='WAITING_STORAGE';window.GLTCore?.ui.notice('lienzo-preserved',null);notice('Guardando desactivación de Lienzo… El dibujo está en pausa.');return t.handle;
  },
  // Primer paso de una desactivación confirmada: bloquea la entrada de la sesión y cancela el trazo a medias, sin enviar nada
  // más de él. Lo ya encolado sigue su curso; el resto lo hace el cierre con motivo 'manual'.
  halt(){const s=session;if(!s||s.halted)return;s.halted=true;s.host.style.pointerEvents='none';s.blockReady(true);try{s.cancelledStroke=s.active().active!==null;s.active().finishActive(true);s.painter.finishActive(true);}catch{}},
  // Reactivación pedida antes de terminar la desactivación: la misma sesión vuelve a admitir entrada.
  resume(){const s=session;if(!s||!s.halted)return;s.halted=false;s.cancelledStroke=false;s.host.style.pointerEvents='';s.blockReady(false);if(s.remountPending){s.remountPending=false;queueMicrotask(()=>{if(session===s&&!s.halted)window.GLTNativeCanvas.remountFeatures();});}},
  // Avisa cuando no quede ninguna sesión abierta y deja de abrir otras. No interrumpe la ronda en curso.
  drain(done){draining=done;schedule();},get reason(){return reason},get lastEnd(){return lastEnd},execute,handleKey,yieldsToNative,keyConflict,
  registerFeature(f){if(!f||typeof f.mount!=='function'||features.includes(f))return false;features.push(f);if(session)mountFeature(session,f);return true;},
  registerAction(name,fn){if(typeof fn!=='function')return ()=>{};actions.set(name,fn);return ()=>{if(actions.get(name)===fn)actions.delete(name);};},
  remountFeatures(){if(!session)return;if(session.halted){session.remountPending=true;return;}for(const off of session.features.splice(0))try{off();}catch{}for(const f of features)mountFeature(session,f);},
  diagnostics:()=>{const t=surfaceTarget(),p=session?.painter;return {disableTransition:disableTransaction?{requestId:disableTransaction.requestId,turn:disableTransaction.turn,phase:disableTransaction.phase}:null,state,reason,moduleOn,errors,trace:trace.slice(),imports:session?{...session.imports}:null,controlsRemounts:session?.controlsRemounts??0,
   colorSync:session?{...session.colorSync,native:session.nativeInput()?.value?.toUpperCase()??null,custom:document.documentElement.dataset.gltCustomColor||null}:null,
   surface:session?[session.surface.width,session.surface.height]:null,tool:p?.tool??null,shape:p?.tool==='shape'?p.shapeKind:null,brushSize:p?.size??null,opacity:p?.opacity??null,color:p?.color??null,
   view:session?{zoom:session.viewport.percent,rotation:session.viewport.rotation}:null,
   rects:{drawing:rect(document.querySelector('.drawing')),container:rect(t?.container),canvas:rect(t?.main),host:rect(session?.host),stage:rect(session?.host?.firstElementChild),surface:rect(session?.surface)},
   layers:t?t.layers.map(c=>({w:c.width,h:c.height,css:rect(c),opacity:getComputedStyle(c).opacity})):null};}});
})();
