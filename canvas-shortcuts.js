// Gartic Local Tools · Atajos de lienzo nativo, configuración en Core.
// No altera el motor de dibujo ni elimina listeners internos del juego.
(() => {
'use strict';
if (window.__gltCanvasHotkeys) return;
window.__gltCanvasHotkeys = true;
const defaults={brush:'KeyB',eraser:'KeyE',picker:'KeyI',fill:'KeyG',lasso:'KeyL',undo:'Ctrl+KeyZ',redo:'Ctrl+KeyY',smaller:'BracketLeft',larger:'BracketRight',size1:'Digit1',size2:'Digit2',size3:'Digit3',size4:'Digit4',size5:'Digit5',rotateLeft:'KeyQ',rotateRight:'KeyR',pan:'Space',resetView:'Digit0',colorPopup:'KeyV'};
const names={brush:'Lápiz',eraser:'Borrador',picker:'Cuentagotas',fill:'Relleno',lasso:'Lazo con autorrelleno',undo:'Deshacer',redo:'Rehacer',smaller:'Disminuir grosor',larger:'Aumentar grosor',size1:'Grosor 1',size2:'Grosor 2',size3:'Grosor 3',size4:'Grosor 4',size5:'Grosor 5',rotateLeft:'Girar 15° a la izquierda',rotateRight:'Girar 15° a la derecha',pan:'Desplazar lienzo (mantener)',resetView:'Restablecer vista (100%)',colorPopup:'Selector de color flotante (junto al puntero)'};
const canvasModule=window.GLTCore?.registerModule('Lienzo',{defaults:{enabled:true,shortcutsEnabled:true}});canvasModule?.start();
const storageKey='gltCanvasHotkeys';let bindings={...defaults};let recording=null;let lastSize=-1;let enabled=true;let moduleEnabled=false;let container;
const modifierCodes=new Set(['ControlLeft','ControlRight','ShiftLeft','ShiftRight','AltLeft','AltRight','MetaLeft','MetaRight']);
const allowed=code=>/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-2])|BracketLeft|BracketRight|Minus|Equal|NumpadAdd|NumpadSubtract|Backslash|Semicolon|Quote|Comma|Period|Slash|Backquote|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(code);
const fmtCode=code=>({BracketLeft:'[',BracketRight:']',Space:'Espacio',NumpadAdd:'Num +',NumpadSubtract:'Num -',Minus:'-',Equal:'=',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'←'}[code]||code.replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num '));
function chord(e){const parts=[];if(e.ctrlKey)parts.push('Ctrl');if(e.shiftKey)parts.push('Shift');if(e.altKey)parts.push('Alt');if(e.metaKey)parts.push('Meta');parts.push(e.code);return parts.join('+');}
function canonical(v){if(typeof v!=='string')return '';const parts=v.split('+');const key=parts.pop();if(!allowed(key))return '';const mods=new Set(parts.map(x=>x.startsWith('Control')?'Ctrl':x.startsWith('Shift')?'Shift':x.startsWith('Alt')?'Alt':x.startsWith('Meta')?'Meta':x));if([...mods].some(x=>!['Ctrl','Shift','Alt','Meta'].includes(x)))return '';return [...['Ctrl','Shift','Alt','Meta'].filter(x=>mods.has(x)),key].join('+');}
function display(v){if(!v)return 'Sin asignar';return v.split('+').map((t,i,a)=>i===a.length-1?fmtCode(t):t).join(' + ');}
function persist(){window.GLTCanvasShortcutBindings={...bindings};chrome.storage.local.set({[storageKey]:bindings});canvasModule?.update({shortcuts:bindings});}
function isEditable(el){return !!el?.closest?.('input,textarea,select,[contenteditable],[role="textbox"]');}
const drawing=()=>document.querySelector('.drawingContainer:not(.ready)');
function active(){if(!moduleEnabled||window.GLTCanvasProxy?.enabled!==true)return false;if(window.GLTCanvasLab?.isOpen()||window.GLTNativeCanvas?.active)return true;const d=drawing();return !!d&&d.getClientRects().length>0;}
function act(action){if(window.GLTCanvasLab?.isOpen())return window.GLTCanvasLab.execute(action)===true;if(window.GLTNativeCanvas?.active)return window.GLTNativeCanvas.execute(action)===true;return window.GLTCanvasTools?.execute(action)===true;}
const status=document.createElement('small');status.className='glt-canvas-shortcuts-status';status.setAttribute('role','status');
function say(s){status.textContent=s;canvasModule?.log(s);}
const fields=new Map();let enableBox;
function refresh(){window.GLTCanvasShortcutBindings={...bindings};for(const [key,el] of fields)el.value=display(bindings[key]);}
// Los controles de ajustes viven lo que el módulo: se retiran con sus listeners al desactivar Lienzo.
const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:lifecycle.signal});
function addRow(root,key,label){const row=document.createElement('label');row.className='glt-shortcut-row glt-canvas-core-row';const name=document.createElement('span');name.textContent=label;const field=document.createElement('input');field.readOnly=true;field.type='text';field.value=display(bindings[key]);field.title='Clic para capturar; Esc cancela, Supr borra';field.setAttribute('aria-label','Atajo '+label);field.dataset.action=key;
  on(field,'focus',()=>{recording=key;field.classList.add('glt-recording');field.value='Pulsa teclas…';say('Capturando '+label+'. Ctrl, Shift y Alt están permitidos.');});
  on(field,'blur',()=>{if(recording===key)recording=null;field.classList.remove('glt-recording');refresh();});
  on(field,'keydown',e=>{e.preventDefault();e.stopImmediatePropagation();if(e.code==='Escape'){field.blur();return;}if(e.code==='Delete'||e.code==='Backspace'){bindings[key]='';persist();refresh();say('Atajo eliminado: '+label);field.blur();return;}if(modifierCodes.has(e.code)){field.value=['Control','Shift','Alt','Meta'].filter((m)=>({Control:e.ctrlKey,Shift:e.shiftKey,Alt:e.altKey,Meta:e.metaKey}[m])).join(' + ')+' + …';return;}if(!allowed(e.code)){say('Tecla no admitida.');return;}const value=canonical(chord(e));const duplicate=Object.keys(bindings).find(k=>k!==key&&bindings[k]===value);if(duplicate){say('Ya está asignado a '+names[duplicate]);return;}bindings[key]=value;persist();refresh();say(label+' → '+display(value));field.blur();});
  row.append(name,field);root.append(row);fields.set(key,field);
}
function mount(){
  const host=document.getElementById('glt-canvas-module-settings');
  if(!lifecycle || !host || container?.isConnected)return;
  const details=document.createElement('details');details.className='glt-canvas-shortcuts-addon';details.open=true;
  const head=document.createElement('summary');head.textContent='Atajos de dibujo';details.append(head);
  const inner=document.createElement('section');inner.className='glt-canvas-core-settings';
  enableBox=document.createElement('input');enableBox.type='checkbox';enableBox.checked=enabled;
  const toggle=document.createElement('label');toggle.className='glt-canvas-shortcuts-toggle';toggle.append(enableBox,' Activar atajos personalizados');
  on(enableBox,'change',()=>{enabled=enableBox.checked;chrome.storage.local.set({gltCanvasShortcutsEnabled:enabled});canvasModule?.update({shortcutsEnabled:enabled});});inner.append(toggle);
  const info=document.createElement('p');info.textContent='Selecciona una casilla y pulsa tu combinación. Esc cancela y Supr elimina el atajo.';inner.append(info);
  for(const [key,label] of Object.entries(names))addRow(inner,key,label);
  const actions=document.createElement('div');actions.className='glt-canvas-shortcuts-actions';
  const reset=document.createElement('button');reset.type='button';reset.textContent='Restablecer';on(reset,'click',()=>{bindings={...defaults};persist();refresh();say('Atajos restablecidos.');});
  const clear=document.createElement('button');clear.type='button';clear.textContent='Quitar todas las asignaciones';on(clear,'click',()=>{bindings=Object.fromEntries(Object.keys(defaults).map(k=>[k,'']));persist();refresh();say('Asignaciones eliminadas.');});
  actions.append(reset,clear);inner.append(actions,status);details.append(inner);host.append(details);container=details;refresh();
}
function openCanvas(){window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:open-canvas-settings'));mount();}
// Keep existing top-corner button, but route it to the single Core settings section.
const gear=document.createElement('button');gear.type='button';gear.id='glt-canvas-settings-gear';gear.title='Configuración del lienzo';gear.textContent='⚙';gear.hidden=true;document.documentElement.append(gear);
let scheduled=false;function place(){scheduled=false;if(!lifecycle)return;mount();const d=drawing();gear.hidden=!moduleEnabled||!d?.isConnected||!d.getClientRects().length;if(gear.hidden)return;const r=d.getBoundingClientRect();gear.style.left=Math.max(8,Math.min(innerWidth-43,r.right-40))+'px';gear.style.top=Math.max(8,r.top-43)+'px';}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(place);}
// Con Lienzo desactivado no queda ningún listener de teclado, resize/scroll ni observador del módulo (attach/detach).
let lifecycle=null,observer=null;
function attach(){if(lifecycle)return;lifecycle=new AbortController();const o={signal:lifecycle.signal};document.documentElement.dataset.gltLienzo='on';gear.addEventListener('click',openCanvas,o);window.addEventListener('resize',schedule,o);window.addEventListener('scroll',schedule,{capture:true,signal:lifecycle.signal});observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});installKeys(o);schedule();}
function detach(){if(!lifecycle)return;lifecycle.abort();lifecycle=null;observer?.disconnect();observer=null;pressedPhysical.clear();gear.hidden=true;container?.remove();container=null;enableBox=null;recording=null;fields.clear();delete document.documentElement.dataset.gltLienzo;}
chrome.storage.local.get([storageKey,'gltCanvasShortcutsEnabled'],data=>{if(typeof data.gltCanvasShortcutsEnabled==='boolean')enabled=data.gltCanvasShortcutsEnabled;if(enableBox)enableBox.checked=enabled;const saved=data[storageKey];if(saved&&typeof saved==='object'){for(const key of Object.keys(defaults)){if(typeof saved[key]==='string'){const value=canonical(saved[key]);if(!saved[key]||value)bindings[key]=value;}}}refresh();});
window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo'){moduleEnabled=e.detail.enabled!==false;moduleEnabled?attach():detach();}});
const pressedPhysical=new Set();function installKeys(o){const co={capture:true,signal:o.signal};window.addEventListener('blur',()=>pressedPhysical.clear(),o);document.addEventListener('keyup',e=>{pressedPhysical.delete(e.code);},co);window.addEventListener('keydown',e=>{pressedPhysical.add(e.code);
 // El filtro modal de Core debe decidir primero mientras se está confirmando, antes de suspender la entrada.
 if(e.target?.closest?.('#glt-guard'))return;
 if(moduleEnabled&&window.GLTNativeCanvas?.inputBlocked){
  const typing=e.target?.isContentEditable||e.target?.matches?.('textarea,input:not([readonly]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]):not([type=color])');
  if(!typing){
   // Con la entrada suspendida siguen funcionando la navegación (Tab), las teclas del navegador (F1–F12), Escape para los
   // diálogos y Enter/Espacio sobre los botones de los avisos de Core («Desactivar ya»). Salvo Escape, no llegan a Gartic
   // ni a los atajos; cualquier otra tecla se descarta.
   if(e.key==='Escape')return;
   const plain=!e.ctrlKey&&!e.metaKey&&!e.altKey,coreButton=!!e.target?.closest?.('#glt-notices button:not([disabled])');
   if(e.key==='Tab'&&plain||/^F([1-9]|1[0-2])$/.test(e.key)||(e.key==='Enter'||e.key===' ')&&plain&&!e.shiftKey&&coreButton){e.stopImmediatePropagation();return;}
   e.preventDefault();e.stopImmediatePropagation();return;}}
 // Único despachador: con GLT Native Canvas activo, las teclas nativas de historial (Z/X) y vista (+/-/0) van al motor GLT
 // aunque los atajos personalizados estén desactivados (si llegasen a Gartic, desharían en remoto sin que GLT lo sepa).
 if(moduleEnabled&&!recording&&!isEditable(e.target)&&window.GLTNativeCanvas?.handleKey?.(e)){e.preventDefault();e.stopImmediatePropagation();return;}
 if(!enabled||!moduleEnabled||recording||e.repeat||isEditable(e.target)||!active())return;if(e.code==='Escape')return;const mods=[...pressedPhysical].filter(code=>modifierCodes.has(code)).map(code=>code.startsWith('Control')?'Ctrl':code.startsWith('Shift')?'Shift':code.startsWith('Alt')?'Alt':'Meta');const pressed=canonical(chord(e));const key=Object.keys(bindings).find(k=>bindings[k]&&bindings[k]===pressed);if(!key)return;if(key==='pan')return;
 // Con GLT Native Canvas activo, una letra que Gartic usa para otra herramienta se deja a Gartic (sin doble ejecución).
 if(window.GLTNativeCanvas?.yieldsToNative?.(pressed,key))return;
 const ok=act(key);if(ok){e.preventDefault();e.stopImmediatePropagation();say('Ejecutado: '+names[key]);}else{say(window.GLTCanvasLab?.isOpen()?'Acción todavía no implementada en laboratorio: '+names[key]:'No se encontró el control nativo: '+names[key]);}},co);}
})();
