// Funciones complementarias de GLT Native Canvas. Cada una se monta con la sesión nativa (GLTNativeCanvas.registerFeature)
// y se libera con ella; ninguna se transmite al servidor. Los controles clonan nodos nativos para conservar su estilo.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas;if(!NC?.registerFeature)return;
 const STORE='gltNativeExtras';
 const DEFAULTS={grid:false,gridSize:50,sketch:false,recent:[],palette:'native',toolsOffset:null,toolsOrder:'original',brushCursor:true,labels:true};
 // Estilos propios con alcance a los nodos GLT; el anillo nativo solo se oculta con un color personalizado activo.
 const CSS='.glt-colors-extra{margin:0 0 4px;padding:3px 0 0;border-radius:6px;background:color-mix(in srgb,var(--glt-surface,#47376f) 45%,transparent)}'+
  '.glt-colors-head{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 3px 2px;font:11px/1.2 inherit;color:var(--glt-muted,#e1d5f5);min-height:16px}'+
  '.glt-palette-mode{width:18px;height:18px;padding:0;border:2px solid var(--glt-edge,#9b83cc);border-radius:50%;cursor:pointer;flex:none;background:linear-gradient(135deg,#000 0 50%,#fff 50% 100%)}'+
  '.glt-palette-mode[data-mode=wheel]{background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)}'+
  '.glt-colors-head>span{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.glt-palette-sets{width:18px;height:18px;padding:0;border:0;border-radius:4px;cursor:pointer;flex:none;font:13px/18px sans-serif;color:var(--glt-text,#fff9ed);background:var(--glt-surface,#47376f)}'+
  '.glt-colors-extra .glt-colors-sep{margin:3px 0}'+
  '.glt-wheel{display:flex;flex-direction:column;align-items:center;width:100%;box-sizing:border-box;padding:2px 0}'+
  'html[data-glt-custom-color] .colors .colorslist:not([data-glt-recent]) .color.sel{box-shadow:none!important}'+
  // Control de grosor en el hueco de los cinco botones nativos (ocultos mientras está montado): círculo con el punto del
  // grosor, deslizador y valor. Se adapta al ancho de su mitad de la barra (min-width:0), así que nunca la ensancha.
  'html[data-glt-sizes] .thickness:not(.glt-size *){display:none!important}'+
  '.glt-size{display:flex;align-items:center;gap:8px;flex:1 1 auto;min-width:0;height:100%;box-sizing:border-box;user-select:none;color:var(--glt-text,#fff)}'+
  '.glt-size-dot{flex:none;width:28px;height:28px;box-sizing:content-box;border:2px solid var(--glt-edge,rgba(255,141,174,.6));border-radius:50%;display:flex;align-items:center;justify-content:center;overflow:hidden}'+
  '.glt-size-dot>i{display:block;flex:none;border-radius:50%;background:var(--glt-text,#fff)}'+
  '.glt-size input[type=range]{flex:1 1 auto;min-width:36px;width:auto;margin:0;height:20px;background:none;-webkit-appearance:none;appearance:none;cursor:pointer}'+
  '.glt-size input[type=range]:focus{outline:none}'+
  '.glt-size input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:5px;background:var(--glt-bar,#4e163a)}'+
  '.glt-size input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6.5px;border:none;border-radius:50%;background:var(--glt-accent,#e16d8f)}'+
  '.glt-size output{flex:none;min-width:46px;text-align:right;font:700 12px/1 sans-serif;white-space:nowrap}'+
  // Etiquetas: sobre el borde superior de cada bloque, fuera del flujo (no desplazan nada) y sin recibir el puntero.
  '.glt-label{position:absolute;top:-7px;left:10px;z-index:1;padding:0 5px;border-radius:4px;font:600 9px/12px sans-serif;letter-spacing:.03em;white-space:nowrap;pointer-events:none;color:var(--glt-text,#fff);background:var(--glt-bar,#5e1833)}';
 function ensureStyle(on){let s=document.getElementById('glt-native-extras-style');if(on&&!s){s=document.createElement('style');s.id='glt-native-extras-style';s.textContent=CSS;document.head.append(s);}else if(!on)s?.remove();}
 let settings={...DEFAULTS};
 const save=()=>{try{chrome.storage.local.set({[STORE]:settings});}catch{}};
 const update=patch=>{settings={...settings,...patch};save();renderSettings();NC.remountFeatures();};
 // Botones en el grupo de herramientas GLT (estilo nativo e iconos SVG de native-canvas.js).
 const nativeButton=(api,icon,title,onClick)=>api.addToolButton?.(icon,title,onClick)||null;

 // 1. Cuadrícula de referencia: solo visual, sigue la transformación de la vista (zoom/rotación) y nunca se transmite.
 NC.registerFeature({id:'grid',mount(api){
  const btn=nativeButton(api,'grid','Cuadrícula de referencia (GLT, no se envía)',()=>update({grid:!settings.grid}));
  // Acción «grid» para los atajos (canvas-shortcuts.js); se libera con la función.
  const offAction=NC.registerAction?.('grid',()=>{update({grid:!settings.grid});return true;});if(offAction)api.signal.addEventListener('abort',offAction,{once:true});
  if(btn)btn.classList.toggle('sel',settings.grid);
  if(!settings.grid)return()=>btn?.remove();
  const g=document.createElement('div');g.className='glt-native-grid';const px=Math.max(4,Math.min(400,Number(settings.gridSize)||50));
  g.style.cssText=`position:absolute;width:${api.W}px;height:${api.H}px;pointer-events:none;z-index:1;background-size:${px}px ${px}px;`+
   'background-image:linear-gradient(to right,rgba(48,26,107,.28) 1px,transparent 1px),linear-gradient(to bottom,rgba(48,26,107,.28) 1px,transparent 1px);';
  api.stage.append(g);let raf=0;
  const follow=()=>{raf=requestAnimationFrame(follow);const s=api.surface.style;if(g.style.transform!==s.transform)g.style.transform=s.transform;if(g.style.left!==s.left)g.style.left=s.left;if(g.style.top!==s.top)g.style.top=s.top;};follow();
  return()=>{cancelAnimationFrame(raf);g.remove();btn?.remove();};}});

 // 2. Capa de boceto: oculta tras un ajuste avanzado y desactivada por defecto. Usa el mismo motor (GLTPainter) en modo
 // localOnly y transparente: nada de lo que se dibuja en ella se transmite ni entra en el historial remoto.
 NC.registerFeature({id:'sketch',mount(api){
  if(!settings.sketch)return null;
  const mk=pe=>{const c=document.createElement('canvas');c.width=api.W;c.height=api.H;c.className='glt-native-sketch';c.style.cssText=`position:absolute;width:${api.W}px;height:${api.H}px;opacity:.5;z-index:1;pointer-events:${pe};touch-action:none;`;return c;};
  const layer=mk('none'),prev=mk('none');prev.classList.add('glt-lasso-preview');api.stage.append(layer,prev);
  const sketch=new window.GLTPainter(layer,{localOnly:true,transparent:true});sketch.preview=prev;sketch.viewport=api.viewport;
  let on=false,raf=0,mode=null;
  const follow=()=>{raf=requestAnimationFrame(follow);const s=api.surface.style;for(const el of [layer,prev]){if(el.style.transform!==s.transform)el.style.transform=s.transform;if(el.style.left!==s.left)el.style.left=s.left;if(el.style.top!==s.top)el.style.top=s.top;}};follow();
  const set=v=>{on=v;layer.style.pointerEvents=on?'auto':'none';api.setInputTarget(on?layer:null);api.setActivePainter(on?sketch:null);mode?.classList.toggle('sel',on);api.say(on?'Boceto: lo que dibujes aquí no se envía':'Dibujo normal');};
  mode=nativeButton(api,'sketch','Capa de boceto (local, no se envía)',()=>set(!on));
  const wipe=nativeButton(api,'wipe','Borrar la capa de boceto',()=>sketch.clear(false));
  return()=>{if(on)set(false);cancelAnimationFrame(raf);sketch.dispose?.();layer.remove();prev.remove();mode?.remove();wipe?.remove();};}});

 // 3 y 4. Colores: historial y selector de paleta en un único contenedor propio dentro del panel .colors original.
 // Medido en Gartic real: .colors (154 px) > .content > .box (106×530, columna) > section.marks + section.colorslist
 // (flex-wrap, 3 muestras por fila). La rejilla del historial conserva la clase colorslist para heredar exactamente la
 // rejilla nativa; la rueda ocupa el sitio de la lista nativa y se ajusta a su ancho. Un único indicador de color activo.
 const MAX_RECENT=6;
 const nativeList=()=>[...document.querySelectorAll('.colors .colorslist')].find(e=>!e.closest('.glt-colors-extra'))||null;
 const nativeSwatches=()=>[...(nativeList()?.querySelectorAll('.color')||[])];
 const toHex=c=>{const m=String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);return m?'#'+[m[1],m[2],m[3]].map(v=>Number(v).toString(16).padStart(2,'0')).join('').toUpperCase():null;};
 function pushRecent(c){if(!/^#[0-9A-F]{6}$/i.test(c||''))return;c=c.toUpperCase();const list=[c,...(settings.recent||[]).filter(x=>x!==c)].slice(0,MAX_RECENT);
  if(JSON.stringify(list)===JSON.stringify(settings.recent))return;settings={...settings,recent:list};save();window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:native-recent'));}
 // Elegir un color: pasa a ser el color activo del motor y se refleja en el selector nativo (api.setColor). Si además
 // existe en la paleta nativa, se pulsa esa muestra para que Gartic la marque como seleccionada: un solo indicador.
 function chooseColor(api,c){api.setColor(c);const n=nativeSwatches().find(s=>toHex(getComputedStyle(s).backgroundColor)===c);if(n&&!n.classList.contains('sel'))n.click();}
 // Grosor: ocupa el hueco de los cinco botones nativos de grosor (ocultos mientras está montado; siguen en el DOM para la
 // sincronización y los atajos Grosor 1–5) con el lenguaje visual de la barra de Gartic: un círculo con el punto del grosor,
 // un deslizador como el de la opacidad y el valor. El punto crece en escala logarítmica (1 px → 2 px, 200 px → 26 px) y
 // nunca se sale del círculo. Cabe en el ancho de su mitad: la barra no se ensancha ni empuja la opacidad. La rueda del
 // ratón encima y [ / ] también lo cambian; el valor es el diámetro que se dibuja (el borrador, el doble).
 NC.registerFeature({id:'sizes',mount(api){
  if(!api.stepBrushSize||!Array.isArray(api.sizes))return null;
  const S=api.sizes,MAX=S[S.length-1];
  const box=document.createElement('div');box.className='glt-size';box.title='Grosor (GLT): 1–'+MAX+' px · [ y ] lo cambian · rueda del ratón encima';
  const dot=document.createElement('span');dot.className='glt-size-dot';const pip=document.createElement('i');dot.append(pip);
  const range=document.createElement('input');range.type='range';range.min='0';range.max=String(S.length-1);range.step='1';range.setAttribute('aria-label','Grosor');
  const out=document.createElement('output');box.append(dot,range,out);
  const near=v=>{let k=0;for(let i=1;i<S.length;i++)if(Math.abs(S[i]-v)<Math.abs(S[k]-v))k=i;return k;};
  let shown='';const show=()=>{const p=api.activePainter,real=p?.size,base=api.getBrushSize?.();if(!Number.isFinite(real)||!Number.isFinite(base))return;
   const key=real+'|'+base;if(key===shown)return;shown=key;const k=near(base);if(range.value!==String(k))range.value=String(k);
   out.textContent=String(real).replace('.',',')+' px';
   const d=2+24*Math.log(Math.max(1,Math.min(MAX,real)))/Math.log(MAX);pip.style.width=pip.style.height=d.toFixed(1)+'px';};
  range.addEventListener('input',()=>{api.setBrushSize(S[Number(range.value)]);show();},{signal:api.signal});
  // El deslizador no se queda con el foco: las teclas siguen siendo de Gartic y de GLT.
  range.addEventListener('change',()=>range.blur(),{signal:api.signal});
  box.addEventListener('wheel',e=>{e.preventDefault();api.stepBrushSize(e.deltaY>0?-1:1);show();},{passive:false,signal:api.signal});
  const root=document.documentElement;
  const place=()=>{const th=[...document.querySelectorAll('.thickness')].filter(e=>!e.closest('#glt-native-canvas')&&!box.contains(e));const host=th.at(-1)?.parentElement;
   if(!host){if(box.isConnected)box.remove();delete root.dataset.gltSizes;return;}
   if(box.parentElement!==host)host.append(box);root.dataset.gltSizes='1';show();};
  const soon=()=>{for(const ms of [40,160,360])setTimeout(show,ms);};for(const t of ['keydown','click'])document.addEventListener(t,soon,{capture:true,signal:api.signal});
  place();const timer=setInterval(place,300);
  // Regiones protegidas críticas del gestor de ventanas de Core: el grosor de GLT y el control de opacidad visible (de Gartic o de GLT).
  const visible=e=>e&&e.isConnected&&e.getClientRects().length?[e.getBoundingClientRect()]:[];const WM=window.GLTCore?.windows;
  WM?.protect('lienzo:grosor',{owner:'Lienzo',critical:true,signal:api.signal,rects:()=>visible(box)});
  WM?.protect('lienzo:opacidad',{owner:'Lienzo',critical:true,signal:api.signal,rects:()=>visible([...document.querySelectorAll('.bxopacity')].find(e=>!e.closest('#glt-root,#glt-capa-ventanas')&&e.getClientRects().length))});
  return()=>{clearInterval(timer);box.remove();delete root.dataset.gltSizes;};}});

 // Etiquetas «Grosor», «Opacidad» y «Color» en los bloques de la interfaz de Gartic, para que no se confundan los controles.
 // Posición absoluta sobre el borde superior del bloque: no cambian su tamaño ni mueven sus controles. Si el bloque no tenía
 // posición, se le da relative mientras la etiqueta está montada y se restaura al desmontarla.
 NC.registerFeature({id:'labels',mount(api){
  if(settings.labels===false)return null;
  const labels=new Map(),moved=new Set();
  const hosts=()=>{const th=[...document.querySelectorAll('.thickness')].filter(e=>!e.closest('#glt-native-canvas'));
   return [['Grosor',th.at(-1)?.parentElement],['Opacidad',document.querySelector('.bxopacity')],['Color',document.querySelector('.colors .content')||document.querySelector('.colors')]];};
  const place=()=>{for(const [text,host] of hosts()){let el=labels.get(text);if(!host){el?.remove();continue;}
   if(!el){el=document.createElement('span');el.className='glt-label';el.textContent=text;el.setAttribute('aria-hidden','true');labels.set(text,el);}
   if(el.parentElement===host)continue;if(getComputedStyle(host).position==='static'){host.style.position='relative';moved.add(host);}host.append(el);}};
  place();const timer=setInterval(place,500);
  return()=>{clearInterval(timer);for(const el of labels.values())el.remove();for(const h of moved)h.style.position='';};}});

 NC.registerFeature({id:'colors',mount(api){
  const list=nativeList();if(!list)return null;const box=list.parentElement,ref=list.querySelector('.color');if(!ref)return null;
  const unsub=window.GLTCanvasProxy?.subscribe?.((n,item)=>{if(item&&['stroke:start','lasso','fill','shape'].includes(item.type)&&item.tool!=='eraser')pushRecent(item.color);});
  const wrap=document.createElement('div');wrap.className='glt-colors-extra';
  const head=document.createElement('div');head.className='glt-colors-head';const title=document.createElement('span');title.textContent='Recientes';
  const mode=document.createElement('button');mode.type='button';mode.className='glt-palette-mode';
  mode.title=settings.palette==='wheel'?'Rueda cromática activa · pulsa para la paleta de Gartic':'Paleta de Gartic activa · pulsa para la rueda cromática';
  mode.dataset.mode=settings.palette==='wheel'?'wheel':'native';
  mode.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();update({palette:settings.palette==='wheel'?'native':'wheel'});},{signal:api.signal});
  const sets=document.createElement('button');sets.type='button';sets.className='glt-palette-sets';sets.title='Conjuntos de colores (importar, exportar, favoritos)';sets.textContent='▦';
  sets.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();window.GLTColorManager?.openPanel();},{signal:api.signal});
  head.append(title,...(window.GLTColorManager?[sets]:[]),mode);
  const grid=list.cloneNode(false);grid.dataset.gltRecent='1';grid.removeAttribute('style');
  // Misma disposición que la lista nativa (rejilla flex-wrap), sin depender solo de su clase jsx.
  {const cs=getComputedStyle(list);for(const p of ['display','flexWrap','flexDirection','gap','justifyContent','alignContent','width'])grid.style[p]=cs[p];}
  const sep=box.querySelector('hr')?.cloneNode(false)||document.createElement('hr');sep.classList.add('glt-colors-sep');
  wrap.append(head,grid,sep);
  const renderRecent=()=>{grid.replaceChildren();for(const c of settings.recent||[]){// Solo la clase de la muestra nativa (estilo); ningún otro atributo ajeno (data-*, style, id).
    const s=document.createElement(ref.tagName);s.className=ref.className;s.classList.remove('sel');s.dataset.gltSwatch=c;s.style.backgroundColor=c;s.title=c;
    s.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();chooseColor(api,c);},{signal:api.signal});grid.append(s);}
   grid.hidden=!grid.children.length;title.textContent=grid.children.length?'Recientes':'';};
  renderRecent();window.GLTCore?.events.addEventListener('glt:native-recent',renderRecent,{signal:api.signal});
  // Rueda cromática (tono/saturación + valor) en el lugar de la lista nativa, al ancho del panel.
  // Listas nativas ocultadas por la rueda: se marcan y se restauran todas (React puede sustituir la lista entre medias).
  let wheelEl=null;const prevDisplay=list.dataset.gltHidden?'':list.style.display;const hide=l=>{l.style.display='none';l.dataset.gltHidden='1';};
  // Rueda HSV de GLTColorUI (anillo de tono + cuadrado de saturación/valor) en el lugar de la lista nativa. Conserva los
  // ajustes guardados de la rueda anterior (wheelH, wheelS y wheelV en 0–100).
  if(settings.palette==='wheel'&&window.GLTColorUI){
   wheelEl=document.createElement('div');wheelEl.className='glt-wheel';const W=Math.max(80,Math.floor(box.clientWidth||list.clientWidth||100));
   const keep=(hex,q)=>{settings={...settings,wheelH:q.h,wheelS:q.s,wheelV:Math.round(q.v*100)};save();};
   const wheel=window.GLTColorUI.createWheel({size:W,hsv:{h:settings.wheelH??0,s:settings.wheelS??1,v:(settings.wheelV??100)/100},signal:api.signal,
    onInput:hex=>(api.previewColor||api.setColor)(hex),onCommit:(hex,q)=>{api.setColor(hex);keep(hex,q);pushRecent(hex);}});
   wheelEl.append(wheel.el);hide(list);box.insertBefore(wheelEl,list);
  }
  const insert=()=>{const l=nativeList();if(!l)return;if(!wrap.isConnected)l.parentElement.insertBefore(wrap,wheelEl&&wheelEl.parentElement===l.parentElement?wheelEl:l);if(wheelEl&&!wheelEl.isConnected){hide(l);l.parentElement.insertBefore(wheelEl,l);}};
  insert();
  // Indicador único: marca la muestra propia igual al color activo del motor.
  const mark=()=>{const c=api.getColor?.()?.toUpperCase();for(const s of grid.children)s.classList.toggle('sel',!!document.documentElement.dataset.gltCustomColor&&s.dataset.gltSwatch===c);};
  // React puede volver a montar la paleta: se reinserta sin duplicar (los nodos son siempre los mismos).
  const timer=setInterval(()=>{insert();mark();},300);
  return()=>{clearInterval(timer);try{unsub?.();}catch{}wrap.remove();wheelEl?.remove();for(const l of document.querySelectorAll('.colors .colorslist[data-glt-hidden]')){l.style.display=prevDisplay==='none'?'':prevDisplay;delete l.dataset.gltHidden;}};}});

 // 6. Contorno del pincel y cursores de herramienta: Modulos/Lienzo/canvas-cursor.js (sección «Cursor y visualización»).
 //    La preferencia «brushCursor» se sigue guardando aquí para conservar la configuración de los usuarios.

 // 5. Posición de las herramientas: mover la barra (asa con estilo nativo) e invertir su orden, con persistencia.
 // Solo estilos en línea reversibles sobre .tools (no se mueven nodos gestionados por React); doble clic o el ajuste
 // "Restaurar" vuelven a la posición original.
 NC.registerFeature({id:'layout',mount(api){
  const tools=[...document.querySelectorAll('.tools')].find(e=>!api.own(e)&&e.querySelector('.tool'));if(!tools)return null;
  const inner=tools.querySelector('.tool')?.parentElement||tools;
  const orig={transform:tools.style.transform,flexDirection:inner.style.flexDirection,zIndex:tools.style.zIndex,position:tools.style.position};
  const clamp=o=>o?{x:Math.max(-innerWidth,Math.min(innerWidth,Math.round(o.x))),y:Math.max(-innerHeight,Math.min(innerHeight,Math.round(o.y)))}:null;
  const apply=o=>{tools.style.transform=o?`translate(${o.x}px,${o.y}px)`:orig.transform;if(o){tools.style.position=tools.style.position||'relative';tools.style.zIndex='2147483001';}else{tools.style.position=orig.position;tools.style.zIndex=orig.zIndex;}};
  apply(clamp(settings.toolsOffset));inner.style.flexDirection=settings.toolsOrder==='reverse'?'row-reverse':orig.flexDirection;
  const grip=nativeButton(api,'move','Mover las herramientas (doble clic: posición original)',()=>{});
  if(grip){grip.style.cursor='move';let drag=null;
   grip.addEventListener('pointerdown',e=>{const o=clamp(settings.toolsOffset)||{x:0,y:0};drag={sx:e.clientX,sy:e.clientY,o};try{grip.setPointerCapture(e.pointerId);}catch{}e.preventDefault();e.stopPropagation();},{signal:api.signal});
   grip.addEventListener('pointermove',e=>{if(!drag)return;apply(clamp({x:drag.o.x+e.clientX-drag.sx,y:drag.o.y+e.clientY-drag.sy}));},{signal:api.signal});
   grip.addEventListener('pointerup',e=>{if(!drag)return;const o=clamp({x:drag.o.x+e.clientX-drag.sx,y:drag.o.y+e.clientY-drag.sy});drag=null;settings={...settings,toolsOffset:o.x||o.y?o:null};save();},{signal:api.signal});
   grip.addEventListener('dblclick',e=>{e.preventDefault();update({toolsOffset:null});},{signal:api.signal});}
  return()=>{grip?.remove();tools.style.transform=orig.transform;tools.style.zIndex=orig.zIndex;tools.style.position=orig.position;inner.style.flexDirection=orig.flexDirection;};}});

 // Ajustes en la sección del lienzo del Core (no es un panel flotante).
 let box=null;
 function renderSettings(){if(!box)return;box.querySelector('[name=grid]').checked=settings.grid;box.querySelector('[name=gridSize]').value=settings.gridSize;box.querySelector('[name=sketch]').checked=settings.sketch;box.querySelector('[name=labels]').checked=settings.labels!==false;box.querySelector('[name=toolsOrder]').value=settings.toolsOrder;}
 function mountSettings(){const h=document.getElementById('glt-canvas-module-settings');if(!h||h.querySelector('#glt-native-extras'))return;
  box=document.createElement('fieldset');box.id='glt-native-extras';box.innerHTML='<legend>GLT Native Canvas · extras</legend>'+
   '<label><input type="checkbox" name="grid"> Cuadrícula de referencia</label> <label>celda <input type="number" name="gridSize" min="4" max="400" step="1" style="width:5em"> px</label>'+
   '<label>Orden de herramientas <select name="toolsOrder"><option value="original">original</option><option value="reverse">invertido</option></select></label> <button type="button" name="toolsReset">Restaurar posición original</button>'+
   '<label><input type="checkbox" name="labels"> Etiquetas Grosor / Opacidad / Color</label>'+
   '<details><summary>Avanzado</summary><label><input type="checkbox" name="sketch"> Capa de boceto (experimental, local)</label></details>';
  box.querySelector('[name=grid]').addEventListener('change',e=>update({grid:e.target.checked}));
  box.querySelector('[name=toolsOrder]').addEventListener('change',e=>update({toolsOrder:e.target.value==='reverse'?'reverse':'original'}));
  box.querySelector('[name=toolsReset]').addEventListener('click',()=>update({toolsOffset:null,toolsOrder:'original'}));
  box.querySelector('[name=sketch]').addEventListener('change',e=>update({sketch:e.target.checked}));
  box.querySelector('[name=labels]').addEventListener('change',e=>update({labels:e.target.checked}));
  box.querySelector('[name=gridSize]').addEventListener('change',e=>update({gridSize:Math.max(4,Math.min(400,Number(e.target.value)||50))}));
  h.append(box);renderSettings();}
 const settingsObserver=new MutationObserver(mountSettings);
 function setModule(on){ensureStyle(on);if(on){settingsObserver.observe(document.documentElement,{childList:true,subtree:true});mountSettings();}else{settingsObserver.disconnect();box?.remove();box=null;}}
 window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 try{chrome.storage.local.get([STORE,'glt:module:Lienzo:config'],d=>{settings={...DEFAULTS,...(d?.[STORE]||{})};if(d?.['glt:module:Lienzo:config']?.enabled===false)setModule(false);renderSettings();NC.remountFeatures();});}catch{}
 setModule(true);
 window.GLTNativeExtras=Object.freeze({get settings(){return {...settings}},update,choose:(api,c)=>{c=String(c||'').toUpperCase();if(/^#[0-9A-F]{6}$/.test(c))chooseColor(api,c);}});
})();
