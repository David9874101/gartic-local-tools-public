// Gartic Local Tools · Atajos de lienzo nativo, configuración en Core.
// No altera el motor de dibujo ni elimina listeners internos del juego.
(() => {
'use strict';
if (window.__gltCanvasHotkeys) return;
window.__gltCanvasHotkeys = true;
const defaults={brush:'KeyB',eraser:'KeyE',picker:'KeyI',fill:'KeyG',lasso:'KeyL',shapeLine:'',shapeRect:'',shapeEllipse:'',shapeRectFill:'',shapeEllipseFill:'',undo:'Ctrl+KeyZ',undoAlt:'KeyZ',redo:'Ctrl+KeyY',redoAlt:'KeyX',smaller:'BracketLeft',larger:'BracketRight',size1:'Digit1',size2:'Digit2',size3:'Digit3',size4:'Digit4',size5:'Digit5',rotateLeft:'KeyQ',rotateRight:'KeyR',zoomIn:'Equal',zoomOut:'Minus',pan:'Space',resetView:'Digit0',grid:'',colorPopup:'KeyV'};
const names={brush:'Lápiz',eraser:'Borrador',picker:'Cuentagotas',fill:'Relleno',lasso:'Lazo con autorrelleno',shapeLine:'Línea',shapeRect:'Rectángulo',shapeEllipse:'Elipse',shapeRectFill:'Rectángulo relleno',shapeEllipseFill:'Elipse rellena',undo:'Deshacer',undoAlt:'Deshacer (alternativo)',redo:'Rehacer',redoAlt:'Rehacer (alternativo)',smaller:'Disminuir grosor',larger:'Aumentar grosor',size1:'Grosor 1',size2:'Grosor 2',size3:'Grosor 3',size4:'Grosor 4',size5:'Grosor 5',rotateLeft:'Girar 15° a la izquierda',rotateRight:'Girar 15° a la derecha',zoomIn:'Acercar',zoomOut:'Alejar',pan:'Desplazar lienzo (mantener)',resetView:'Restablecer vista (100%)',grid:'Cuadrícula de referencia (GLT)',colorPopup:'Selector de color flotante (junto al puntero)'};
const canvasModule=window.GLTCore?.registerModule('Lienzo',{defaults:{enabled:true,shortcutsEnabled:true}});canvasModule?.start();
const storageKey='gltCanvasHotkeys';let bindings={...defaults};let recording=null;let pendingMove=null;let lastSize=-1;let enabled=true;let moduleEnabled=false;let container;
const modifierCodes=new Set(['ControlLeft','ControlRight','ShiftLeft','ShiftRight','AltLeft','AltRight','MetaLeft','MetaRight']);
const allowed=code=>/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-2])|BracketLeft|BracketRight|Minus|Equal|NumpadAdd|NumpadSubtract|Backslash|Semicolon|Quote|Comma|Period|Slash|Backquote|Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(code);
let layoutMap=null;try{navigator.keyboard?.getLayoutMap?.().then(m=>{layoutMap=m;refresh();},()=>{});}catch{}
// La tecla impresa según la distribución (p. ej. en español la posición de «]» es «+»); si no se conoce, el nombre de la posición.
const layoutChar=code=>{const c=layoutMap?.get?.(code);return c&&c.trim()?c.toUpperCase():null;};
const fmtCode=code=>layoutChar(code)&&!/^(Space|Arrow|F\d|Numpad)/.test(code)?layoutChar(code):({BracketLeft:'[',BracketRight:']',Space:'Espacio',NumpadAdd:'Num +',NumpadSubtract:'Num -',Minus:'-',Equal:'=',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}[code]||code.replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num '));
function chord(e){const parts=[];if(e.ctrlKey)parts.push('Ctrl');if(e.shiftKey)parts.push('Shift');if(e.altKey)parts.push('Alt');if(e.metaKey)parts.push('Meta');parts.push(e.code);return parts.join('+');}
function canonical(v){if(typeof v!=='string')return '';const parts=v.split('+');const key=parts.pop();if(!allowed(key))return '';const mods=new Set(parts.map(x=>x.startsWith('Control')?'Ctrl':x.startsWith('Shift')?'Shift':x.startsWith('Alt')?'Alt':x.startsWith('Meta')?'Meta':x));if([...mods].some(x=>!['Ctrl','Shift','Alt','Meta'].includes(x)))return '';return [...['Ctrl','Shift','Alt','Meta'].filter(x=>mods.has(x)),key].join('+');}
// keyCode de una posición: el de la captura si se tiene (refleja la distribución); si no, el de la tecla impresa según la distribución
// y, en último caso, el de la distribución estadounidense. GLT y Gartic deciden sus teclas propias por keyCode.
const usKeyCode=code=>/^Key[A-Z]$/.test(code)?code.charCodeAt(3):/^Digit\d$/.test(code)?48+ +code[5]:/^Numpad\d$/.test(code)?96+ +code[6]:/^F(\d+)$/.test(code)?111+ +code.slice(1):
 ({Space:32,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,NumpadAdd:107,NumpadSubtract:109,Semicolon:186,Equal:187,Comma:188,Minus:189,Period:190,Slash:191,Backquote:192,BracketLeft:219,Backslash:220,BracketRight:221,Quote:222})[code]??0;
const charKeyCode=ch=>/^[A-Z]$/.test(ch)?ch.charCodeAt(0):/^\d$/.test(ch)?48+ +ch:({'+':187,'-':189,',':188,'.':190,'`':192,'´':186,'[':219,']':221})[ch]??0;
const keyCodeOf=code=>{if(/^(Numpad|F\d|Arrow|Space)/.test(code))return usKeyCode(code);const ch=layoutChar(code);return (ch&&charKeyCode(ch))||usKeyCode(code);};
// Combinaciones que el navegador reserva (pestañas, ventanas, recarga, herramientas de desarrollo, pantalla completa).
// En forma canónica.
const BROWSER=new Set(['Ctrl+KeyW','Ctrl+KeyT','Ctrl+KeyN','Ctrl+Shift+KeyW','Ctrl+Shift+KeyT','Ctrl+Shift+KeyN','Ctrl+KeyL','Ctrl+KeyR','Ctrl+Shift+KeyR','F5','Ctrl+F5','F11','F12','Ctrl+Shift+KeyI','Ctrl+Shift+KeyJ','Ctrl+Shift+KeyC','Alt+F4']);
// Globales de Core y del Visor de referencias. Las teclas internas del Visor (tablero, ajustar, siguiente, anterior, desplazar) solo
// actúan con el foco dentro del Visor y el despachador del lienzo no actúa ahí: reutilizarlas es legítimo.
// En forma canónica (Ctrl, Shift, Alt, Meta): Alt+Shift+G se guarda como «Shift+Alt+KeyG».
const CORE={'Shift+Alt+KeyG':'mostrar u ocultar GLT (Core)','Shift+Alt+KeyR':'abrir el Visor de referencias (Core)'};
let viewerOpenKey='KeyP';chrome.storage.local.get('gltShortcuts',d=>{const v=d?.gltShortcuts?.open;if(typeof v==='string'&&v)viewerOpenKey=v;refresh();});
const viewerOn=()=>{try{return window.GLTLifecycle?.status?.('VisorDeReferencias')?.desired!==false;}catch{return true;}};
function parts(v){const t=v.split('+');return {code:t.pop(),ctrl:t.includes('Ctrl'),shift:t.includes('Shift'),alt:t.includes('Alt'),meta:t.includes('Meta')};}
// Motivos por los que «value» no ejecutaría «key»: reservas (bloquean) y otra acción de dibujo con la misma combinación (duplicado).
function conflicts(key,value,keyCode){const out={reserved:[],dup:[]};if(!value)return out;const p=parts(value);
 if(BROWSER.has(value))out.reserved.push('la reserva el navegador');
 if(CORE[value])out.reserved.push('la usa Core para '+CORE[value]);
 if(viewerOn()&&!p.ctrl&&!p.alt&&!p.meta&&p.code===viewerOpenKey)out.reserved.push('abre el Visor de referencias en cualquier momento');
 // Las teclas nativas de Gartic no compiten: con los atajos personalizados activos quedan desactivadas (blockNative).
 for(const k of Object.keys(bindings))if(k!==key&&bindings[k]===value)out.dup.push(k);return out;}
function display(v){if(!v)return 'Sin asignar';return v.split('+').map((t,i,a)=>i===a.length-1?fmtCode(t):t).join(' + ');}
function persist(){window.GLTCanvasShortcutBindings={...bindings};chrome.storage.local.set({[storageKey]:bindings});canvasModule?.update({shortcuts:bindings});}
function isEditable(el){return !!el?.closest?.('input,textarea,select,[contenteditable],[role="textbox"]');}
const drawing=()=>document.querySelector('.drawingContainer:not(.ready)');
function active(){if(!moduleEnabled||window.GLTCanvasProxy?.enabled!==true)return false;if(window.GLTCanvasLab?.isOpen()||window.GLTNativeCanvas?.active)return true;const d=drawing();return !!d&&d.getClientRects().length>0;}
function act(action){if(window.GLTCanvasLab?.isOpen())return window.GLTCanvasLab.execute(action)===true;if(window.GLTNativeCanvas?.active)return window.GLTNativeCanvas.execute(action)===true;return window.GLTCanvasTools?.execute(action)===true;}
const status=document.createElement('small');status.className='glt-canvas-shortcuts-status';status.setAttribute('role','status');
function say(s){status.textContent=s;canvasModule?.log(s);}
const fields=new Map();let enableBox;
function refresh(){window.GLTCanvasShortcutBindings={...bindings};for(const [key,el] of fields){el.value=display(bindings[key]);const c=conflicts(key,bindings[key]),row=el.closest('.glt-shortcut-row'),why=[...c.reserved,...c.dup.map(k=>'también es «'+names[k]+'»')];
  if(row){row.classList.toggle('glt-shortcut-conflict',why.length>0);row.title=why.length?'Conflicto: '+why.join('; '):'';const note=row.querySelector('.glt-shortcut-note');if(note){note.hidden=!why.length;note.textContent=why.length?'⚠ '+why.join('; '):'';}}}}
// Los controles de ajustes viven lo que el módulo: se retiran con sus listeners al desactivar Lienzo.
const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:lifecycle.signal});
function addRow(root,key,label){const row=document.createElement('label');row.className='glt-shortcut-row glt-canvas-core-row';const name=document.createElement('span');name.textContent=label;const field=document.createElement('input');field.readOnly=true;field.type='text';field.value=display(bindings[key]);field.title='Clic para capturar; Esc cancela, Supr borra';field.setAttribute('aria-label','Atajo '+label);field.dataset.action=key;
  on(field,'focus',()=>{recording=key;field.classList.add('glt-recording');field.value='Pulsa teclas…';say('Capturando '+label+'. Ctrl, Shift y Alt están permitidos.');});
  on(field,'blur',()=>{if(recording===key)recording=null;field.classList.remove('glt-recording');refresh();});
  on(field,'keydown',e=>{e.preventDefault();e.stopImmediatePropagation();if(e.code==='Escape'){field.blur();return;}if(e.code==='Delete'||e.code==='Backspace'){bindings[key]='';persist();refresh();say('Atajo eliminado: '+label);field.blur();return;}if(modifierCodes.has(e.code)){field.value=['Control','Shift','Alt','Meta'].filter((m)=>({Control:e.ctrlKey,Shift:e.shiftKey,Alt:e.altKey,Meta:e.metaKey}[m])).join(' + ')+' + …';return;}if(!allowed(e.code)){say('Tecla no admitida.');return;}const value=canonical(chord(e));const c=conflicts(key,value,e.keyCode);
   if(c.reserved.length){pendingMove=null;say(display(value)+' no se puede usar para '+label+': '+[...c.reserved,...c.dup.map(k=>'además ya es «'+names[k]+'»')].join('; ')+'.');return;}
   if(c.dup.length){if(pendingMove&&pendingMove.key===key&&pendingMove.value===value&&Date.now()-pendingMove.at<6000){for(const k of c.dup)bindings[k]='';pendingMove=null;bindings[key]=value;persist();refresh();say(label+' → '+display(value)+'. Sin atajo ahora: '+c.dup.map(k=>names[k]).join(', ')+'.');field.blur();return;}
    pendingMove={key,value,at:Date.now()};say(display(value)+' ya es '+c.dup.map(k=>'«'+names[k]+'»').join(', ')+'. Pulsa la misma combinación otra vez para usarla en «'+label+'» (la otra acción quedará sin atajo), o elige otra.');return;}
   pendingMove=null;bindings[key]=value;persist();refresh();say(label+' → '+display(value));field.blur();});
  const note=document.createElement('small');note.className='glt-shortcut-note';note.hidden=true;note.setAttribute('role','status');
  row.append(name,field,note);root.append(row);fields.set(key,field);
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
  const info=document.createElement('p');info.textContent='Con los atajos personalizados activados, las teclas nativas de Gartic no actúan mientras dibujas con Lienzo: solo funcionan estas asignaciones (desmárcalo para volver a las de Gartic). Selecciona una casilla y pulsa tu combinación. Esc cancela y Supr elimina el atajo.';inner.append(info);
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
chrome.storage.local.get([storageKey,'gltCanvasShortcutsEnabled'],data=>{if(typeof data.gltCanvasShortcutsEnabled==='boolean')enabled=data.gltCanvasShortcutsEnabled;if(enableBox)enableBox.checked=enabled;const saved=data[storageKey];if(saved&&typeof saved==='object'){for(const key of Object.keys(defaults)){if(typeof saved[key]==='string'){const value=canonical(saved[key]);if(!saved[key]||value)bindings[key]=value;}}
 // Acciones añadidas después de guardar: su predeterminado solo si ninguna asignación guardada lo usa (no se pisa ni se duplica).
 for(const key of Object.keys(defaults))if(typeof saved[key]!=='string'&&defaults[key]&&Object.keys(saved).some(k=>k!==key&&typeof saved[k]==='string'&&canonical(saved[k])===defaults[key]))bindings[key]='';}refresh();});
window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo'){moduleEnabled=e.detail.enabled!==false;moduleEnabled?attach():detach();}});
// keyCodes a los que reacciona el teclado de Gartic (bundle QSjm3CnQew70JMqqbys_v): herramientas B E F L R U O C I N G H, grosores
// 1–9 y `, opacidad , y ., deshacer/rehacer Z X, zoom + − 0 (y del teclado numérico), desplazamiento con Espacio y cuentagotas con Alt.
const GARTIC_KEYS=new Set([66,69,70,76,82,85,79,67,73,78,71,72,49,50,51,52,53,54,55,56,57,192,188,190,90,88,187,107,189,109,48,96,32,18]);
function blockNative(e){if(!enabled||!moduleEnabled||recording||!window.GLTNativeCanvas?.active||window.GLTNativeCanvas?.inputBlocked||isEditable(e.target)||e.target?.closest?.('#glt-viewer,#glt-guard'))return;
 if(GARTIC_KEYS.has(e.keyCode))e.stopPropagation();}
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
 if(moduleEnabled&&!enabled&&!recording&&!isEditable(e.target)&&window.GLTNativeCanvas?.handleKey?.(e)){e.preventDefault();e.stopImmediatePropagation();return;}
 if(!enabled||!moduleEnabled||recording||e.repeat||isEditable(e.target)||!active())return;if(e.code==='Escape')return;const mods=[...pressedPhysical].filter(code=>modifierCodes.has(code)).map(code=>code.startsWith('Control')?'Ctrl':code.startsWith('Shift')?'Shift':code.startsWith('Alt')?'Alt':'Meta');if(e.target?.closest?.('#glt-viewer'))return;const pressed=canonical(chord(e));const matches=Object.keys(bindings).filter(k=>bindings[k]&&bindings[k]===pressed);if(!matches.length)return;
 if(matches.length>1){e.preventDefault();e.stopImmediatePropagation();say('Atajo ambiguo ('+display(pressed)+'): '+matches.map(k=>names[k]).join(' y ')+'. Cámbialo en Ajustes → Atajos de dibujo.');return;}
 const key=matches[0];if(key==='pan')return;
 const ok=act(key);if(ok){e.preventDefault();e.stopImmediatePropagation();say('Ejecutado: '+names[key]);}else{say(window.GLTCanvasLab?.isOpen()?'Acción todavía no implementada en laboratorio: '+names[key]:'No se encontró el control nativo: '+names[key]);}},co);
 window.addEventListener('keydown',blockNative,co);}
})();
