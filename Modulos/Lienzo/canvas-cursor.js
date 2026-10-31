// GLT · Cursor y visualización del Lienzo (sustituye a la función «brushCursor» de native-extras.js).
// Una sola infraestructura de seguimiento del puntero (un juego de listeners por sesión, liberados con api.signal) y tres
// formas de representar el anillo de tamaño real: elemento DOM, capa <canvas> propia o cursor CSS del sistema (imagen
// SVG). Los cinco estilos elegibles combinan esas formas; no hay bucles por fotograma: se recalcula con los eventos de
// entrada y cambios de tema. Iconos y anillo son diseños propios de GLT (no reutilizan recursos de Gartic ni de otros
// proyectos). Nada de esto toca la superficie de dibujo ni el protocolo.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas;if(!NC?.registerFeature)return;
 const STORE='gltCanvasCursor',DEFAULT='system';
 // Marco máximo del cursor CSS. Chrome admite imágenes de hasta 128 px, pero en Windows los cursores grandes pueden
 // ocultarse junto al borde de la ventana o escalarse según el DPI: se usa un límite conservador y, por encima, la capa
 // <canvas> (comportamiento definido para tamaños extremos).
 const CSS_MAX=64;
 const STYLES=Object.freeze({
  classic:{label:'Clásico GLT',hint:'Cruz del sistema y anillo (elemento de la página).',ring:'dom',cross:true},
  ring:{label:'Anillo',hint:'Solo el anillo, sin la cruz del sistema.',ring:'dom'},
  layer:{label:'Anillo en capa',hint:'Anillo dibujado en una capa propia en cada movimiento.',ring:'canvas'},
  system:{label:'Cursor del sistema',hint:`El sistema dibuja el anillo (mínima latencia). Por encima de ${CSS_MAX} px pasa a la capa.`,ring:'css'},
  predictive:{label:'Anticipado',hint:'Capa con eventos de puntero sin agrupar y posición prevista (si el navegador los ofrece).',ring:'canvas',raw:true},
 });
 let style=DEFAULT,live=null;
 const bus=()=>window.GLTCore?.events||window;
 const enabled=()=>window.GLTNativeExtras?.settings?.brushCursor!==false;
 // ---------- Dibujos (SVG propio) ----------
 const accent=()=>getComputedStyle(document.documentElement).getPropertyValue('--glt-accent').trim()||'#8fd3ff';
 const ICON={picker:'<path d="M20 4l4 4-3 3-1-1-9 9-4 1 1-4 9-9-1-1z"/>',fill:'<path d="M6 14l8-8 8 8-8 8z"/><path d="M23 17c2 3 2 5 0 6-2-1-2-3 0-6z"/>',lasso:'<ellipse cx="15" cy="11" rx="9" ry="6"/><path d="M9 15c-2 3 0 6 3 6"/>'};
 const HOT={picker:[6,25],fill:[16,16],lasso:[10,21]};
 const iconSVG=(k,acc)=>`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke-linejoin="round" stroke-linecap="round"><g stroke="#000" stroke-width="4">${ICON[k]}</g><g stroke="#fff" stroke-width="2" fill="${acc}" fill-opacity=".35">${ICON[k]}</g></svg>`;
 // Anillo: circunferencia exterior negra e interior blanca; marcas en cruz si el diámetro es menor de 7 px.
 const ringBox=d=>Math.ceil(d+14);
 function ringSVG(d){const n=ringBox(d),c=n/2,r=d/2,t=d<7?`M${c} ${c-r-5}V${c-r-2}M${c} ${c+r+2}V${c+r+5}M${c-r-5} ${c}H${c-r-2}M${c+r+2} ${c}H${c+r+5}`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><circle cx="${c}" cy="${c}" r="${r+0.5}" fill="none" stroke="#000"/><circle cx="${c}" cy="${c}" r="${Math.max(0.5,r-0.5)}" fill="none" stroke="#fff"/>${t?`<path d="${t}" stroke="#000" stroke-width="2"/><path d="${t}" stroke="#fff"/>`:''}</svg>`;}
 const url=(svg,x,y,fb)=>`url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fb}`;
 const cache=new Map();const cached=(key,make)=>{if(!cache.has(key)){if(cache.size>=64)cache.delete(cache.keys().next().value);cache.set(key,make());}return cache.get(key);};

 NC.registerFeature({id:'cursor',mount(api){
  renderSettings();if(!enabled())return null;
  // api.signal es de la sesión de Lienzo y no se aborta al volver a montar las funciones (p. ej. al cambiar de estilo): cada
  // montaje usa su propia señal, ligada a la de la sesión, y no vuelve a crear nada después de liberarse.
  const ac=new AbortController();api.signal.addEventListener('abort',()=>ac.abort(),{once:true});let disposed=false;
  const S=STYLES[style]||STYLES[DEFAULT],target=api.stage,original=target.style.cursor,opt={capture:true,passive:true,signal:ac.signal};
  let x=0,y=0,over=false,cur=null,raf=0,dom=null,layer=null,lg=null,dirty=null,applied=null;
  // Estado visual a partir del pintor y de la vista (mismo diámetro validado que el contorno anterior: grosor × zoom).
  function compute(){const p=api.activePainter||api.painter,v=api.viewport,t=p?.tool;
   if(v?.pan)return {kind:'grabbing'};if(v?.space)return {kind:'grab'};
   if(t==='brush'||t==='eraser'){const d=Math.max(1,(p.size||1)*(v?.zoom||1));const mode=S.ring==='css'?(ringBox(d)<=CSS_MAX?'css':'canvas'):S.ring;return {kind:'ring',d,mode};}
   if(ICON[t])return {kind:t};return {kind:'crosshair'};}
  function cursorFor(s){if(s.kind==='grab'||s.kind==='grabbing'||s.kind==='crosshair')return s.kind;
   if(s.kind!=='ring'){const a=accent();return cached(s.kind+a,()=>url(iconSVG(s.kind,a),...HOT[s.kind],'crosshair'));}
   if(s.mode==='css'){const k=Math.round(s.d*2)/2,h=Math.round(ringBox(k)/2);return cached('r'+k,()=>url(ringSVG(k),h,h,'crosshair'));}
   return S.cross?'crosshair':'none';}
  function apply(s){if(disposed)return;const c=cursorFor(s);if(c!==applied){target.style.cursor=c;applied=c;}cur=s;live={...s,cursor:c,over,drawn:null};}
  // ---------- Representaciones del anillo ----------
  const domEl=()=>{if(!dom&&!disposed){dom=document.createElement('div');dom.className='glt-brush-cursor';dom.setAttribute('aria-hidden','true');
   dom.style.cssText='position:fixed;left:0;top:0;pointer-events:none;z-index:2147483645;border-radius:50%;box-sizing:border-box;border:1px solid #fff;box-shadow:0 0 0 1px #000,inset 0 0 0 1px #000;display:none;will-change:transform';document.body.append(dom);}return dom;};
  const layerEl=()=>{if(!layer&&!disposed){layer=document.createElement('canvas');layer.className='glt-cursor-layer';layer.setAttribute('aria-hidden','true');
   layer.style.cssText='position:fixed;left:0;top:0;pointer-events:none;z-index:2147483645';document.body.append(layer);lg=layer.getContext('2d');fit();}return layer;};
  function fit(){if(!layer)return;const k=devicePixelRatio||1;layer.width=Math.ceil(innerWidth*k);layer.height=Math.ceil(innerHeight*k);layer.style.width=innerWidth+'px';layer.style.height=innerHeight+'px';dirty=null;}
  function clearLayer(){if(dirty&&lg){lg.clearRect(...dirty);dirty=null;}}
  function drawLayer(px,py,d){const k=devicePixelRatio||1,r=d/2,R=r+8;clearLayer();lg.lineWidth=k;
   for(const [col,rr] of [['#000',r+0.5],['#fff',Math.max(0.5,r-0.5)]]){lg.strokeStyle=col;lg.beginPath();lg.arc(px*k,py*k,rr*k,0,Math.PI*2);lg.stroke();}
   if(d<7)for(const [col,w] of [['#000',2],['#fff',1]]){lg.strokeStyle=col;lg.lineWidth=w*k;lg.beginPath();for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]]){lg.moveTo((px+dx*(r+2))*k,(py+dy*(r+2))*k);lg.lineTo((px+dx*(r+5))*k,(py+dy*(r+5))*k);}lg.stroke();}
   dirty=[(px-R)*k-2,(py-R)*k-2,2*R*k+4,2*R*k+4];}
  function domFrame(){raf=0;const s=cur;if(!dom)return;if(!over||s?.kind!=='ring'||s.mode!=='dom'){dom.style.display='none';return;}
   dom.style.display='block';dom.style.width=dom.style.height=s.d+'px';dom.style.transform=`translate(${x-s.d/2}px,${y-s.d/2}px)`;}
  // Muestra lo que corresponde al estado actual en la posición (px, py).
  // inFrame: llamada desde un fotograma (ráfaga de recálculo); el anillo DOM se escribe en ese mismo fotograma.
  function render(px,py,inFrame){if(disposed)return;const s=cur;const ringMode=over&&s?.kind==='ring'?s.mode:null;if(live){live.over=over;live.drawn=ringMode;live.at=[px,py];}
   if(ringMode==='canvas'){if(layerEl())drawLayer(px,py,s.d);}else clearLayer();
   if(ringMode==='dom'){domEl();if(inFrame){cancelAnimationFrame(raf);domFrame();}else if(!raf)raf=requestAnimationFrame(domFrame);}else if(dom&&dom.style.display!=='none')dom.style.display='none';}
  const sameState=(a,b)=>a&&b&&a.kind===b.kind&&a.d===b.d&&a.mode===b.mode;
  function refresh(inFrame){const s=compute();if(!sameState(s,cur))apply(s);render(x,y,inFrame);}
  // La herramienta nativa se aplica unos fotogramas después de la tecla o el clic (sincronización con Gartic): tras cada
  // evento se recalcula durante una ráfaga corta (8 fotogramas, ~130 ms) y después se detiene; en reposo no hay trabajo.
  let pendingRefresh=0,burst=0;const tickRefresh=()=>{pendingRefresh=0;refresh(true);if(--burst>0&&!disposed)pendingRefresh=requestAnimationFrame(tickRefresh);};
  const later=()=>{burst=8;if(!pendingRefresh)pendingRefresh=requestAnimationFrame(tickRefresh);};
  function onMove(e,predicted){x=e.clientX;y=e.clientY;over=target.contains(e.target)&&!e.target.closest?.('.glt-native-bar');
   const s=compute();if(!sameState(s,cur))apply(s);
   let px=x,py=y;if(predicted){const p=predicted[predicted.length-1];if(p){px=p.clientX;py=p.clientY;}}render(px,py);}
  const raw=S.raw&&'onpointerrawupdate' in window;
  document.addEventListener(raw?'pointerrawupdate':'pointermove',e=>onMove(e,S.raw?e.getPredictedEvents?.():null),opt);
  document.addEventListener('pointerdown',e=>onMove(e),opt);
  document.addEventListener('pointerout',e=>{if(!e.relatedTarget||!target.contains(e.relatedTarget)){over=false;render(x,y);}},opt);
  // Cambios sin mover el puntero (atajos de canvas-shortcuts, TourBox, Espacio, rueda, barra, pantalla completa): un único
  // recálculo en el siguiente fotograma, sin bucle.
  for(const t of ['keydown','keyup','wheel','pointerup','click'])window.addEventListener(t,later,opt);
  window.addEventListener('blur',later,opt);
  window.addEventListener('resize',()=>{fit();later();},opt);document.addEventListener('fullscreenchange',()=>{fit();later();},opt);
  // Tema de Core: los iconos usan --glt-accent; se regeneran cuando Core publica un tema nuevo en :root.
  const themeObserver=new MutationObserver(()=>{for(const k of [...cache.keys()])if(!k.startsWith('r'))cache.delete(k);applied=null;if(cur)apply(cur);});
  ac.signal.addEventListener('abort',()=>themeObserver.disconnect(),{once:true});themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['style','data-glt-theme']});
  refresh();
  return ()=>{disposed=true;ac.abort();cancelAnimationFrame(raf);cancelAnimationFrame(pendingRefresh);themeObserver.disconnect();dom?.remove();layer?.remove();target.style.cursor=original;live=null;};
 }});

 // ---------- Ajustes: «Cursor y visualización» en la sección del Lienzo del Core ----------
 let box=null;
 function preview(id){const s=STYLES[id],d=18,n=ringBox(d),c=n/2;
  const cross=s.cross?`<path d="M${c} 3V${n-3}M3 ${c}H${n-3}" stroke="#000" stroke-width="2"/><path d="M${c} 3V${n-3}M3 ${c}H${n-3}" stroke="#fff"/>`:'';
  const tile=(bg,t)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${n} ${n}" style="background:${bg};border-radius:4px" aria-hidden="true">${ringSVG(d).replace(/^<svg[^>]*>|<\/svg>$/g,'')}${cross}${t}</svg>`;
  const tag=s.ring==='css'?'':`<text x="${n-2}" y="${n-2}" font-size="7" text-anchor="end" fill="${'currentColor'}">${s.ring==='dom'?'DOM':'capa'}</text>`;
  return tile('#ffffff','')+tile('#1b1f2b',tag);}
 function renderSettings(){if(!box)return;box.querySelector('[name=cursorOn]').checked=enabled();for(const r of box.querySelectorAll('[name=cursorStyle]'))r.checked=r.value===style;
  box.querySelector('.glt-cursor-hint').textContent=STYLES[style].hint;box.classList.toggle('glt-cursor-off',!enabled());}
 function mountSettings(){const h=document.getElementById('glt-canvas-module-settings');if(!h||h.querySelector('#glt-canvas-cursor'))return;
  box=document.createElement('fieldset');box.id='glt-canvas-cursor';
  box.innerHTML='<legend>Cursor y visualización</legend><label><input type="checkbox" name="cursorOn"> Indicador de tamaño y cursores de herramienta</label>'+
   '<div class="glt-cursor-styles" role="radiogroup" aria-label="Estilo del cursor">'+Object.entries(STYLES).map(([id,s])=>`<label class="glt-cursor-style" title="${s.hint}"><input type="radio" name="cursorStyle" value="${id}"><span class="glt-cursor-preview">${preview(id)}</span><span>${s.label}</span></label>`).join('')+'</div>'+
   '<small class="glt-cursor-hint"></small><small>El estilo no cambia el grosor real del pincel. Pipeta, relleno y lazo usan iconos con el acento del tema; formas, la cruz; desplazar con Espacio, la mano.</small>';
  box.querySelector('[name=cursorOn]').addEventListener('change',e=>window.GLTNativeExtras?.update({brushCursor:e.target.checked}));
  for(const r of box.querySelectorAll('[name=cursorStyle]'))r.addEventListener('change',()=>setStyle(r.value));
  h.append(box);renderSettings();}
 const CSS='#glt-canvas-cursor .glt-cursor-styles{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}#glt-canvas-cursor .glt-cursor-style{display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px;border:1px solid var(--glt-edge,#697895);border-radius:6px;cursor:pointer;color:var(--glt-text,#f4f6ff);font-size:11px}'+
  '#glt-canvas-cursor .glt-cursor-style:has(input:checked){border-color:var(--glt-accent,#8fd3ff);box-shadow:0 0 0 1px var(--glt-accent,#8fd3ff)}#glt-canvas-cursor .glt-cursor-style input{position:absolute;opacity:0;pointer-events:none}'+
  '#glt-canvas-cursor .glt-cursor-preview{display:flex;gap:2px;color:var(--glt-muted,#c9cfe0)}#glt-canvas-cursor small{display:block;color:var(--glt-muted,#c9cfe0)}#glt-canvas-cursor.glt-cursor-off .glt-cursor-styles{opacity:.45}';
 function ensureStyle(on){let s=document.getElementById('glt-canvas-cursor-style');if(on&&!s){s=document.createElement('style');s.id='glt-canvas-cursor-style';s.textContent=CSS;document.head.append(s);}else if(!on)s?.remove();}
 function setStyle(id){if(!STYLES[id]||id===style)return;style=id;try{chrome.storage.local.set({[STORE]:{style}});}catch{}renderSettings();NC.remountFeatures?.();}
 const observer=new MutationObserver(mountSettings);
 function setModule(on){ensureStyle(on);if(on){observer.observe(document.documentElement,{childList:true,subtree:true});mountSettings();}else{observer.disconnect();box?.remove();box=null;}}
 bus().addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 try{chrome.storage.local.get([STORE,'glt:module:Lienzo:config'],d=>{const s=d?.[STORE]?.style;if(STYLES[s])style=s;if(d?.['glt:module:Lienzo:config']?.enabled===false)setModule(false);renderSettings();NC.remountFeatures?.();});}catch{}
 setModule(true);
 // Diagnóstico de solo lectura (pruebas del laboratorio): estado, cursor aplicado y representación activa del anillo.
 window.GLTCanvasCursor=Object.freeze({styles:Object.keys(STYLES),get style(){return style;},setStyle,CSS_MAX,diagnostics:()=>({style,live:live&&{...live,at:live.at&&[...live.at]},cache:cache.size})});
})();
