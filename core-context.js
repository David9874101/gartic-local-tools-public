// Bloqueo administrativo con el contexto invalidado (docs/architecture/MODULE_LIFECYCLE.md §11 bis). Una pestaña huérfana no puede
// guardar ni hablar con el service worker: los controles que lo necesitan se bloquean en un único sitio, antes que sus manejadores,
// para que ninguno aparente un resultado. No toca el lienzo ni la barra de dibujo.
(()=>{
 'use strict';
 const Core=window.GLTCore,L=window.GLTLifecycle;if(!Core||!L)return;
 // Superficies que guardan o dependen de la extensión: ajustes de Core (temas, atajos, interruptores, respaldos, posiciones, biblioteca),
 // ajustes y búsquedas del visor, y conjuntos de colores.
 const AREAS='.glt-core-options,.glt-viewer-settings,.glt-pin-search-top,.glt-cm-panel';
 // Excepciones, todas sin persistencia y sin depender de la extensión:
 // - [data-glt-local]: cronómetro, fondo (URL en memoria que no se guarda) y abrir el visor (solo muestra lo ya cargado).
 // - .glt-cm-head, .glt-cm-scroll, .glt-cm-sets: cerrar y mover el panel, y elegir color para seguir dibujando. El conjunto elegido
 //   no se guardará, pero sin él el panel dejaría de servir para dibujar.
 const FREE='[data-glt-local],.glt-cm-head,.glt-cm-scroll,.glt-cm-sets';
 const CONTROLS='input,select,textarea,button,label,[contenteditable]';
 const blocked=t=>!!t?.closest?.(AREAS)&&!t.closest(FREE);
 let locked=false;
 const lock=()=>{if(locked)return;
  // Renombrar guarda al perder el foco: se cancela antes de bloquear para que no aparente un cambio.
  const a=document.activeElement;if(a?.classList?.contains('glt-cm-rename'))a.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  locked=true;if(blocked(document.activeElement))document.activeElement.blur();
  document.documentElement.dataset.gltContext='lost';
  const free=FREE.split(',').flatMap(x=>[x,x+' *']).join(','),style=document.createElement('style');style.id='glt-context-style';
  style.textContent=`:is(${AREAS}) :is(${CONTROLS}):not(${free}){opacity:.45;cursor:not-allowed}:is(${AREAS}) :is(input,select,textarea,button):not(${free}){pointer-events:none}.glt-context-banner{margin:6px 0;padding:6px 8px;border:1px dashed var(--glt-accent,#f1b945);border-radius:7px;font-size:12px;color:var(--glt-text,#fff9ed)}.glt-cm-panel .glt-cm-foot::after{content:'Bloqueado: recarga Gartic para cambiar conjuntos. Lo que elijas para dibujar no se guardará.';display:block;font-size:11px;color:var(--glt-muted,#e1d5f5)}`;
  document.head.append(style);
  for(const host of document.querySelectorAll('.glt-core-options,.glt-viewer-settings')){const b=document.createElement('p');b.className='glt-context-banner';b.setAttribute('role','status');b.textContent='Ajustes bloqueados: no se pueden guardar. Recarga Gartic cuando sea seguro para volver a usarlos.';const head=host.querySelector(':scope>summary');if(head)head.after(b);else host.prepend(b);}
 };
 Core.events.addEventListener('glt:context-lost',lock);
 // Un archivo elegido o un cambio pueden llegar sin puntero ni teclado: por eso se comprueba aquí también. Fuera de las superficies no
 // se hace nada, así que el dibujo y la página no pasan por este código.
 const guard=e=>{const t=e.target;if(!blocked(t))return;
  // Abrir o cerrar secciones no guarda nada.
  const any=e.type==='drop'||e.type==='dragover'||e.type==='contextmenu';if(!any&&!t.closest(CONTROLS))return;
  if(e.type==='keydown'&&(e.key==='Tab'||e.key==='Escape'))return;
  L.checkContext();if(!L.invalidated)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.type==='focus')t.blur?.();else if(e.type!=='dragover')Core.ui.notice('context',L.contextNotice);};
 for(const type of ['click','change','input','keydown','focus','contextmenu','dragover','drop'])window.addEventListener(type,guard,true);
 // El clic derecho sobre una muestra del panel la borraría aunque el panel siga sirviendo para elegir color.
 window.addEventListener('contextmenu',e=>{if(L.invalidated&&e.target?.closest?.('.glt-cm-panel'))e.stopImmediatePropagation();},true);
})();
