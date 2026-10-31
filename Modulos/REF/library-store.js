/* GLT · Biblioteca privada de referencias (service worker).
   Antes: IndexedDB 'glt_ref_library' abierta desde content.js, es decir, en el ORIGEN DE LA PÁGINA (garticphone.com).
   Ahora: IndexedDB del ORIGEN DE LA EXTENSIÓN, solo accesible desde este service worker. Ninguna imagen se expone como
   recurso público de la extensión (no hay web_accessible_resources): el visor pide cada imagen por mensaje validado.
   Cada imagen guarda nombre, tipo, tamaño, fecha y SHA-256 del contenido; la escritura verifica tipo, tamaño y, si se
   indica (migración), que el SHA-256 coincide con el del original.
   Migración desde la base antigua: el almacén 'legacy' anota cada id antiguo ya migrado (con su SHA-256) en la MISMA
   transacción que la imagen. Un id anotado no se vuelve a importar aunque el usuario lo haya borrado después, y una imagen
   que ya existe nunca se sobrescribe: reanudar la migración es idempotente y respeta los cambios posteriores del usuario. */
(()=>{
 const DB='glt_ref_library_private',STORE='images',LEGACY='legacy',MAX_BYTES=15*1024*1024,TYPES=new Set(['image/png','image/jpeg','image/webp','image/gif']);
 const ORIGIN='https://garticphone.com/';
 const fromGartic=s=>s?.id===chrome.runtime.id&&!!s.tab&&String(s.url||s.tab.url||'').startsWith(ORIGIN);
 let dbp=null;
 const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open(DB,2);r.onupgradeneeded=()=>{for(const n of [STORE,LEGACY])if(!r.result.objectStoreNames.contains(n))r.result.createObjectStore(n,{keyPath:'id'});};r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error);};}));
 const tx=async(mode,fn)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let out;const r=fn(s);if(r)r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error||Error('transacción abortada'));});};
 // Transacción sobre los dos almacenes: fn recibe {images, legacy} y devuelve el resultado al completarse.
 const tx2=async fn=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction([STORE,LEGACY],'readwrite');const box={};fn(t.objectStore(STORE),t.objectStore(LEGACY),box);t.oncomplete=()=>res(box.out);t.onerror=t.onabort=()=>rej(t.error||Error('transacción abortada'));});};
 const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
 const sha256=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
 // data:image/...;base64,... → bytes, con límites antes de decodificar.
 function decode(dataUrl,type){const m=/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl||''));if(!m||m[1]!==type)throw Error('imagen con formato no admitido');
  if(m[2].length>Math.ceil(MAX_BYTES/3)*4+4)throw Error('imagen mayor de 15 MB');const bin=atob(m[2]),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
 function encode(bytes,type){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return `data:${type};base64,${btoa(s)}`;}
 const meta=e=>({id:e.id,name:e.name,type:e.type,size:e.size,created:e.created,sha256:e.sha256});
 const ID=/^[A-Za-z0-9-]{8,64}$/;
 async function build(msg){const type=String(msg.type_||'');if(!TYPES.has(type))throw Error('tipo de imagen no admitido');
  const bytes=decode(msg.dataUrl,type);if(!bytes.length||bytes.length>MAX_BYTES)throw Error('tamaño no válido');
  const digest=await sha256(bytes);if(msg.sha256!=null&&msg.sha256!==digest)throw Error('integridad: el contenido no coincide con el original');
  if(msg.size!=null&&Number(msg.size)!==bytes.length)throw Error('integridad: el tamaño no coincide con el original');
  const id=msg.id!=null?String(msg.id):crypto.randomUUID();if(!ID.test(id))throw Error('identificador no válido');
  const created=Number.isFinite(Number(msg.created))?Number(msg.created):Date.now();
  return {id,name:String(msg.name||'Referencia').slice(0,200),type,size:bytes.length,created,sha256:digest,data:bytes.buffer};}
 async function put(msg){const entry=await build(msg);await tx('readwrite',s=>s.put(entry));return meta(entry);}
 // Importa una imagen de la base antigua. Comprobar y escribir ocurre en una sola transacción, así que dos pestañas que
 // migran a la vez no pueden duplicar ni pisar una imagen: la segunda ve el id ya anotado.
 async function migrateItem(msg){if(typeof msg.sha256!=='string'||!/^[0-9a-f]{64}$/.test(msg.sha256))throw Error('falta el SHA-256 del original');
  const entry=await build(msg);
  return tx2((images,legacy,box)=>{const l=legacy.get(entry.id);l.onsuccess=()=>{if(l.result){box.out='ya-migrada';return;}
   const i=images.get(entry.id);i.onsuccess=()=>{if(!i.result)images.put(entry);legacy.put({id:entry.id,sha256:entry.sha256,at:Date.now()});box.out=i.result?'conservada':'importada';};};});}
 async function legacyKnown(msg){const ids=Array.isArray(msg.ids)?msg.ids.map(String):null;if(!ids||ids.length>10000||!ids.every(x=>ID.test(x)))throw Error('identificadores no válidos');
  const db=await open(),all=await new Promise((res,rej)=>{const r=db.transaction(LEGACY).objectStore(LEGACY).getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);});
  const want=new Set(ids),known={};for(const e of all)if(want.has(e.id))known[e.id]=e.sha256;return known;}
 chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(!fromGartic(sender)||!['gltLibList','gltLibGet','gltLibPut','gltLibDelete','gltLibMigrateItem','gltLibLegacyKnown'].includes(msg?.type))return;
  (async()=>{
   if(msg.type==='gltLibList')return {ok:true,items:((await tx('readonly',s=>s.getAll()))||[]).map(meta)};
   if(msg.type==='gltLibGet'){const id=String(msg.id||'');if(!ID.test(id))throw Error('identificador no válido');const e=await tx('readonly',s=>s.get(id));if(!e)throw Error('imagen no encontrada');return {ok:true,...meta(e),dataUrl:encode(new Uint8Array(e.data),e.type)};}
   if(msg.type==='gltLibPut')return {ok:true,item:await put(msg)};
   if(msg.type==='gltLibMigrateItem')return {ok:true,result:await migrateItem(msg)};
   if(msg.type==='gltLibLegacyKnown')return {ok:true,known:await legacyKnown(msg)};
   const id=String(msg.id||'');if(!ID.test(id))throw Error('identificador no válido');await tx('readwrite',s=>s.delete(id));return {ok:true};
  })().then(reply).catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
 });
})();
