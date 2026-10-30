'use strict';
// Migración y persistencia de Modulos/Lienzo/color-manager.js sin navegador: chrome.storage.local simulado, sin DOM real.
// - Primera carga con colores recientes de GLTNativeExtras: crea «Mis colores» y NO borra los recientes originales.
// - Carga con 'gltColorSets' existente: se respeta y se sanea (HEX inválidos fuera, límites).
// - Sin datos previos: no crea conjuntos.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.resolve(__dirname, '..', 'Modulos', 'Lienzo'), src = f => fs.readFileSync(path.join(dir, f), 'utf8');
function load(initial) {
  const store = JSON.parse(JSON.stringify(initial)), writes = [];
  const chrome = { storage: { local: { get(keys, cb) { const o = {}; for (const k of keys) if (k in store) o[k] = JSON.parse(JSON.stringify(store[k])); cb(o); }, set(o) { writes.push(JSON.parse(JSON.stringify(o))); Object.assign(store, JSON.parse(JSON.stringify(o))); } } } };
  const document = { querySelectorAll: () => [], getElementById: () => null, head: { append() {} }, addEventListener() {} };
  const window = { GLTNativeCanvas: { registerFeature: () => true, registerAction: () => () => {} }, devicePixelRatio: 1 };
  const ctx = vm.createContext({ window, document, chrome, setTimeout: (f) => f(), clearTimeout() {}, TextDecoder, TextEncoder, Uint8Array, DataView, console });
  vm.runInContext(src('color-formats.js'), ctx); vm.runInContext(src('color-manager.js'), ctx);
  return { M: window.GLTColorManager, store, writes };
}
let pass = 0, fail = 0; const t = (n, f) => { try { f(); pass++; console.log('  ok    ' + n); } catch (e) { fail++; console.log('  FALLO ' + n + ': ' + e.message); } };
t('migración: recientes → «Mis colores», sin borrar los originales', () => { const { M, store } = load({ gltNativeExtras: { recent: ['#123456', '#0050cd', 'malo'], palette: 'wheel', wheelH: 200 } });
  assert.ok(M.loaded); assert.deepEqual(M.data.sets.map(s => [s.name, s.colors.map(c => c.hex)]), [['Mis colores', ['#123456', '#0050CD']]]);
  assert.deepEqual(store.gltNativeExtras.recent, ['#123456', '#0050cd', 'malo']); assert.equal(store.gltNativeExtras.wheelH, 200); assert.ok(store.gltColorSets); });
t('la migración solo ocurre una vez (con gltColorSets ya guardado no se repite)', () => { const first = load({ gltNativeExtras: { recent: ['#111111'] } }); const again = load(first.store);
  assert.equal(again.M.data.sets.length, 1); assert.equal(again.writes.length, 0); });
t('sin datos previos: ningún conjunto creado', () => { const { M } = load({}); assert.equal(M.data.sets.length, 0); assert.equal(M.sets()[0].id, 'gartic'); });
t('datos guardados saneados: HEX inválidos, nombres largos, favoritos duplicados', () => { const { M } = load({ gltColorSets: { schema: 1, active: 'x', favorites: ['#abc', '#AABBCC', 'zz'], sets: [{ id: 'c:1', name: 'N'.repeat(99), colors: ['#000', { hex: 'nope' }, { hex: '#ff0000', name: 'Rojo' }] }, { name: 'sin id' }] } });
  assert.deepEqual(M.data.favorites, ['#AABBCC']); assert.equal(M.data.sets.length, 1); assert.equal(M.data.sets[0].name.length, 60); assert.deepEqual(M.data.sets[0].colors, [{ hex: '#000000' }, { hex: '#FF0000', name: 'Rojo' }]); });
t('operaciones persisten en chrome.storage.local', () => { const { M, store } = load({}); const a = M.create('A', ['#010203']); M.rename(a.id, 'B'); M.favorite('#FFFFFF');
  assert.equal(store.gltColorSets.sets[0].name, 'B'); assert.deepEqual(store.gltColorSets.favorites, ['#FFFFFF']); });
t('los conjuntos predeterminados y de Gartic son de solo lectura', () => { const { M } = load({}); assert.equal(M.rename('p:basic', 'X'), false); assert.equal(M.remove('p:pico8'), false); assert.equal(M.addColor('gartic', '#000000'), false); });
console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0);
