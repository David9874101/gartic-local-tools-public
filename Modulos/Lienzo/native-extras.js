// Funciones complementarias de GLT Native Canvas. Cada una se monta con la sesión nativa (GLTNativeCanvas.registerFeature)
// y se libera con ella; ninguna se transmite al servidor. Los controles clonan nodos nativos para conservar su estilo.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas;if(!NC?.registerFeature)return;
 const STORE='gltNativeExtras';
 const DEFAULTS={grid:false,gridSize:50,sketch:false,recent:[],palette:'native',toolsOffset:null,toolsOrder:'original'};
 // Estilos propios con alcance a los nodos GLT; el anillo nativo solo se oculta con un color personalizado activo.
 const CSS='.glt-colors-extra{margin:0 0 4px;padding:3px 0 0;border-radius:6px;background:rgba(255,255,255,.07)}'+
  '.glt-colors-head{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 3px 2px;font:11px/1.2 inherit;color:rgba(255,255,255,.75);min-height:16px}'+
  '.glt-palette-mode{width:18px;height:18px;padding:0;border:2px solid rgba(255,255,255,.85);border-radius:50%;cursor:pointer;flex:none;background:linear-gradient(135deg,#000 0 50%,#fff 50% 100%)}'+
  '.glt-palette-mode[data-mode=wheel]{background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)}'+
  '.glt-colors-extra .glt-colors-sep{margin:3px 0}'+
  '.glt-wheel{display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;box-sizing:border-box;padding:2px 0}.glt-wheel-canvas{cursor:crosshair;touch-action:none;border-radius:50%}'+
  '.glt-wheel-value{width:100%;box-sizing:border-box;margin:0;accent-color:#fff}.glt-wheel-out{display:flex;align-items:center;gap:6px;color:#fff;font:12px monospace}.glt-wheel-chip{width:18px;height:18px;border-radius:4px;box-shadow:0 0 0 2px #fff}'+
  'html[data-glt-custom-color] .colors .colorslist:not([data-glt-recent]) .color.sel{box-shadow:none!important}';
 function ensureStyle(on){let s=document.getElementById('glt-native-extras-style');if(on&&!s){s=document.createElement('style');s.id='glt-native-extras-style';s.textContent=CSS;document.head.append(s);}else if(!on)s?.remove();}
 let settings={...DEFAULTS};
 const save=()=>{try{chrome.storage.local.set({[STORE]:settings});}catch{}};
 const update=patch=>{settings={...settings,...patch};save();renderSettings();NC.remountFeatures();};
 // Botones en el grupo de herramientas GLT (estilo nativo e iconos SVG de native-canvas.js).
 const nativeButton=(api,icon,title,onClick)=>api.addToolButton?.(icon,title,onClick)||null;

 // 1. Cuadrícula de referencia: solo visual, sigue la transformación de la vista (zoom/rotación) y nunca se transmite.
 NC.registerFeature({id:'grid',mount(api){
  const btn=nativeButton(api,'grid','Cuadrícula de referencia (GLT, no se envía)',()=>update({grid:!settings.grid}));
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
 const hsv=(h,s,v)=>{const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));};return '#'+[f(5),f(3),f(1)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('').toUpperCase();};
 // Elegir un color: si existe en la paleta nativa se pulsa esa muestra (Gartic actualiza su indicador); si no, el motor
 // GLT toma el color y el indicador nativo se oculta (data-glt-custom-color) para que solo haya uno visible.
 function chooseColor(api,c){const n=nativeSwatches().find(s=>toHex(getComputedStyle(s).backgroundColor)===c);if(n){n.click();setTimeout(api.applySync,30);return;}api.setColor(c);}
 NC.registerFeature({id:'colors',mount(api){
  const list=nativeList();if(!list)return null;const box=list.parentElement,ref=list.querySelector('.color');if(!ref)return null;
  const unsub=window.GLTCanvasProxy?.subscribe?.((n,item)=>{if(item&&['stroke:start','lasso','fill','shape'].includes(item.type)&&item.tool!=='eraser')pushRecent(item.color);});
  const wrap=document.createElement('div');wrap.className='glt-colors-extra';
  const head=document.createElement('div');head.className='glt-colors-head';const title=document.createElement('span');title.textContent='Recientes';
  const mode=document.createElement('button');mode.type='button';mode.className='glt-palette-mode';
  mode.title=settings.palette==='wheel'?'Rueda cromática activa · pulsa para la paleta de Gartic':'Paleta de Gartic activa · pulsa para la rueda cromática';
  mode.dataset.mode=settings.palette==='wheel'?'wheel':'native';
  mode.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();update({palette:settings.palette==='wheel'?'native':'wheel'});},{signal:api.signal});
  head.append(title,mode);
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
  if(settings.palette==='wheel'){
   wheelEl=document.createElement('div');wheelEl.className='glt-wheel';const W=Math.max(80,Math.floor(box.clientWidth||list.clientWidth||100));
   const cv=document.createElement('canvas');cv.width=cv.height=W*2;cv.className='glt-wheel-canvas';cv.style.width=cv.style.height=W+'px';
   const range=document.createElement('input');range.type='range';range.min='0';range.max='100';range.step='1';range.value=String(settings.wheelV??100);range.className='glt-wheel-value';range.title='Luminosidad';
   const out=document.createElement('div');out.className='glt-wheel-out';const chip=document.createElement('span');chip.className='glt-wheel-chip';const label=document.createElement('code');label.className='glt-wheel-label';out.append(chip,label);
   wheelEl.append(cv,range,out);hide(list);box.insertBefore(wheelEl,list);
   let h=settings.wheelH??0,sat=settings.wheelS??0;const size=cv.width;
   const draw=()=>{const g=cv.getContext('2d'),r=size/2,v=Number(range.value)/100,img=g.createImageData(size,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=x-r+.5,dy=y-r+.5,d=Math.hypot(dx,dy),i=(y*size+x)*4;if(d>r)continue;
     const c=hsv((Math.atan2(dy,dx)*180/Math.PI+360)%360,d/r,v);img.data[i]=parseInt(c.slice(1,3),16);img.data[i+1]=parseInt(c.slice(3,5),16);img.data[i+2]=parseInt(c.slice(5,7),16);img.data[i+3]=255;}
    g.putImageData(img,0,0);const mx=r+Math.cos(h*Math.PI/180)*sat*r,my=r+Math.sin(h*Math.PI/180)*sat*r;g.lineWidth=3;g.strokeStyle='#fff';g.beginPath();g.arc(mx,my,7,0,7);g.stroke();g.strokeStyle='#000';g.lineWidth=1;g.beginPath();g.arc(mx,my,9,0,7);g.stroke();};
   const current=()=>hsv(h,sat,Number(range.value)/100);
   const apply=()=>{const c=current();api.setColor(c);label.textContent=c;chip.style.background=c;settings={...settings,wheelH:h,wheelS:sat,wheelV:Number(range.value)};save();draw();};
   const pickAt=e=>{const q=cv.getBoundingClientRect(),x=(e.clientX-q.left)/q.width*2-1,y=(e.clientY-q.top)/q.height*2-1;h=(Math.atan2(y,x)*180/Math.PI+360)%360;sat=Math.min(1,Math.hypot(x,y));apply();};
   let dragging=false;
   cv.addEventListener('pointerdown',e=>{dragging=true;try{cv.setPointerCapture(e.pointerId);}catch{}pickAt(e);e.preventDefault();e.stopPropagation();},{signal:api.signal});
   cv.addEventListener('pointermove',e=>{if(dragging)pickAt(e);},{signal:api.signal});
   cv.addEventListener('pointerup',e=>{if(!dragging)return;dragging=false;pickAt(e);pushRecent(current());},{signal:api.signal});
   range.addEventListener('input',apply,{signal:api.signal});range.addEventListener('change',()=>pushRecent(current()),{signal:api.signal});
   draw();label.textContent=current();chip.style.background=current();
  }
  const insert=()=>{const l=nativeList();if(!l)return;if(!wrap.isConnected)l.parentElement.insertBefore(wrap,wheelEl&&wheelEl.parentElement===l.parentElement?wheelEl:l);if(wheelEl&&!wheelEl.isConnected){hide(l);l.parentElement.insertBefore(wheelEl,l);}};
  insert();
  // Indicador único: marca la muestra propia igual al color activo del motor.
  const mark=()=>{const c=api.getColor?.()?.toUpperCase();for(const s of grid.children)s.classList.toggle('sel',!!document.documentElement.dataset.gltCustomColor&&s.dataset.gltSwatch===c);};
  // React puede volver a montar la paleta: se reinserta sin duplicar (los nodos son siempre los mismos).
  const timer=setInterval(()=>{insert();mark();},300);
  return()=>{clearInterval(timer);try{unsub?.();}catch{}wrap.remove();wheelEl?.remove();for(const l of document.querySelectorAll('.colors .colorslist[data-glt-hidden]')){l.style.display=prevDisplay==='none'?'':prevDisplay;delete l.dataset.gltHidden;}};}});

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
 function renderSettings(){if(!box)return;box.querySelector('[name=grid]').checked=settings.grid;box.querySelector('[name=gridSize]').value=settings.gridSize;box.querySelector('[name=sketch]').checked=settings.sketch;box.querySelector('[name=toolsOrder]').value=settings.toolsOrder;}
 function mountSettings(){const h=document.getElementById('glt-canvas-module-settings');if(!h||h.querySelector('#glt-native-extras'))return;
  box=document.createElement('fieldset');box.id='glt-native-extras';box.innerHTML='<legend>GLT Native Canvas · extras</legend>'+
   '<label><input type="checkbox" name="grid"> Cuadrícula de referencia</label> <label>celda <input type="number" name="gridSize" min="4" max="400" step="1" style="width:5em"> px</label>'+
   '<label>Orden de herramientas <select name="toolsOrder"><option value="original">original</option><option value="reverse">invertido</option></select></label> <button type="button" name="toolsReset">Restaurar posición original</button>'+
   '<details><summary>Avanzado</summary><label><input type="checkbox" name="sketch"> Capa de boceto (experimental, local)</label></details>';
  box.querySelector('[name=grid]').addEventListener('change',e=>update({grid:e.target.checked}));
  box.querySelector('[name=toolsOrder]').addEventListener('change',e=>update({toolsOrder:e.target.value==='reverse'?'reverse':'original'}));
  box.querySelector('[name=toolsReset]').addEventListener('click',()=>update({toolsOffset:null,toolsOrder:'original'}));
  box.querySelector('[name=sketch]').addEventListener('change',e=>update({sketch:e.target.checked}));
  box.querySelector('[name=gridSize]').addEventListener('change',e=>update({gridSize:Math.max(4,Math.min(400,Number(e.target.value)||50))}));
  h.append(box);renderSettings();}
 const settingsObserver=new MutationObserver(mountSettings);
 function setModule(on){ensureStyle(on);if(on){settingsObserver.observe(document.documentElement,{childList:true,subtree:true});mountSettings();}else{settingsObserver.disconnect();box?.remove();box=null;}}
 window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 try{chrome.storage.local.get([STORE,'glt:module:Lienzo:config'],d=>{settings={...DEFAULTS,...(d?.[STORE]||{})};if(d?.['glt:module:Lienzo:config']?.enabled===false)setModule(false);renderSettings();NC.remountFeatures();});}catch{}
 setModule(true);
 window.GLTNativeExtras=Object.freeze({get settings(){return {...settings}},update});
})();
