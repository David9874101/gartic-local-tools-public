(() => {
  'use strict';
  if (document.getElementById('glt-root')) return;
  const NS = 'glt-';
  const moduleEnabled={VisorDeReferencias:true,Fondo:true,Cronometro:true,Lienzo:true};
  const moduleKey=name=>'glt:module:'+name+':config';
  for(const name of ['Fondo','Cronometro'])window.GLTCore?.registerModule(name,{defaults:{enabled:true}});
  const referencesModule=window.GLTCore?.registerModule('VisorDeReferencias',{defaults:{enabled:true,source:'local'}});
  referencesModule?.start();
  const defaults = {pos:{x:24,y:90},panel:false};
  const root = document.createElement('div'); root.id=NS+'root';
  const launch=document.createElement('button'); launch.id=NS+'launcher';launch.type='button';launch.innerHTML='<span class="glt-launch-icon">✎</span><span class="glt-launch-label">LOCAL</span><span class="glt-launch-caret">⌃</span>';launch.title='Abrir Core · Gartic Local Tools';
  const panel=document.createElement('section');panel.id=NS+'panel';panel.setAttribute('aria-label','Herramientas locales'); panel.hidden=true;
  const header=document.createElement('div');header.className=NS+'header';
  const title=document.createElement('strong');title.textContent='Gartic Local Tools';
  const close=document.createElement('button');close.type='button';close.textContent='×';close.title='Cerrar';
  header.append(title,close);panel.append(header);
  const intro=document.createElement('p');intro.textContent='Sin telemetría. Offline por defecto; Pinterest solo bajo demanda.';panel.append(intro);
  function heading(s){const h=document.createElement('h3');h.textContent=s;panel.append(h)}
  function button(s,fn){const b=document.createElement('button');b.type='button';b.textContent=s;b.addEventListener('click',fn);return b}
  function block(){const d=document.createElement('div');d.className=NS+'row';panel.append(d);return d}
  heading('Visor de referencias');
  const refHelp=document.createElement('small');refHelp.textContent='Offline para tus imágenes. Pinterest muestra miniaturas; HD opcional con caché temporal en memoria.';panel.append(refHelp);
  const pickRow=block();const file=document.createElement('input');file.type='file';file.multiple=true;file.accept='image/png,image/jpeg,image/webp,image/gif';pickRow.append(file);
  const openViewerBtn=button('Abrir visor',()=>showViewer());openViewerBtn.dataset.gltLocal='';panel.append(openViewerBtn);
  // Core: global controls live in the ✎ Local launcher panel, not source settings.
  const coreOptions=document.createElement('details');coreOptions.className=NS+'core-options';
  const coreSummary=document.createElement('summary');coreSummary.textContent='⚙ Configuración global';
  coreOptions.append(coreSummary);panel.append(coreOptions);
  // Biblioteca local: vive en el almacén privado del service worker (Modulos/REF/library-store.js), no en el origen de la
  // página. Aquí solo se piden imágenes por mensaje para mostrarlas.
  const lib=msg=>chrome.runtime.sendMessage(msg).then(r=>{if(!r?.ok)throw Error(r?.error||'sin respuesta');return r;});
  const toDataURL=blob=>new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=()=>rej(fr.error);fr.readAsDataURL(blob);});
  const fromDataURL=u=>{const i=u.indexOf(','),type=u.slice(5,u.indexOf(';')),bin=atob(u.slice(i+1)),b=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)b[k]=bin.charCodeAt(k);return new Blob([b],{type});};
  const sha256Hex=async blob=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(b=>b.toString(16).padStart(2,'0')).join('');
  async function storeRef(entry){const r=await lib({type:'gltLibPut',id:entry.id,name:entry.name,type_:entry.blob.type,created:entry.created,size:entry.blob.size,dataUrl:await toDataURL(entry.blob)});return r.item;}
  async function getAll(){const {items}=await lib({type:'gltLibList'});const out=[];for(const m of items){try{const r=await lib({type:'gltLibGet',id:m.id});out.push({...m,blob:fromDataURL(r.dataUrl)});}catch{}}return out;}
  async function deleteRef(id){await lib({type:'gltLibDelete',id});const old=urls.get(id);if(old){URL.revokeObjectURL(old);urls.delete(id)}await refreshLocal()}
  // Copia desde la biblioteca de la página ('glt_ref_library', la de GLT 4.6.x). La base de origen NUNCA se modifica ni se
  // borra: la 4.6.24 puede estar instalada en el mismo perfil y seguir usándola (comparten el origen de la página). Se copia
  // una sola vez: cada imagen se anota en el almacén privado y el service worker relee lo guardado y verifica id, cantidad,
  // metadatos y SHA-256 (gltLibVerify) antes de dar la copia por completada; hasta entonces se reanuda en cada carga. Después
  // las dos bibliotecas son independientes: lo que se añada o borre en una no aparece ni desaparece en la otra. Las pestañas
  // de Gartic copian de una en una (Web Locks, mismo origen).
  async function migrateLegacyLibrary(){
    let names=[];try{names=(await indexedDB.databases()).map(d=>d.name);}catch{return {state:'sin-api'};}
    if(!names.includes('glt_ref_library'))return {state:'nada'};
    if((await lib({type:'gltLibImportState'})).state?.state==='completada')return {state:'completada-antes'};
    return navigator.locks?navigator.locks.request('glt-ref-library-migration',migrateLocked):migrateLocked();
  }
  async function migrateLocked(){
    if((await lib({type:'gltLibImportState'})).state?.state==='completada')return {state:'completada-antes'};
    // Abrir sin versión y sin crear: si no existe se aborta la creación; solo lectura, y se cierra en cuanto se lee (y si otra
    // versión pidiera actualizarla) para no bloquear nunca a la versión que es su dueña.
    const old=await new Promise(res=>{const r=indexedDB.open('glt_ref_library');r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();res(r.result);};r.onerror=()=>res(null);});
    if(!old)return {state:'nada'};
    let entries;
    try{entries=(old.objectStoreNames.contains('images')?await new Promise((res,rej)=>{const r=old.transaction('images','readonly').objectStore('images').getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);}):[]).filter(e=>e?.blob instanceof Blob);}
    catch(e){await chrome.storage.local.set({gltRefLibraryMigration:{state:'pendiente',error:String(e.message||e).slice(0,120),at:Date.now()}}).catch(()=>{});return {state:'pendiente'};}
    finally{try{old.close();}catch{}}
    try{
      const ids=entries.map(e=>String(e.id)),items=[];const {known}=await lib({type:'gltLibLegacyKnown',ids});let lastError='';
      for(const e of entries){const sha=await sha256Hex(e.blob);items.push({id:String(e.id),name:e.name,type:e.blob.type,size:e.blob.size,created:e.created,sha256:sha});if(known[e.id]===sha)continue;
        try{await lib({type:'gltLibMigrateItem',id:e.id,name:e.name,type_:e.blob.type,created:e.created,size:e.blob.size,sha256:sha,dataUrl:await toDataURL(e.blob)});}
        catch(err){lastError=String(err.message||err).slice(0,120);}}
      const v=await lib({type:'gltLibVerify',items});
      const state={state:v.complete?'completada':'pendiente',total:v.total,...v.counts,...(lastError&&!v.complete?{error:lastError}:{}),at:Date.now()};
      await chrome.storage.local.set({gltRefLibraryMigration:state});return state;
    }catch(e){await chrome.storage.local.set({gltRefLibraryMigration:{state:'pendiente',error:String(e.message||e).slice(0,120),at:Date.now()}}).catch(()=>{});return {state:'pendiente'};}
  }
  const libraryReady=migrateLegacyLibrary().catch(()=>({state:'pendiente'}));
  const urls=new Map();const localEntries=[];let pinEntries=[];let source='local',index=0,zoom=1,panX=0,panY=0,drag=null;
  function localURL(e){if(!urls.has(e.id))urls.set(e.id,URL.createObjectURL(e.blob));return urls.get(e.id)}
  async function refreshLocal(){await libraryReady;const list=(await getAll()).sort((a,b)=>b.created-a.created);localEntries.splice(0,localEntries.length,...list.map(e=>({id:e.id,name:e.name,src:localURL(e)})));if(source==='local')renderViewer()}
  async function addImages(files){let count=0;for(const f of files){if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type)||f.size>15*1024*1024)continue;await storeRef({id:crypto.randomUUID(),name:f.name||'Referencia',blob:f,created:Date.now()});count++}await refreshLocal();source='local';index=0;showViewer();status(`${count} referencia(s) local(es) agregada(s).`)}
  file.addEventListener('change',()=>{const chosen=[...file.files];file.value='';addImages(chosen).catch(e=>status('No se pudo guardar: '+e.message))});
  const viewer=document.createElement('section');viewer.id=NS+'viewer';viewer.hidden=true;viewer.setAttribute('aria-label','Visor de referencias');
  const topbar=document.createElement('div');topbar.className=NS+'viewer-top';
  const tabs=document.createElement('div');tabs.className=NS+'viewer-tabs';const localTab=button('▣',()=>switchSource('local'));localTab.title='Referencias locales';localTab.setAttribute('aria-label','Local');const pinTab=button('℗',()=>switchSource('pin'));pinTab.title='Pinterest';pinTab.setAttribute('aria-label','Pinterest');const pixTab=button('P',()=>switchSource('pixiv'));pixTab.title='Pixiv';pixTab.setAttribute('aria-label','Pixiv');const pxbTab=button('PB',()=>switchSource('pixabay'));pxbTab.title='Pixabay';const devTab=button('DA',()=>switchSource('deviantart'));devTab.title='DeviantArt';const redTab=button('R',()=>switchSource('rednote'));redTab.title='RedNote / Xiaohongshu';redTab.setAttribute('aria-label','RedNote');for(const [el,id] of [[pinTab,'pin'],[pixTab,'pixiv'],[redTab,'rednote'],[pxbTab,'pixabay'],[devTab,'deviantart']])window.GLTRefSourceIcons?.decorate(el,id);tabs.append(localTab,pinTab,pixTab,redTab,pxbTab,devTab);topbar.append(tabs);
  const closeViewer=button('×',()=>closeReferenceViewer());closeViewer.title='Cerrar visor';closeViewer.className=NS+'viewer-close';topbar.append(closeViewer);viewer.append(topbar);
  const toolbar=document.createElement('div');toolbar.className=NS+'viewer-toolbar';
  const zoomOut=button('−',()=>zoomAtCenter(zoom/1.2));zoomOut.title='Alejar';const zoomReset=button('100%',()=>{resetZoom();applyZoom()});zoomReset.title='Restablecer zoom';const zoomIn=button('+',()=>zoomAtCenter(zoom*1.2));zoomIn.title='Acercar';
  const zoomGroup=document.createElement('div');zoomGroup.className=NS+'viewer-zoom';zoomGroup.append(zoomOut,zoomReset,zoomIn);toolbar.append(zoomGroup);
  const settingsBtn=button('⚙',()=>setSettingsOpen(!settingsOpen));settingsBtn.title='Opciones de la fuente actual';settingsBtn.setAttribute('aria-label','Opciones de la fuente actual');settingsBtn.classList.add(NS+'options-corner');viewer.append(toolbar);
  const settingsBox=document.createElement('div');settingsBox.className=NS+'viewer-settings';settingsBox.hidden=true;let settingsOpen=false;const sourceSettingsIntro=document.createElement('strong');sourceSettingsIntro.textContent='Opciones de esta fuente';settingsBox.append(sourceSettingsIntro);
  const searchRow=document.createElement('div');searchRow.className=NS+'search-row';const query=document.createElement('input');query.type='search';query.placeholder='Buscar Pinterest…';query.setAttribute('aria-label','Buscar en Pinterest');const searchBtn=button('Buscar',searchPinterest);const captureBtn=button('Capturar',async()=>{if(!pendingPinterestSession){status('Haz una búsqueda primero.');return}const r=await chrome.runtime.sendMessage({type:'pinterestPull',sessionId:pendingPinterestSession});status('Pinterest: '+(r?.diagnostic||r?.error||'Sin respuesta'));});captureBtn.title='Recuperar miniaturas de la pestaña de Pinterest';
  // Búsqueda de Pinterest retirada de la interfaz (4.7.0 Beta 2): los tres métodos experimentales (pestaña abierta,
  // py3-pinterest y API v5 con servidor local) no funcionaron en las pruebas reales. Su código y su documentación se
  // conservan (docs/research/PINTEREST_HISTORIAL.md); queda el enlace directo https://i.pinimg.com/… en ⚙.
  const pinRetired=document.createElement('small');pinRetired.className=NS+'pin-retired';pinRetired.textContent='Búsqueda de Pinterest no disponible. Añade una imagen con su enlace https://i.pinimg.com/… en ⚙.';searchRow.append(pinRetired);
  const pixSearch=document.createElement('div');pixSearch.className=NS+'search-row';const pixQuery=document.createElement('input');pixQuery.type='search';pixQuery.placeholder='Buscar en Pixiv…';pixQuery.setAttribute('aria-label','Buscar ilustraciones en Pixiv');const pixSearchBtn=button('Buscar',searchPixiv);pixSearch.append(pixQuery,pixSearchBtn);const pixSearchTop=document.createElement('div');pixSearchTop.className=NS+'pin-search-top';pixSearchTop.append(pixSearch);
  const redSearch=document.createElement('div');redSearch.className=NS+'search-row';const redQuery=document.createElement('input');redQuery.type='search';redQuery.placeholder='Buscar en RedNote…';redQuery.setAttribute('aria-label','Buscar en RedNote');const redSearchBtn=button('Buscar',searchRedNote);const redRefreshBtn=button('Actualizar',refreshRedNote);redSearch.append(redQuery,redSearchBtn,redRefreshBtn);const redSearchTop=document.createElement('div');redSearchTop.className=NS+'pin-search-top';redSearchTop.append(redSearch);
  const apiRefSearch=document.createElement('div');apiRefSearch.className=NS+'search-row';const apiRefQuery=document.createElement('input');apiRefQuery.type='search';apiRefQuery.placeholder='Buscar imágenes…';const apiRefGo=button('Buscar',searchRefApi);apiRefSearch.append(apiRefQuery,apiRefGo);const apiRefTop=document.createElement('div');apiRefTop.className=NS+'pin-search-top';apiRefTop.append(apiRefSearch);
  // Separate settings by provider. Only REF owns these controls.
  const apiRefSettings=document.createElement('div');settingsBox.append(apiRefSettings);
  const pxbSettings=document.createElement('div');const pxbHelp=document.createElement('small');pxbHelp.textContent='Pixabay: clave personal gratuita desde pixabay.com/api/docs/';
  const pxbKey=document.createElement('input');pxbKey.type='password';pxbKey.placeholder='API key de Pixabay';pxbKey.autocomplete='off';
  // La clave se guarda en el almacén privado del service worker; aquí nunca se vuelve a mostrar ni a leer.
  const pxbState=document.createElement('small');pxbState.className=NS+'cred-state';
  const showPxb=r=>{pxbState.textContent=r?.ok?(r.pixabay?'Clave de Pixabay: configurada':'Clave de Pixabay: no configurada'):'Clave de Pixabay: estado desconocido';};
  const savePxb=button('Guardar API key de Pixabay',async()=>{const key=pxbKey.value.trim();pxbKey.value='';if(!key){status('Escribe la clave antes de guardarla.');return;}const r=await chrome.runtime.sendMessage({type:'gltPixabayKeySet',key}).catch(e=>({ok:false,error:e.message}));showPxb(r.ok?r:null);status(r.ok?'API key de Pixabay guardada en el almacén privado de la extensión.':'No se guardó: '+r.error);});
  const clearPxb=button('Borrar clave',async()=>{const r=await chrome.runtime.sendMessage({type:'gltPixabayKeyClear'}).catch(e=>({ok:false,error:e.message}));showPxb(r);status(r.ok?'Clave de Pixabay borrada.':'Error: '+r.error);});
  pxbSettings.append(pxbHelp,pxbState,pxbKey,savePxb,clearPxb);apiRefSettings.append(pxbSettings);
  chrome.runtime.sendMessage({type:'gltRefCredStatus'}).then(showPxb).catch(()=>showPxb(null));
  const devSettings=document.createElement('div');const devHelp=document.createElement('small');devHelp.textContent='DeviantArt: registra una aplicación tipo Public (PKCE), copia su Client ID y autoriza tu cuenta. Sin client secret.';
  const devClient=document.createElement('input');devClient.type='text';devClient.inputMode='numeric';devClient.placeholder='Client ID público de DeviantArt';
  const devRedirect=document.createElement('input');devRedirect.type='text';devRedirect.readOnly=true;devRedirect.title='Añade esta URI exacta a tu aplicación DeviantArt';
  const devConnect=button('Conectar DeviantArt',async()=>{devConnect.disabled=true;status('Abriendo autorización de DeviantArt…');try{const r=await chrome.runtime.sendMessage({type:'gltDeviantConnect',clientId:devClient.value.trim()});if(!r?.ok)throw Error(r?.error||'Error de conexión');status('DeviantArt conectado mediante OAuth.');}catch(e){status('DeviantArt: '+e.message)}finally{devConnect.disabled=false}});
  const devDisconnect=button('Desconectar DeviantArt',async()=>{const r=await chrome.runtime.sendMessage({type:'gltDeviantDisconnect'});status(r?.ok?'DeviantArt desconectado.':r?.error||'Error');});
  devSettings.append(devHelp,devClient,devRedirect,devConnect,devDisconnect);apiRefSettings.append(devSettings);
  chrome.runtime.sendMessage({type:'gltDeviantStatus'}).then(r=>{if(r?.ok){devClient.value=r.clientId||'';devRedirect.value=r.redirect||'';}}).catch(()=>{});
  // REF-specific AI preference. No native provider filter is implied where the API lacks one.
  const aiPrefLabel=document.createElement('label');const aiPref=document.createElement('input');aiPref.type='checkbox';aiPref.checked=true;
  aiPrefLabel.append(aiPref,' Ocultar IA cuando el buscador lo permita');
  aiPrefLabel.title='Excluye únicamente obras señaladas expresamente como IA cuando el proveedor transmite esa información. No garantiza resultados 100% humanos.';
  settingsBox.append(aiPrefLabel);
  chrome.storage.local.get('gltRefHideAI').then(v=>{aiPref.checked=v.gltRefHideAI!==false}).catch(()=>{});
  aiPref.addEventListener('change',()=>chrome.storage.local.set({gltRefHideAI:aiPref.checked}).catch(()=>{}));
  function aiFilterResults(engine,images){return window.GLTRefAIFilter?.apply(engine,images,aiPref.checked)||{items:images,removed:0,unknown:images.length};}
  const directRow=document.createElement('div');directRow.className=NS+'direct-pin-row';
  const directURL=document.createElement('input');directURL.type='url';directURL.placeholder='https://i.pinimg.com/...';directURL.setAttribute('aria-label','Enlace de imagen Pinterest');
  const addDirect=button('Añadir URL',()=>{try{const u=new URL(directURL.value.trim());if(u.protocol!=='https:'||u.hostname!=='i.pinimg.com')throw Error('Usa URL https://i.pinimg.com/...');const url=u.href;pinEntries.push({id:'manual-'+Date.now(),name:'Pinterest · URL directa',src:url,full:url});source='pin';index=pinEntries.length-1;resetZoom();renderViewer();status('Referencia agregada desde enlace directo.');}catch(e){status(e.message)}});
  directRow.append(directURL,addDirect);settingsBox.append(directRow);
  const loginHelp=document.createElement('small');loginHelp.textContent='Abre Pinterest en este mismo navegador y perfil. Se reutilizará esa pestaña para buscar, sin leer cookies ni contraseñas.';settingsBox.append(loginHelp);
  const loginBtn=button('Conectar Pinterest (API)',()=>chrome.runtime.sendMessage({type:'pinterestLogin'}).catch(e=>status(e.message)));settingsBox.append(loginBtn);
  const apiLabel=document.createElement('label');apiLabel.textContent='Método ';const apiMode=document.createElement('select');for(const [value,label] of [['tab','Mi pestaña abierta de Pinterest'],['py3','py3-pinterest (experimental)'],['api','API oficial v5']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;apiMode.append(opt)}apiLabel.append(apiMode);settingsBox.append(apiLabel);
  // Métodos experimentales retirados de la interfaz (ver la búsqueda de Pinterest más arriba).
  apiLabel.hidden=loginHelp.hidden=loginBtn.hidden=true;

  const localActions=document.createElement('div');localActions.className=NS+'viewer-local-actions';const addLocalBtn=button('+ Añadir imágenes',()=>file.click());localActions.append(addLocalBtn);settingsBox.append(localActions);
  const hideThumbsLabel=document.createElement('label');const hideThumbs=document.createElement('input');hideThumbs.type='checkbox';hideThumbsLabel.append(hideThumbs,' Mostrar tira de miniaturas');settingsBox.append(hideThumbsLabel);
  const opacityLabel=document.createElement('label');opacityLabel.textContent='Opacidad ';const opacity=document.createElement('input');opacity.type='range';opacity.min='35';opacity.max='100';opacity.value='100';opacityLabel.append(opacity);settingsBox.append(opacityLabel);opacity.addEventListener('input',()=>viewer.style.opacity=String(Number(opacity.value)/100));
  const cacheSettings=document.createElement('label');cacheSettings.textContent='Límite RAM temporal: ';
  const cacheSelect=document.createElement('select');
  [25,50,100,200].forEach(mb=>{const o=document.createElement('option');o.value=String(mb);o.textContent=`${mb} MB`;cacheSelect.append(o)});cacheSelect.value='50';
  const cacheStatus=document.createElement('small');cacheStatus.textContent='Alta resolución: 0 / 50 MB';
  cacheSettings.append(cacheSelect);settingsBox.append(cacheSettings,cacheStatus);
  const highResBtn=button('HD: cargar imagen actual',loadCurrentPinHighRes);settingsBox.append(highResBtn);
  const clearCacheBtn=button('Vaciar caché HD',()=>{clearPinHiResCache();renderViewer();status('Caché temporal liberada.')});settingsBox.append(clearCacheBtn);
  let cacheUsed=0;const hiresCache=new Map();
  function cacheLimitBytes(){return Number(cacheSelect.value)*1024*1024}
  function refreshCacheStatus(){cacheStatus.textContent=`Alta resolución: ${(cacheUsed/1048576).toFixed(1)} / ${cacheSelect.value} MB (solo RAM)`}
  function evictUntil(size){for(const [id,entry] of hiresCache){if(cacheUsed+size<=cacheLimitBytes())break;URL.revokeObjectURL(entry.url);hiresCache.delete(id);cacheUsed-=entry.size}}
  function clearPinHiResCache(){for(const entry of hiresCache.values())URL.revokeObjectURL(entry.url);hiresCache.clear();cacheUsed=0;refreshCacheStatus()}
  cacheSelect.addEventListener('change',()=>{evictUntil(0);refreshCacheStatus();renderViewer()});
  async function loadCurrentPinHighRes(){
    const item=source==='pin'?pinEntries[index]:null;
    if(!item||!item.full){status('No hay imagen HD disponible para este resultado.');return}
    if(hiresCache.has(item.id)){const entry=hiresCache.get(item.id);hiresCache.delete(item.id);hiresCache.set(item.id,entry);renderViewer();return}
    highResBtn.disabled=true;highResBtn.textContent='Cargando HD...';
    const activeId=item.id;
    try{
      const res=await chrome.runtime.sendMessage({type:'pinterestHD',url:item.full,maxBytes:Math.min(cacheLimitBytes(),15*1024*1024)});
      if(!res?.ok)throw Error(res?.error||'Sin respuesta');
      const raw=atob(res.base64),arr=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
      const blob=new Blob([arr],{type:res.mime});const size=blob.size;
      if(size>cacheLimitBytes())throw Error('La imagen supera el límite elegido.');
      evictUntil(size);const url=URL.createObjectURL(blob);hiresCache.set(activeId,{url,size});cacheUsed+=size;refreshCacheStatus();
      if(pinEntries[index]?.id===activeId&&source==='pin')renderViewer();
      status('Imagen HD cargada temporalmente en memoria.');
    }catch(e){status('Error HD: '+e.message)}finally{highResBtn.disabled=false;highResBtn.textContent='HD: cargar imagen actual'}
  }
  const remove=button('Eliminar referencia local',async()=>{const item=localEntries[index];if(item&&source==='local'){await deleteRef(item.id);index=Math.min(index,localEntries.length-1)}});settingsBox.append(remove);
  // v2.4: scoped settings (global reference controls vs source-specific controls).
  function settingsSection(title, elements, target=settingsBox){
    const section=document.createElement('section');section.className=NS+'settings-section';
    const head=document.createElement('h3');head.textContent=title;section.append(head);
    elements.forEach(el=>section.append(el));target.append(section);return section;
  }
  // v2.8: global, persistent interface themes (no network requests or page styling).
  const themeLabel=document.createElement('label');themeLabel.textContent='Tema visual ';
  const themeSelect=document.createElement('select');themeSelect.setAttribute('aria-label','Tema global de Gartic Local Tools');
  const builtInThemes=[['gartic','Gartic Phone · Clásico'],['night','Noche · Violeta'],['ocean','Océano · Azul'],['light','Claro · Crema']];
  const paletteDefaults={bg:'#272044',surface:'#45346d',bar:'#513a7d',accent:'#f2bd48',edge:'#8771b4',text:'#ffffff',muted:'#d3c5e9'};
  const paletteNames={bg:'Fondo',surface:'Paneles',bar:'Cabeceras',accent:'Acento / botones',edge:'Bordes',text:'Texto',muted:'Texto secundario'};
  const paletteFields={};let customPalette={...paletteDefaults}, savedPalettes=Object.create(null), currentTheme='gartic';
  const customId='custom';
  const themeHint=document.createElement('small');themeHint.textContent='El tema se aplica a todos los módulos, sin modificar el juego.';
  themeLabel.append(themeSelect);
  const themeSection=settingsSection('Temas',[themeLabel,themeHint],coreOptions);
  const paletteDetails=document.createElement('details');paletteDetails.className='glt-palette-details';
  const paletteSummary=document.createElement('summary');paletteSummary.textContent='🎨 Editar colores personalizados';paletteDetails.append(paletteSummary);
  const paletteBox=document.createElement('div');paletteBox.className='glt-custom-palette';
  const paletteIntro=document.createElement('small');paletteIntro.textContent='Modifica los colores y guarda la paleta con un nombre. El editor puede permanecer cerrado.';paletteBox.append(paletteIntro);
  const paletteNameRow=document.createElement('label');paletteNameRow.className='glt-palette-name-row';paletteNameRow.textContent='Nombre de la paleta';
  const paletteName=document.createElement('input');paletteName.type='text';paletteName.maxLength=48;paletteName.placeholder='Ej. Violeta personal';paletteNameRow.append(paletteName);paletteBox.append(paletteNameRow);
  const paletteButtons=document.createElement('div');paletteButtons.className='glt-palette-actions';
  function applyCustomPalette(){
    for(const [key,val] of Object.entries(customPalette))if(/^#[0-9a-f]{6}$/i.test(val))root.style.setProperty('--glt-'+key,val);
    const c=customPalette.accent;const r=parseInt(c.slice(1,3),16),g=parseInt(c.slice(3,5),16),b=parseInt(c.slice(5,7),16);
    root.style.setProperty('--glt-accent-text',(r*.299+g*.587+b*.114)>150?'#161125':'#ffffff');
    root.style.setProperty('--glt-canvas',customPalette.bg);root.style.setProperty('--glt-tile',customPalette.surface);
    window.GLTCore?.ui.syncTheme();
  }
  function refreshThemeOptions(){
    themeSelect.replaceChildren();
    for(const [id,label] of [...builtInThemes,[customId,'Personalizado · Sin guardar'],...Object.keys(savedPalettes).sort((a,b)=>a.localeCompare(b,'es')).map(name=>['saved:'+name,'★ '+name])]){
      const opt=document.createElement('option');opt.value=id;opt.textContent=label;themeSelect.append(opt);
    }
    if(![...themeSelect.options].some(o=>o.value===currentTheme))currentTheme='gartic';themeSelect.value=currentTheme;
  }
  function syncPaletteFields(){for(const [key,o] of Object.entries(paletteFields)){o.picker.value=customPalette[key];o.code.textContent=customPalette[key].toUpperCase()}}
  function setTheme(theme,save=true){
    currentTheme=theme;
    const stored=theme.startsWith('saved:')&&Object.hasOwn(savedPalettes,theme.slice(6))?savedPalettes[theme.slice(6)]:null;
    if(stored){customPalette={...paletteDefaults,...stored};syncPaletteFields();paletteName.value=theme.slice(6);}
    root.dataset.gltTheme=builtInThemes.some(([id])=>id===theme)?theme:'custom';
    if(root.dataset.gltTheme==='custom')applyCustomPalette();
    else for(const token of ['bg','surface','bar','accent','accent-text','edge','text','muted','canvas','tile'])root.style.removeProperty('--glt-'+token);
    window.GLTCore?.ui.syncTheme();refreshThemeOptions();if(save)chrome.storage.local.set({gltTheme:theme});
  }
  themeSelect.addEventListener('change',()=>setTheme(themeSelect.value));
  for(const [key,name] of Object.entries(paletteNames)){
    const row=document.createElement('label');row.className='glt-custom-color-row';const nameNode=document.createElement('span');nameNode.textContent=name;
    const picker=document.createElement('input');picker.type='color';picker.value=customPalette[key];picker.setAttribute('aria-label','Color '+name);
    const code=document.createElement('output');code.textContent=picker.value.toUpperCase();
    picker.addEventListener('input',()=>{customPalette[key]=picker.value;code.textContent=picker.value.toUpperCase();currentTheme='custom';setTheme('custom');chrome.storage.local.set({gltCustomPalette:{...customPalette}})});
    paletteFields[key]={picker,code};row.append(nameNode,picker,code);paletteBox.append(row);
  }
  const saveNamedPalette=button('Guardar con nombre',()=>{
    const name=paletteName.value.trim().replace(/\s+/g,' ');
    if(!name){paletteName.focus();paletteName.setCustomValidity('Escribe un nombre para guardar.');paletteName.reportValidity();return}
    if(!window.GLTCore?.safeKey(name,48)){paletteName.setCustomValidity('Ese nombre no está permitido.');paletteName.reportValidity();return}
    paletteName.setCustomValidity('');savedPalettes[name]={...customPalette};chrome.storage.local.set({gltSavedPalettes:{...savedPalettes},gltCustomPalette:{...customPalette}});
    setTheme('saved:'+name);paletteDetails.open=false;
  });
  paletteName.addEventListener('input',()=>paletteName.setCustomValidity(''));
  const deleteNamedPalette=button('Eliminar tema guardado',()=>{
    if(!currentTheme.startsWith('saved:'))return;const name=currentTheme.slice(6);if(!Object.hasOwn(savedPalettes,name))return;delete savedPalettes[name];chrome.storage.local.set({gltSavedPalettes:{...savedPalettes}});
    setTheme('custom');paletteName.value='';
  });
  const resetPalette=button('Restablecer colores',()=>{customPalette={...paletteDefaults};syncPaletteFields();setTheme('custom');chrome.storage.local.set({gltCustomPalette:{...customPalette}})});
  paletteButtons.append(saveNamedPalette,deleteNamedPalette,resetPalette);paletteBox.append(paletteButtons);paletteDetails.append(paletteBox);themeSection.append(paletteDetails);
  chrome.storage.local.get(['gltTheme','gltCustomPalette','gltSavedPalettes'],data=>{
    const stored=data.gltCustomPalette||{};for(const key of Object.keys(paletteDefaults))if(/^#[0-9a-f]{6}$/i.test(stored[key]||''))customPalette[key]=stored[key];
    for(const [name,colors] of Object.entries(data.gltSavedPalettes||{}))if(window.GLTCore?.safeKey(name,48)&&colors&&typeof colors==='object'&&!Array.isArray(colors)){
      const valid={...paletteDefaults};for(const key of Object.keys(valid))if(/^#[0-9a-f]{6}$/i.test(colors[key]||''))valid[key]=colors[key];savedPalettes[name]=valid;
    }
    syncPaletteFields();refreshThemeOptions();setTheme(data.gltTheme||'gartic',false);
  });
  const globalSection=settingsSection('Referencias · Global',[hideThumbsLabel,opacityLabel],coreOptions);
  const localSection=settingsSection('Local',[localActions,remove]);
  const pinSection=settingsSection('Pinterest',[apiLabel,loginHelp,loginBtn,directRow,cacheSettings,cacheStatus,highResBtn,clearCacheBtn]);
  const pixSection=settingsSection('Pixiv',[]);
  const pixInfo=document.createElement('small');pixInfo.textContent='Información de la ilustración seleccionada:';pixSection.append(pixInfo);
  const pixDetails=document.createElement('div');pixDetails.className=NS+'pixiv-details';
  const pixDetailTitle=document.createElement('strong');
  const pixAuthor=document.createElement('span');
  const pixAuthorLink=document.createElement('a');pixAuthorLink.textContent='Abrir perfil del autor ↗';pixAuthorLink.target='_blank';pixAuthorLink.rel='noopener noreferrer';
  const pixArtworkLink=document.createElement('a');pixArtworkLink.textContent='Ver ilustración en Pixiv ↗';pixArtworkLink.target='_blank';pixArtworkLink.rel='noopener noreferrer';
  pixDetails.append(pixDetailTitle,pixAuthor,pixAuthorLink,pixArtworkLink);pixSection.append(pixDetails);
  function updatePixivDetails(item){
    const isPix=source==='pixiv'&&item;
    pixDetails.hidden=!isPix;
    if(!isPix)return;
    pixDetailTitle.textContent=item.name;
    pixAuthor.textContent='Autor: '+(item.authorName||'No disponible');
    const authorId=String(item.authorId||'');
    const artworkId=String(item.id||'').replace(/^pixiv-/,'');
    pixAuthorLink.hidden=!/^\d+$/.test(authorId);
    if(!pixAuthorLink.hidden)pixAuthorLink.href='https://www.pixiv.net/users/'+authorId;else pixAuthorLink.removeAttribute('href');
    pixArtworkLink.hidden=!/^\d+$/.test(artworkId);
    if(!pixArtworkLink.hidden)pixArtworkLink.href='https://www.pixiv.net/artworks/'+artworkId;else pixArtworkLink.removeAttribute('href');
  }
  const tourSection=settingsSection('TourBox + Windows Ink (experimental)',[],coreOptions);
  const tourToggle=document.createElement('input');tourToggle.type='checkbox';tourToggle.checked=window.GLTPenInput?.status?.().enabled||false;
  const tourLabel=document.createElement('label');tourLabel.append(tourToggle,' Centrar zoom compatible en la última posición del lápiz');tourSection.append(tourLabel);
  tourToggle.addEventListener('change',()=>{window.GLTPenInput?.enable?.(tourToggle.checked);status('TourBox/lápiz: '+(tourToggle.checked?'activado':'desactivado'));});
  const tourHint=document.createElement('small');tourHint.textContent='Función global: REF utiliza las coordenadas del lápiz; otros módulos pueden utilizar el mismo servicio sin interceptación automática. No mueve el mouse de Windows.';tourSection.append(tourHint);
  const shortcutSection=settingsSection('Atajos de teclado',[],coreOptions);
  const shortcutHint=document.createElement('small');shortcutHint.textContent='Atajos globales del visor. Haz clic en un campo y pulsa una tecla. Espacio + arrastrar desplaza el tablero.';shortcutSection.append(shortcutHint);
  const shortcutDefaults={open:'KeyP',pan:'Space',board:'KeyB',fit:'KeyF',next:'ArrowRight',prev:'ArrowLeft'};
  let shortcuts={...shortcutDefaults};
  const shortcutInputs=new Map();
  function shortcutText(code){return code==='Space'?'Espacio':code.replace(/^Key/,'').replace(/^Arrow/,'Flecha ')}
  function shortcutRow(label,key){const row=document.createElement('label');row.className=NS+'shortcut-row';const name=document.createElement('span');name.textContent=label;const field=document.createElement('input');field.type='text';field.readOnly=true;field.value=shortcutText(shortcuts[key]);field.title='Haz clic y pulsa la tecla';field.addEventListener('keydown',e=>{e.preventDefault();e.stopPropagation();if(['Escape','Tab','ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight'].includes(e.code))return;if(e.ctrlKey||e.altKey||e.metaKey)return;const taken=Object.entries(shortcuts).find(([k,v])=>k!==key&&v===e.code);if(taken){status('Atajo ya asignado a '+taken[0]);return}shortcuts[key]=e.code;field.value=shortcutText(e.code);chrome.storage.local.set({gltShortcuts:shortcuts})});row.append(name,field);shortcutSection.append(row);shortcutInputs.set(key,field)}
  shortcutRow('Abrir / cerrar referencias', 'open');shortcutRow('Mover tablero (mantener)', 'pan');shortcutRow('Tablero / Individual', 'board');shortcutRow('Ajustar tablero', 'fit');shortcutRow('Siguiente', 'next');shortcutRow('Anterior', 'prev');
  chrome.storage.local.get('gltShortcuts',data=>{const saved=data?.gltShortcuts||{};for(const [k,v] of Object.entries(saved))if(typeof v==='string'&&v.length<50)shortcuts[k]=v;for(const [k,field] of shortcutInputs)field.value=shortcutText(shortcuts[k])});
  function updateSettingsScope(){localSection.hidden=source!=='local';pinSection.hidden=source!=='pin';pixSection.hidden=source!=='pixiv'}
  viewer.append(settingsBox);
  const pinDiagnostics=document.createElement('div');pinDiagnostics.className=NS+'pin-diagnostics';pinDiagnostics.hidden=true;pinDiagnostics.textContent='Pinterest: listo para buscar';viewer.append(pinDiagnostics);const stage=document.createElement('div');stage.className=NS+'viewer-stage';stage.tabIndex=0;stage.setAttribute('aria-label','Imagen; rueda para zoom y arrastre para mover');const shown=document.createElement('img');shown.alt='Referencia seleccionada';shown.draggable=false;const empty=document.createElement('p');empty.className=NS+'viewer-empty';stage.append(shown,empty);
  // PureRef-like multi-reference workspace. Each image keeps its original aspect ratio.
  const board=document.createElement('div');board.className=NS+'reference-board';board.hidden=true;
  const boardCanvas=document.createElement('div');boardCanvas.className=NS+'board-canvas';board.append(boardCanvas);stage.append(board);viewer.append(stage);
  let boardMode=true;let boardScale=1;const boardItems=new Map();let boardDrag=null;let boardAutoLayout=false;let fitLayoutTimer=null;
  const boardToggle=button('▣ Individual',()=>{boardMode=!boardMode;boardToggle.textContent=boardMode?'▣ Individual':'▦ Tablero';renderViewer()});boardToggle.title='Alternar entre todas las imágenes y visor individual';toolbar.append(boardToggle);
  function boardKey(item){return source+':'+item.id}
  function boardPosition(item,i){const key=boardKey(item);if(!boardItems.has(key))boardItems.set(key,{x:24+(i%4)*240,y:24+Math.floor(i/4)*280,w:215});return boardItems.get(key)}
  function refreshBoard(){
    if(!boardMode)return;
    const list=currentList();boardCanvas.replaceChildren();
    list.forEach((item,i)=>{
      const state=boardPosition(item,i),tile=document.createElement('div');tile.className=NS+'board-tile';tile.style.left=state.x+'px';tile.style.top=state.y+'px';tile.style.width=state.w+'px';
      const handle=document.createElement('div');handle.className=NS+'board-handle';handle.textContent=(i+1)+'. '+item.name;handle.title='Arrastrar para mover';
      const im=document.createElement('img');im.draggable=false;im.loading=i<24?'eager':'lazy';im.alt=item.name;im.referrerPolicy='no-referrer';im.addEventListener('load',()=>{if(im.naturalWidth&&im.naturalHeight){state.ratio=im.naturalHeight/im.naturalWidth;if(boardAutoLayout)scheduleFitLayout()}});
      if(source==='pixiv'){pixivAttachFallback(im,[item.full,item.regular]);if(!item.full&&!item.regular){im.alt='Sin original disponible: '+item.name;tile.title='Pixiv no devolvió el archivo completo para esta ilustración';}}
      if(source!=='pixiv'||item.full||item.regular)im.src=source==='pixiv'?(item.full||item.regular):((source==='pin'&&hiresCache.get(item.id)?.url)||item.src);
      const resize=document.createElement('div');resize.className=NS+'board-resize';resize.title='Arrastrar para cambiar tamaño';
      const select=button('⛶',()=>{index=i;boardMode=false;boardToggle.textContent='▦ Tablero';resetZoom();renderViewer()});select.title='Abrir imagen individual';handle.append(select);
      tile.append(handle,im,resize);boardCanvas.append(tile);
      handle.addEventListener('pointerdown',e=>{if(spaceHeld||e.button!==0||e.target.closest('button'))return;e.stopPropagation();boardAutoLayout=false;boardDrag={kind:'move',pointer:e.pointerId,tile,state,x:e.clientX,y:e.clientY,ox:state.x,oy:state.y};handle.setPointerCapture(e.pointerId)});
      resize.addEventListener('pointerdown',e=>{if(spaceHeld||e.button!==0)return;e.stopPropagation();boardAutoLayout=false;boardDrag={kind:'resize',pointer:e.pointerId,tile,state,x:e.clientX,w:state.w};resize.setPointerCapture(e.pointerId)});
      const onMove=e=>{if(!boardDrag||boardDrag.pointer!==e.pointerId||boardDrag.tile!==tile)return;e.stopPropagation();if(boardDrag.kind==='move'){state.x=boardDrag.ox+(e.clientX-boardDrag.x)/boardScale;state.y=boardDrag.oy+(e.clientY-boardDrag.y)/boardScale;tile.style.left=state.x+'px';tile.style.top=state.y+'px'}else{state.w=Math.max(85,Math.min(950,boardDrag.w+(e.clientX-boardDrag.x)/boardScale));tile.style.width=state.w+'px'}};
      const onEnd=e=>{if(boardDrag?.pointer===e.pointerId)boardDrag=null};handle.addEventListener('pointermove',onMove);resize.addEventListener('pointermove',onMove);handle.addEventListener('pointerup',onEnd);resize.addEventListener('pointerup',onEnd);handle.addEventListener('pointercancel',onEnd);resize.addEventListener('pointercancel',onEnd);
    });
    if(boardAutoLayout)layoutBoard();else applyBoardScale();
  }
  function applyBoardScale(){boardCanvas.style.transform='scale('+boardScale+')'}
  // Keep the world-space point under the cursor stationary when the zoom changes.
  function zoomBoardAt(value,clientX,clientY){
    const old=boardScale;
    const next=Math.max(.25,Math.min(8,value));
    if(Math.abs(next-old)<.000001)return;
    const rect=board.getBoundingClientRect();
    const x=Math.max(0,Math.min(rect.width,clientX-rect.left));
    const y=Math.max(0,Math.min(rect.height,clientY-rect.top));
    const worldX=(board.scrollLeft+x)/old;
    const worldY=(board.scrollTop+y)/old;
    boardScale=zoom=next;
    applyBoardScale();
    board.scrollLeft=worldX*next-x;
    board.scrollTop=worldY*next-y;
    zoomReset.textContent=Math.round(next*100)+'%';
  }
  function zoomIndividualAt(value,clientX,clientY){
    const old=zoom;
    const next=Math.max(.25,Math.min(8,value));
    if(Math.abs(next-old)<.000001)return;
    const rect=stage.getBoundingClientRect();
    const dx=clientX-(rect.left+rect.width/2)-panX;
    const dy=clientY-(rect.top+rect.height/2)-panY;
    panX+=dx*(1-next/old);
    panY+=dy*(1-next/old);
    zoom=next;
    applyZoom();
  }
  function zoomAt(value,clientX,clientY){
    if(boardMode)zoomBoardAt(value,clientX,clientY);
    else zoomIndividualAt(value,clientX,clientY);
  }
  function zoomAtCenter(value){const rect=(boardMode?board:stage).getBoundingClientRect();zoomAt(value,rect.left+rect.width/2,rect.top+rect.height/2)}
  // Organize references with actual image ratios in a compact masonry grid.
  // A single height accumulator per column prevents tiles from overlapping.
  function layoutBoard(){
    if(!boardMode||!boardAutoLayout)return;
    const list=currentList();const usable=Math.max(200,board.clientWidth-24);
    const minTile=155,gap=12,pad=12;
    const cols=Math.max(1,Math.min(5,Math.floor((usable+gap)/(minTile+gap))));
    const w=Math.max(120,Math.floor((usable-(cols-1)*gap)/cols));
    const heights=Array(cols).fill(pad);
    list.forEach((item,i)=>{
      const st=boardPosition(item,i);const col=heights.indexOf(Math.min(...heights));
      st.x=pad+col*(w+gap);st.y=heights[col];st.w=w;
      const tile=boardCanvas.children[i];if(tile){tile.style.left=st.x+'px';tile.style.top=st.y+'px';tile.style.width=w+'px'}
      const ratio=Number.isFinite(st.ratio)?Math.max(.25,Math.min(5,st.ratio)):1.25;
      heights[col]+=25+w*ratio+gap;
    });
    boardScale=zoom=1;zoomReset.textContent='100%';applyBoardScale();
    boardCanvas.style.minWidth=usable+pad*2+'px';boardCanvas.style.width=usable+pad*2+'px';
    boardCanvas.style.minHeight=Math.max(board.clientHeight,Math.ceil(Math.max(...heights)+pad))+'px';
  }
  function scheduleFitLayout(){clearTimeout(fitLayoutTimer);fitLayoutTimer=setTimeout(layoutBoard,100)}
  const boardFit=button('Ajustar',()=>{if(!boardMode){boardMode=true;boardToggle.textContent='▣ Individual';renderViewer()};boardAutoLayout=true;layoutBoard();board.scrollTo({left:0,top:0})});boardFit.title='Organizar imágenes sin superponerlas, respetando sus proporciones';toolbar.append(boardFit);
  
  // The tab strip is the ONLY hover trigger: image hover never reveals controls.
  let menuPinned=false;const menuToggle=button('☰',()=>{menuPinned=!menuPinned;menuToggle.classList.toggle('glt-pinned',menuPinned);menuToggle.title=menuPinned?'Desfijar menú':'Fijar menú';setChromeHidden(!menuPinned)});
  menuToggle.className=NS+'viewer-menu-toggle';menuToggle.title='Mostrar menú';menuToggle.setAttribute('aria-label','Mostrar menú');viewer.append(menuToggle);
  function setChromeHidden(hide){
    if(hide&&menuPinned)return;
    if(hide&&settingsOpen)setSettingsOpen(false);
    viewer.classList.toggle(NS+'controls-hidden',hide);
  }
  const foot=document.createElement('div');foot.className=NS+'viewer-footer';const prev=button('❮',()=>step(-1)),next=button('❯',()=>step(1));prev.title='Referencia anterior';next.title='Referencia siguiente'; const pinSearchTop=document.createElement('div');pinSearchTop.className=NS+'pin-search-top';pinSearchTop.append(searchRow);toolbar.append(pinSearchTop,pixSearchTop,redSearchTop,apiRefTop);
  let hideChromeSoon=null;
  function scheduleHide(){if(menuPinned)return;clearTimeout(hideChromeSoon);hideChromeSoon=setTimeout(()=>{
    if(!settingsOpen && !topbar.matches(':hover') && !toolbar.matches(':hover') && !toolbar.contains(document.activeElement) && !foot.matches(':hover') && !settingsBox.matches(':hover'))setChromeHidden(true);
  },420)}
  function reveal(){clearTimeout(hideChromeSoon);setChromeHidden(false)}
  topbar.addEventListener('pointerenter',reveal);
  toolbar.addEventListener('pointerenter',reveal);
  foot.addEventListener('pointerenter',reveal);
  topbar.addEventListener('pointerleave',scheduleHide);
  toolbar.addEventListener('pointerleave',scheduleHide);
  foot.addEventListener('pointerleave',scheduleHide);
  stage.addEventListener('pointerenter',scheduleHide);
  stage.addEventListener('pointerdown',()=>{if(!settingsOpen&&!menuPinned)setChromeHidden(true)});
  settingsBox.addEventListener('pointerenter',reveal);
  settingsBox.addEventListener('pointerleave',scheduleHide);
  // Hover on menu button does not toggle or override pinned state.
  const selector=document.createElement('select');selector.setAttribute('aria-label','Seleccionar referencia');selector.addEventListener('change',()=>{index=+selector.value;resetZoom();renderViewer()});const counter=document.createElement('span');counter.className=NS+'viewer-counter';const imageInfo=document.createElement('div');imageInfo.className=NS+'image-info';const footCenter=document.createElement('div');footCenter.className=NS+'viewer-foot-center';footCenter.append(counter,selector,imageInfo);foot.append(prev,footCenter,next);viewer.append(foot);viewer.append(settingsBtn);
  const thumbs=document.createElement('div');thumbs.className=NS+'thumbs';thumbs.hidden=true;viewer.append(thumbs);hideThumbs.addEventListener('change',()=>{thumbs.hidden=!hideThumbs.checked});
  let hideTimer=null;
  function setSettingsOpen(open){settingsOpen=open;settingsBox.hidden=!open;settingsBtn.classList.toggle('selected',open);if(hideTimer)clearTimeout(hideTimer);if(open)hideTimer=setTimeout(()=>{if(!settingsBox.matches(':hover')&&!settingsBox.contains(document.activeElement))setSettingsOpen(false)},4500)}
  settingsBox.addEventListener('mouseleave',()=>{if(settingsOpen&&!settingsBox.contains(document.activeElement))setSettingsOpen(false)});
  const externalEntries={pixabay:[],deviantart:[]};let refApiGeneration=0;const redEntries=[];let redSearchTab=null;let lastRedQuery='';const pixEntries=[];let lastPixivQuery='';let pixivSearchVersion=0;function currentList(){return source==='local'?localEntries:source==='pixiv'?pixEntries:source==='rednote'?redEntries:externalEntries[source]||pinEntries}
  function showViewer(){if(!moduleEnabled.VisorDeReferencias)return;viewer.hidden=false;menuPinned=false;menuToggle.classList.remove('glt-pinned');setChromeHidden(true);renderViewer();stage.focus({preventScroll:true})}
  function closeReferenceViewer(){viewer.hidden=true;window.GLTCore?.pointer?.resetZone('referencias');pointerInViewer=false;cancelPan();if(viewer.contains(document.activeElement))document.activeElement.blur();clearPinHiResCache();setChromeHidden(true)}
  function switchSource(s){setChromeHidden(false);source=s;index=0;resetZoom();setSettingsOpen(s==='pin'&&!pinEntries.length);renderViewer()}
  function step(n){const list=currentList();if(!list.length)return;index=(index+n+list.length)%list.length;resetZoom();renderViewer()}
  function resetZoom(){zoom=1;panX=panY=0}
  function setZoom(v){zoomAtCenter(v)}
  function applyZoom(){if(boardMode){boardScale=zoom;applyBoardScale()}shown.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`;zoomReset.textContent=Math.round(zoom*100)+'%'}
  function renderViewer(){updateSettingsScope();board.hidden=!boardMode;shown.style.display=boardMode?'none':'';empty.style.display=boardMode?'none':'';stage.classList.toggle(NS+'board-mode',boardMode);boardFit.hidden=!boardMode;const list=currentList();if(index>=list.length)index=Math.max(0,list.length-1);const item=list[index];updatePixivDetails(item);apiRefTop.hidden=!['pixabay','deviantart'].includes(source);apiRefSettings.hidden=!['pixabay','deviantart'].includes(source);pxbSettings.hidden=source!=='pixabay';devSettings.hidden=source!=='deviantart';pinSearchTop.hidden=source!=='pin';pixSearchTop.hidden=source!=='pixiv';redSearchTop.hidden=source!=='rednote';pinDiagnostics.hidden=source!=='pin';localActions.hidden=source!=='local';directRow.hidden=source!=='pin';localTab.classList.toggle('selected',source==='local');pinTab.classList.toggle('selected',source==='pin');pixTab.classList.toggle('selected',source==='pixiv');redTab.classList.toggle('selected',source==='rednote');pxbTab.classList.toggle('selected',source==='pixabay');devTab.classList.toggle('selected',source==='deviantart');remove.hidden=source!=='local'||!item;highResBtn.hidden=source!=='pin';clearCacheBtn.hidden=source!=='pin';cacheSettings.hidden=source!=='pin';cacheStatus.hidden=source!=='pin';selector.replaceChildren();list.forEach((e,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=`${i+1}. ${e.name}`;selector.append(option)});selector.value=String(index);selector.disabled=prev.disabled=next.disabled=!list.length;counter.textContent=list.length?`${index+1} / ${list.length}`:'0 / 0';imageInfo.textContent=item?`${source==='pin'?(hiresCache.has(item.id)?'Pinterest · HD':'Pinterest · Vista previa'):source==='rednote'?'RedNote':source==='pixabay'?'Pixabay':source==='deviantart'?'DeviantArt':source==='pixiv'?'Pixiv · '+(item.quality==='original'?'Original':item.quality==='regular'?'Resolución regular':'Original no disponible'):'Local'} · ${item.name}`:'Sin referencias';imageInfo.title=imageInfo.textContent;shown.hidden=!item;empty.hidden=!!item;empty.textContent=source==='pin'?'Añade una imagen de Pinterest con su enlace https://i.pinimg.com/… en ⚙.':source==='pixiv'?'Busca ilustraciones en Pixiv.':source==='rednote'?'Busca imágenes en RedNote.':source==='pixabay'?'Busca imágenes en Pixabay.':source==='deviantart'?'Busca arte en DeviantArt.':'Pulsa ⚙ para añadir imágenes de tu equipo.';if(item){if(source!=='pixiv'){shown.dataset.gltTicket=String((Number(shown.dataset.gltTicket)||0)+1);shown.onerror=null;}shown.referrerPolicy=source==='pixiv'?'no-referrer':'no-referrer';shown.alt=item.name;if(source==='pixiv'){pixivAttachFallback(shown,[item.full,item.regular]);shown.title=(!item.full&&!item.regular)?'El original no fue accesible; miniatura omitida para evitar recortes.':item.name}(source==='pixiv'&&!item.full&&!item.regular)?shown.removeAttribute('src'):shown.src=((source==='pin'&&hiresCache.get(item.id)?.url)||(source==='pixiv'?(item.full||item.regular):item.src))}else shown.removeAttribute('src');applyZoom();thumbs.replaceChildren();list.forEach((e,i)=>{const itemBtn=document.createElement('button');itemBtn.className=NS+'thumb';itemBtn.classList.toggle('active',i===index);itemBtn.title=e.name;const im=document.createElement('img');im.referrerPolicy='no-referrer';im.alt=e.name;im.loading='lazy';if(source==='pixiv')pixivAttachFallback(im,[e.src]);im.src=e.src;itemBtn.append(im);itemBtn.addEventListener('click',()=>{index=i;resetZoom();renderViewer()});thumbs.append(itemBtn)});thumbs.children[index]?.scrollIntoView({block:'nearest',inline:'nearest'});if(boardMode)refreshBoard()}
  // Pixiv sometimes rejects direct hotlinked <img> requests despite a valid search response.
  // For failures, fetch only the requested image via extension with a scoped referer rule.
  const pixivImageCache=new Map();
  const pixivImageInFlight=new Map();
  async function pixivImageAsDataUrl(url){
    if(pixivImageCache.has(url))return pixivImageCache.get(url);
    if(pixivImageInFlight.has(url))return pixivImageInFlight.get(url);
    const pending=chrome.runtime.sendMessage({type:'pixivImage',url}).then(r=>{
      if(!r?.ok)throw Error(r?.error||'Pixiv bloqueó la imagen');
      if(pixivImageCache.size>=80)pixivImageCache.delete(pixivImageCache.keys().next().value);
      pixivImageCache.set(url,r.dataUrl);return r.dataUrl;
    }).finally(()=>pixivImageInFlight.delete(url));
    pixivImageInFlight.set(url,pending);return pending;
  }
  function pixivAttachFallback(image, urls){
    const choices=[...new Set((Array.isArray(urls)?urls:[urls]).filter(u=>/^https:\/\/i\.pximg\.net\//.test(u||'')))];
    // Invalidate any asynchronous fallback belonging to a previously selected image.
    const ticket=String((Number(image.dataset.gltTicket)||0)+1);
    image.dataset.gltTicket=ticket;
    image.onerror=null;
    if(!choices.length)return;
    let choice=0,fetching=false;
    image.onerror=async()=>{
      if(!image.isConnected||image.dataset.gltTicket!==ticket||fetching)return;
      const candidate=choices[choice];
      if(candidate){
        fetching=true;
        try{
          const dataUrl=await pixivImageAsDataUrl(candidate);
          if(image.isConnected&&image.dataset.gltTicket===ticket){image.onerror=null;image.src=dataUrl;}
          return;
        }catch(e){}finally{fetching=false}
      }
      if(!image.isConnected||image.dataset.gltTicket!==ticket)return;
      choice++;
      if(choice<choices.length){image.src=choices[choice];return}
      image.onerror=null;
      status('Pixiv: la ilustración seleccionada no permite cargar original ni regular.');
    };
  }

  let pendingPinterestSession=null;let retryPinterestTimer=null;
  chrome.runtime.onMessage.addListener(message=>{
    if(message?.type!=='gpPinterestResults'||message.sessionId!==pendingPinterestSession)return;
    clearInterval(retryPinterestTimer);
    const merged=new Map(pinEntries.map(p=>[p.id,p]));
    for(const p of message.images||[])if(merged.size<120||merged.has(p.id))merged.set(p.id,{id:p.id,name:p.title||'Pinterest',src:p.preview,full:p.full});
    pinEntries=[...merged.values()];renderViewer();
    status(`${pinEntries.length} referencias recibidas de Pinterest. HD opcional.`);
  });
  async function searchPinterest(){
    const q=query.value.trim();if(!q){status('Escribe un término para buscar.');return}
    if(searchBtn.disabled)return;
    clearInterval(retryPinterestTimer);
    const sessionId=crypto.randomUUID();pendingPinterestSession=sessionId;
    clearPinHiResCache();pinEntries=[];index=0;resetZoom();source='pin';renderViewer();
    searchBtn.disabled=true;empty.textContent='Buscando miniaturas...';
    try{
      if(apiMode.value!=='tab'){
        const res=await chrome.runtime.sendMessage({type:apiMode.value==='py3'?'pinterestPy3Search':'pinterestApiSearch',query:q});
        if(pendingPinterestSession!==sessionId)return;
        if(!res?.ok)throw Error(res?.error||'Error de API');
        pinEntries=(res.images||[]).map(p=>({id:p.id,name:p.title||'Pinterest',src:p.preview,full:p.full}));renderViewer();
        status(pinEntries.length?`${pinEntries.length} referencias recibidas del servicio local.`:'La API no devolvió imágenes compatibles.');return;
      }
      const res=await chrome.runtime.sendMessage({type:'pinterestSearch',query:q,sessionId});
      if(pendingPinterestSession!==sessionId)return;
      if(!res?.ok)throw Error(res?.error||'No se pudo iniciar la búsqueda');
      if(pinEntries.length)return;
      let tries=0;
      retryPinterestTimer=setInterval(async()=>{
        if(pendingPinterestSession!==sessionId)return;
        if(++tries>30){clearInterval(retryPinterestTimer);status('No se encontraron miniaturas después de 60 s. Comprueba que Pinterest muestre pines y revisa el diagnóstico anterior.');return}
        try{const r=await chrome.runtime.sendMessage({type:'pinterestPull',sessionId});if(pendingPinterestSession===sessionId&&!pinEntries.length){if(!r?.ok)status('Pinterest: '+(r?.error||'No se pudo leer la pestaña. Comprueba los permisos de la extensión.'));else if(r.diagnostic&&(tries===1||tries%3===0))status('Pinterest: '+r.diagnostic)}}catch{}
      },2000);
      status('Búsqueda enviada a tu pestaña de Pinterest. Si no llegan imágenes, abre esa pestaña para que cargue.');
    }catch(e){if(pendingPinterestSession===sessionId)status('Pinterest: '+e.message)}
    finally{searchBtn.disabled=false}
  }
  query.addEventListener('keydown',e=>{if(e.key==='Enter')searchPinterest()});
  pixQuery.addEventListener('keydown',e=>{if(e.key==='Enter')searchPixiv()});
  async function searchPixiv(){
    const q=pixQuery.value.trim();if(!q){status('Escribe qué buscar en Pixiv.');return}
    // A repeated search must not silently reorder existing references or replace #11 with another work.
    const sameQuery=q===lastPixivQuery;
    const searchVersion=++pixivSearchVersion;
    const previousId=pixEntries[index]?.id;
    pixSearchBtn.disabled=true;source='pixiv';
    if(!sameQuery){for(const k of boardItems.keys())if(k.startsWith('pixiv:'))boardItems.delete(k);pixEntries.length=0;index=0;lastPixivQuery=q;resetZoom();renderViewer()}
    status('Pixiv: consultando archivos completos…');
    try {const r=await chrome.runtime.sendMessage({type:'pixivSearch',query:q});if(searchVersion!==pixivSearchVersion)return;if(!r?.ok)throw Error(r?.error||'Sin resultados');
      const incomingRaw=r.images.map(v=>({id:'pixiv-'+v.id,name:v.title||'Ilustración',src:v.preview,full:v.full||null,regular:v.regular||null,quality:v.quality,authorId:v.authorId||null,authorName:v.authorName||'',aiType:v.aiType??null}));
      const aiResult=aiFilterResults('pixiv',incomingRaw);const incoming=aiResult.items;
      if(sameQuery){
        const existing=new Map(pixEntries.map(v=>[v.id,v]));
        for(const entry of incoming){const old=existing.get(entry.id);if(old){old.name=entry.name;old.src=entry.src;old.authorId=entry.authorId||old.authorId;old.authorName=entry.authorName||old.authorName;if(entry.full||entry.regular){old.full=entry.full;old.regular=entry.regular;old.quality=entry.quality}}else{pixEntries.push(entry);existing.set(entry.id,entry)}}
        if(previousId){const restored=pixEntries.findIndex(v=>v.id===previousId);if(restored!==-1)index=restored}
      }else pixEntries.push(...incoming);
      renderViewer();status('Pixiv: '+pixEntries.length+' referencias; '+aiResult.removed+' obras marcadas como IA excluidas; '+aiResult.unknown+' sin clasificación. '+(r.method||''));if(!pixEntries.length)empty.textContent='Sin resultados. Inicia sesión en Pixiv e intenta de nuevo.';
    }catch(e){if(searchVersion===pixivSearchVersion)status('Pixiv: '+e.message)}finally{if(searchVersion===pixivSearchVersion)pixSearchBtn.disabled=false}
  }
  async function searchRefApi(){const engine=source;if(!['pixabay','deviantart'].includes(engine))return;const q=apiRefQuery.value.trim();if(!q)return status('Introduce un término de búsqueda.');const generation=++refApiGeneration;apiRefGo.disabled=true;status(engine+': buscando por API…');try{const res=await chrome.runtime.sendMessage({type:'gltRefApiSearch',engine,query:q});if(generation!==refApiGeneration||engine!==source)return;if(!res?.ok)throw Error(res?.error||'La API no respondió');externalEntries[engine].length=0;const filtered=aiFilterResults(engine,res.images||[]);for(const v of filtered.items)externalEntries[engine].push(v);index=0;resetZoom();renderViewer();status(engine+': '+externalEntries[engine].length+' imágenes. '+filtered.removed+' obras marcadas como IA excluidas; '+filtered.unknown+' sin clasificación verificable.');}catch(e){status(engine+': '+e.message)}finally{apiRefGo.disabled=false}}
  apiRefQuery.addEventListener('keydown',e=>{if(e.key==='Enter')searchRefApi()});
  async function searchRedNote(){
    const q=redQuery.value.trim();if(!q){status('Escribe qué buscar en RedNote.');return;}
    lastRedQuery=q;redEntries.length=0;index=0;source='rednote';resetZoom();renderViewer();
    try{const res=await chrome.runtime.sendMessage({type:'rednoteSearch',query:q});if(!res?.ok)throw Error(res?.error||'No se abrió RedNote');redSearchTab=res.tabId;status('RedNote: búsqueda abierta. Cuando carguen las imágenes, pulsa Actualizar.');}
    catch(e){status('RedNote: '+e.message)}
  }
  async function refreshRedNote(){if(!redSearchTab){status('RedNote: busca primero.');return;}
    redRefreshBtn.disabled=true;
    try{const r=await chrome.runtime.sendMessage({type:'rednotePull',tabId:redSearchTab});if(!r?.ok)throw Error(r?.error||'Sin resultados');const seen=new Set(redEntries.map(x=>x.id));for(const x of r.images||[]){if(seen.has(x.id))continue;seen.add(x.id);redEntries.push({id:x.id,name:x.title||'RedNote',src:x.preview,full:x.full||x.preview});}renderViewer();status(r.diagnostic||('RedNote: '+redEntries.length+' imágenes.'));}catch(e){status('RedNote: '+e.message)}finally{redRefreshBtn.disabled=false}
  }
  redQuery.addEventListener('keydown',e=>{if(e.key==='Enter')searchRedNote()});
  // Keyboard navigation is centralized below to avoid duplicate arrow handlers.
  let swipeStart=null;
  // Space is a *modifier*, not a command button. Capture both press and release
  // before Chrome can turn Space on a focused button into an accidental click.
  let spaceHeld=false,boardPanning=null,pointerInViewer=false;
  const typingTarget=el=>!!el?.closest?.('input,textarea,select,[contenteditable="true"]');
  viewer.addEventListener('pointerenter',()=>{pointerInViewer=true});
  viewer.addEventListener('pointerleave',()=>{if(!boardPanning)pointerInViewer=false});
  function isBoardInteraction(e){
    return !viewer.hidden && boardMode && !typingTarget(e.target) &&
      (pointerInViewer || viewer.contains(document.activeElement) || viewer.contains(e.target));
  }
  function cancelPan(){
    spaceHeld=false;boardPanning=null;
    board.classList.remove(NS+'panning-ready',NS+'panning-active');
  }
  // Capture on document so these rules work even when a button retains focus
  // after the user clicks 'Ajustar' or 'Individual'.
  document.addEventListener('keydown',e=>{
    if(e.code!==shortcuts.pan || e.ctrlKey||e.altKey||e.metaKey || !isBoardInteraction(e))return;
    spaceHeld=true;
    board.classList.add(NS+'panning-ready');
    e.preventDefault();e.stopImmediatePropagation();
  },true);
  document.addEventListener('keyup',e=>{
    if(e.code!==shortcuts.pan)return;
    const wasPanning=spaceHeld;
    cancelPan();
    if(wasPanning){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  window.addEventListener('blur',cancelPan);
  board.addEventListener('pointerdown',e=>{
    if(!spaceHeld||!boardMode||e.button!==0)return;
    e.preventDefault();e.stopImmediatePropagation();
    boardPanning={id:e.pointerId,x:e.clientX,y:e.clientY,left:board.scrollLeft,top:board.scrollTop};
    board.setPointerCapture(e.pointerId);board.classList.add(NS+'panning-active');
  },true);
  board.addEventListener('pointermove',e=>{
    if(!boardPanning||e.pointerId!==boardPanning.id)return;
    e.preventDefault();e.stopPropagation();
    board.scrollLeft=boardPanning.left-(e.clientX-boardPanning.x);
    board.scrollTop=boardPanning.top-(e.clientY-boardPanning.y);
  },true);
  const finishBoardPan=e=>{
    if(boardPanning&&e.pointerId===boardPanning.id){
      boardPanning=null;board.classList.remove(NS+'panning-active');
    }
  };
  board.addEventListener('pointerup',finishBoardPan,true);
  board.addEventListener('pointercancel',finishBoardPan,true);
  viewer.addEventListener('keydown',e=>{
    if(typingTarget(e.target)||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    // Holding the pan modifier must never run Individual, Ajustar or navigation.
    if(spaceHeld || e.code===shortcuts.pan)return;
    if(e.code===shortcuts.board){e.preventDefault();e.stopImmediatePropagation();boardToggle.click()}
    else if(e.code===shortcuts.fit){e.preventDefault();e.stopImmediatePropagation();boardFit.click()}
    else if(e.code===shortcuts.next){e.preventDefault();e.stopImmediatePropagation();step(1)}
    else if(e.code===shortcuts.prev){e.preventDefault();e.stopImmediatePropagation();step(-1)}
    else if(e.code==='Escape'){e.preventDefault();if(settingsOpen)setSettingsOpen(false);else closeReferenceViewer()}
  },true);
  // Ambas superficies usan el mismo seguimiento de puntero del Core.
  // Evita que la posición usada en Referencias contamine el zoom del lienzo.
  function zoomAnchorForWheel(e){
    const rect=stage.getBoundingClientRect();
    const point=window.GLTPenInput?.anchor?.(rect,'referencias')||window.GLTCore?.pointer?.get('referencias',rect,{x:e.clientX,y:e.clientY});
    return point||{x:e.clientX,y:e.clientY};
  }
  stage.addEventListener('wheel',e=>{
    if(boardMode&&!e.ctrlKey)return;
    if(!boardMode&&!currentList().length)return;
    e.preventDefault();
    const anchor=zoomAnchorForWheel(e);
    zoomAt((boardMode?boardScale:zoom)*(e.deltaY<0?(boardMode?1.1:1.15):1/(boardMode?1.1:1.15)),anchor.x,anchor.y);
  },{passive:false});
  stage.addEventListener('pointerdown',e=>{if(boardMode)return;if(e.button!==0||!currentList().length)return;drag={x:e.clientX,y:e.clientY,px:panX,py:panY};swipeStart=e.pointerType==='touch'?{x:e.clientX,y:e.clientY}:null;stage.setPointerCapture(e.pointerId)});
  stage.addEventListener('pointermove',e=>{if(boardMode)return;if(!drag)return;panX=drag.px+e.clientX-drag.x;panY=drag.py+e.clientY-drag.y;applyZoom()});
  stage.addEventListener('pointerup',e=>{if(boardMode)return;if(swipeStart&&zoom<=1&&Math.abs(e.clientX-swipeStart.x)>85){const direction=e.clientX<swipeStart.x?1:-1;step(direction)}drag=null;swipeStart=null});stage.addEventListener('pointercancel',()=>{drag=null;swipeStart=null});
  let touchDistance=0;stage.addEventListener('touchstart',e=>{if(e.touches.length===2)touchDistance=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)},{passive:true});
  stage.addEventListener('touchmove',e=>{if(e.touches.length!==2||!touchDistance)return;e.preventDefault();const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);setZoom(zoom*d/touchDistance);touchDistance=d},{passive:false});
  refreshLocal().catch(()=>status('No se pudo abrir la biblioteca offline.'));
  heading('Fondo local');const brow=block();brow.dataset.gltLocal='';const bgfile=document.createElement('input');bgfile.type='file';bgfile.accept='image/png,image/jpeg,image/webp';brow.append(bgfile);
  const clearBackground=()=>{bgImage?.revoke();bgImage=null;bgLayer.style.backgroundImage='none';bgfile.value=''};
  const reset=button('Quitar fondo',()=>{clearBackground();status('Fondo quitado')});brow.append(reset);
  const bgLayer=document.createElement('div');bgLayer.id=NS+'background';let bgRes=null,bgImage=null;
  bgfile.addEventListener('change',()=>{if(!bgRes)return;const f=bgfile.files?.[0];if(!f)return;if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>20*1024*1024){status('Fondo inválido (máximo 20 MB)');return}bgImage?.revoke();bgImage=bgRes.objectUrl(f);bgLayer.style.backgroundImage=`url("${bgImage.url}")`;status('Fondo local aplicado')});
  heading('Cronómetro');const timerRow=block();timerRow.dataset.gltLocal='';const clock=document.createElement('span');clock.id=NS+'clock';clock.textContent='00:00';let since=null,elapsed=0,timerRes=null,ticker=null;const stopTicker=()=>{ticker?.clear();ticker=null};
  function tick(){const t=elapsed+(since?Date.now()-since:0);const sec=Math.floor(t/1000);clock.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
  const start=button('Iniciar',()=>{if(!timerRes)return;if(since){elapsed+=Date.now()-since;since=null;stopTicker();start.textContent='Reanudar'}else{since=Date.now();ticker=timerRes.interval(tick,250);start.textContent='Pausar'}tick()});
  const resetTimer=button('Reiniciar',()=>{elapsed=0;since=null;stopTicker();start.textContent='Iniciar';tick()});timerRow.append(clock,start,resetTimer);
  // Módulos gestionados por GLTLifecycle (migración progresiva: docs/architecture/MODULE_LIFECYCLE.md). Sus recursos son del
  // ámbito de enable: el intervalo y la URL del fondo se liberan solos al desactivar.
  const managedModules=new Set(['Fondo','Cronometro','Lienzo']);
  window.GLTLifecycle?.define({id:'Fondo',title:'Fondo',contextLost:'keep',enable(ctx){bgRes=ctx.res;ctx.res.release(()=>{bgRes=null;clearBackground()})},status:()=>({phase:bgImage?'con fondo':'sin fondo'})});
  window.GLTLifecycle?.define({id:'Cronometro',title:'Cronómetro',contextLost:'keep',enable(ctx){timerRes=ctx.res;ctx.res.release(()=>{timerRes=null;ticker=null;since=null;elapsed=0;start.textContent='Iniciar';tick()})},status:()=>({phase:since?'en marcha':'detenido'})});
  const moduleTitle=name=>moduleSpecs.find(x=>x[0]===name)[1].replace(/^\W+/,'').toLowerCase().replace(/^./,c=>c.toUpperCase());
  // El aviso cuenta lo que ha pasado de verdad; se retira en cuanto un cambio del mismo módulo sale bien.
  const moduleNotice=(name,text)=>window.GLTCore?.ui.notice('module:'+name,text,{level:'error'});
  const applyManaged=async(name,wanted,persist)=>{const st=await window.GLTLifecycle.set(name,wanted,{persist});moduleEnabled[name]=st.state==='ACTIVE';moduleFailed[name]=st.state==='ERROR';applyState(name);
   moduleNotice(name,st.saveFailed?`No se pudo guardar el cambio de ${moduleTitle(name)}. Sigue ${moduleEnabled[name]?'activado':'desactivado'}; puedes intentarlo de nuevo.`:st.state==='ERROR'?`${moduleTitle(name)} no pudo cambiar de estado. Vuelve a activarlo o recarga Gartic cuando termines.`:null);return st;};
  // Aviso antes de desactivar un módulo con riesgo: la opción por defecto no cambia nada y la casilla solo cambia al confirmar.
  const GUARD_RANK={none:0,round:1,unknown:2,stroke:3},guardPending=new Set();
  function confirmDisable(name,title){
    const first=window.GLTLifecycle.guard(name);if(first.level==='none')return Promise.resolve(true);
    return new Promise(done=>{
      const d=document.createElement('dialog');d.id=NS+'guard';d.setAttribute('aria-label','Desactivar '+title);
      const head=document.createElement('strong');head.textContent='¿Desactivar '+title+'?';
      const text=document.createElement('p');const row=document.createElement('div');row.className=NS+'guard-actions';
      const keep=document.createElement('button');keep.type='button';keep.id=NS+'guard-cancel';keep.textContent='Seguir dibujando';
      const go=document.createElement('button');go.type='button';go.id=NS+'guard-confirm';go.textContent='Desactivar '+title;
      row.append(keep,go);d.append(head,text,row);
      let shown=null;const render=g=>{shown=g.level;d.dataset.level=g.level;text.textContent=g.text;};render(first);
      // Las teclas no deben llegar a los atajos ni a Gartic mientras se decide.
      const keys=e=>{if(d.contains(e.target))e.stopImmediatePropagation();};window.addEventListener('keydown',keys,true);
      const poll=setInterval(()=>{const g=window.GLTLifecycle.guard(name);if(g.level!==shown)render(g);},250);
      // Confirmar se resuelve en el propio clic: la desactivación (y el bloqueo de entrada de quiesce) corre en esta misma tarea,
      // antes de que el navegador procese otra entrada. El evento close llega en una tarea posterior. Cancelar y Esc siguen por close.
      let settled=false;const finish=ok=>{if(settled)return;settled=true;clearInterval(poll);window.removeEventListener('keydown',keys,true);done(ok);};
      keep.addEventListener('click',()=>d.close('cancel'));
      // El estado puede haber empeorado desde el último aviso: entonces se muestra el aviso nuevo y se pide confirmar otra vez.
      go.addEventListener('click',()=>{const g=window.GLTLifecycle.guard(name);if(GUARD_RANK[g.level]>GUARD_RANK[shown]){render(g);return;}finish(true);d.close('confirm');});
      d.addEventListener('close',()=>{const ok=d.returnValue==='confirm';d.remove();finish(ok);});
      (document.getElementById('glt-root')||document.body).append(d);d.showModal();keep.focus();
    });
  }
  // v4.0.2: cada módulo posee interruptor y panel independientes en el Core.
  const moduleSpecs=[
    ['VisorDeReferencias','▣ VISOR DE REFERENCIAS','Referencias locales, Pixiv y Pinterest.'],
    ['Fondo','▧ FONDO','Fondo personalizado del juego.'],
    ['Cronometro','◷ CRONÓMETRO','Cronómetro local.'],
    ['Lienzo','✎ LIENZO','Dibujo GLT sobre el lienzo de Gartic y sus atajos.']
  ];
  const addonGroups=new Map(),moduleFailed={};
  function registerAddonUI(name,title,description){
    const details=document.createElement('details');details.className=NS+'core-addon';
    const summary=document.createElement('summary');
    const captionTitle=document.createElement('span');captionTitle.textContent=title;summary.append(captionTitle);
    const info=document.createElement('small');info.textContent=description;
    const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=true;toggle.className=NS+'module-switch';toggle.setAttribute('aria-label','Activar o desactivar '+title);toggle.title='Activar o desactivar módulo';
    toggle.addEventListener('click',e=>e.stopPropagation());
    const caption=document.createElement('span');caption.className=NS+'module-switch-text';caption.textContent='Activado';
    const row=document.createElement('label');row.className=NS+'module-switch-wrapper';row.title='Activar o desactivar '+title;row.addEventListener('click',e=>e.stopPropagation());row.append(toggle,caption);summary.append(row);
    const body=document.createElement('div');body.className=NS+'module-body';
    details.append(summary,info,body);coreOptions.append(details);
    addonGroups.set(name,{details,toggle,body,caption});
    toggle.addEventListener('change',async()=>{
      if(window.GLTLifecycle?.checkContext()||window.GLTLifecycle?.invalidated){applyState(name);return;}
      if(guardPending.has(name)){toggle.checked=true;return;}
      const wanted=toggle.checked;toggle.disabled=true;
      if(!wanted&&managedModules.has(name)){toggle.checked=true;guardPending.add(name);
        if(!await confirmDisable(name,captionTitle.textContent.replace(/^\W+/,'').toLowerCase().replace(/^./,c=>c.toUpperCase()))){guardPending.delete(name);toggle.disabled=false;return;}
        guardPending.delete(name);toggle.checked=false;}
      try{
        if(managedModules.has(name))await applyManaged(name,wanted,true);
        else{await chrome.storage.local.set({[moduleKey(name)]:{enabled:wanted}});moduleEnabled[name]=wanted;moduleNotice(name,null);}
        if(name==='VisorDeReferencias'&&!wanted)closeReferenceViewer();
        applyState(name);
        if(moduleEnabled[name]===wanted)window.GLTCore?.log('info',name,wanted?'Activado':'Desactivado');
      }catch(error){toggle.checked=!wanted;window.GLTCore?.log('error',name,error.message);moduleNotice(name,`No se pudo guardar el cambio de ${moduleTitle(name)}. Sigue ${moduleEnabled[name]?'activado':'desactivado'}; puedes intentarlo de nuevo.`);}
      applyState(name);toggle.disabled=!!window.GLTLifecycle?.invalidated;
    });
    return body;
  }
  function applyState(name){
    const item=addonGroups.get(name);if(!item)return;
    const on=moduleEnabled[name];item.toggle.checked=on;
    const stale=!!window.GLTLifecycle?.invalidated;if(stale)item.toggle.disabled=true;
    item.body.hidden=!on;item.caption.textContent=stale?'Recarga pendiente':moduleFailed[name]?'Error':on?'Activado':'Desactivado';item.details.classList.toggle('glt-module-disabled',!on);
    if(name==='VisorDeReferencias')openViewerBtn.disabled=!on;
    if(name==='Fondo')bgLayer.hidden=!on;
  }
  for(const [name,title,description] of moduleSpecs)registerAddonUI(name,title,description);
  // Con el contexto invalidado ningún interruptor puede guardar, y un módulo puede terminar por su cuenta: la interfaz lo refleja.
  window.GLTCore?.events.addEventListener('glt:context-lost',()=>{for(const [name] of moduleSpecs)applyState(name);});
  window.GLTCore?.events.addEventListener('glt:module-lifecycle',e=>{const {id,state}=e.detail||{};if(window.GLTLifecycle?.invalidated&&managedModules.has(id)&&state!=='DISABLING'){moduleEnabled[id]=state==='ACTIVE';applyState(id);}});
  const refAddon=addonGroups.get('VisorDeReferencias').body;
  refAddon.append(globalSection,shortcutSection);
  const refControls=document.createElement('div');refControls.className=NS+'row';
  refControls.append(openViewerBtn,file);refAddon.append(refControls);
  pickRow.remove();
  addonGroups.get('Fondo').body.append(brow);
  addonGroups.get('Cronometro').body.append(timerRow);
  const canvasBody=addonGroups.get('Lienzo').body;canvasBody.id='glt-canvas-module-settings';
  const canvasHelp=document.createElement('small');canvasHelp.textContent='Configura los atajos de dibujo aquí. El engranaje superior del lienzo abre este mismo apartado.';canvasBody.append(canvasHelp);
  window.GLTCore?.events.addEventListener('glt:open-canvas-settings',()=>{panel.hidden=false;coreOptions.open=true;const target=addonGroups.get('Lienzo');target.details.open=true;target.details.scrollIntoView({block:'nearest',behavior:'smooth'});});
  chrome.storage.local.get([...moduleSpecs.map(([name])=>moduleKey(name)),'gltNativeCanvas'],data=>{
    // Lienzo: un «false» en cualquiera de sus dos preferencias gana (docs/architecture/MODULE_LIFECYCLE.md §13 bis).
    for(const [name] of moduleSpecs){const saved=data[moduleKey(name)];moduleEnabled[name]=saved?.enabled!==false&&(name!=='Lienzo'||data.gltNativeCanvas!==false);applyState(name);}
    if(!moduleEnabled.VisorDeReferencias)closeReferenceViewer();
    for(const name of managedModules)applyManaged(name,moduleEnabled[name],false).catch(e=>window.GLTCore?.log('error',name,e.message));
  });
  for(const titleText of ['Visor de referencias','Fondo local','Cronómetro']){
    const headingNode=[...panel.querySelectorAll('h3')].find(h=>h.textContent===titleText);
    if(headingNode)headingNode.remove();
  }
  refHelp.remove();
  // Global theme and shortcuts stay above the addon sections.
  // Consola de diagnóstico separada del Core; centrada y con historial limitado.
  const logConsole=document.createElement('section');logConsole.id=NS+'log-console';logConsole.hidden=false;
  logConsole.setAttribute('aria-label','Consola de registros de Gartic Local Tools');
  const logHeader=document.createElement('div');logHeader.className=NS+'log-header';
  const logTitle=document.createElement('strong');logTitle.textContent='● LOCAL TOOLS';
  const logLatest=document.createElement('span');logLatest.className=NS+'log-latest';logLatest.textContent='Extensión iniciando…';logLatest.title='Clic para ver el historial';
  const logActions=document.createElement('div');
  const clearLogs=button('Limpiar',()=>{logLines.replaceChildren();appendLog('info','Historial limpiado.')});
  const hideLogs=button('▴',()=>{logConsole.classList.remove(NS+'log-expanded')});hideLogs.title='Contraer historial';
  logActions.append(clearLogs,hideLogs);logHeader.append(logTitle,logLatest,logActions);
  logHeader.addEventListener('click',e=>{if(e.target.closest('button'))return;logConsole.classList.toggle(NS+'log-expanded')});
  const logLines=document.createElement('div');logLines.className=NS+'log-lines';logLines.setAttribute('role','log');logLines.setAttribute('aria-live','polite');
  logConsole.append(logHeader,logLines);
  function appendLog(level,raw){
    const entry=document.createElement('div');entry.className=NS+'log-entry '+NS+'log-'+level;
    const stamp=document.createElement('time');stamp.textContent=new Date().toLocaleTimeString('es-MX',{hour12:false});
    const line=document.createElement('span');line.textContent=String(raw);
    entry.append(stamp,line);logLines.append(entry);logLatest.textContent=String(raw);logLatest.title=String(raw);
    while(logLines.children.length>150)logLines.firstChild.remove();
    logLines.scrollTop=logLines.scrollHeight;
  }
  const logsBtn=button('▣ Ver historial de logs',()=>{logConsole.classList.toggle(NS+'log-expanded')});
  logsBtn.className=NS+'logs-toggle';logsBtn.dataset.gltLocal='';coreOptions.prepend(logsBtn);
  const note=document.createElement('small');note.textContent='Sin telemetría propia. Los logs se conservan solo durante esta sesión.';panel.append(note);
  root.append(launch,panel,viewer,bgLayer,logConsole);document.documentElement.append(root);

  // Editor global de posiciones: sin interceptar punteros salvo cuando el usuario activa edición.
  const positionTargets={launcher:{label:'Botón LOCAL',get:()=>launch},panel:{label:'Ventana Core',get:()=>panel},viewer:{label:'Visor de referencias',get:()=>viewer},logs:{label:'Consola de logs',get:()=>logConsole},canvas:{label:'Engranaje del lienzo',get:()=>document.getElementById('glt-canvas-settings-gear')}};
  const positions={};let moveMode=false,activeMove=null;
  const positionSection=settingsSection('Ubicación de controles',[],coreOptions);
  const positionText=document.createElement('small');positionText.textContent='Activa el modo de edición y arrastra cualquier control. No hace falta seleccionarlos uno por uno. Pulsa «Terminar» para guardar y volver al uso normal.';
  const positionRow=document.createElement('div');positionRow.className='glt-position-row';
  const moveButton=button('Mover todos los controles',()=>{
    moveMode=!moveMode;moveButton.textContent=moveMode?'✓ Terminar edición':'Mover todos los controles';highlightMovable();
  });
  const resetAll=button('Restablecer todas las posiciones',()=>{
    for(const key of Object.keys(positions))delete positions[key];chrome.storage.local.set({gltGlobalPositions:{}});
    for(const key of Object.keys(positionTargets))restorePosition(key);
  });
  positionRow.append(moveButton);positionSection.append(positionText,positionRow,resetAll);
  function highlightMovable(){
    for(const info of Object.values(positionTargets))info.get()?.classList.toggle('glt-position-editing',moveMode);
  }
  function setPosition(element,x,y){
    const maxX=Math.max(0,innerWidth-element.offsetWidth),maxY=Math.max(0,innerHeight-element.offsetHeight);
    const left=Math.max(0,Math.min(maxX,x)),top=Math.max(0,Math.min(maxY,y));
    for(const [key,val] of Object.entries({left:left+'px',top:top+'px',right:'auto',bottom:'auto',transform:'none'}))element.style.setProperty(key,val,'important');
  }
  function restorePosition(key){
    const el=positionTargets[key]?.get();if(!el)return;
    if(!positions[key]){for(const prop of ['left','top','right','bottom','transform'])el.style.removeProperty(prop);return}
    const p=positions[key];if(Number.isFinite(p.x)&&Number.isFinite(p.y))setPosition(el,p.x*innerWidth,p.y*innerHeight);
  }
  chrome.storage.local.get('gltGlobalPositions',data=>{
    for(const [key,p] of Object.entries(data.gltGlobalPositions||{}))if(positionTargets[key]&&Number.isFinite(p?.x)&&Number.isFinite(p?.y))positions[key]=p;
    for(const key of Object.keys(positionTargets))restorePosition(key);
  });
  function moveTargetFromEvent(node){
    for(const [key,info] of Object.entries(positionTargets)){
      const el=info.get();if(el&&(node===el||el.contains(node)))return {key,el};
    }
    return null;
  }
  document.addEventListener('pointerdown',e=>{
    if(!moveMode||e.button!==0||!e.isPrimary)return;
    const hit=moveTargetFromEvent(e.target);if(!hit)return;
    if(hit.key==='panel' && !header.contains(e.target))return;
    if(hit.key==='viewer' && !topbar.contains(e.target))return;
    if(hit.key==='logs' && !logHeader.contains(e.target))return;
    e.preventDefault();e.stopImmediatePropagation();
    const r=hit.el.getBoundingClientRect();activeMove={id:e.pointerId,key:hit.key,el:hit.el,dx:e.clientX-r.left,dy:e.clientY-r.top};
  },true);
  document.addEventListener('pointermove',e=>{
    if(!activeMove||activeMove.id!==e.pointerId)return;
    e.preventDefault();e.stopImmediatePropagation();setPosition(activeMove.el,e.clientX-activeMove.dx,e.clientY-activeMove.dy);
  },true);
  function finishMove(e){if(!activeMove||activeMove.id!==e.pointerId)return;
    e.preventDefault();e.stopImmediatePropagation();const r=activeMove.el.getBoundingClientRect();
    positions[activeMove.key]={x:r.left/Math.max(1,innerWidth),y:r.top/Math.max(1,innerHeight)};
    chrome.storage.local.set({gltGlobalPositions:{...positions}});activeMove=null;
  }
  // Lo movido se queda en la pantalla hasta recargar: no se puede guardar.
  window.GLTCore?.events.addEventListener('glt:context-lost',()=>{activeMove=null;moveMode=false;moveButton.textContent='Mover todos los controles';highlightMovable();});
  document.addEventListener('pointerup',finishMove,true);document.addEventListener('pointercancel',finishMove,true);
  window.addEventListener('resize',()=>{for(const key of Object.keys(positions))restorePosition(key)});
  // El engranaje del lienzo se crea por otro módulo después del contenido.
  const watchCanvas=new MutationObserver(()=>{if(positionTargets.canvas.get()){restorePosition('canvas');highlightMovable();watchCanvas.disconnect()}});
  watchCanvas.observe(document.documentElement,{childList:true,subtree:false});

  function status(s){referencesModule?.log(s);appendLog(/error|fall|no se pudo|inválid|403|rechaz/i.test(s)?'error':'info',s);if(source==='pin' && typeof pinDiagnostics!=='undefined')pinDiagnostics.textContent=s}
  appendLog('info','Extensión iniciada. Consola local lista.');
  function toggle(){panel.hidden=!panel.hidden}
  launch.addEventListener('click',toggle);close.addEventListener('click',()=>panel.hidden=true);
  makeDraggable(viewer,topbar);
  document.addEventListener('keydown',e=>{
    if(e.altKey&&e.shiftKey&&e.code==='KeyG'){e.preventDefault();toggle();return}
    if(moduleEnabled.VisorDeReferencias&&e.altKey&&e.shiftKey&&e.code==='KeyR'){e.preventDefault();showViewer();return}
    // Only plain non-repeating keystrokes outside editable controls can toggle references.
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||typingTarget(e.target))return;
    if(moduleEnabled.VisorDeReferencias&&e.code===shortcuts.open){
      e.preventDefault();e.stopImmediatePropagation();
      if(viewer.hidden)showViewer();else closeReferenceViewer();
    }
  },true);
  function makeDraggable(target,handle){let initial=null;handle.addEventListener('pointerdown',e=>{if(e.target.closest('button')||e.button!==0)return;initial={x:e.clientX,y:e.clientY,l:target.offsetLeft,t:target.offsetTop};handle.setPointerCapture(e.pointerId)});handle.addEventListener('pointermove',e=>{if(!initial)return;target.style.left=Math.max(0,initial.l+e.clientX-initial.x)+'px';target.style.top=Math.max(0,initial.t+e.clientY-initial.y)+'px';target.style.right='auto'});handle.addEventListener('pointerup',()=>{initial=null});handle.addEventListener('pointercancel',()=>{initial=null})}
})();
