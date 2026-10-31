/* GLT · Biblioteca privada de referencias (service worker).
   Antes: IndexedDB 'glt_ref_library' abierta desde content.js, es decir, en el ORIGEN DE LA PÁGINA (garticphone.com).
   Ahora: IndexedDB del ORIGEN DE LA EXTENSIÓN, solo accesible desde este service worker. Ninguna imagen se expone como
   recurso público de la extensión (no hay web_accessible_resources): el visor pide cada imagen por mensaje validado.
   Cada imagen guarda nombre, tipo, tamaño, fecha y SHA-256 del contenido; la escritura verifica tipo, tamaño y, si se
   indica (migración), que el SHA-256 coincide con el del original. */
(()=>{
 const DB='glt_ref_library_private',STORE='images',MAX_BYTES=15*1024*1024,TYPES=new Set(['image/png','image/jpeg','image/webp','image/gif']);
 const ORIGIN='https://garticphone.com/';
 const fromGartic=s=>s?.id===chrome.runtime.id&&!!s.tab&&String(s.url||s.tab.url||'').startsWith(ORIGIN);
 let dbp=null;
 const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'id'});};r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error);};}));
 const tx=async(mode,fn)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let out;const r=fn(s);if(r)r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error||Error('transacción abortada'));});};
 const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
 const sha256=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
 // data:image/...;base64,... → bytes, con límites antes de decodificar.
 function decode(dataUrl,type){const m=/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl||''));if(!m||m[1]!==type)throw Error('imagen con formato no admitido');
  if(m[2].length>Math.ceil(MAX_BYTES/3)*4+4)throw Error('imagen mayor de 15 MB');const bin=atob(m[2]),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
 function encode(bytes,type){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return `data:${type};base64,${btoa(s)}`;}
 const meta=e=>({id:e.id,name:e.name,type:e.type,size:e.size,created:e.created,sha256:e.sha256});
 const ID=/^[A-Za-z0-9-]{8,64}$/;
 async function put(msg){const type=String(msg.type_||'');if(!TYPES.has(type))throw Error('tipo de imagen no admitido');
  const bytes=decode(msg.dataUrl,type);if(!bytes.length||bytes.length>MAX_BYTES)throw Error('tamaño no válido');
  const digest=await sha256(bytes);if(msg.sha256!=null&&msg.sha256!==digest)throw Error('integridad: el contenido no coincide con el original');
  if(msg.size!=null&&Number(msg.size)!==bytes.length)throw Error('integridad: el tamaño no coincide con el original');
  const id=msg.id!=null?String(msg.id):crypto.randomUUID();if(!ID.test(id))throw Error('identificador no válido');
  const created=Number.isFinite(Number(msg.created))?Number(msg.created):Date.now();
  const entry={id,name:String(msg.name||'Referencia').slice(0,200),type,size:bytes.length,created,sha256:digest,data:bytes.buffer};
  await tx('readwrite',s=>s.put(entry));return meta(entry);}
 chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(!fromGartic(sender)||!['gltLibList','gltLibGet','gltLibPut','gltLibDelete'].includes(msg?.type))return;
  (async()=>{
   if(msg.type==='gltLibList')return {ok:true,items:((await tx('readonly',s=>s.getAll()))||[]).map(meta)};
   if(msg.type==='gltLibGet'){const id=String(msg.id||'');if(!ID.test(id))throw Error('identificador no válido');const e=await tx('readonly',s=>s.get(id));if(!e)throw Error('imagen no encontrada');return {ok:true,...meta(e),dataUrl:encode(new Uint8Array(e.data),e.type)};}
   if(msg.type==='gltLibPut')return {ok:true,item:await put(msg)};
   const id=String(msg.id||'');if(!ID.test(id))throw Error('identificador no válido');await tx('readwrite',s=>s.delete(id));return {ok:true};
  })().then(reply).catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
 });
})();
