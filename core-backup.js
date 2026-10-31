// Core · Copias de seguridad: exportar e importar la configuración de GLT (todos los módulos) en un JSON versionado.
// - Solo chrome.storage.local y solo claves conocidas por categoría. NUNCA se exportan ni se importan credenciales
//   (claves de API, tokens OAuth, diagnósticos de autenticación), datos de dibujo, la biblioteca de imágenes (IndexedDB) ni
//   datos de sesión (chrome.storage.session).
// - Importación estricta: tamaño, profundidad, número de nodos, claves peligrosas (__proto__, constructor, prototype),
//   tipos y forma de cada valor. Vista previa de cambios, punto de restauración y escritura con reversión si falla.
// - Las preferencias desconocidas o nuevas del perfil nunca se borran: importar solo escribe las claves del respaldo.
// - Interfaz en Core (details.glt-core-addon): hereda el tema de Core, incluidos los personalizados.
(function(root){'use strict';
 const FORMAT='glt-backup',SCHEMA=1,MAX_BYTES=2*1024*1024,MAX_DEPTH=12,MAX_NODES=60000,MAX_STRING=20000,RESTORE_KEY='gltBackupRestorePoint';
 const HEX=/^#[0-9a-f]{6}$/i,CHORD=/^((Ctrl|Shift|Alt|Meta)\+)*[A-Za-z0-9]{1,24}$/;
 const isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),isBool=v=>typeof v==='boolean',isNum=v=>typeof v==='number'&&Number.isFinite(v),isStr=(v,n=200)=>typeof v==='string'&&v.length<=n;
 const objOf=(v,fn,max=500)=>isObj(v)&&Object.keys(v).length<=max&&Object.entries(v).every(([k,x])=>isStr(k,80)&&fn(x,k));
 const pos=v=>isObj(v)&&Object.values(v).every(x=>x==null||isNum(x)||isStr(x,40));
 const palette=v=>objOf(v,x=>typeof x==='string'&&HEX.test(x),20);
 const hexList=(v,max)=>Array.isArray(v)&&v.length<=max&&v.every(x=>typeof x==='string'&&HEX.test(x));
 const colorSets=v=>isObj(v)&&(v.sets===undefined||Array.isArray(v.sets)&&v.sets.length<=200&&v.sets.every(s=>isObj(s)&&isStr(s.id,80)&&isStr(s.name??'',80)&&Array.isArray(s.colors)&&s.colors.length<=4096&&s.colors.every(c=>isObj(c)&&HEX.test(c.hex)&&isStr(c.name??'',80))))&&(v.favorites===undefined||hexList(v.favorites,256));
 // Categorías: clave exacta o prefijo → validador del valor. Lo que no está aquí no se exporta (salvo «otras preferencias»).
 const CATEGORIES=[
  {id:'temas',label:'Temas y paletas de la interfaz',keys:{gltTheme:v=>isStr(v,80)&&/^[\w:. -]+$/u.test(v),gltCustomPalette:palette,gltSavedPalettes:v=>objOf(v,palette,100)}},
  {id:'atajos',label:'Atajos de teclado',keys:{gltCanvasHotkeys:v=>objOf(v,x=>x===''||isStr(x,60)&&CHORD.test(x),80),gltCanvasShortcutsEnabled:isBool,gltShortcuts:v=>objOf(v,x=>isStr(x,60),80)}},
  {id:'lienzo',label:'Lienzo (preferencias, extras, historial de colores)',keys:{gltNativeCanvas:isBool,gltNativeExtras:v=>isObj(v)&&(v.recent===undefined||hexList(v.recent,12))&&Object.values(v).every(x=>x==null||isBool(x)||isNum(x)||isStr(x,40)||Array.isArray(x)||isObj(x)),
   gltCanvasPickerMode:v=>isStr(v,40),gltCanvasPaletteLocked:isBool,gltCanvasToolboxLocked:isBool,
   // Estilo del cursor del Lienzo (canvas-cursor.js, 4.7.0): solo los estilos conocidos.
   gltCanvasCursor:v=>isObj(v)&&Object.keys(v).length===1&&['classic','ring','layer','system','predictive'].includes(v.style)}},
  {id:'colores',label:'Conjuntos de colores y favoritos',keys:{gltColorSets:colorSets}},
  {id:'paneles',label:'Distribución de paneles y ventanas',keys:{gltGlobalPositions:v=>objOf(v,pos,100),gltCanvasCleanPositions:v=>objOf(v,pos,100)}},
  {id:'modulos',label:'Módulos activados',prefix:'glt:module:',value:v=>isObj(v)&&Object.values(v).every(x=>x==null||isBool(x)||isNum(x)||isStr(x,80)||isObj(x))},
  {id:'referencias',label:'Visor de referencias (preferencias, sin credenciales)',keys:{gltRefHideAI:isBool,gltRefDeviantClientId:v=>isStr(v,80)&&/^[\w-]*$/.test(v)}},
 ];
 // Siempre excluidas: credenciales y datos de autenticación, conocidas o con nombre sospechoso.
 const SENSITIVE_KEYS=new Set(['gltRefPixabayKey','gltRefDeviantAuth','gltRefDeviantToken','gltRefDeviantOAuthDiagnostic',RESTORE_KEY]);
 const SENSITIVE=k=>SENSITIVE_KEYS.has(k)||/(token|secret|password|passwd|cookie|session|credential|oauth|apikey|api_key|auth)/i.test(k)&&!/^glt:module:/.test(k);
 const OTHER={id:'otras',label:'Otras preferencias de GLT (claves sin categoría, sin credenciales)'};
 function categoryOf(k){if(SENSITIVE(k))return null;for(const c of CATEGORIES){if(c.keys&&Object.hasOwn(c.keys,k))return c;if(c.prefix&&k.startsWith(c.prefix))return c;}return /^glt/i.test(k)?OTHER:null;}
 function validValue(k,v){const c=categoryOf(k);if(!c)return false;if(c===OTHER)return true;if(c.prefix)return c.value(v);return c.keys[k](v);}

 // ---------- Estructura segura (antes de cualquier otra comprobación) ----------
 const BAD_KEYS=new Set(['__proto__','constructor','prototype']);
 function safeStructure(v){let nodes=0;const walk=(x,d)=>{if(++nodes>MAX_NODES)throw Error('demasiados elementos');if(d>MAX_DEPTH)throw Error('anidamiento excesivo');
   if(typeof x==='string'){if(x.length>MAX_STRING)throw Error('texto demasiado largo');return;}if(x===null||typeof x!=='object')return;
   if(Array.isArray(x)){for(const y of x)walk(y,d+1);return;}for(const k of Object.keys(x)){if(BAD_KEYS.has(k))throw Error('clave no permitida: '+k);walk(x[k],d+1);}};walk(v,0);}
 // Copia sin prototipo de Object: aunque hubiera claves raras, no tocan Object.prototype.
 const clean=x=>Array.isArray(x)?x.map(clean):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,clean(v)])):x;
 // ---------- Integridad: SHA-256 del contenido canónico (detecta corrupción o edición; no es una firma) ----------
 const canon=x=>Array.isArray(x)?'['+x.map(canon).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}':JSON.stringify(x);
 async function digest(obj){const b=new TextEncoder().encode(canon(obj));const h=await crypto.subtle.digest('SHA-256',b);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');}
 const manifestInfo=()=>{try{const m=chrome.runtime.getManifest();return {version:m.version,versionName:m.version_name||m.version};}catch{return {version:'?',versionName:'?'};}};

 // ---------- Exportar ----------
 async function buildBackup(all,selected){const data={},skipped=[];
  for(const [k,v] of Object.entries(all)){const c=categoryOf(k);if(!c){if(/^glt/i.test(k))skipped.push(k);continue;}if(!selected.includes(c.id))continue;if(!validValue(k,v)){skipped.push(k);continue;}data[k]=clean(v);}
  const body={format:FORMAT,schema:SCHEMA,createdAt:new Date().toISOString(),glt:manifestInfo(),categories:selected.filter(id=>Object.keys(data).some(k=>categoryOf(k)?.id===id)),data};
  return {backup:{...body,integrity:{alg:'SHA-256',digest:await digest(body)}},skipped};}
 // ---------- Importar: análisis estricto y vista previa ----------
 async function analyze(text,current){
  if(typeof text!=='string')throw Error('archivo no válido');if(text.length>MAX_BYTES)throw Error('el archivo supera 2 MB');
  let b;try{b=JSON.parse(text);}catch{throw Error('no es un JSON válido');}
  safeStructure(b);b=clean(b);
  if(!isObj(b)||b.format!==FORMAT)throw Error('no es una copia de seguridad de GLT');
  if(!Number.isInteger(b.schema))throw Error('esquema ausente');if(b.schema>SCHEMA)throw Error(`esquema ${b.schema} más nuevo que el admitido (${SCHEMA}): actualiza GLT antes de importar`);
  if(!isObj(b.data))throw Error('sin datos');if(!isObj(b.integrity)||b.integrity.alg!=='SHA-256'||!/^[0-9a-f]{64}$/.test(b.integrity.digest||''))throw Error('falta la comprobación de integridad');
  const {integrity,...body}=b;if(await digest(body)!==integrity.digest)throw Error('integridad: el contenido no coincide con su SHA-256 (archivo dañado o editado)');
  const changes=[],rejected=[];
  for(const [k,v] of Object.entries(b.data)){const c=categoryOf(k);
   if(!c){rejected.push({key:k,reason:SENSITIVE(k)?'credencial o dato sensible: nunca se importa':'clave ajena a GLT'});continue;}
   if(!validValue(k,v)){rejected.push({key:k,reason:'valor con forma o tipo no válido'});continue;}
   const had=Object.hasOwn(current,k),same=had&&canon(current[k])===canon(v);changes.push({key:k,category:c.id,label:c.label,action:!had?'nueva':same?'igual':'cambia',value:v});}
  const warnings=[];if(b.glt?.version&&b.glt.version!==manifestInfo().version)warnings.push(`Creada con GLT ${b.glt.versionName||b.glt.version}; esta versión es ${manifestInfo().versionName}. Las claves desconocidas se conservan sin aplicarse si no son válidas.`);
  return {meta:{createdAt:isStr(b.createdAt,40)?b.createdAt:null,glt:isObj(b.glt)?{version:String(b.glt.version||'?').slice(0,40),versionName:String(b.glt.versionName||'').slice(0,40)}:null},changes,rejected,warnings};}
 // ---------- Aplicar: punto de restauración y escritura con reversión ----------
 const store={get:keys=>new Promise((res,rej)=>chrome.storage.local.get(keys,d=>chrome.runtime?.lastError?rej(Error(chrome.runtime.lastError.message)):res(d||{}))),
  set:obj=>new Promise((res,rej)=>chrome.storage.local.set(obj,()=>chrome.runtime?.lastError?rej(Error(chrome.runtime.lastError.message)):res())),
  remove:keys=>new Promise((res,rej)=>chrome.storage.local.remove(keys,()=>chrome.runtime?.lastError?rej(Error(chrome.runtime.lastError.message)):res()))};
 async function apply(changes,{categories,io=store}={}){
  const list=changes.filter(c=>c.action!=='igual'&&(!categories||categories.includes(c.category)));if(!list.length)return {applied:0};
  const keys=list.map(c=>c.key),before=await io.get(keys),point={createdAt:new Date().toISOString(),glt:manifestInfo(),values:before,absent:keys.filter(k=>!Object.hasOwn(before,k))};
  await io.set({[RESTORE_KEY]:point});
  try{await io.set(Object.fromEntries(list.map(c=>[c.key,c.value])));const after=await io.get(keys);for(const c of list)if(canon(after[c.key])!==canon(c.value))throw Error('verificación: '+c.key+' no quedó guardada');}
  catch(e){try{await io.set(before);if(point.absent.length)await io.remove(point.absent);}catch{}throw Error('importación revertida: '+e.message);}
  return {applied:list.length,restorePoint:point.createdAt};}
 async function restorePoint({io=store}={}){const p=(await io.get([RESTORE_KEY]))[RESTORE_KEY];if(!p?.values)throw Error('no hay punto de restauración');
  await io.set(p.values);if(p.absent?.length)await io.remove(p.absent);await io.remove([RESTORE_KEY]);return {restored:Object.keys(p.values).length+(p.absent?.length||0),createdAt:p.createdAt};}
 const API={FORMAT,SCHEMA,CATEGORIES:[...CATEGORIES,OTHER].map(c=>({id:c.id,label:c.label})),categoryOf:k=>categoryOf(k)?.id||null,isSensitive:SENSITIVE,buildBackup,analyze,apply,restorePoint,digest,canon};
 if(typeof module==='object'&&module.exports){module.exports=API;return;}
 root.GLTCoreBackup=Object.freeze(API);

 // ---------- Interfaz en Core ----------
 const T=(k,d)=>`var(--glt-${k},${d})`;
 const CSS=`.glt-core-backup .glt-bk-cats{display:flex;flex-direction:column;gap:3px;margin:6px 0;font-size:12px}.glt-core-backup .glt-bk-cats label{display:flex;gap:6px;align-items:center}
  .glt-core-backup .glt-bk-row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;align-items:center}.glt-core-backup .glt-bk-msg{font-size:11px;color:${T('muted','#e1d5f5')};white-space:pre-line;min-height:1.2em}
  .glt-core-backup .glt-bk-drop{border:2px dashed ${T('edge','#9b83cc')};border-radius:8px;padding:8px;text-align:center;font-size:11px;color:${T('muted','#e1d5f5')}}.glt-core-backup .glt-bk-drop.over{border-color:${T('accent','#f1b945')}}
  .glt-core-backup .glt-bk-preview{max-height:220px;overflow:auto;margin:6px 0;border:1px solid ${T('edge','#9b83cc')};border-radius:7px;background:${T('canvas','#201a36')}}
  .glt-core-backup table{width:100%;border-collapse:collapse;font-size:11px;color:${T('text','#fff9ed')}}.glt-core-backup td,.glt-core-backup th{padding:2px 6px;border-bottom:1px solid ${T('edge','#9b83cc')};text-align:left;overflow-wrap:anywhere}
  .glt-core-backup .glt-bk-warn{color:${T('accent','#f1b945')}}`;
 let root2=null,mo=null;
 function build(){const el=(t,p={},k=[])=>{const e=document.createElement(t);for(const [a,v] of Object.entries(p)){if(a==='class')e.className=v;else if(a==='text')e.textContent=v;else e.setAttribute(a,v);}e.append(...k);return e;};
  const d=el('details',{class:'glt-core-addon glt-core-backup'}),sum=el('summary',{},[el('span',{text:'⛁ COPIAS DE SEGURIDAD'})]);
  const cats=el('div',{class:'glt-bk-cats',role:'group','aria-label':'Categorías'});for(const c of API.CATEGORIES){const cb=el('input',{type:'checkbox',value:c.id});cb.checked=c.id!=='otras';cats.append(el('label',{},[cb,el('span',{text:c.label})]));}
  const note=el('small',{text:'Nunca se incluyen claves de API, tokens OAuth, cookies, sesiones ni contraseñas, ni dibujos o imágenes de la biblioteca.'});
  const bExp=el('button',{type:'button'},['Exportar']),file=el('input',{type:'file',accept:'.json,application/json'});file.hidden=true;const bImp=el('button',{type:'button'},['Importar…']),bRest=el('button',{type:'button',title:'Vuelve al estado anterior a la última importación'},['Restaurar punto anterior']);
  const drop=el('div',{class:'glt-bk-drop',text:'…o arrastra aquí un archivo de copia de seguridad'}),preview=el('div',{class:'glt-bk-preview'});preview.hidden=true;
  const bApply=el('button',{type:'button'},['Aplicar']),bCancel=el('button',{type:'button'},['Cancelar']),applyRow=el('div',{class:'glt-bk-row'},[bApply,bCancel]);applyRow.hidden=true;const msg=el('div',{class:'glt-bk-msg',role:'status'});
  d.append(sum,note,cats,el('div',{class:'glt-bk-row'},[bExp,bImp,bRest,file]),drop,preview,applyRow,msg);
  const selected=()=>[...cats.querySelectorAll('input:checked')].map(i=>i.value);let pending=null;
  bExp.addEventListener('click',async()=>{try{const all=await store.get(null),{backup,skipped}=await buildBackup(all,selected());const n=Object.keys(backup.data).length;
   const u=URL.createObjectURL(new Blob([JSON.stringify(backup,null,1)],{type:'application/json'})),a=el('a',{href:u,download:`glt-copia-${backup.createdAt.slice(0,10)}.json`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);
   msg.textContent=`Exportadas ${n} preferencias en ${backup.categories.length} categorías.`+(skipped.length?`\nOmitidas ${skipped.length} claves (credenciales, sin categoría o con valores no válidos).`:'');}catch(e){msg.textContent='Error al exportar: '+e.message;}});
  const load=async f=>{pending=null;preview.hidden=true;applyRow.hidden=true;try{if(!f)return;if(f.size>MAX_BYTES)throw Error('el archivo supera 2 MB');const r=await analyze(await f.text(),await store.get(null));pending=r;
    const tb=el('table',{},[el('tr',{},['Preferencia','Categoría','Cambio'].map(t=>el('th',{text:t})))]);for(const c of r.changes)tb.append(el('tr',{},[el('td',{text:c.key}),el('td',{text:c.category}),el('td',{text:c.action})]));
    for(const x of r.rejected)tb.append(el('tr',{class:'glt-bk-warn'},[el('td',{text:x.key}),el('td',{text:'—'}),el('td',{text:'no se importa: '+x.reason})]));
    preview.replaceChildren(tb);preview.hidden=false;applyRow.hidden=!r.changes.some(c=>c.action!=='igual');
    msg.textContent=[`Copia del ${r.meta.createdAt?.slice(0,16).replace('T',' ')||'?'} (GLT ${r.meta.glt?.versionName||r.meta.glt?.version||'?'}): ${r.changes.filter(c=>c.action!=='igual').length} cambio(s), ${r.rejected.length} rechazada(s). Solo se aplican las categorías marcadas.`,...r.warnings].join('\n');}
   catch(e){msg.textContent='No se puede importar: '+e.message;}};
  bImp.addEventListener('click',()=>file.click());file.addEventListener('change',()=>{load(file.files[0]);file.value='';});
  drop.addEventListener('dragover',e=>{if([...(e.dataTransfer?.types||[])].includes('Files')){e.preventDefault();drop.classList.add('over');}});drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');load(e.dataTransfer?.files?.[0]);});
  bApply.addEventListener('click',async()=>{if(!pending)return;try{const r=await apply(pending.changes,{categories:selected()});msg.textContent=`Aplicadas ${r.applied} preferencias. Punto de restauración creado. Recarga Gartic para que todos los módulos las usen.`;pending=null;applyRow.hidden=true;}
   catch(e){msg.textContent='Error: '+e.message;}});
  bCancel.addEventListener('click',()=>{pending=null;preview.hidden=true;applyRow.hidden=true;msg.textContent='Importación cancelada.';});
  bRest.addEventListener('click',async()=>{try{const r=await restorePoint();msg.textContent=`Restauradas ${r.restored} preferencias al estado del ${r.createdAt.slice(0,16).replace('T',' ')}. Recarga Gartic.`;}catch(e){msg.textContent=e.message;}});
  return d;}
 function ensureStyle(){if(document.getElementById('glt-core-backup-style'))return;const s=document.createElement('style');s.id='glt-core-backup-style';s.textContent=CSS;document.head.append(s);}
 function mount(host){host=host||document.querySelector('#glt-root #glt-panel .glt-core-options');if(!host)return false;if(root2?.isConnected&&host.contains(root2))return true;ensureStyle();root2=build();host.append(root2);return true;}
 if(typeof document!=='undefined'){if(!mount()){mo=new MutationObserver(()=>{if(mount()){mo.disconnect();mo=null;}});mo.observe(document.documentElement,{childList:true,subtree:true});}}
 root.GLTCoreBackupUI=Object.freeze({mount,get element(){return root2;}});
})(typeof window!=='undefined'?window:globalThis);
