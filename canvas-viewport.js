(() => {
 'use strict';
 if(document.querySelector('.glt-vp-ui'))return;
 const ui=document.createElement('section');ui.className='glt-vp-ui';ui.setAttribute('aria-label','Controles del lienzo');
 const make=(text,action)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',action);ui.append(b);return b};
 let host=null,scale=1,dx=0,dy=0,base=null,space=false,drag=null,drawing=false;
 let cachedTarget=null,wasAvailable=false,frameQueued=false;
 let capturedPanTarget=null;
 let normalPan=null,normalDrag=null;
 function normalTarget(){const t=target();if(!t||!supported())return null;const css=getComputedStyle(t);return css.transform==='none'?t:(normalPan?.el===t?t:null)}
 function initNormalPan(){const el=normalTarget();if(!el)return null;if(normalPan?.el===el)return normalPan;
  resetNormalPan();normalPan={el,x:0,y:0,original:el.style.getPropertyValue('transform'),priority:el.style.getPropertyPriority('transform')};return normalPan}
 function renderNormalPan(){if(normalPan?.el?.isConnected)normalPan.el.style.setProperty('transform',`translate3d(${normalPan.x}px,${normalPan.y}px,0)`,'important')}
 function resetNormalPan(){if(normalDrag){try{if(normalDrag.el.hasPointerCapture(normalDrag.id))normalDrag.el.releasePointerCapture(normalDrag.id)}catch(_){}}normalDrag=null;
  if(normalPan){const n=normalPan; if(n.original)n.el.style.setProperty('transform',n.original,n.priority);else n.el.style.removeProperty('transform');normalPan=null}}

 const clearPanCursor=()=>{document.documentElement.classList.remove('glt-vp-space-pan','glt-vp-dragging')};
 function cancelDrag(){if(capturedPanTarget&&drag){try{if(capturedPanTarget.hasPointerCapture(drag.id))capturedPanTarget.releasePointerCapture(drag.id)}catch(_){}}capturedPanTarget=null;drag=null;clearPanCursor()}
 // Prefer the active Windows Ink pen when the driver reports wheel at a stale mouse location.
 let lastPen=null,lastMouse=null,activePointer=null,swallowPanMouseUntil=0;
 const now=()=>performance.now();
 function rememberPointer(e){
  if(!host||!e.isPrimary||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY)||isPanel(e))return;
  const point={x:e.clientX,y:e.clientY,t:now()};
  if(e.pointerType==='pen'){lastPen=point;activePointer='pen'}
  else if(e.pointerType==='mouse'){
   lastMouse=point;
   // Synthetic pointermouse events can follow pen input. Do not steal pen focus.
   if(!lastPen||point.t-lastPen.t>1800)activePointer='mouse';
  }
 }
 function anchor(e){
  const t=now();
  if(lastPen&&t-lastPen.t<3000&&(activePointer==='pen'||!lastMouse||lastPen.t>=lastMouse.t-1800))return lastPen;
  if(e&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY))return {x:e.clientX,y:e.clientY};
  return lastMouse||lastPen||{x:innerWidth/2,y:innerHeight/2};
 }

 const hiddenBranches=new Map();
 function isolateHost(target){
  // Hide only sibling subtrees; avoid recalculating visibility on every canvas child.
  let node=target;while(node?.parentElement){for(const sibling of node.parentElement.children){
   if(sibling===node||sibling===ui||sibling.classList?.contains('glt-canvas-tools'))continue;
   if(!hiddenBranches.has(sibling)){hiddenBranches.set(sibling,[sibling.style.visibility,sibling.style.getPropertyPriority('visibility')]);sibling.style.setProperty('visibility','hidden','important')}
  }node=node.parentElement;if(node===document.documentElement)break}
 }
 function restoreBranches(){for(const [node,[val,priority]] of hiddenBranches){if(val)node.style.setProperty('visibility',val,priority);else node.style.removeProperty('visibility')}hiddenBranches.clear()}
 function broadcast(){window.dispatchEvent(new Event('glt:viewport-change'))}
 const gear=make('⚙',()=>window.dispatchEvent(new Event('glt:canvas-settings-toggle')));gear.title='Configuración del lienzo';gear.setAttribute('aria-label','Configuración del lienzo');

 const snapshots=new Map();
 const toggle=make('⛶',()=>{if(!drawing)host?leave():enter()});toggle.title='Entrar o salir del modo inmersivo (F9)';
 const minus=make('−',()=>zoom(1/1.2,anchor().x,anchor().y));minus.setAttribute('aria-label','Alejar lienzo');
 const percent=document.createElement('output');percent.textContent='100%';ui.append(percent);
 const plus=make('+',()=>zoom(1.2,anchor().x,anchor().y));plus.setAttribute('aria-label','Acercar lienzo');
 const fit=make('Ajustar',()=>{if(!drawing)measure(true)});
 const message=document.createElement('small');ui.append(message);document.documentElement.append(ui);
 function target(){
  if(innerWidth<=640)return null;
  if(cachedTarget?.isConnected&&cachedTarget.querySelector('.drawingContainer:not(.ready) canvas'))return cachedTarget;
  // Transform the smallest stable drawing subtree, not the entire React game core.
  // This substantially reduces the number of DOM layers composited during zoom.
  cachedTarget=[...document.querySelectorAll('.drawingContainer:not(.ready)')].map(c=>{
   const draw=c.closest('.draw');
   if(draw&&draw.offsetWidth>200&&draw.offsetHeight>100&&draw.querySelector('canvas'))return draw;
   const core=c.closest('.core');return core&&core.offsetWidth>200&&core.offsetHeight>100?core:null;
  }).find(Boolean)||null;
  return cachedTarget;
 }
 function supported(){return document.documentElement.dataset.gltNativeCoordinates==='ready'}
 function keep(el,properties){
  let record=snapshots.get(el);if(!record){record=new Map();snapshots.set(el,record)}
  for(const name of properties)if(!record.has(name))record.set(name,[el.style.getPropertyValue(name),el.style.getPropertyPriority(name)]);
 }
 function set(el,name,value){keep(el,[name]);el.style.setProperty(name,value,'important')}
 function restore(){for(const [el,record]of snapshots)for(const [key,[value,priority]]of record)value?el.style.setProperty(key,value,priority):el.style.removeProperty(key);snapshots.clear()}
 function enter(){
  if(!supported()){message.textContent='Adaptador no disponible. Recarga Gartic tras actualizar la extensión.';return}
  const candidate=target();if(!candidate){message.textContent='Abre una ronda de dibujo en escritorio.';return}
  // Do not compose with unknown host transforms, rotation or nonuniform scale.
  const css=getComputedStyle(candidate);
  if(css.transform!=='none'||(css.rotate&&css.rotate!=='none')||(css.scale&&css.scale!=='none')){message.textContent='Esta disposición del lienzo no es compatible; se conserva la vista nativa.';return}
  resetNormalPan();host=candidate;host.classList.add('glt-vp-host');isolateHost(host);
  keep(host,['transform','transform-origin','transition']);set(host,'transform-origin','0 0');set(host,'transition','none');
  // Keep the node in React's original DOM tree. Preserve layout and native scale.
  for(let p=host.parentElement;p&&p!==document.documentElement;p=p.parentElement){set(p,'overflow','visible');set(p,'clip-path','none')}
  document.documentElement.classList.add('glt-vp-active');set(document.documentElement,'overflow','hidden');
  measure(true);update();broadcast();
 }
 function measure(refit){
  if(!host||!host.isConnected)return;
  set(host,'transform','none');host.setAttribute('data-glt-vp-scale','1');
  const r=host.getBoundingClientRect(),sx=r.width/host.offsetWidth,sy=r.height/host.offsetHeight;
  if(!r.width||!r.height||Math.abs(sx-sy)>0.02||sx<=0){leave();message.textContent='Escala de página incompatible; vista nativa restaurada.';return}
  base={left:r.left,top:r.top,width:r.width,height:r.height,parentScale:sx};
  if(refit){scale=Math.min(6,Math.max(.2,Math.min((innerWidth-40)/r.width,(innerHeight-110)/r.height)));dx=(innerWidth-r.width*scale)/2-r.left;dy=76+(innerHeight-94-r.height*scale)/2-r.top}
  render();
 }
 function render(){
  if(!host||!base)return;
  host.setAttribute('data-glt-vp-scale',String(scale));
  // Do not record/recompute CSS snapshots on every zoom/pan frame.
  host.style.setProperty('transform',`translate3d(${dx/base.parentScale}px,${dy/base.parentScale}px,0) scale(${scale})`,'important');
  percent.textContent=Math.round(scale*100)+'%';
 }
 function zoom(factor,x,y){
  if(!host||!base||drawing||drag)return;
  const next=Math.min(8,Math.max(.2,scale*factor)),ratio=next/scale;
  dx=x-base.left-(x-base.left-dx)*ratio;dy=y-base.top-(y-base.top-dy)*ratio;scale=next;render();
 }
 function leave(){
  if(!host)return;
  const old=host;host=null;cancelDrag();space=false;drawing=false;base=null;activePointer=null;lastPen=null;
  old.classList.remove('glt-vp-host');old.removeAttribute('data-glt-vp-scale');restore();restoreBranches();document.documentElement.classList.remove('glt-vp-active');
  update();broadcast();
 }
 function update(){
  if(host&&(!host.isConnected||!host.querySelector('.drawingContainer:not(.ready)')||innerWidth<=640)){leave();return}
  const candidate=host||target();if(normalPan&&normalPan.el!==candidate)resetNormalPan();const available=!!candidate;ui.hidden=!available;
  toggle.textContent=host?'✕':'⛶';toggle.disabled=!host&&!supported();
  for(const b of [minus,plus,fit])b.hidden=!host;percent.hidden=!host;gear.hidden=!available;
  message.textContent=host?'Rueda: zoom · Espacio: mover · Esc: salir':'';
  if(host){ui.classList.remove('glt-vp-title-position');ui.style.left='';ui.style.top='';ui.style.right='';}
  else if(available){
   const rect=candidate.getBoundingClientRect();
   ui.classList.add('glt-vp-title-position');
   // Keep buttons in the upper-right/title area, outside the painting canvas.
   ui.style.left='auto';ui.style.right=Math.max(10,innerWidth-rect.right+8)+'px';
   ui.style.top=Math.max(8,rect.top-49)+'px';
  }

 }
 function editable(e){return !!e.target?.closest?.('input,textarea,select,[contenteditable=true]')}
 function isPanel(e){return !!e.target?.closest?.('.glt-vp-ui,.glt-canvas-tools,#glt-root,#glt-viewer')}
 document.addEventListener('keydown',e=>{
  if(editable(e)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='F9'&&!e.repeat&&!drawing){e.preventDefault();host?leave():enter();return}
  if(!host){if(e.code==='Space'&&!isPanel(e)){space=true;document.documentElement.classList.add('glt-vp-space-pan');e.preventDefault();e.stopImmediatePropagation()}return}
  if(e.code==='Escape'&&!drawing){e.preventDefault();leave()}
  if(e.code==='Space'&&!isPanel(e)){space=true;document.documentElement.classList.add('glt-vp-space-pan');e.preventDefault();e.stopImmediatePropagation()}
 },true);
 document.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;cancelDrag();if(normalDrag)normalDrag=null;clearPanCursor();e.preventDefault();if(host)e.stopImmediatePropagation()}},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){space=false;cancelDrag();normalDrag=null;drawing=false}});
 window.addEventListener('blur',()=>{space=false;cancelDrag();normalDrag=null;drawing=false;activePointer=null;lastPen=null});
 document.addEventListener('wheel',e=>{
  if(!host||isPanel(e)||e.ctrlKey||e.metaKey)return;
  e.preventDefault();e.stopImmediatePropagation();const at=anchor(e);zoom(Math.exp(-e.deltaY*(e.deltaMode===1?.025:.0015)),at.x,at.y);
 },{capture:true,passive:false});
 // Track pen hover/contact even when the driver's mouse position is elsewhere.
 for(const type of ['pointerover','pointermove','pointerrawupdate','pointerdown'])document.addEventListener(type,rememberPointer,true);
 document.addEventListener('pointerout',e=>{if(e.pointerType==='pen'&&!e.relatedTarget&&!drag){activePointer=null}},true);
 // Suppress the initiating pointerdown before Gartic handles it. Capture so that
 // Space + pen works the same as Space + mouse, without accidental painting.
 document.addEventListener('pointerdown',e=>{
  if(!host){if(space&&!isPanel(e)&&normalTarget()?.contains(e.target)&&(e.button===0||e.pointerType==='pen')){
   const n=initNormalPan();if(n){normalDrag={id:e.pointerId,el:e.target,x:e.clientX,y:e.clientY,dx:n.x,dy:n.y};
    swallowPanMouseUntil=now()+550;document.documentElement.classList.add('glt-vp-dragging');e.preventDefault();e.stopImmediatePropagation();
    try{e.target.setPointerCapture(e.pointerId)}catch(_){}}}return}
  if(isPanel(e)||!host.contains(e.target))return;
  if((space&&(e.button===0||e.pointerType==='pen'))||e.button===1){
   if(drawing)return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx,dy};capturedPanTarget=e.target;document.documentElement.classList.add('glt-vp-dragging');
   swallowPanMouseUntil=now()+500;
   e.preventDefault();e.stopImmediatePropagation();
   try{e.target.setPointerCapture(e.pointerId)}catch(_e){}
  } else if(e.button===0)drawing=true;
 },true);
 document.addEventListener('pointermove',e=>{
  if(!host){if(normalDrag&&normalDrag.id===e.pointerId&&normalPan){normalPan.x=normalDrag.dx+e.clientX-normalDrag.x;normalPan.y=normalDrag.dy+e.clientY-normalDrag.y;renderNormalPan();e.preventDefault();e.stopImmediatePropagation()}
   else if(space&&(e.buttons&1)&&normalTarget()?.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}return}
  if(drag&&drag.id===e.pointerId){
   dx=drag.dx+e.clientX-drag.x;dy=drag.dy+e.clientY-drag.y;
   if(!frameQueued){frameQueued=true;requestAnimationFrame(()=>{frameQueued=false;if(host)render()})}
   e.preventDefault();e.stopImmediatePropagation();
  } else if(space&&host.contains(e.target)&&(e.buttons&1)){
   // Never deliver pressed pointer moves as drawing when Space is held.
   e.preventDefault();e.stopImmediatePropagation();
  }
 },true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{
  if(normalDrag&&normalDrag.id===e.pointerId){normalDrag=null;swallowPanMouseUntil=now()+550;document.documentElement.classList.remove('glt-vp-dragging');e.preventDefault();e.stopImmediatePropagation()}
  if(drag&&drag.id===e.pointerId){
   cancelDrag();swallowPanMouseUntil=now()+500;render();
   e.preventDefault();e.stopImmediatePropagation();
  }
  if(e.button===0||type!=='pointerup')drawing=false;
 },true);
 // Compatibility mouse events can otherwise reach Gartic even after pointer
 // events are cancelled (common with Windows Ink and some browsers).
 for(const type of ['mousedown','mousemove','mouseup','click'])document.addEventListener(type,e=>{
  if(isPanel(e))return;
  if(!host&&!normalDrag&&!space&&now()>=swallowPanMouseUntil)return;
  if(drag||normalDrag||space||(now()<swallowPanMouseUntil&&host.contains(e.target))){
   e.preventDefault();e.stopImmediatePropagation();
  }
 },true);
 window.addEventListener('resize',()=>{if(host&&!drawing)measure(true)});
 
 // Do not repeatedly recalculate DOM geometry during the active drawing round.
 setInterval(()=>{
  if(normalPan&&!normalPan.el.isConnected)resetNormalPan();
  if(host){if(!host.isConnected||!host.querySelector('.drawingContainer:not(.ready)'))leave();return}
  if(!cachedTarget?.isConnected)cachedTarget=null;
  update();
 },3500);
 window.addEventListener('resize',()=>{cachedTarget=null;update()}, {passive:true});
 update();
})();
