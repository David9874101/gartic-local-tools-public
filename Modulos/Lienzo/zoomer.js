// Transformaciones exclusivas del laboratorio. No altera el lienzo de Gartic.
(()=>{'use strict';
 class LabViewport {
  constructor(viewport,canvas){this.viewport=viewport;this.canvas=canvas;this.zoom=1;this.rotation=0;this.x=0;this.y=0;this.lastPen=null;this.pan=null;this.space=false;this.install();this.render();}
  toCanvas(clientX,clientY){const r=this.viewport.getBoundingClientRect(),dx=clientX-r.left-r.width/2-this.x,dy=clientY-r.top-r.height/2-this.y,a=this.rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
   return {x:(dx*c+dy*s)/this.zoom+this.canvas.width/2,y:(-dx*s+dy*c)/this.zoom+this.canvas.height/2};}
  clientFromCanvas(point){const r=this.viewport.getBoundingClientRect(),dx=(point.x-this.canvas.width/2)*this.zoom,dy=(point.y-this.canvas.height/2)*this.zoom,a=this.rotation*Math.PI/180;
   return {x:r.left+r.width/2+this.x+dx*Math.cos(a)-dy*Math.sin(a),y:r.top+r.height/2+this.y+dx*Math.sin(a)+dy*Math.cos(a)};}
  zoomAt(factor,clientX,clientY){const anchor=this.toCanvas(clientX,clientY);this.zoom=Math.max(.2,Math.min(8,this.zoom*factor));const after=this.clientFromCanvas(anchor);this.x+=clientX-after.x;this.y+=clientY-after.y;this.render();}
  rotate(deg){this.rotation=(this.rotation+deg+360)%360;this.render();}
  reset(){this.zoom=1;this.rotation=0;this.x=0;this.y=0;this.render();}
  render(){const transform=`translate(${this.x}px,${this.y}px) rotate(${this.rotation}deg) scale(${this.zoom})`;this.canvas.style.transform=transform;if(this.canvas.nextElementSibling?.classList.contains('glt-lasso-preview'))this.canvas.nextElementSibling.style.transform=transform;this.onChange?.();}
  install(){const v=this.viewport;
 // Listeners del viewport (incluidos los globales de teclado) ligados a un AbortController: dispose() los libera.
 const ac=this.lifecycle=new AbortController();const on=(t,type,fn,opt=false)=>t.addEventListener(type,fn,{...(typeof opt==="boolean"?{capture:opt}:opt),signal:ac.signal});
   on(v,'pointermove',e=>{if(e.pointerType==='pen')this.lastPen={x:e.clientX,y:e.clientY,at:performance.now()};if(this.pan&&e.pointerId===this.pan.id){this.x+=e.clientX-this.pan.x;this.y+=e.clientY-this.pan.y;this.pan.x=e.clientX;this.pan.y=e.clientY;this.render();e.preventDefault();e.stopImmediatePropagation();}},true);
   on(v,'pointerdown',e=>{if(!this.isOpen?.()||(!this.space&&!((e.pointerType==='mouse')&&e.button===1)))return;this.pan={id:e.pointerId,x:e.clientX,y:e.clientY};v.setPointerCapture(e.pointerId);e.preventDefault();e.stopImmediatePropagation();},true);
   const end=e=>{if(this.pan&&this.pan.id===e.pointerId){this.pan=null;try{if(v.hasPointerCapture(e.pointerId))v.releasePointerCapture(e.pointerId);}catch{}e.stopImmediatePropagation();e.preventDefault();}};
   on(v,'pointerup',end,true);on(v,'pointercancel',end,true);on(v,'lostpointercapture',()=>{this.pan=null;});
   // El gesto de desplazar usa el mismo atajo configurable del Core, sin dibujar.
   const panBinding=()=>window.GLTCanvasShortcutBindings?.pan ?? 'Space';
   const matchPan=e=>{const b=panBinding();if(!b)return false;const tokens=b.split('+'),code=tokens.pop();return e.code===code&&tokens.includes('Ctrl')===e.ctrlKey&&tokens.includes('Shift')===e.shiftKey&&tokens.includes('Alt')===e.altKey&&tokens.includes('Meta')===e.metaKey;};
   const resetPan=()=>{this.space=false;if(this.pan){try{if(v.hasPointerCapture(this.pan.id))v.releasePointerCapture(this.pan.id);}catch{}this.pan=null;}v.classList.remove('glt-lab-pan-mode');};
   this.resetPan=resetPan;
   on(window,'keydown',e=>{if(e.repeat||this.isTyping(e.target)||!this.isOpen?.()||!matchPan(e))return;this.space=true;v.classList.add('glt-lab-pan-mode');e.preventDefault();e.stopPropagation();},true);
   on(window,'keyup',e=>{if(this.space&&e.code===(panBinding().split('+').pop()))resetPan();},true);
   on(window,'blur',resetPan);
   on(v,'wheel',e=>{if(!this.isOpen?.())return;const r=v.getBoundingClientRect(),p=this.lastPen,pen=!!(p&&performance.now()-p.at<12000&&p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom);this.zoomAt(Math.exp(-e.deltaY*.0015),pen?p.x:e.clientX,pen?p.y:e.clientY);e.preventDefault();e.stopImmediatePropagation();},{passive:false,capture:true});
   on(v,'contextmenu',e=>{if(this.space||this.pan)e.preventDefault();});
  }
  dispose(){this.resetPan?.();this.lifecycle?.abort();this.lifecycle=null;}
 isTyping(el){return !!(el?.closest?.('input,textarea,select,[contenteditable="true"]'));}
 }
 window.GLTLabViewport=LabViewport;
})();
