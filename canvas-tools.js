(() => {
'use strict';
const NS='glt-canvas-';
const build=(tag,cls,text)=>{const el=document.createElement(tag);el.className=NS+cls;if(text!==undefined)el.textContent=text;return el};
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const root=build('div','tools');root.hidden=true;
const state={picker:'both',paletteLocked:false};
let activeCanvas=null,nativeColors=[],lastToolCanvas=null,lastNativeLookup=0;
let settingsOpen=false,wasImmersive=false;
let lastCanvas=null;
// Diagnostics are sampled only while the drawing settings are visible.
let fpsRAF=0,fpsPrev=0,fpsFrames=0,fpsStart=0,frameMax=0;
const perfDisplay=build('output','performance-display','FPS: — · Frame máximo: —');
function sampleFPS(now){
 if(!settingsOpen||root.hidden){fpsRAF=0;return}
 if(fpsPrev){const gap=now-fpsPrev;frameMax=Math.max(frameMax,gap)}
 fpsPrev=now;fpsFrames++;
 if(!fpsStart)fpsStart=now;
 if(now-fpsStart>=1000){const fps=Math.round(fpsFrames*1000/(now-fpsStart));perfDisplay.textContent='FPS pantalla: '+fps+' · Frame máximo: '+frameMax.toFixed(1)+' ms'+(immersive()?' · Zoom activo':' · Vista normal');fpsStart=now;fpsFrames=0;frameMax=0}
 fpsRAF=requestAnimationFrame(sampleFPS);
}
function updateFPS(){if(settingsOpen&&!fpsRAF){fpsPrev=fpsFrames=fpsStart=frameMax=0;fpsRAF=requestAnimationFrame(sampleFPS)}else if(!settingsOpen&&fpsRAF){cancelAnimationFrame(fpsRAF);fpsRAF=0}}
function immersive(){return document.documentElement.classList.contains('glt-vp-active')}

const status=build('small','status','Selecciona un color o una herramienta.');
function report(msg){status.textContent=msg}
function editable(t){return !!t?.closest?.('input,textarea,select,[contenteditable=true]')}
function locate(){
 // Gartic's native drawing canvas is known. A single targeted lookup avoids
 // repeated full-page canvas scans and forced layout while the pen is moving.
 if(activeCanvas?.isConnected&&activeCanvas.closest('.drawingContainer:not(.ready)'))return activeCanvas;
 const native=document.querySelector('.drawingContainer:not(.ready) canvas');
 if(native?.isConnected)return native;
 return null;
}
const colors=build('div','immersion-colors');
const palette=build('section','immersion-palette');palette.hidden=true;
const paletteHeader=build('div','immersion-palette-header');
const paletteLabel=build('strong','immersion-palette-title','Colores');const paletteLock=build('button','immersion-lock','↔');paletteLock.type='button';paletteLock.title='Fijar o mover paleta';
paletteHeader.append(paletteLabel,paletteLock);
const wheelWrap=build('div','picker-wheel-wrap');const wheel=build('div','picker-wheel');
const hueCursor=build('span','picker-hue-cursor');wheel.append(hueCursor);
const colorValue=build('output','picker-value');colorValue.setAttribute('aria-live','polite');
const sat=build('div','picker-square');const satCursor=build('span','picker-square-cursor');sat.append(satCursor);
const colorPreview=build('div','picker-preview');
wheelWrap.append(wheel,sat,colorPreview,colorValue);
palette.append(paletteHeader,wheelWrap,colors);
let selectedHue=0,selectedS=1,selectedV=1;
function syncLockButton(){paletteLock.textContent=state.paletteLocked?'🔒':'↔';paletteLock.title=state.paletteLocked?'Fijada: pulsar para mover':'Mover paleta: arrastra el encabezado'}
function updatePickerView(){wheelWrap.hidden=state.picker==='swatches';colors.hidden=state.picker==='wheel';sat.style.background=`linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(${selectedHue} 100% 50%))`;const c=hsvRgb(selectedHue,selectedS,selectedV);colorPreview.style.background=`rgb(${c.join(',')})`;
 const radians=(selectedHue-90)*Math.PI/180;
 hueCursor.style.left=(50+40*Math.cos(radians))+'%';hueCursor.style.top=(50+40*Math.sin(radians))+'%';
 satCursor.style.left=(selectedS*100)+'%';satCursor.style.top=((1-selectedV)*100)+'%';
 colorValue.textContent='#'+c.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase()+' · H '+Math.round(selectedHue)+'°';
 wheel.setAttribute('aria-valuenow',String(Math.round(selectedHue)));}
function hsvRgb(h,s,v){let f=n=>{const k=(n+h/60)%6;return Math.round(255*v*(1-s*Math.max(Math.min(k,4-k,1),0)))};return [f(5),f(3),f(1)]}
function chooseColor(rgb){const native=nativeColors.filter(x=>x.el.isConnected);const winner=native.map(item=>({...item,d:dist(rgb,item.c)})).sort((a,b)=>a.d-b.d)[0];if(!winner){report('No encontré la paleta de Gartic.');return}winner.el.click();if(winner.d>1800)report('Color aproximado: Gartic solo admite los colores de su paleta.');}
wheel.tabIndex=0;wheel.setAttribute('role','slider');wheel.setAttribute('aria-label','Tono de color');wheel.setAttribute('aria-valuemin','0');wheel.setAttribute('aria-valuemax','359');
function pickHue(e){const r=wheel.getBoundingClientRect();selectedHue=(Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI+450)%360;updatePickerView();chooseColor(hsvRgb(selectedHue,selectedS,selectedV))}
wheel.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();wheel.setPointerCapture(e.pointerId);pickHue(e)});
wheel.addEventListener('pointermove',e=>{if(wheel.hasPointerCapture(e.pointerId))pickHue(e)});
wheel.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();selectedHue=(selectedHue+(['ArrowRight','ArrowUp'].includes(e.key)?1:359))%360;updatePickerView();chooseColor(hsvRgb(selectedHue,selectedS,selectedV))});
for(const control of [wheel,sat])for(const type of ['pointerup','pointercancel'])control.addEventListener(type,e=>{if(control.hasPointerCapture(e.pointerId))control.releasePointerCapture(e.pointerId)});
function pickSquare(e){const r=sat.getBoundingClientRect();selectedS=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));selectedV=1-Math.min(1,Math.max(0,(e.clientY-r.top)/r.height));satCursor.style.left=(selectedS*100)+'%';satCursor.style.top=((1-selectedV)*100)+'%';updatePickerView();chooseColor(hsvRgb(selectedHue,selectedS,selectedV))}
sat.addEventListener('pointerdown',e=>{e.preventDefault();sat.setPointerCapture(e.pointerId);pickSquare(e)});sat.addEventListener('pointermove',e=>{if(sat.hasPointerCapture(e.pointerId))pickSquare(e)});
const drawingTools=build('section','immersion-tools');drawingTools.hidden=true;
const drawingHeader=build('div','immersion-tools-header');
const drawingTitle=build('strong','immersion-tools-title','✎ Herramientas');
const drawingLock=build('button','immersion-tools-lock','↔');drawingLock.type='button';
drawingLock.title='Fijar posición del cuadro de herramientas';drawingLock.setAttribute('aria-label','Fijar cuadro de herramientas');
drawingHeader.append(drawingTitle,drawingLock);drawingTools.append(drawingHeader);
let drawingLocked=false;
let toolboxCollapsed=false;const collapseBtn=build('button','immersion-tools-collapse','▾');collapseBtn.type='button';collapseBtn.title='Minimizar o expandir herramientas';
drawingHeader.insertBefore(collapseBtn,drawingLock);
collapseBtn.addEventListener('click',()=>{toolboxCollapsed=!toolboxCollapsed;drawingTools.classList.toggle(NS+'toolbox-collapsed',toolboxCollapsed);collapseBtn.textContent=toolboxCollapsed?'▸':'▾'});
function syncDrawingLock(){drawingLock.textContent=drawingLocked?'🔒':'↔';drawingLock.title=drawingLocked?'Desfijar: permitir mover':'Fijar el cuadro en esta posición'}
const drawingList=build('div','immersion-tools-list');drawingTools.append(drawingList);
const toolHint=build('small','immersion-tools-hint','[ / ] cambia entre los 5 grosores nativos de Gartic; el cuentagotas puede alterar la vista previa.');
const sizeLabel=build('strong','immersion-size-title','Grosor');drawingTools.append(sizeLabel);
const sizeChoices=build('div','immersion-size-choices');drawingTools.append(sizeChoices,toolHint);
// Sin deslizador simulado: los grosores deben aplicarse en el control original de Gartic.
const nativeSizeButtons=[];const nativeToolButtons={pen:null,eraser:null};
let sharedSize=2;let selectedTool='pen';
function isExternal(el){return !!el.closest('.glt-canvas-tools,#glt-root,#glt-viewer')}
function textOf(el){return ((el.getAttribute('aria-label')||'')+' '+(el.getAttribute('title')||'')+' '+(el.getAttribute('data-tooltip')||'')+' '+(el.textContent||'')).trim().slice(0,140).toLowerCase()}
function isActionNode(el){return el.matches('button,[role="button"],input[type="button"],[tabindex]')||el.hasAttribute('onclick')||typeof el.onclick==='function'||getComputedStyle(el).cursor==='pointer'}
function nativeButtons(canvas){
 if(!canvas)return[];const scene=canvas.closest('main')||document.body;
 return [...scene.querySelectorAll('button,[role="button"],input[type="button"],[tabindex],[title],[aria-label]')].filter(el=>!isExternal(el)&&el.getBoundingClientRect().width>0)
}
function spatialCandidates(canvas){
 const known=[...(canvas.closest('.draw')||document).querySelectorAll('.options button.thickness')].filter(el=>!isExternal(el)&&!el.disabled);
 if(known.length===5)return known;
 const r=canvas.getBoundingClientRect(),found=[];
 // Gartic Phone's 5 circular size presets sit in a horizontal row below the canvas.
 // Include div/span because some versions use styled nodes with delegated clicks.
 for(const el of document.querySelectorAll('button,[role="button"],[tabindex],div,span')){
  if(isExternal(el))continue;
  const b=el.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
  if(b.width<23||b.width>74||b.height<23||b.height>74||cx<r.left+12||cx>r.left+Math.min(r.width*.58,540)||cy<r.bottom+15||cy>r.bottom+170)continue;
  const css=getComputedStyle(el);
  if(css.display==='none'||css.visibility==='hidden'||css.pointerEvents==='none')continue;
  if(!isActionNode(el)&&!(el.children.length===0&&css.borderRadius&&parseFloat(css.borderRadius)>=10))continue;
  const candidate={el,cx,cy,w:b.width,h:b.height,score:(isActionNode(el)?3:0)+(el.matches('button,[role="button"]')?3:0)};
  const prev=found.find(q=>Math.abs(q.cx-cx)<11&&Math.abs(q.cy-cy)<11);
  if(prev){if(candidate.score>prev.score)Object.assign(prev,candidate)}else found.push(candidate);
 }
 // Pick an evenly spaced row of EXACTLY five native Gartic size controls.
 let best=null,bestScore=Infinity;
 for(const pivot of found){
  const row=found.filter(c=>Math.abs(c.cy-pivot.cy)<=12).sort((a,b)=>a.cx-b.cx);
  for(let i=0;i+5<=row.length;i++){
   const sub=row.slice(i,i+5),steps=sub.slice(1).map((c,j)=>c.cx-sub[j].cx);
   if(steps.some(x=>x<28||x>95))continue;
   const avg=steps.reduce((a,b)=>a+b,0)/4;
   const variance=steps.reduce((a,b)=>a+Math.abs(b-avg),0);
   if(variance>27)continue;
   const score=variance+Math.abs(sub[0].cx-(r.left+52))*.06+Math.abs(pivot.cy-(r.bottom+76))*.1;
   if(score<bestScore){bestScore=score;best=sub}
  }
 }
 return best?best.map(x=>x.el):[];
}
function findTools(canvas){
 const scope=canvas.closest('.draw')||document;
 const penNative=scope.querySelector('button.tool.pen:not(.disabled)'),eraserNative=scope.querySelector('button.tool.ers:not(.disabled)');
 if(penNative&&eraserNative)return {pen:penNative,eraser:eraserNative};
 const all=nativeButtons(canvas);
 const find=(re)=>all.find(el=>re.test(textOf(el))&&!el.closest('.glt-canvas-tools'))||null;
 let pen=find(/(?:^|\s)(?:l[aá]piz|pencil|brush|pincel|pen)(?:\s|$)/i);
 let eraser=find(/borrador|eraser|goma/i);
 if(pen&&eraser)return {pen,eraser};
 // Fallback when Gartic uses icon-only buttons: first two tool buttons
 // immediately to the right of the original drawing canvas.
 const r=canvas.getBoundingClientRect();const found=[];
 for(const el of document.querySelectorAll('button,[role="button"],[tabindex],div,span')){
  if(isExternal(el))continue;const b=el.getBoundingClientRect();
  const cx=b.left+b.width/2,cy=b.top+b.height/2;
  if(b.width<34||b.width>100||b.height<34||b.height>100||cx<r.right+24||cx>r.right+255||cy<r.top+35||cy>r.top+215)continue;
  if(!isActionNode(el))continue;
  const hit={el,cx,cy,score:el.matches('button,[role="button"]')?2:1};
  const same=found.find(x=>Math.abs(x.cx-cx)<12&&Math.abs(x.cy-cy)<12);
  if(same){if(hit.score>same.score)Object.assign(same,hit)}else found.push(hit);
 }
 found.sort((a,b)=>a.cy-b.cy||a.cx-b.cx);
 for(const first of found){
  const pair=found.filter(x=>Math.abs(x.cy-first.cy)<16&&x.cx>first.cx+35&&x.cx<first.cx+125).sort((a,b)=>a.cx-b.cx)[0];
  if(pair){pen=pen||first.el;eraser=eraser||pair.el;break}
 }
 return{pen,eraser};
}
function ensureNativeDrawingTools(force=false){
 const canvas=activeCanvas?.isConnected?activeCanvas:locate();if(!canvas)return false;
 const stale=lastToolCanvas!==canvas||nativeSizeButtons.length!==5||nativeSizeButtons.some(b=>!b?.isConnected)||!nativeToolButtons.pen?.isConnected||!nativeToolButtons.eraser?.isConnected;
 if(!force&&!stale)return true;
 const now=performance.now();if(!force&&lastNativeLookup>0&&now-lastNativeLookup<1000&&lastToolCanvas===canvas)return false;lastNativeLookup=now;lastToolCanvas=canvas;
 refreshDrawingTools(canvas);return nativeSizeButtons.length===5;
}
function paintToolSelection(){for(const button of drawingList.querySelectorAll('button[data-tool]'))button.classList.toggle(NS+'selected',button.dataset.tool===selectedTool);for(const button of sizeChoices.querySelectorAll('button[data-size]'))button.classList.toggle(NS+'selected',Number(button.dataset.size)===sharedSize);}
function setGarticSize(n){
 if(!Number.isInteger(n)||n<0||n>4)return false;
 ensureNativeDrawingTools();const btn=nativeSizeButtons[n];
 if(nativeSizeButtons.length!==5||!btn?.isConnected){toolHint.textContent='Tamaño nativo no detectado; usa los controles de Gartic.';return false}
 btn.click();sharedSize=n;paintToolSelection();
 toolHint.textContent='Grosor '+(n+1)+'/5 · '+(selectedTool==='pen'?'Lápiz':'Borrador');return true;
}
function setGarticTool(tool){ensureNativeDrawingTools();const btn=nativeToolButtons[tool];if(!btn?.isConnected){toolHint.textContent='No se detectó la herramienta '+(tool==='pen'?'Lápiz':'Borrador')+' en Gartic.';return}btn.click();selectedTool=tool;paintToolSelection();setGarticSize(sharedSize)}
function refreshDrawingTools(canvas){
 drawingList.replaceChildren();sizeChoices.replaceChildren();nativeSizeButtons.splice(0);
 const found=findTools(canvas);nativeToolButtons.pen=found.pen;nativeToolButtons.eraser=found.eraser;
 const actions=[['pen','✎'],['eraser','▰']];
 for(const [tool,name] of actions){const b=build('button','immersion-tool',name);b.type='button';b.dataset.tool=tool;b.disabled=!nativeToolButtons[tool];b.title=b.disabled?'Herramienta no detectada':tool==='pen'?'Lápiz':'Borrador';b.setAttribute('aria-label',b.title);b.addEventListener('click',()=>setGarticTool(tool));drawingList.append(b)}
 const sizes=spatialCandidates(canvas);nativeSizeButtons.push(...sizes);
 for(let n=0;n<5;n++){
  const btn=build('button','immersion-size-choice');btn.type='button';btn.dataset.size=String(n);btn.setAttribute('aria-label','Grosor '+(n+1)+' de 5');btn.title='Grosor '+(n+1)+' de 5';
  const dot=build('span','immersion-size-dot');dot.style.width=(5+n*5)+'px';dot.style.height=(5+n*5)+'px';btn.append(dot);
  btn.disabled=nativeSizeButtons.length!==5;btn.addEventListener('click',()=>setGarticSize(n));sizeChoices.append(btn);
 }
 if(!nativeToolButtons.pen||!nativeToolButtons.eraser)toolHint.textContent='No pude identificar ambas herramientas nativas. Los botones no detectados quedan desactivados.';
 else if(sizes.length!==5)toolHint.textContent='Lápiz/Borrador detectados. No encontré los cinco tamaños originales en esta ronda.';
 else toolHint.textContent='[ / ] · 5 grosores nativos. El cuentagotas puede cambiar la vista previa sin cambiar el trazo.';
 paintToolSelection();
}

const basicColors=['#000000','#666666','#0056c7','#ffffff','#999999','#23c0ee','#00852c','#b30000','#904014','#1db83a','#ff1834','#ff7628','#aa711f','#9e005d','#c05a5a','#ffbf25','#f9009f','#ffaaa2'];
function rgbTuple(value){const m=String(value||'').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);return m?[+m[1],+m[2],+m[3]]:null}
function dist(a,b){return Math.pow(a[0]-b[0],2)+Math.pow(a[1]-b[1],2)+Math.pow(a[2]-b[2],2)}
function findNativeColors(canvas){
 const known=[...(canvas.closest('.draw')||document).querySelectorAll('.colors:not(.disabled) .color')].map(el=>({el,c:rgbTuple(getComputedStyle(el).backgroundColor),area:1})).filter(x=>x.c);
 if(known.length)return known;
 const r=canvas.getBoundingClientRect(), found=[];
 for(const el of document.querySelectorAll('button,[role=button],label,div')){
  if(isExternal(el))continue;
  const b=el.getBoundingClientRect();
  if(b.width<17||b.width>68||b.height<17||b.height>68||b.right>r.left+3||b.left<0||b.top<r.top-100||b.bottom>r.bottom+70)continue;
  const color=rgbTuple(getComputedStyle(el).backgroundColor);if(!color)continue;
  if(Math.max(...color)-Math.min(...color)<7&&color[0]>210)continue;
  if(found.some(x=>x.el.contains(el)))continue;
  found.push({el,c:color,area:b.width*b.height});
 }
 return found.sort((a,b)=>b.area-a.area);
}
function buildPalette(canvas){
 colors.replaceChildren();const native=findNativeColors(canvas);nativeColors=native;
 for(const color of basicColors){
  const b=document.createElement('button');b.type='button';b.className=NS+'swatch';b.style.background=color;b.title='Color '+color;
  b.addEventListener('click',()=>{
   const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
   const winner=native.map(item=>({...item,d:dist(rgb,item.c)})).sort((a,b)=>a.d-b.d)[0];
   if(!winner||!winner.el.isConnected||winner.d>7000){report('No se encontró ese color en la paleta de Gartic.');return}
   winner.el.click();setPickerRGB(winner.c);colors.querySelectorAll('button').forEach(n=>n.classList.remove(NS+'selected'));b.classList.add(NS+'selected');
  });colors.append(b);
 }
 if(!native.length)report('No encontré los colores nativos; abre el editor de dibujo para usar la paleta.');
}
function setPickerRGB(rgb){
 const [r,g,b]=rgb.map(x=>x/255),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
 selectedV=max;selectedS=max?delta/max:0;
 if(delta)selectedHue=((max===r?(g-b)/delta:max===g?(b-r)/delta+2:(r-g)/delta+4)*60+360)%360;
 updatePickerView();
}

// Only these panels receive pointer capture. The game's canvas and input are untouched.
const panels=[{el:palette,header:paletteHeader,lock:paletteLock,key:'palette',locked:()=>state.paletteLocked},
 {el:drawingTools,header:drawingHeader,lock:drawingLock,key:'tools',locked:()=>drawingLocked}];
const positions={};
function placePanel(panel){
 const pos=positions[panel.key]||{x:panel.key==='palette'?Math.max(0,innerWidth-200):16,y:90};
 const x=clamp(pos.x,0,Math.max(0,innerWidth-panel.el.offsetWidth));
 const y=clamp(pos.y,0,Math.max(0,innerHeight-panel.el.offsetHeight));
 panel.el.style.left=x+'px';panel.el.style.top=y+'px';
}
for(const panel of panels){
 let drag=null;
 panel.lock.addEventListener('click',()=>{
  if(panel.key==='palette')state.paletteLocked=!state.paletteLocked;else drawingLocked=!drawingLocked;
  syncLockButton();syncDrawingLock();
  chrome.storage.local.set({gltCanvasPaletteLocked:state.paletteLocked,gltCanvasToolboxLocked:drawingLocked});
 });
 panel.header.addEventListener('pointerdown',e=>{
  if(e.button!==0||panel.locked()||e.target.closest('button'))return;
  const r=panel.el.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
  e.preventDefault();panel.header.setPointerCapture(e.pointerId);
 });
 panel.header.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  positions[panel.key]={x:clamp(e.clientX-drag.x,0,Math.max(0,innerWidth-panel.el.offsetWidth)),y:clamp(e.clientY-drag.y,0,Math.max(0,innerHeight-panel.el.offsetHeight))};placePanel(panel);
 });
 const end=e=>{if(!drag||drag.id!==e.pointerId)return;drag=null;if(panel.header.hasPointerCapture(e.pointerId))panel.header.releasePointerCapture(e.pointerId);chrome.storage.local.set({gltCanvasCleanPositions:positions})};
 panel.header.addEventListener('pointerup',end);panel.header.addEventListener('pointercancel',end);
}
const pickerMode=document.createElement('select');pickerMode.setAttribute('aria-label','Selector de color');
for(const [v,t] of [['both','Paleta + rueda'],['wheel','Rueda y cuadrado'],['swatches','Colores de Gartic']]){const o=document.createElement('option');o.value=v;o.textContent=t;pickerMode.append(o)}
pickerMode.addEventListener('change',()=>{state.picker=pickerMode.value;updatePickerView();panels.forEach(placePanel);chrome.storage.local.set({gltCanvasPickerMode:state.picker})});
palette.append(status);
// Only the settings overlay can be opened outside immersive mode. The two tool
// windows belong exclusively to fullscreen drawing and never obstruct Gartic.
const settings=build('section','settings-dialog');settings.hidden=true;
settings.setAttribute('role','dialog');settings.setAttribute('aria-label','Configuración del lienzo');
const settingsHead=build('div','settings-head');
const settingsTitle=build('strong','settings-title','⚙ Lienzo y paneles');
const settingsClose=build('button','settings-close','×');settingsClose.type='button';settingsClose.title='Cerrar configuración';
settingsHead.append(settingsTitle,settingsClose);settings.append(settingsHead);
const settingsDescription=build('p','settings-description','La paleta de colores y las herramientas aparecen únicamente cuando el lienzo está ampliado.');
settings.append(settingsDescription);
const pickerField=build('label','settings-field');pickerField.append(document.createTextNode('Selector de color'),pickerMode);settings.append(pickerField);
const reset=build('button','core-button','Restablecer posición de los paneles');reset.type='button';
reset.addEventListener('click',()=>{delete positions.palette;delete positions.tools;panels.forEach(placePanel);chrome.storage.local.set({gltCanvasCleanPositions:{}});report('Paneles restaurados.')});
settings.append(reset);
const performanceTitle=build('strong','performance-title','Rendimiento del lienzo');settings.append(performanceTitle,perfDisplay);
const performanceHelp=build('small','performance-help','Mide fotogramas de la pestaña (no FPS del servidor ni latencia exacta del lápiz). El tiempo máximo por fotograma ayuda a identificar tirones.');settings.append(performanceHelp);
const settingsHelp=build('small','settings-help','F9: ampliar/salir · Rueda: zoom · Espacio + arrastrar: mover · [ y ]: grosor · Esc: cerrar');
settings.append(settingsHelp);
root.append(palette,drawingTools,settings);document.documentElement.append(root);
function setSettings(open){settingsOpen=!!open;settings.hidden=!settingsOpen;refresh();updateFPS();}
settingsClose.addEventListener('click',()=>setSettings(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&settingsOpen){e.stopImmediatePropagation();e.preventDefault();setSettings(false)}},true);
window.addEventListener('glt:canvas-settings-toggle',()=>setSettings(!settingsOpen));
window.addEventListener('glt:canvas-settings-open',()=>setSettings(true));
window.addEventListener('glt:viewport-change',refresh);
// Configuración únicamente desde el engranaje superior; no se añade al Core.
function refresh(){
 // If the game is not in a drawing round, there is nothing to inspect.
 const canvas=locate();
 if(!canvas){root.hidden=true;settingsOpen=false;settings.hidden=true;activeCanvas=null;wasImmersive=false;updateFPS();return}
 const changed=activeCanvas!==canvas;activeCanvas=canvas;
 // New round: do not carry over open settings, tool selections, or old color data.
 if(changed){settingsOpen=false;settings.hidden=true;palette.hidden=true;drawingTools.hidden=true;updateFPS();nativeColors=[];lastToolCanvas=null;nativeSizeButtons.length=0;selectedTool='pen';sharedSize=2;}
 const wasHidden=root.hidden;root.hidden=false;
 const show=immersive(),enteredImmersive=show&&!wasImmersive;wasImmersive=show;palette.hidden=!show;drawingTools.hidden=!show;
 settings.hidden=!settingsOpen;
 if(show){
  if(enteredImmersive||changed||wasHidden||lastToolCanvas!==canvas)ensureNativeDrawingTools();
  if(changed||wasHidden||!nativeColors.length||nativeColors.some(x=>!x.el.isConnected))buildPalette(canvas);
  if(enteredImmersive||changed||wasHidden)panels.forEach(placePanel);
 }
}
// Reflect clicks on original controls without cancelling or replacing them.
document.addEventListener('click',e=>{
 const tool=Object.keys(nativeToolButtons).find(k=>nativeToolButtons[k]?.contains(e.target));
 if(tool){selectedTool=tool;paintToolSelection();return}
 const i=nativeSizeButtons.findIndex(b=>b.contains(e.target));if(i>=0){sharedSize=i;paintToolSelection()}
 const color=nativeColors.find(x=>x.el.contains(e.target));if(color)setPickerRGB(color.c);
},{passive:true});
document.addEventListener('keydown',e=>{
 if(root.hidden||editable(e.target)||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
 const direction=e.code==='BracketRight'||e.code==='NumpadAdd'?1:e.code==='BracketLeft'||e.code==='NumpadSubtract'?-1:0;
 if(direction&&setGarticSize(clamp(sharedSize+direction,0,4)))e.preventDefault();
});
chrome.storage.local.get(['gltCanvasPickerMode','gltCanvasPaletteLocked','gltCanvasToolboxLocked','gltCanvasCleanPositions'],r=>{
 if(['both','wheel','swatches'].includes(r.gltCanvasPickerMode))state.picker=r.gltCanvasPickerMode;
 state.paletteLocked=r.gltCanvasPaletteLocked===true;drawingLocked=r.gltCanvasToolboxLocked===true;
 for(const key of ['palette','tools']){const pos=r.gltCanvasCleanPositions?.[key];if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))positions[key]={x:pos.x,y:pos.y}}
 pickerMode.value=state.picker;updatePickerView();syncLockButton();syncDrawingLock();refresh();if(immersive())panels.forEach(placePanel);
});
window.addEventListener('resize',()=>{if(immersive())panels.forEach(placePanel)},{passive:true});
updatePickerView();syncLockButton();syncDrawingLock();refresh();
// Observe round changes at a relaxed cadence, never rebuild UI during drawing.
setInterval(()=>{
 if(!activeCanvas?.isConnected){activeCanvas=null;refresh()}
 else if(root.hidden)refresh();
},2000);
})();
