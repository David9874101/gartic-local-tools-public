// Funciones complementarias de GLT Native Canvas. Cada una se monta con la sesión nativa (GLTNativeCanvas.registerFeature)
// y se libera con ella; ninguna se transmite al servidor. Los controles clonan nodos nativos para conservar su estilo.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas;if(!NC?.registerFeature)return;
 const STORE='gltNativeExtras';
 const DEFAULTS={grid:false,gridSize:50};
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

 // Ajustes en la sección del lienzo del Core (no es un panel flotante).
 let box=null;
 function renderSettings(){if(!box)return;box.querySelector('[name=grid]').checked=settings.grid;box.querySelector('[name=gridSize]').value=settings.gridSize;}
 function mountSettings(){const h=document.getElementById('glt-canvas-module-settings');if(!h||h.querySelector('#glt-native-extras'))return;
  box=document.createElement('fieldset');box.id='glt-native-extras';box.innerHTML='<legend>GLT Native Canvas · extras</legend>'+
   '<label><input type="checkbox" name="grid"> Cuadrícula de referencia</label> <label>celda <input type="number" name="gridSize" min="4" max="400" step="1" style="width:5em"> px</label>';
  box.querySelector('[name=grid]').addEventListener('change',e=>update({grid:e.target.checked}));
  box.querySelector('[name=gridSize]').addEventListener('change',e=>update({gridSize:Math.max(4,Math.min(400,Number(e.target.value)||50))}));
  h.append(box);renderSettings();}
 const settingsObserver=new MutationObserver(mountSettings);
 function setModule(on){if(on){settingsObserver.observe(document.documentElement,{childList:true,subtree:true});mountSettings();}else{settingsObserver.disconnect();box?.remove();box=null;}}
 window.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')setModule(e.detail.enabled!==false);});
 try{chrome.storage.local.get([STORE,'glt:module:Lienzo:config'],d=>{settings={...DEFAULTS,...(d?.[STORE]||{})};if(d?.['glt:module:Lienzo:config']?.enabled===false)setModule(false);renderSettings();NC.remountFeatures();});}catch{}
 setModule(true);
 window.GLTNativeExtras=Object.freeze({get settings(){return {...settings}},update});
})();
