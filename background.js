importScripts('Modulos/REF/Buscadores/secret-store.js');
importScripts('Modulos/REF/library-store.js');
importScripts('Modulos/REF/Buscadores/deviant-oauth.js');
importScripts('Modulos/REF/Buscadores/official-apis.js');
// Capas (experimental): servicio de planificación multicapa en un documento oculto de la extensión. Aislado: si falla al cargar, el resto sigue.
try{importScripts('Modulos/Lienzo/capas/planificador-sw.js');}catch(e){console.warn('GLT Capas: planificador no disponible',e);}
// All remote activity is explicit. No analytics, tokens, or background polling.
function allowed(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='i.pinimg.com'}catch{return false}}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!sender.url?.startsWith('https://garticphone.com/')&&sender.origin!=='https://garticphone.com')return; if(!['pinterestSearch','pinterestHD','pinterestPull','pinterestLogin','pinterestApiSearch','pinterestPy3Search'].includes(msg.type))return;
 (async()=>{
  if(msg.type==='pinterestLogin'){await chrome.tabs.create({url:chrome.runtime.getURL('oauth.html')});reply({ok:true});return}
  if(['pinterestApiSearch','pinterestPy3Search'].includes(msg.type)){
    const q=String(msg.query||'').trim().slice(0,140);if(!q)throw Error('Escribe una búsqueda');
    let res;try{res=await fetch((msg.type==='pinterestPy3Search'?'http://localhost:8766/search?':'http://localhost:8765/search?')+new URLSearchParams({q}),{credentials:'omit',signal:AbortSignal.timeout(25000)})}catch{throw Error('Inicia el servicio local del método seleccionado y conecta Pinterest.')}
    const data=await res.json();if(!res.ok)throw Error(data.error||'Error de API');
    reply({ok:true,images:(data.images||[]).filter(p=>allowed(p.preview)&&allowed(p.full)).slice(0,120)});return;
  }

  if(msg.type==='pinterestPull'){
   const all=await chrome.storage.session.get(null);
   const entry=Object.entries(all).find(([key,value])=>key.startsWith('gp_pending_')&&value?.sessionId===msg.sessionId&&value?.requester===sender.tab?.id);
   if(!entry)throw Error('No hay una búsqueda activa. Vuelve a buscar.');
   const tabId=Number(entry[0].replace('gp_pending_',''));
   let result;try{result=await chrome.tabs.sendMessage(tabId,{type:'gpPinterestScan'});}catch(e){const tab=await chrome.tabs.get(tabId);throw Error('El lector no respondió. Pestaña: '+(tab.url||'desconocida')+'. Recarga Pinterest y comprueba permisos. '+e.message)}
   reply({ok:true,count:result?.images?.length||0,diagnostic:(result?.diagnostic||'Sin diagnóstico')+' URL: '+String(result?.pageUrl||'').slice(0,220)});
   if(result?.images?.length)await forwardPinterest(tabId,result.images,result.pageUrl);
   return;
  }
  if(msg.type==='pinterestSearch'){
   const q=String(msg.query||'').trim().slice(0,140); if(!q) throw Error('Escribe una búsqueda.');
   if(!sender.tab?.id) throw Error('No se identificó la pestaña de Gartic.');
   const sessionId=String(msg.sessionId||'');
   if(!/^[a-zA-Z0-9-]{16,80}$/.test(sessionId))throw Error('Identificador de búsqueda inválido');
   const url='https://www.pinterest.com/search/pins/?'+new URLSearchParams({q});
   const all=await chrome.storage.session.get(null);
   const tabs=await chrome.tabs.query({url:['https://www.pinterest.com/*','https://pinterest.com/*']});
   const candidates=tabs.filter(t=>{
    const pending=all['gp_pending_'+t.id];
    return !pending||pending.requester===sender.tab.id||Date.now()-pending.created>900000;
   });
   candidates.sort((a,b)=>{
    const score=t=>(all['gp_pending_'+t.id]?.requester===sender.tab.id?4:0)+(t.windowId===sender.tab.windowId?2:0);
    return score(b)-score(a)||(b.lastAccessed||0)-(a.lastAccessed||0)||a.id-b.id;
   });
   const tab=candidates[0];
   if(!tab)throw Error(tabs.length?'Las pestañas de Pinterest están siendo usadas por otra pestaña de Gartic. Abre otra pestaña de Pinterest e intenta de nuevo.':'Abre Pinterest e inicia sesión en este mismo navegador y perfil; después vuelve a buscar.');
   const obsolete=Object.entries(all).filter(([k,v])=>k.startsWith('gp_pending_')&&v.requester===sender.tab.id).map(([k])=>k);
   if(obsolete.length)await chrome.storage.session.remove(obsolete);
   await chrome.storage.session.set({['gp_pending_'+tab.id]:{requester:sender.tab.id,sessionId,query:q,created:Date.now()}});
   try{
    // Full navigation (or reload) ensures a fresh bridge even after extension updates.
    if(tab.url===url)await chrome.tabs.reload(tab.id);
    else await chrome.tabs.update(tab.id,{url,active:true});
   }catch(e){await chrome.storage.session.remove('gp_pending_'+tab.id);throw Error('No se pudo utilizar la pestaña de Pinterest. Ábrela y vuelve a buscar.');}
   reply({ok:true,pending:true,sessionId,tabId:tab.id,message:'Búsqueda enviada a tu pestaña abierta de Pinterest.'});return;
  }
  if(!allowed(msg.url))throw Error('Origen de imagen no permitido.');
  const cap=Math.max(0,Math.min(15*1048576,Number(msg.maxBytes)||0));if(!cap)throw Error('Límite inválido');
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),18000);
  try{
   const response=await fetch(msg.url,{credentials:'omit',signal:controller.signal});if(!response.ok)throw Error('Imagen HTTP '+response.status);
   const contentType=(response.headers.get('content-type')||'').split(';')[0];if(!/^image\/(jpeg|png|webp|gif|avif)$/.test(contentType))throw Error('No es imagen compatible');
   const declared=Number(response.headers.get('content-length')||0);if(declared>cap)throw Error('Imagen demasiado grande');
   const reader=response.body.getReader();let size=0;const parts=[];
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>cap){await reader.cancel();throw Error('Excede límite por imagen (15 MB máximo)')}parts.push(value)}
   const buf=new Uint8Array(size);let offset=0;for(const x of parts){buf.set(x,offset);offset+=x.length}
   let binary='';for(let i=0;i<buf.length;i+=32768)binary+=String.fromCharCode(...buf.subarray(i,i+32768));
   reply({ok:true,base64:btoa(binary),mime:contentType,size});
  }finally{clearTimeout(timer)}
 })().catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
});

// The authenticated Pinterest page itself reads rendered thumbnails; credentials never leave Pinterest.
function matchesSearch(url,query){try{const u=new URL(url);return u.protocol==='https:'&&['www.pinterest.com','pinterest.com'].includes(u.hostname)&&u.pathname==='/search/pins/'&&u.searchParams.get('q')===query}catch{return false}}
async function forwardPinterest(tabId,raw,pageUrl){
 const key='gp_pending_'+tabId;
 const entry=(await chrome.storage.session.get(key))[key];
 if(!entry||Date.now()-entry.created>15*60*1000||!matchesSearch(pageUrl,entry.query))return 0;
 const current=await chrome.tabs.get(tabId);if(!matchesSearch(current.url,entry.query))return 0;
 const images=(Array.isArray(raw)?raw:[]).slice(0,120).filter(x=>allowed(x.preview)&&allowed(x.full)).map(x=>({id:String(x.id).slice(0,160),title:String(x.title).slice(0,160),preview:x.preview,full:x.full}));
 if(!images.length)return 0;
 await chrome.tabs.sendMessage(entry.requester,{type:'gpPinterestResults',sessionId:entry.sessionId,images,method:'DOM de Pinterest autenticado'});
 return images.length;
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='gpPinterestDOM'||!sender.tab?.id||!/^https:\/\/(?:www\.)?pinterest\.com\/search\/pins\//.test(sender.url||''))return;
 forwardPinterest(sender.tab.id,msg.images,sender.url).then(count=>reply({ok:true,count})).catch(e=>reply({ok:false,error:e.message}));
 return true;
});
// Repeat after navigation and lazy-loading; avoids missing the first event due to startup races.
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
 if(change.status!=='complete'||!/^https:\/\/(?:www\.)?pinterest\.com\/search\/pins\//.test(tab.url||''))return;
 (async()=>{
  if(!(await chrome.storage.session.get('gp_pending_'+tabId))['gp_pending_'+tabId])return;
  for(const delay of [900,2500,5500,9500]){
   await new Promise(resolve=>setTimeout(resolve,delay));
   try{const response=await chrome.tabs.sendMessage(tabId,{type:'gpPinterestScan'});if(response?.images?.length)await forwardPinterest(tabId,response.images,response.pageUrl)}catch{}
  }
 })();
});

chrome.tabs.onRemoved.addListener(tabId=>{
 (async()=>{const all=await chrome.storage.session.get(null);const keys=Object.entries(all).filter(([k,v])=>k.startsWith('gp_pending_')&&(k==='gp_pending_'+tabId||v.requester===tabId||Date.now()-v.created>900000)).map(([k])=>k);if(keys.length)await chrome.storage.session.remove(keys)})().catch(()=>{});
});

// Pixiv: buscar usando página del propio servicio, sin copiar tokens ni cookies.
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='pixivSearch'||!sender.tab?.url?.startsWith('https://garticphone.com/'))return;
 (async()=>{
  const query=String(msg.query||'').trim().slice(0,100);if(!query)throw Error('Búsqueda vacía');
  let tabs=await chrome.tabs.query({url:['https://www.pixiv.net/*','https://pixiv.net/*']});
  let tab=tabs[0];if(!tab){tab=await chrome.tabs.create({url:'https://www.pixiv.net/',active:false});}
  // Esperar hasta que el content script responda, incluso si se acaba de crear la pestaña.
  let res=null;for(let i=0;i<12;i++){
   try{res=await chrome.tabs.sendMessage(tab.id,{type:'gltPixivSearch',query});break}catch(e){await new Promise(r=>setTimeout(r,500));}
  }
  if(!res)throw Error('No responde la pestaña Pixiv. Ábrela e inicia sesión.');
  reply(res);
 })().catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
});

// On-demand fallback for Pixiv thumbnails blocked as cross-site image requests.
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='pixivImage'||!sender.tab?.url?.startsWith('https://garticphone.com/'))return;
 (async()=>{
  const u=new URL(String(msg.url||''));
  if(u.protocol!=='https:'||u.hostname!=='i.pximg.net')throw Error('URL no autorizada');
  const res=await fetch(u.href,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('pximg HTTP '+res.status);
  const typ=res.headers.get('content-type')||'';
  if(!/^image\/(?:jpeg|png|webp|gif|avif)/i.test(typ))throw Error('Respuesta no es una imagen');
  const blob=await res.blob();if(blob.size>8*1024*1024)throw Error('Imagen excede 8 MB');
  const dataUrl=await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(blob)});
  reply({ok:true,dataUrl});
 })().catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
});

// REF RedNote separate message channel: leaves Pinterest/Pixiv routes untouched.
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(!['rednoteSearch','rednotePull'].includes(m?.type)||!sender.tab?.url?.startsWith('https://garticphone.com/'))return;
 (async()=>{
  if(m.type==='rednoteSearch'){
   const q=String(m.query||'').trim().slice(0,140);if(!q)throw Error('Búsqueda vacía');
   const url='https://www.xiaohongshu.com/search_result?keyword='+encodeURIComponent(q);
   const tab=await chrome.tabs.create({url,active:true});reply({ok:true,tabId:tab.id});return;
  }
  const tab=await chrome.tabs.get(Number(m.tabId));
  if(!/^https:\/\/(?:www\.)?(?:xiaohongshu\.com|rednote\.com)\//.test(tab.url||''))throw Error('La pestaña no pertenece a RedNote');
  const r=await chrome.tabs.sendMessage(tab.id,{type:'gltRedNoteScan'});
  reply({ok:true,images:(r?.images||[]).slice(0,120),diagnostic:r?.diagnostic||'Sin resultados'});
 })().catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
});
