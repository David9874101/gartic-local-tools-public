/* GLT · Almacén privado del service worker (credenciales del visor de referencias).
   Usa IndexedDB del ORIGEN DE LA EXTENSIÓN (chrome-extension://<id>): los content scripts usan el origen de la página y no
   pueden abrirlo, y ninguna página tiene acceso. Las credenciales nunca salen de aquí hacia la página: solo se informa si
   están configuradas. Migración idempotente desde chrome.storage.local (legible por los content scripts): copia, verifica
   y solo entonces borra la clave antigua. */
(()=>{
 const DB='glt_private',STORE='secrets',LEGACY=['gltRefPixabayKey','gltRefDeviantAuth','gltRefDeviantToken'];
 let dbp=null;
 const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE);};r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error);};}));
 const tx=async(mode,fn)=>{const db=await open();return new Promise((res,rej)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let out;const r=fn(s);if(r)r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error||Error('transacción abortada'));});};
 const get=k=>tx('readonly',s=>s.get(k)),set=(k,v)=>tx('readwrite',s=>s.put(v,k)),del=k=>tx('readwrite',s=>s.delete(k));
 // Migración: copia → relee y compara → borra de chrome.storage.local. Si algo falla, la clave antigua se conserva.
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const migrated=(async()=>{try{const old=await chrome.storage.local.get(LEGACY);for(const k of LEGACY){if(old[k]===undefined)continue;
   const cur=await get(k);if(cur===undefined)await set(k,old[k]);const back=await get(k);if(same(back,old[k])||cur!==undefined)await chrome.storage.local.remove(k);}}catch(e){console.warn('GLT: migración de credenciales pospuesta',e?.name||'error');}})();
 self.GLTSecretStore=Object.freeze({
  async get(k){await migrated;return get(k);},
  async set(k,v){await migrated;return set(k,v);},
  async remove(k){await migrated;await del(k);await chrome.storage.local.remove(k).catch(()=>{});},
  async has(k){await migrated;const v=await get(k);return v!==undefined&&v!==null&&v!=='';},
  ready:()=>migrated});
})();
