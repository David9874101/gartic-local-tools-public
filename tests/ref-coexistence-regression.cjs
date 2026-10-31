// Coexistencia con GLT 4.6.x: la beta COPIA la biblioteca de la página y nunca la borra.
// 1) Estático: content.js no borra ni modifica 'glt_ref_library' (sin deleteDatabase, sin versión al abrirla, solo lectura).
// 2) library-store.js real sobre una IndexedDB mínima en memoria: copia verificada (id, metadatos y SHA-256 recalculado),
//    duplicados de contenido, imágenes borradas que no reaparecen, detección de pérdidas y alteraciones, actualización de
//    una base v2 de versiones de prueba anteriores y remitente no válido.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');

// ---------- 1. content.js no toca la base de origen ----------
{
  const src = fs.readFileSync(path.join(ROOT, 'content.js'), 'utf8');
  assert(!/deleteDatabase\s*\(/.test(src), 'content.js no debe llamar a deleteDatabase');
  const opens = [...src.matchAll(/indexedDB\.open\(\s*'glt_ref_library'\s*([,)])/g)];
  assert(opens.length >= 1 && opens.every(m => m[1] === ')'), 'la base de origen se abre sin versión (nunca se actualiza ni se crea)');
  const fn = src.slice(src.indexOf('async function migrateLocked'), src.indexOf('const libraryReady'));
  assert(fn.length > 100 && !/readwrite/.test(fn) && /transaction\('images','readonly'\)/.test(fn), 'la copia lee el origen en solo lectura');
  assert(/onupgradeneeded=\(\)=>r\.transaction\.abort\(\)/.test(fn), 'si el origen no existe, se aborta su creación');
  assert(/gltLibVerify/.test(fn), 'la copia se da por completada solo tras gltLibVerify');
  console.log('PASS content.js: el origen se abre sin versión, en solo lectura y nunca se borra');
}

// ---------- IndexedDB mínima en memoria (lo que usa library-store.js) ----------
function makeIDB() {
  const dbs = new Map(), later = f => setTimeout(f, 0);
  const req = () => ({ onsuccess: null, onerror: null, result: undefined });
  function store(def, tx) {
    const run = (fn) => { const r = req(); tx._n++; later(() => { r.result = fn(); r.onsuccess?.({ target: r }); tx._done(); }); return r; };
    const h = {
      get indexNames() { return { contains: n => def.indexes.has(n), [Symbol.iterator]: () => def.indexes.keys() }; },
      get: k => run(() => structuredClone(def.rows.get(k))), getAll: () => run(() => [...def.rows.values()].map(v => structuredClone(v))),
      count: () => run(() => def.rows.size), put: v => run(() => { def.rows.set(v[def.keyPath], structuredClone(v)); return v[def.keyPath]; }), delete: k => run(() => { def.rows.delete(k); }),
      createIndex: (n, key) => { def.indexes.set(n, key); },
      index: n => ({ get: v => run(() => structuredClone([...def.rows.values()].find(x => x[def.indexes.get(n)] === v))) }),
      openCursor: () => { const r = req(), keys = [...def.rows.keys()]; let i = 0; tx._n++;
        const step = () => later(() => { if (i >= keys.length) { r.result = null; r.onsuccess?.({ target: r }); tx._done(); return; }
          const k = keys[i++]; r.result = { value: structuredClone(def.rows.get(k)), update: v => { def.rows.set(k, structuredClone(v)); }, continue: step }; r.onsuccess?.({ target: r }); });
        step(); return r; } };
    return h;
  }
  function transaction(db, names) { names = [].concat(names); const tx = { _n: 0, oncomplete: null, onerror: null, onabort: null,
      _done() { if (--tx._n === 0) later(() => { if (tx._n === 0 && !tx._fired) { tx._fired = true; tx.oncomplete?.(); } }); },
      objectStore: n => { if (!names.includes(n) || !db.stores.has(n)) throw Error('NotFoundError ' + n); return store(db.stores.get(n), tx); } };
    later(() => { if (tx._n === 0 && !tx._fired) { tx._fired = true; tx.oncomplete?.(); } }); return tx; }
  const conn = db => ({ get version() { return db.version; }, onversionchange: null, close() {},
    objectStoreNames: { contains: n => db.stores.has(n) }, createObjectStore: (n, o) => { db.stores.set(n, { keyPath: o.keyPath, rows: new Map(), indexes: new Map() }); },
    transaction: (n) => transaction(db, n) });
  return { dbs, open(name, version) { const r = req(); later(() => { let db = dbs.get(name); const fresh = !db; if (fresh) dbs.set(name, db = { version: 0, stores: new Map() });
      if (version && version > db.version) { db.version = version; r.result = conn(db); r.transaction = transaction(db, [...db.stores.keys(), '*']); r.transaction.objectStore = n => store(db.stores.get(n), r.transaction); r.onupgradeneeded?.(); }
      r.result = conn(db); r.onsuccess?.(); }); return r; },
    databases: async () => [...dbs.keys()].map(name => ({ name })) };
}
function loadStore(idb) {
  let handler = null; const ORIGIN = 'https://garticphone.com/';
  const chrome = { runtime: { id: 'glt-beta', onMessage: { addListener: f => { handler = f; } } } };
  const ctx = { chrome, indexedDB: idb, crypto: globalThis.crypto, atob, btoa, structuredClone, Uint8Array, Set, Map, Error, String, Number, Array, Object, Promise, Date, JSON, Math, console, setTimeout };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'Modulos', 'REF', 'library-store.js'), 'utf8'), ctx);
  const sender = { id: 'glt-beta', tab: { id: 1, url: ORIGIN + 'es/draw' }, url: ORIGIN + 'es/draw' };
  return (msg, s = sender) => new Promise(res => { const async = handler(msg, s, res); if (async !== true) res(undefined); });
}
const sha = b => require('crypto').createHash('sha256').update(b).digest('hex');
// PNG mínimo distinto por semilla (los bytes basta con que sean distintos; el tipo se declara).
const img = seed => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`semilla-${seed}`)]);
const ID = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const item = (n, seed, name = `ref-${n}.png`) => { const b = img(seed); return { id: ID(n), name, type: 'image/png', size: b.length, created: 1000 + n, sha256: sha(b), dataUrl: 'data:image/png;base64,' + b.toString('base64') }; };
const migrate = (send, it) => send({ type: 'gltLibMigrateItem', id: it.id, name: it.name, type_: it.type, created: it.created, size: it.size, sha256: it.sha256, dataUrl: it.dataUrl });
const verify = (send, items) => send({ type: 'gltLibVerify', items: items.map(({ dataUrl, ...m }) => m) });

(async () => {
  // ---------- 2. Copia verificada, duplicados y borrados ----------
  { const idb = makeIDB(), send = loadStore(idb), src = [item(1, 1), item(2, 2), item(3, 2, 'gemela.png')];
    const r = []; for (const it of src) r.push((await migrate(send, it)).result);
    assert.deepStrictEqual(r, ['importada', 'importada', 'duplicada'], 'el contenido repetido se anota contra la imagen existente');
    let v = await verify(send, src);
    assert(v.ok && v.complete && v.total === 3 && v.counts.ok === 3 && v.counts.duplicada === 1, 'copia completa: ' + JSON.stringify(v));
    const list = (await send({ type: 'gltLibList' })).items; assert.strictEqual(list.length, 2, 'dos imágenes (sin duplicado)');
    for (const s of src.slice(0, 2)) { const p = list.find(x => x.id === s.id); assert(p && p.name === s.name && p.size === s.size && p.created === s.created && p.sha256 === s.sha256, 'metadatos idénticos ' + s.id); }
    assert.strictEqual((await send({ type: 'gltLibImportState' })).state.state, 'completada', 'estado de la copia en el almacén privado');
    assert.strictEqual((await migrate(send, src[0])).result, 'ya-migrada', 'repetir la copia no duplica');
    assert((await send({ type: 'gltLibDelete', id: ID(1) })).ok);
    assert.strictEqual((await migrate(send, src[0])).result, 'ya-migrada', 'la imagen borrada no se vuelve a importar');
    v = await verify(send, src); assert(v.complete && v.counts.borrada === 1 && v.counts.ok === 2, 'borrada por el usuario: ' + JSON.stringify(v.counts));
    assert.strictEqual((await send({ type: 'gltLibList' })).items.length, 1, 'no reaparece');
    console.log('PASS copia verificada, duplicados de contenido y borrados que no reaparecen'); }

  // ---------- 3. Pérdidas, alteraciones y elementos sin copiar impiden completar ----------
  { const idb = makeIDB(), send = loadStore(idb), src = [item(1, 1), item(2, 2)];
    await migrate(send, src[0]);
    let v = await verify(send, src); assert(!v.complete && v.counts.falta === 1, 'falta una: pendiente');
    assert(!(await send({ type: 'gltLibImportState' })).state, 'sin estado completado');
    await migrate(send, src[1]);
    const bad = { ...src[0], sha256: sha(Buffer.from('otra')) }; v = await verify(send, [bad, src[1]]); assert(!v.complete && v.counts['sha-distinto'] === 1, 'SHA-256 de origen distinto');
    v = await verify(send, [{ ...src[0], name: 'renombrada.png' }, src[1]]); assert(!v.complete && v.counts.metadatos === 1, 'metadatos distintos');
    const rows = idb.dbs.get('glt_ref_library_private').stores.get('images').rows, e = rows.get(ID(2)); e.data = new Uint8Array([1, 2, 3]).buffer;
    v = await verify(send, src); assert(!v.complete && v.counts['sha-distinto'] === 1, 'bytes alterados detectados por el SHA-256 recalculado');
    rows.delete(ID(2)); v = await verify(send, src); assert(!v.complete && v.counts.perdida === 1, 'imagen desaparecida sin borrado del usuario: perdida');
    const wrongSha = await migrate(send, { ...item(5, 5), sha256: sha(Buffer.from('x')) }); assert(!wrongSha.ok && /integridad/.test(wrongSha.error), 'escritura con SHA-256 que no coincide rechazada');
    console.log('PASS pérdidas, alteraciones y faltas impiden dar la copia por completada'); }

  // ---------- 4. Base v2 de una versión de prueba anterior ----------
  { const idb = makeIDB(), a = item(1, 1), b = item(2, 2), buf = it => Buffer.from(it.dataUrl.split(',')[1], 'base64');
    const rows = (list) => new Map(list.map(x => [x.id, x]));
    idb.dbs.set('glt_ref_library_private', { version: 2, stores: new Map([
      ['images', { keyPath: 'id', indexes: new Map(), rows: rows([{ id: a.id, name: a.name, type: a.type, size: a.size, created: a.created, sha256: a.sha256, data: new Uint8Array(buf(a)).buffer }]) }],
      ['legacy', { keyPath: 'id', indexes: new Map(), rows: rows([{ id: a.id, sha256: a.sha256, at: 1 }, { id: b.id, sha256: b.sha256, at: 1 }]) }]]) });
    const send = loadStore(idb); const v = await verify(send, [a, b]); const db = idb.dbs.get('glt_ref_library_private');
    assert(db.version === 3 && db.stores.has('meta') && db.stores.get('images').indexes.has('sha256'), 'v2 → v3 con meta e índice');
    assert(v.complete && v.counts.ok === 1 && v.counts.borrada === 1, 'anotación antigua sin destino y sin imagen = borrada en la versión anterior: ' + JSON.stringify(v.counts));
    assert.strictEqual((await migrate(send, b)).result, 'ya-migrada', 'la borrada en la versión anterior no reaparece');
    assert.strictEqual((await send({ type: 'gltLibList' })).items.length, 1, 'imágenes anteriores conservadas');
    console.log('PASS base v2 de versiones de prueba: actualizada, conservada y sin reapariciones'); }

  // ---------- 5. Remitente y parámetros ----------
  { const send = loadStore(makeIDB());
    assert.strictEqual(await send({ type: 'gltLibVerify', items: [] }, { id: 'otra', tab: { url: 'https://garticphone.com/' } }), undefined, 'otra extensión: sin respuesta');
    assert.strictEqual(await send({ type: 'gltLibImportState' }, { id: 'glt-beta', tab: { url: 'https://example.com/' }, url: 'https://example.com/' }), undefined, 'otra web: sin respuesta');
    const r = await send({ type: 'gltLibVerify', items: [{ id: '../x' }] }); assert(!r.ok && /identificadores/.test(r.error), 'id no válido rechazado');
    console.log('PASS remitente y parámetros validados'); }
  console.log('ref-coexistence-regression: OK');
})().catch(e => { console.error('FAIL', e.stack || e); process.exit(1); });
