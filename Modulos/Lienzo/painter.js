// Motor de dibujo de laboratorio: no sincroniza con Gartic Phone.
(()=>{'use strict';
class Painter {
 // opts.localOnly: no informa al proxy (nada se transmite ni entra en el historial remoto); opts.transparent: lienzo
 // transparente (capa de boceto) en el que el borrador borra de verdad. opts.sink (solo con localOnly; experimental, capas): recibe
 // las mismas llamadas que el proxy (beginStroke, moveStroke, endStroke, record, stagePixelChange) para capturar en local; no
 // transmite nada. Sin sink, un pintor local no informa a nadie (como la capa de boceto).
 constructor(canvas,opts={}){
  this.localOnly=!!opts.localOnly;this.transparent=!!opts.transparent;this.sink=this.localOnly&&opts.sink&&typeof opts.sink==='object'?opts.sink:null;
  this.canvas=canvas;this.viewport=null;this.ctx=canvas.getContext('2d',{alpha:this.transparent,willReadFrequently:true});
  this.tool='brush';this.size=6;this.sizeScale=1;this.opacity=1;this.color='#171717';this.active=null;this.prev=null;
  this.revision=0;this.undoStack=[];this.redoStack=[];this.pendingBefore=null;this.onChange=null;this.lassoPoints=null;this.preview=null;this.strokeOpacity=1;this.recordedPath=null;this.liveStrokeId=null;this.locked=null;
  this.ctx.lineCap='round';this.ctx.lineJoin='round';this.clear(false);this.install();
 }
 notify(){this.onChange?.();}
 // Configuración del trazo en curso, fijada al empezar: es la que se envía, así que lo pintado no puede diferir de ella.
 // Los cambios durante el trazo actualizan los controles y valen para el siguiente.
 lock(){this.locked={tool:this.tool,color:this.color,size:this.size,opacity:this.opacity};}
 get use(){return this.locked||this;}
 px(){return this.localOnly?this.sink:window.GLTCanvasProxy;}
 // Guarda únicamente los píxeles que cambiaron en cada operación. No se descartan pasos antiguos.
 snapshot(){return this.ctx.getImageData(0,0,this.canvas.width,this.canvas.height);}
 beginChange(){if(this.pendingBefore===null)this.pendingBefore=this.snapshot();}
 // keepEmpty: el trazo ya forma parte del historial remoto aunque no cambie píxeles (borrador sobre blanco, mismo color encima).
 // Conserva una entrada sin parche para que deshacer y rehacer señalen la misma acción en el lienzo y en Gartic.
 commitChange(keepEmpty=false){
  const before=this.pendingBefore;if(!before)return false;this.pendingBefore=null;
  const after=this.snapshot(),a=before.data,b=after.data,w=this.canvas.width,h=this.canvas.height;
  let minX=w,minY=h,maxX=-1,maxY=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4;
   if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3]){
    if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
   }
  }
  if(maxX<0){if(!keepEmpty){this.notify();return false;}const change={empty:true};this.revision++;this.undoStack.push(change);this.px()?.stagePixelChange?.(change);this.redoStack.length=0;this.notify();return true;}
  const bw=maxX-minX+1,bh=maxY-minY+1;
  const oldPixels=new ImageData(bw,bh),newPixels=new ImageData(bw,bh);
  for(let y=0;y<bh;y++){
   const from=((minY+y)*w+minX)*4,to=y*bw*4,count=bw*4;
   oldPixels.data.set(a.subarray(from,from+count),to);
   newPixels.data.set(b.subarray(from,from+count),to);
  }
  const change={x:minX,y:minY,before:oldPixels,after:newPixels};
  this.revision++;this.undoStack.push(change);this.px()?.stagePixelChange?.(change);
  this.redoStack.length=0;this.notify();return true;
 }
 undo(){if(this.inputSuspended)return false;this.finishActive(false);if(!this.undoStack.length)return false;
  const change=this.undoStack.pop();if(!change.empty)this.ctx.putImageData(change.before,change.x,change.y);
  this.revision++;this.redoStack.push(change);this.px()?.record({type:'undo'});this.notify();return true;}
 redo(){if(this.inputSuspended)return false;this.finishActive(false);if(!this.redoStack.length)return false;
  const change=this.redoStack.pop();if(!change.empty)this.ctx.putImageData(change.after,change.x,change.y);
  this.revision++;this.undoStack.push(change);this.px()?.record({type:'redo'});this.notify();return true;}
 clear(record=true){if(this.inputSuspended)return false;if(this.active!==null)this.finishActive(false);if(record)this.beginChange();const c=this.ctx;c.save();c.setTransform(1,0,0,1,0,0);if(this.transparent)c.clearRect(0,0,this.canvas.width,this.canvas.height);else{c.fillStyle='#ffffff';c.fillRect(0,0,this.canvas.width,this.canvas.height);}c.restore();if(record){if(this.commitChange())this.px()?.record({type:'clear'});}else this.notify();}
 // Formas nativas de Gartic (códigos del protocolo): 3 línea, 4 rectángulo, 5 elipse, 6 rectángulo relleno, 7 elipse rellena.
 setShape(kind){if(this.inputSuspended||![3,4,5,6,7].includes(kind))return false;this.finishActive(false);this.tool='shape';this.shapeKind=kind;this.notify();return true;}
 // Mismo dibujo que el renderizador del juego (chunk 560: rect/stroke/fill y elipse con cuatro curvas de Bézier).
 shapePath(c,a,b){const k=this.shapeKind;c.beginPath();if(k===3){c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);return 'stroke';}
  if(k===4||k===6){c.rect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y));return k===6?'fill':'stroke';}
  const t=(b.x-a.x)/2,n=(b.y-a.y)/2,x=Math.round(a.x+t),y=Math.round(a.y+n),l=(Math.sqrt(2)-1)/3*4;
  c.moveTo(x,y-n);c.bezierCurveTo(x+l*t,y-n,x+t,y-l*n,x+t,y);c.bezierCurveTo(x+t,y+l*n,x+l*t,y+n,x,y+n);c.bezierCurveTo(x-l*t,y+n,x-t,y+l*n,x-t,y);c.bezierCurveTo(x-t,y-l*n,x-l*t,y-n,x,y-n);return k===7?'fill':'stroke';}
 paintShape(c,a,b,alpha){const k=this.use;c.save();c.globalAlpha=alpha;c.strokeStyle=c.fillStyle=k.color;c.lineWidth=k.size;c.lineCap=c.lineJoin='round';const mode=this.shapePath(c,a,b);mode==='fill'?c.fill():c.stroke();c.restore();}
 drawShapePreview(){if(!this.preview)return;const c=this.preview.getContext('2d');c.clearRect(0,0,this.preview.width,this.preview.height);this.preview.style.opacity='1';if(this.shapeFrom)this.paintShape(c,this.shapeFrom,this.shapeTo,this.use.opacity);}
 commitShape(a,b){const k=this.use;this.drawShapePreview();if(a.x===b.x&&a.y===b.y)return false;this.beginChange();this.paintShape(this.ctx,a,b,k.opacity);
  if(this.commitChange())this.px()?.record({type:'shape',tool:this.shapeKind,color:k.color,opacity:k.opacity,size:k.size,points:[[a.x,a.y],[b.x,b.y]]});return true;}
 setTool(tool){if(this.inputSuspended||!['brush','eraser','picker','fill','lasso'].includes(tool))return false;this.finishActive(false);this.tool=tool;this.notify();return true;}
 setSize(value){if(this.inputSuspended)return;const v=window.GLTSizePolicy.effective(value,this.sizeScale);if(v===null)return;this.size=v;this.notify();}
 setColor(value){if(this.inputSuspended||!/^#[0-9a-f]{6}$/i.test(value))return;this.color=value;this.notify();}
 setOpacity(value){if(this.inputSuspended)return;const n=Number(value);if(!Number.isFinite(n))return;this.opacity=Math.max(0,Math.min(1,n));this.notify();}
 pos(e){const p=this.viewport?this.viewport.toCanvas(e.clientX,e.clientY):{x:e.offsetX,y:e.offsetY};return {x:Math.max(0,Math.min(this.canvas.width-1,p.x)),y:Math.max(0,Math.min(this.canvas.height-1,p.y))};}
 // Área dibujable: dentro del lienzo y, con vista, dentro de la parte visible. pos() limita al borde; esto decide si el puntero
 // sigue dentro, para que un trazo no se arrastre por el contorno ni se reanude al volver (D9).
 rawAt(cx,cy){if(this.viewport)return this.viewport.toCanvas(cx,cy);const r=this.canvas.getBoundingClientRect();return {x:(cx-r.left)*this.canvas.width/(r.width||1),y:(cy-r.top)*this.canvas.height/(r.height||1)};}
 inside(cx,cy){const v=this.viewport?.viewport?.getBoundingClientRect?.();if(v&&(cx<v.left||cx>v.right||cy<v.top||cy>v.bottom))return false;const p=this.rawAt(cx,cy);return p.x>=0&&p.y>=0&&p.x<=this.canvas.width&&p.y<=this.canvas.height;}
 // Punto de la frontera entre la última posición dentro (a) y la primera fuera (b), en coordenadas de pantalla.
 edge(a,b){let lo=0,hi=1;for(let i=0;i<16;i++){const m=(lo+hi)/2;if(this.inside(a[0]+(b[0]-a[0])*m,a[1]+(b[1]-a[1])*m))lo=m;else hi=m;}const p=this.rawAt(a[0]+(b[0]-a[0])*lo,a[1]+(b[1]-a[1])*lo);return {x:Math.max(0,Math.min(this.canvas.width-1,p.x)),y:Math.max(0,Math.min(this.canvas.height-1,p.y))};}
 // Trazo opaco en una capa temporal. La opacidad se aplica UNA vez al trazo completo.
 // Si se aplica globalAlpha a cada evento pointermove, las uniones acumulan alfa y aparecen puntos.
 prepareStroke(){
  if(!this.preview)return;
  const previewCtx=this.preview.getContext('2d');
  previewCtx.clearRect(0,0,this.preview.width,this.preview.height);
  this.strokeOpacity=this.tool==='eraser'?1:this.opacity;
  this.preview.style.opacity=String(this.strokeOpacity);
 }
 // eraserPaint (opcional): imagen que deja ver el borrador en una superficie opaca (fondo de DIBUJOS CON FONDO); sin ella, blanco.
 stroke(a,b){
  const c=(this.preview||this.canvas).getContext('2d'),k=this.use;
  c.save();c.globalAlpha=1;
  c.strokeStyle=k.tool==='eraser'?(this.eraserPaint&&c.createPattern(this.eraserPaint,'no-repeat'))||'#ffffff':k.color;c.fillStyle=c.strokeStyle;
  c.lineWidth=k.size;c.lineCap='round';c.lineJoin='round';
  c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
  if(a.x===b.x&&a.y===b.y){c.beginPath();c.arc(a.x,a.y,k.size/2,0,Math.PI*2);c.fill();}
  c.restore();
 }
 finishStroke(commit=true,remote=false){
  if(this.preview){
   if(commit){const c=this.ctx;c.save();c.globalAlpha=this.strokeOpacity;if(this.transparent&&this.tool==='eraser')c.globalCompositeOperation='destination-out';
    c.drawImage(this.preview,0,0);c.restore();}
   this.preview.getContext('2d').clearRect(0,0,this.preview.width,this.preview.height);
   this.preview.style.opacity='1';
  }
  if(commit)this.commitChange(remote);else{this.pendingBefore=null;this.notify();}
 }
 drawLassoPreview(){
  if(!this.preview)return;this.preview.style.opacity='1';const c=this.preview.getContext('2d');c.clearRect(0,0,this.preview.width,this.preview.height);
  const points=this.lassoPoints;if(!points||!points.length)return;
  c.save();c.beginPath();c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  if(points.length>2)c.closePath();
  const k=this.use,alpha=Math.max(.08,Math.min(.85,k.opacity*.4));c.globalAlpha=alpha;c.fillStyle=k.color;c.fill();c.globalAlpha=1;c.strokeStyle='#ffffff';c.lineWidth=2;c.stroke();
  c.setLineDash([5,4]);c.strokeStyle='#242424';c.lineWidth=1;c.stroke();c.restore();
 }
 completeLasso(){
  const points=this.lassoPoints;this.lassoPoints=null;this.drawLassoPreview();
  if(!points||points.length<3)return false;
  const k=this.use;this.beginChange();const c=this.ctx;c.save();c.globalAlpha=k.opacity;c.fillStyle=k.color;c.beginPath();
  c.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  c.closePath();c.fill();c.restore();if(this.commitChange())this.px()?.record({type:'lasso',tool:'lasso',color:k.color,opacity:k.opacity,points:points.map(p=>[p.x,p.y])});return true;
 }
 // En una capa transparente (boceto), un píxel vacío no tiene color propio: se toma el del dibujo de debajo (under).
 pick(p){let d=this.ctx.getImageData(Math.floor(p.x),Math.floor(p.y),1,1).data;if(this.transparent&&d[3]===0&&this.under)d=this.under.ctx.getImageData(Math.floor(p.x),Math.floor(p.y),1,1).data;this.setColor('#'+Array.from(d).slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase());this.onPick?.(this.color);return this.color;}
 // Relleno tolerante a antialias: trabaja sobre una máscara separada del dibujo original.
 // Evita los huecos causados por comparar componentes RGB con igualdad exacta.
 fill(p){
  const w=this.canvas.width,h=this.canvas.height,x=Math.floor(p.x),y=Math.floor(p.y);
  if(x<0||x>=w||y<0||y>=h)return false;
  const img=this.ctx.getImageData(0,0,w,h),data=img.data,start=(y*w+x)*4;
  const target=[data[start],data[start+1],data[start+2]];
  const rgb=this.color.match(/[0-9a-f]{2}/ig).map(v=>parseInt(v,16));
  const alpha=this.opacity;if(alpha<=0)return false;
  const tolerance=48; // Permite variaciones leves en bordes suavizados, no rellena todo el canvas.
  const similar=idx=>{
   const i=idx*4;
   return Math.max(Math.abs(data[i]-target[0]),Math.abs(data[i+1]-target[1]),Math.abs(data[i+2]-target[2]))<=tolerance;
  };
  if(rgb.every((v,i)=>v===target[i]))return false;
  // Descubrir la región antes de modificar píxeles: cada muestra utiliza su color original.
  const count=w*h,seen=new Uint8Array(count),stack=[y*w+x],mask=[];
  while(stack.length){
   const idx=stack.pop();if(seen[idx])continue;seen[idx]=1;
   if(!similar(idx))continue;
   mask.push(idx);
   const px=idx%w,py=(idx/w)|0;
   if(px>0&&!seen[idx-1])stack.push(idx-1);
   if(px+1<w&&!seen[idx+1])stack.push(idx+1);
   if(py>0&&!seen[idx-w])stack.push(idx-w);
   if(py+1<h&&!seen[idx+w])stack.push(idx+w);
  }
  if(!mask.length)return false;
  this.beginChange();
  for(const idx of mask){const i=idx*4;
   for(let channel=0;channel<3;channel++)data[i+channel]=Math.round(data[i+channel]*(1-alpha)+rgb[channel]*alpha);
   data[i+3]=255;
  }
  this.ctx.putImageData(img,0,0);
  if(this.commitChange()){
   // La máscara corresponde a los píxeles realmente cambiados por la cubeta.
   // Se compacta por filas para no transportar cientos de miles de índices.
   const rows=new Map();for(const idx of mask){const yy=(idx/w)|0,xx=idx%w;let line=rows.get(yy);if(!line){line=[];rows.set(yy,line);}line.push(xx);}
   const runs=[];for(const [yy,line] of rows){line.sort((a,b)=>a-b);let first=line[0],prev=first;
    for(let i=1;i<=line.length;i++){const xx=line[i];if(xx!==prev+1){runs.push([yy,first,prev+1]);first=xx;}prev=xx;}
   }
   this.px()?.record({type:'fill',tool:'fill',color:this.color,opacity:this.opacity,point:[p.x,p.y],tolerance,runs});
  }
  return true;
 }

 // Termina de forma segura un trazo si Windows Ink pierde captura al cambiar de ventana.
 // El siguiente pointerdown obtiene un pointerId nuevo; no retenemos IDs obsoletos.
 dispose(){this.finishActive(false);this.lifecycle?.abort();this.lifecycle=null;}
 suspendInput(){this.inputSuspended=true;}
 resolveSuspended(cancel=false){this.inputSuspended=false;this.armed=null;return this.finishActive(cancel);}
 finishActive(cancel=false){
  if(this.inputSuspended)return false;
  if(this.active===null)return false;
  const id=this.active;this.active=null;
  try{if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id);}catch{}
  if(this.shapeFrom){const a=this.shapeFrom,b=this.shapeTo;this.shapeFrom=null;this.shapeTo=null;if(cancel)this.drawShapePreview();else this.commitShape(a,b);}
  else if(this.lassoPoints){
   if(cancel){this.lassoPoints=null;this.drawLassoPreview();}
   else this.completeLasso();
  }else{
   const strokeId=this.liveStrokeId;this.liveStrokeId=null;
   this.finishStroke(!cancel,strokeId!==null);
   if(strokeId!==null)this.px()?.endStroke(strokeId,cancel);
  }
  this.prev=null;this.locked=null;
  return true;
 }
 install(){const el=this.canvas;
 // Todos los listeners del pintor dependen de este AbortController: dispose() los libera de una vez.
 const ac=this.lifecycle=new AbortController();const on=(t,type,fn,capture=false)=>t.addEventListener(type,fn,{capture,signal:ac.signal});
  // Windows Ink puede informar isPrimary=false temporalmente durante una transición.
  // Un solo trazo activo sigue impidiendo contactos simultáneos.
  on(el,'pointerdown',e=>{
    if(this.inputSuspended){e.preventDefault();return;}
    if(this.active!==null||e.pointerType==='touch'&&!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
    const p=this.pos(e);
    if(this.tool==='picker'){this.pick(p);e.preventDefault();return;}
    if(this.tool==='fill'){this.fill(p);e.preventDefault();return;}
    if(this.tool==='shape'){this.lock();this.active=e.pointerId;this.shapeFrom=p;this.shapeTo=p;try{el.setPointerCapture(e.pointerId);}catch{}this.drawShapePreview();e.preventDefault();return;}
    if(this.tool==='lasso'){
      this.lock();this.active=e.pointerId;this.lassoPoints=[p];
      try{el.setPointerCapture(e.pointerId);}catch{}
      this.drawLassoPreview();e.preventDefault();return;
    }
    // Pulsar en el margen interactivo, fuera del área dibujable: el trazo queda armado y empieza en la frontera al entrar,
    // como en Gartic, que dibuja desde fuera del lienzo. Si no llega a entrar, no se dibuja nada.
    if(!this.inside(e.clientX,e.clientY)){this.armed={id:e.pointerId,last:[e.clientX,e.clientY]};try{el.setPointerCapture(e.pointerId);}catch{}e.preventDefault();return;}
    this.begin(p,e,[e.clientX,e.clientY]);e.preventDefault();
  });
  this.begin=(p,e,client)=>{this.lock();this.beginChange();this.active=e.pointerId;this.prev=p;this.lastClient=client;
    this.liveStrokeId=this.px()?.beginStroke({tool:this.tool,color:this.color,opacity:this.tool==='eraser'?1:this.opacity,size:this.size,device:e.pointerType||'unknown',point:[p.x,p.y]})??null;
    this.prepareStroke();
    try{el.setPointerCapture(e.pointerId);}catch{}
    this.stroke(p,p);};
  on(el,'pointermove',e=>{if(this.inputSuspended)return;const a=this.armed;if(!a||e.pointerId!==a.id||this.active!==null)return;
    if(e.buttons===0&&(e.pointerType!=='pen'||e.pressure===0)){this.armed=null;return;}
    const coalesced=e.getCoalescedEvents?.(),samples=coalesced?.length?coalesced:[e];
    for(const s of samples){const c=[s.clientX,s.clientY];if(!this.inside(...c)){a.last=c;continue;}
     this.armed=null;const entry=this.edge(c,a.last);this.begin(entry,e,c);const p=this.pos(s);this.stroke(this.prev,p);this.prev=p;if(this.liveStrokeId!==null)this.px()?.moveStroke(this.liveStrokeId,[[p.x,p.y]]);break;}
    e.preventDefault();});
  on(el,'pointermove',e=>{
    if(this.inputSuspended)return;
    if(e.pointerId!==this.active)return;
    // Sin botón pulsado el trazo ya terminó aunque no llegara pointerup: la posición nueva no le pertenece. En lápiz se exige además
    // presión nula, porque algún controlador podría no informar buttons durante el contacto.
    if(e.buttons===0&&(e.pointerType!=='pen'||e.pressure===0)){this.finishActive(false);return;}
    const coalesced=e.getCoalescedEvents?.();const samples=coalesced?.length?coalesced:[e];const emitted=[];let exited=false;
    for(const s of samples){const p=this.pos(s);
      if(this.shapeFrom){this.shapeTo=p;continue;}
      if(this.lassoPoints){const last=this.lassoPoints[this.lassoPoints.length-1];if(Math.hypot(p.x-last.x,p.y-last.y)>=.6)this.lassoPoints.push(p);}
      // Fuera del área: el trazo se recorta en la frontera y termina; volver con el botón pulsado no lo reanuda.
      else if(!this.inside(s.clientX,s.clientY)){const q=this.edge(this.lastClient,[s.clientX,s.clientY]);this.stroke(this.prev,q);this.prev=q;emitted.push([q.x,q.y]);exited=true;break;}
      else{this.stroke(this.prev,p);this.prev=p;this.lastClient=[s.clientX,s.clientY];emitted.push([p.x,p.y]);}
    }
    if(emitted.length&&this.liveStrokeId!==null)this.px()?.moveStroke(this.liveStrokeId,emitted);
    if(exited){this.finishActive(false);e.preventDefault();return;}
    if(this.shapeFrom)this.drawShapePreview();else if(this.lassoPoints)this.drawLassoPreview();e.preventDefault();
  });
  const stop=e=>{if(this.inputSuspended)return;if(this.armed?.id===e.pointerId)this.armed=null;if(e.pointerId!==this.active)return;if(e.type==='pointerup'&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){const p=this.pos(e);if(this.shapeFrom)this.shapeTo=p;else if(this.lassoPoints)this.lassoPoints.push(p);else if(this.prev)this.release(e,p);}this.finishActive(e.type==='pointercancel');};
  // Punto de soltar (D5): se pinta y se envía en el mismo trazo, recortado a la frontera si cae fuera, para que lo local y lo
  // enviado terminen igual. Un lápiz que informa (0,0) al soltar no aporta posición. Un trazo ya terminado no llega aquí.
  this.release=(e,p)=>{if(e.pointerType==='pen'&&e.clientX===0&&e.clientY===0)return;
   const q=this.inside(e.clientX,e.clientY)?p:this.edge(this.lastClient,[e.clientX,e.clientY]);this.stroke(this.prev,q);
   if(Math.hypot(q.x-this.prev.x,q.y-this.prev.y)<=.01)return;this.prev=q;if(this.liveStrokeId!==null)this.px()?.moveStroke(this.liveStrokeId,[[q.x,q.y]]);};
  on(el,'pointerup',stop);on(el,'pointercancel',stop);
  // Algunas tabletas dejan de entregar pointerup al canvas al cambiar de ventana.
  // Escuchar en documento no sustituye el evento nativo; sólo cierra un trazo pendiente.
  on(document,'pointerup',stop,true);
  on(document,'pointercancel',stop,true);
  // Perder foco, visibilidad o captura termina el trazo y anula un inicio pendiente desde el margen (D9b): volver con el botón
  // pulsado no dibuja; hace falta soltar y volver a pulsar.
  on(el,'lostpointercapture',e=>{if(this.armed?.id===e.pointerId)this.armed=null;if(e.pointerId===this.active)this.finishActive(false);});
  on(window,'blur',()=>{this.armed=null;this.finishActive(false);});
  on(document,'visibilitychange',()=>{if(document.hidden){this.armed=null;this.finishActive(false);}});
  on(el,'contextmenu',e=>e.preventDefault());
 }

}
window.GLTPainter=Painter;
})();
