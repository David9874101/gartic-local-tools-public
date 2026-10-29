// Funciones complementarias de GLT Native Canvas. Cada una se monta con la sesión nativa (GLTNativeCanvas.registerFeature)
// y se libera con ella; ninguna se transmite al servidor. Los controles clonan nodos nativos para conservar su estilo.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas;if(!NC?.registerFeature)return;
 const STORE='gltNativeExtras';
 const DEFAULTS={grid:false,gridSize:50,sketch:false,recent:[],palette:'native',toolsOffset:null,toolsOrder:'original'};
 let settings={...DEFAULTS};
 const save=()=>{try{chrome.storage.local.set({[STORE]:settings});}catch{}};
 const update=patch=>{settings={...settings,...patch};save();renderSettings();NC.remountFeatures();};
 // Botón con el aspecto exacto de una herramienta nativa (misma clase jsx), sin su icono.
 function nativeButton(api,glyph,title,onClick){const ref=document.querySelector('.tools .tool.undo,.tools .tool.redo');if(!ref)return null;
  const b=ref.cloneNode(false);for(const c of [...b.classList])if(!c.startsWith('jsx-')&&c!=='tool')b.classList.remove(c);b.classList.add('glt-extra');b.removeAttribute('disabled');
  b.type='button';b.title=title;b.textContent=glyph;b.style.font='bold 13px sans-serif';b.style.color='#fff';b.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();onClick(b);},{signal:api.signal});
  ref.parentElement.append(b);return b;}

 // 1. Cuadrícula de referencia: solo visual, sigue la transformación de la vista (zoom/rotación) y nunca se transmite.
 NC.registerFeature({id:'grid',mount(api){
  const btn=nativeButton(api,'#','Cuadrícula de referencia (GLT, no se envía)',()=>update({grid:!settings.grid}));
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
  mode=nativeButton(api,'✎','Capa de boceto (local, no se envía)',()=>set(!on));
  const wipe=nativeButton(api,'⌫','Borrar la capa de boceto',()=>sketch.clear(false));
  return()=>{if(on)set(false);cancelAnimationFrame(raf);sketch.dispose?.();layer.remove();prev.remove();mode?.remove();wipe?.remove();};}});

 // 3. Historial de colores: los últimos colores realmente usados (trazo, forma, cubeta, lazo) en la sección .colors,
 // con nodos clonados de la paleta nativa (mismas clases). Pulsar uno fija el color del motor GLT.
 const MAX_RECENT=8;
 function pushRecent(c){if(!/^#[0-9A-F]{6}$/i.test(c||''))return;c=c.toUpperCase();const list=[c,...(settings.recent||[]).filter(x=>x!==c)].slice(0,MAX_RECENT);
  if(JSON.stringify(list)===JSON.stringify(settings.recent))return;settings={...settings,recent:list};save();window.dispatchEvent(new CustomEvent('glt:native-recent'));}
 function nativeSwatchSection(cls){const list=[...document.querySelectorAll('.colors .colorslist')].find(e=>!e.closest('#glt-native-canvas'));if(!list)return null;
  const sec=list.cloneNode(false);sec.classList.remove('colorslist');sec.classList.add(cls);sec.removeAttribute('style');return {list,sec};}
 function swatch(color,onPick,signal){const ref=document.querySelector('.colors .colorslist .color');if(!ref)return null;const s=ref.cloneNode(false);s.classList.remove('sel');s.classList.add('glt-recent-color');
  s.style.backgroundColor=color;s.dataset.color=color;s.title=color;s.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();onPick(color,s);},{signal});return s;}
 NC.registerFeature({id:'recent',mount(api){
  const unsub=window.GLTCanvasProxy?.subscribe?.((n,item)=>{if(item&&['stroke:start','lasso','fill','shape'].includes(item.type)&&item.tool!=='eraser')pushRecent(item.color);});
  let sec=null,list=null,timer=0;
  const render=()=>{const found=nativeSwatchSection('glt-recent');if(!found)return;list=found.list;sec?.remove();sec=found.sec;sec.dataset.gltRecent='1';
   const pick=(c,el)=>{api.setColor(c);for(const o of sec.children)o.classList.toggle('sel',o===el);};
   for(const c of settings.recent||[]){const s=swatch(c,pick,api.signal);if(s)sec.append(s);}
   if(sec.children.length)list.parentElement.insertBefore(sec,list);};
  render();const onRecent=()=>render();window.addEventListener('glt:native-recent',onRecent,{signal:api.signal});
  // React puede volver a montar la paleta: se reinsertan los nodos propios si desaparecen.
  timer=setInterval(()=>{if((settings.recent||[]).length&&(!sec||!sec.isConnected))render();},500);
  return()=>{clearInterval(timer);try{unsub?.();}catch{}sec?.remove();};}});

 // 4. Selector de paleta: la nativa de Gartic o una rueda cromática (tono/saturación + luminosidad) que fija el color en el
 // motor GLT y muestra el valor efectivo. La lista nativa se oculta solo mientras la rueda está activa y se restaura.
 const hsv=(h,s,v)=>{const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));};return '#'+[f(5),f(3),f(1)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('').toUpperCase();};
 NC.registerFeature({id:'palette',mount(api){
  const found=nativeSwatchSection('glt-palette-switch');if(!found)return null;const {list}=found;
  const ref=list.querySelector('.color');if(!ref)return null;
  const toggle=ref.cloneNode(false);toggle.classList.remove('sel');toggle.classList.add('glt-palette-toggle');toggle.removeAttribute('data-color');
  toggle.title=settings.palette==='wheel'?'Paleta: rueda cromática (pulsa para la paleta de Gartic)':'Paleta: Gartic (pulsa para la rueda cromática)';
  toggle.style.background=settings.palette==='wheel'?'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)':'linear-gradient(135deg,#000 0 50%,#fff 50% 100%)';
  toggle.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();update({palette:settings.palette==='wheel'?'native':'wheel'});},{signal:api.signal});
  const holder=found.sec;holder.append(toggle);list.parentElement.insertBefore(holder,list);
  if(settings.palette!=='wheel')return()=>holder.remove();
  const prevDisplay=list.style.display;list.style.display='none';
  const wheel=nativeSwatchSection('glt-wheel').sec;const size=120;
  const cv=document.createElement('canvas');cv.width=cv.height=size;cv.className='glt-wheel-canvas';cv.style.cssText='width:120px;height:120px;cursor:crosshair;touch-action:none;';
  const range=document.querySelector('.bxopacity input[type=range]')?.cloneNode(false)||document.createElement('input');range.type='range';range.min='0';range.max='100';range.step='1';range.value=String(settings.wheelV??100);range.className+=' glt-wheel-value';range.removeAttribute('disabled');
  const label=document.createElement('span');label.className='glt-wheel-label';label.style.cssText='font:12px monospace;padding:2px 4px;border-radius:4px;';
  wheel.append(cv,range,label);list.parentElement.insertBefore(wheel,list);
  let h=settings.wheelH??0,sat=settings.wheelS??0;
  const draw=()=>{const g=cv.getContext('2d'),r=size/2,v=Number(range.value)/100,img=g.createImageData(size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=x-r+.5,dy=y-r+.5,d=Math.hypot(dx,dy),i=(y*size+x)*4;if(d>r){img.data[i+3]=0;continue;}
    const c=hsv((Math.atan2(dy,dx)*180/Math.PI+360)%360,d/r,v);img.data[i]=parseInt(c.slice(1,3),16);img.data[i+1]=parseInt(c.slice(3,5),16);img.data[i+2]=parseInt(c.slice(5,7),16);img.data[i+3]=255;}
   g.putImageData(img,0,0);};
  const apply=(push=false)=>{const c=hsv(h,sat,Number(range.value)/100);api.setColor(c);label.textContent=c;label.style.background=c;label.style.color=Number(range.value)>55&&sat<.5?'#000':'#fff';
   settings={...settings,wheelH:h,wheelS:sat,wheelV:Number(range.value)};save();if(push)pushRecent(c);};
  const pickAt=e=>{const b=cv.getBoundingClientRect(),x=(e.clientX-b.left)*size/b.width-size/2,y=(e.clientY-b.top)*size/b.height-size/2;h=(Math.atan2(y,x)*180/Math.PI+360)%360;sat=Math.min(1,Math.hypot(x,y)/(size/2));apply();};
  let dragging=false;
  cv.addEventListener('pointerdown',e=>{dragging=true;try{cv.setPointerCapture(e.pointerId);}catch{}pickAt(e);e.preventDefault();e.stopPropagation();},{signal:api.signal});
  cv.addEventListener('pointermove',e=>{if(dragging)pickAt(e);},{signal:api.signal});
  cv.addEventListener('pointerup',e=>{if(!dragging)return;dragging=false;pickAt(e);pushRecent(label.textContent);},{signal:api.signal});
  range.addEventListener('input',()=>{draw();apply();},{signal:api.signal});range.addEventListener('change',()=>pushRecent(label.textContent),{signal:api.signal});
  draw();apply();
  return()=>{wheel.remove();holder.remove();list.style.display=prevDisplay;};}});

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
  const grip=nativeButton(api,'✥','Mover las herramientas (doble clic: posición original)',()=>{});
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
 function setModule(on){if(on){settingsObserver.observe(document.documentElement,{childList:true,subtree:true});mountSettings();}else{settingsObserver.disconnect();box?.remove();box=null;}}
 window.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 try{chrome.storage.local.get([STORE,'glt:module:Lienzo:config'],d=>{settings={...DEFAULTS,...(d?.[STORE]||{})};if(d?.['glt:module:Lienzo:config']?.enabled===false)setModule(false);renderSettings();NC.remountFeatures();});}catch{}
 setModule(true);
 window.GLTNativeExtras=Object.freeze({get settings(){return {...settings}},update});
})();
