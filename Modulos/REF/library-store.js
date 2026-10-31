/* GLT · Biblioteca privada de referencias (service worker).
   Antes: IndexedDB 'glt_ref_library' abierta desde content.js, es decir, en el ORIGEN DE LA PÁGINA (garticphone.com).
   Ahora: IndexedDB del ORIGEN DE LA EXTENSIÓN, solo accesible desde este service worker. Ninguna imagen se expone como
   recurso público de la extensión (no hay web_accessible_resources): el visor pide cada imagen por mensaje validado.
   Cada imagen guarda nombre, tipo, tamaño, fecha y SHA-256 del contenido; la escritura verifica tipo, tamaño y, si se
   indica (copia), que el SHA-256 coincide con el del original.
   Copia desde la base de la página (la de GLT 4.6.x, que puede seguir instalada en el mismo perfil y usándola): el almacén
   'legacy' anota cada id de origen ya copiado (SHA-256, id de destino y, si el usuario la borra aquí, la fecha) en la MISMA
   transacción que la imagen. Un id anotado no se vuelve a importar aunque se haya borrado después; una imagen idéntica
   (mismo SHA-256) no se duplica; nada se sobrescribe. 'gltLibVerify' relee lo guardado, recalcula el SHA-256 y compara
   identidad y metadatos con el origen: solo entonces anota la copia como completada en 'meta'. Este service worker nunca
   toca la base de origen. */
(()=>{
 const DB='glt_ref_library_private',STORE='images',LEGACY='legacy',META='meta',COPY='copia-origen',MAX_BYTES=15*1024*1024,TYPES=new Set(['image/png','image/jpeg','image/webp','image/gif']);
 const ORIGIN='https://garticphone.com/';
 const fromGartic=s=>s?.id===chrome.runtime.id&&!!s.tab&&String(s.url||s.tab.url||'').startsWith(ORIGIN);
 let dbp=null;
 // v1/v2 (versiones de prueba anteriores) → v3: añade 'meta' y el índice por SHA-256 sin tocar imágenes ni anotaciones.
 const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open(DB,3);r.onupgradeneeded=()=>{const db=r.result;for(const n of [STORE,LEGACY,META])if(!db.objectStoreNames.contains(n))db.createObjectStore(n,{keyPath:'id'});
   const s=r.transaction.objectStore(STORE);if(!s.indexNames.contains('sha256'))s.createIndex('sha256','sha256');};
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();dbp=null;};res(db);};r.onerror=()=>{dbp=null;rej(r.error);};}));
 const tx=async(mode,fn)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let out;const r=fn(s);if(r)r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error||Error('transacción abortada'));});};
 // Transacción sobre varios almacenes: fn recibe sus objectStore y una caja; box.out es el resultado al completarse.
 const txn=async(names,mode,fn)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(names,mode);const box={};fn(...names.map(n=>t.objectStore(n)),box);t.oncomplete=()=>res(box.out);t.onerror=t.onabort=()=>rej(t.error||Error('transacción abortada'));});};
 const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
 const sha256=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
 // data:image/...;base64,... → bytes, con límites antes de decodificar.
 function decode(dataUrl,type){const m=/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl||''));if(!m||m[1]!==type)throw Error('imagen con formato no admitido');
  if(m[2].length>Math.ceil(MAX_BYTES/3)*4+4)throw Error('imagen mayor de 15 MB');const bin=atob(m[2]),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
 function encode(bytes,type){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return `data:${type};base64,${btoa(s)}`;}
 const meta=e=>({id:e.id,name:e.name,type:e.type,size:e.size,created:e.created,sha256:e.sha256});
 const ID=/^[A-Za-z0-9-]{8,64}$/,SHA=/^[0-9a-f]{64}$/;
 async function build(msg){const type=String(msg.type_||'');if(!TYPES.has(type))throw Error('tipo de imagen no admitido');
  const bytes=decode(msg.dataUrl,type);if(!bytes.length||bytes.length>MAX_BYTES)throw Error('tamaño no válido');
  const digest=await sha256(bytes);if(msg.sha256!=null&&msg.sha256!==digest)throw Error('integridad: el contenido no coincide con el original');
  if(msg.size!=null&&Number(msg.size)!==bytes.length)throw Error('integridad: el tamaño no coincide con el original');
  const id=msg.id!=null?String(msg.id):crypto.randomUUID();if(!ID.test(id))throw Error('identificador no válido');
  const created=Number.isFinite(Number(msg.created))?Number(msg.created):Date.now();
  return {id,name:String(msg.name||'Referencia').slice(0,200),type,size:bytes.length,created,sha256:digest,data:bytes.buffer};}
 async function put(msg){const entry=await build(msg);await tx('readwrite',s=>s.put(entry));return meta(entry);}
 // Copia una imagen de la base de origen. Comprobar y escribir ocurre en una sola transacción, así que dos pestañas que
 // copian a la vez no pueden duplicar ni pisar una imagen: la segunda ve el id ya anotado.
 async function migrateItem(msg){if(typeof msg.sha256!=='string'||!SHA.test(msg.sha256))throw Error('falta el SHA-256 del original');
  const entry=await build(msg);
  return txn([STORE,LEGACY],'readwrite',(images,legacy,box)=>{const l=legacy.get(entry.id);l.onsuccess=()=>{if(l.result){box.out='ya-migrada';return;}
   const note=target=>legacy.put({id:entry.id,sha256:entry.sha256,at:Date.now(),target});
   const d=images.index('sha256').get(entry.sha256);d.onsuccess=()=>{if(d.result){note(d.result.id);box.out=d.result.id===entry.id?'conservada':'duplicada';return;}
    const i=images.get(entry.id);i.onsuccess=()=>{if(!i.result)images.put(entry);note(entry.id);box.out=i.result?'conservada':'importada';};};};});}
 const validIds=ids=>{if(!Array.isArray(ids)||ids.length>10000||!ids.every(x=>ID.test(String(x))))throw Error('identificadores no válidos');return ids.map(String);};
 async function legacyKnown(msg){const want=new Set(validIds(msg.ids)),all=await txn([LEGACY],'readonly',(legacy,box)=>{const r=legacy.getAll();r.onsuccess=()=>{box.out=r.result||[];};});
  const known={};for(const e of all)if(want.has(e.id))known[e.id]=e.sha256;return known;}
 // Verificación de la copia: por cada imagen de origen, su anotación y la imagen de destino releída (SHA-256 recalculado
 // sobre los bytes guardados). 'borrada' = el usuario la eliminó aquí después de copiarla (o en una versión de prueba
 // anterior, que no anotaba el destino). Solo si todo es 'ok' o 'borrada' se anota la copia como completada.
 async function verify(msg){const items=Array.isArray(msg.items)?msg.items:null;if(!items)throw Error('lista no válida');validIds(items.map(x=>x?.id));
  const read=await txn([STORE,LEGACY],'readonly',(images,legacy,box)=>{box.out=[];for(const it of items){const id=String(it.id),row={it,id};box.out.push(row);
   const l=legacy.get(id);l.onsuccess=()=>{row.ledger=l.result||null;if(!row.ledger)return;const g=images.get(String(row.ledger.target||id));g.onsuccess=()=>{row.img=g.result||null;};};}});
  const counts={ok:0,borrada:0,duplicada:0,falta:0,perdida:0,'sha-distinto':0,metadatos:0};
  for(const r of read){const {it,ledger,img}=r;let s;
   if(!ledger)s='falta';else if(ledger.sha256!==it.sha256)s='sha-distinto';
   else if(!img)s=ledger.deletedAt||!ledger.target?'borrada':'perdida';
   else if(await sha256(img.data)!==it.sha256||img.sha256!==it.sha256||img.data.byteLength!==Number(it.size)||img.type!==it.type)s='sha-distinto';
   else if(img.id===r.id&&(img.name!==String(it.name||'Referencia').slice(0,200)||(Number.isFinite(Number(it.created))&&img.created!==Number(it.created))))s='metadatos';
   else{s='ok';if(img.id!==r.id)counts.duplicada++;}
   counts[s]++;}
  const complete=read.length===items.length&&counts.ok+counts.borrada===items.length;
  if(complete)await txn([META],'readwrite',(m,box)=>{m.put({id:COPY,state:'completada',sourceCount:items.length,...counts,at:Date.now()});});
  return {complete,total:items.length,counts};}
 async function importState(){return (await txn([META],'readonly',(m,box)=>{const r=m.get(COPY);r.onsuccess=()=>{box.out=r.result||null;};}))||null;}
 // Borrar una imagen marca sus anotaciones de copia: la verificación distingue «borrada por el usuario» de «perdida».
 async function remove(id){return txn([STORE,LEGACY],'readwrite',(images,legacy)=>{images.delete(id);const c=legacy.openCursor();c.onsuccess=()=>{const cur=c.result;if(!cur)return;const v=cur.value;
   if((v.target||v.id)===id&&!v.deletedAt)cur.update({...v,deletedAt:Date.now()});cur.continue();};});}
 chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(!fromGartic(sender)||!['gltLibList','gltLibGet','gltLibPut','gltLibDelete','gltLibMigrateItem','gltLibLegacyKnown','gltLibVerify','gltLibImportState'].includes(msg?.type))return;
  (async()=>{
   if(msg.type==='gltLibList')return {ok:true,items:((await tx('readonly',s=>s.getAll()))||[]).map(meta)};
   if(msg.type==='gltLibGet'){const id=String(msg.id||'');if(!ID.test(id))throw Error('identificador no válido');const e=await tx('readonly',s=>s.get(id));if(!e)throw Error('imagen no encontrada');return {ok:true,...meta(e),dataUrl:encode(new Uint8Array(e.data),e.type)};}
   if(msg.type==='gltLibPut')return {ok:true,item:await put(msg)};
   if(msg.type==='gltLibMigrateItem')return {ok:true,result:await migrateItem(msg)};
   if(msg.type==='gltLibLegacyKnown')return {ok:true,known:await legacyKnown(msg)};
   if(msg.type==='gltLibVerify')return {ok:true,...await verify(msg)};
   if(msg.type==='gltLibImportState')return {ok:true,state:await importState()};
   const id=String(msg.id||'');if(!ID.test(id))throw Error('identificador no válido');await remove(id);return {ok:true};
  })().then(reply).catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
 });
})();
