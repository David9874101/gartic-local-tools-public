'use strict';
// Pruebas de core-backup.js (lógica, sin navegador): exportación por categorías, exclusión de credenciales, integridad,
// validación estricta frente a archivos malformados u hostiles, vista previa, aplicación transaccional con reversión y
// punto de restauración. Uso: node tests/backup-tests.cjs
const path = require('path'), assert = require('assert');
const B = require(path.resolve(__dirname, '..', 'core-backup.js'));
let pass = 0, fail = 0; const run = [];
const t = (n, f) => run.push([n, f]);
// Perfil de ejemplo con TODO tipo de claves (las credenciales son ficticias).
const profile = () => ({
  gltTheme: 'saved:Mi tema', gltCustomPalette: { bg: '#112233', text: '#FFFFFF' }, gltSavedPalettes: { 'Mi tema': { bg: '#112233' } },
  gltCanvasHotkeys: { brush: 'KeyB', undo: 'Ctrl+KeyZ', colorPopup: '' }, gltCanvasShortcutsEnabled: true, gltShortcuts: { viewer: 'Alt+KeyV' },
  gltNativeCanvas: true, gltNativeExtras: { grid: true, gridSize: 50, recent: ['#0050CD'], palette: 'wheel', toolsOffset: { x: 10, y: 5 } },
  gltColorSets: { schema: 1, active: 'c:1', favorites: ['#FF0000'], sets: [{ id: 'c:1', name: 'Mis colores', kind: 'custom', colors: [{ hex: '#000000', name: 'Negro' }] }] },
  gltGlobalPositions: { viewer: { x: 10, y: 20 } }, 'glt:module:Lienzo:config': { enabled: true, shortcutsEnabled: true }, gltRefHideAI: true, gltRefDeviantClientId: '12345',
  gltRefPixabayKey: 'pixabay-SECRETO-123', gltRefDeviantAuth: { access_token: 'TOKEN-SECRETO', refresh_token: 'R' }, gltRefDeviantToken: 'TOK', gltRefDeviantOAuthDiagnostic: { stage: 'x' },
  gltFuturaPreferencia: { nueva: 1 }, gltSessionCookie: 'c=1', otraExtension: 'ajeno' });
const all = B.CATEGORIES.map(c => c.id);
const memIO = (init, { failOnSet = 0 } = {}) => { const s = JSON.parse(JSON.stringify(init)); let sets = 0;
  return { s, get: async keys => keys == null ? JSON.parse(JSON.stringify(s)) : Object.fromEntries(keys.filter(k => k in s).map(k => [k, JSON.parse(JSON.stringify(s[k]))])),
    set: async o => { if (failOnSet && ++sets === failOnSet) { const [k] = Object.keys(o); s[k] = 'A MEDIAS'; throw new Error('cuota excedida (simulada)'); } Object.assign(s, JSON.parse(JSON.stringify(o))); },
    remove: async ks => { for (const k of [].concat(ks)) delete s[k]; } }; };
const exportText = async (p = profile(), cats = all) => JSON.stringify((await B.buildBackup(p, cats)).backup);
const rejects = async (fn, re) => { try { await fn(); } catch (e) { if (re.test(e.message)) return; throw new Error('error inesperado: ' + e.message); } throw new Error('no se rechazó'); };

t('exporta las categorías elegidas y NUNCA credenciales ni claves ajenas', async () => { const { backup, skipped } = await B.buildBackup(profile(), all); const keys = Object.keys(backup.data);
  for (const k of ['gltRefPixabayKey', 'gltRefDeviantAuth', 'gltRefDeviantToken', 'gltRefDeviantOAuthDiagnostic', 'gltSessionCookie', 'otraExtension']) assert(!keys.includes(k), 'exportó ' + k);
  assert(!/SECRETO|TOKEN|pixabay/.test(JSON.stringify(backup)), 'texto sensible en el respaldo'); assert(keys.includes('gltColorSets') && keys.includes('glt:module:Lienzo:config') && keys.includes('gltFuturaPreferencia'));
  assert.equal(backup.format, 'glt-backup'); assert.equal(backup.schema, 1); assert(/^[0-9a-f]{64}$/.test(backup.integrity.digest)); });
t('solo las categorías marcadas (temas + colores)', async () => { const { backup } = await B.buildBackup(profile(), ['temas', 'colores']); assert.deepEqual(Object.keys(backup.data).sort(), ['gltColorSets', 'gltCustomPalette', 'gltSavedPalettes', 'gltTheme']); });
t('«otras preferencias» desactivada no exporta claves sin categoría', async () => { const { backup } = await B.buildBackup(profile(), all.filter(x => x !== 'otras')); assert(!('gltFuturaPreferencia' in backup.data)); });
t('ida y vuelta: importar el propio respaldo en un perfil vacío = solo «nueva»', async () => { const r = await B.analyze(await exportText(), {}); assert(r.changes.length > 10 && r.changes.every(c => c.action === 'nueva') && !r.rejected.length); });
t('vista previa: igual / cambia / nueva', async () => { const cur = profile(); cur.gltTheme = 'night'; delete cur.gltRefHideAI; const r = await B.analyze(await exportText(), cur), a = Object.fromEntries(r.changes.map(c => [c.key, c.action]));
  assert.equal(a.gltTheme, 'cambia'); assert.equal(a.gltRefHideAI, 'nueva'); assert.equal(a.gltColorSets, 'igual'); });
t('integridad: un valor editado se rechaza', async () => { const b = JSON.parse(await exportText()); b.data.gltTheme = 'gartic'; await rejects(() => B.analyze(JSON.stringify(b), {}), /integridad/); });
t('integridad ausente o con formato erróneo se rechaza', async () => { const b = JSON.parse(await exportText()); delete b.integrity; await rejects(() => B.analyze(JSON.stringify(b), {}), /integridad/); });
t('no JSON, otro formato, esquema futuro', async () => { await rejects(() => B.analyze('{nope', {}), /JSON/); await rejects(() => B.analyze('{"format":"otro"}', {}), /no es una copia/);
  const b = JSON.parse(await exportText()); b.schema = 99; await rejects(() => B.analyze(JSON.stringify(b), {}), /esquema 99/); });
t('tamaño > 2 MB rechazado antes de analizar', async () => { await rejects(() => B.analyze('x'.repeat(2 * 1024 * 1024 + 1), {}), /2 MB/); });
t('anidamiento profundo (10 000 niveles) rechazado sin desbordar la pila', async () => { await rejects(() => B.analyze('{"format":"glt-backup","data":' + '['.repeat(10000) + ']'.repeat(10000) + '}', {}), /anidamiento|JSON/); });
t('demasiados elementos (100 000) rechazado', async () => { await rejects(() => B.analyze(JSON.stringify({ format: 'glt-backup', data: { gltX: Array(100000).fill(1) } }), {}), /demasiados/); });
t('texto enorme dentro de un valor rechazado', async () => { await rejects(() => B.analyze(JSON.stringify({ format: 'glt-backup', data: { gltTheme: 'a'.repeat(30000) } }), {}), /demasiado largo/); });
for (const k of ['__proto__', 'constructor', 'prototype'])
  t(`contaminación de prototipos: clave «${k}» rechazada y Object.prototype intacto`, async () => { const txt = `{"format":"glt-backup","schema":1,"data":{"gltNativeExtras":{"${k}":{"polluted":true,"isAdmin":true}}},"integrity":{"alg":"SHA-256","digest":"${'0'.repeat(64)}"}}`;
    await rejects(() => B.analyze(txt, {}), /no permitida/); assert.equal(({}).polluted, undefined); assert.equal(({}).isAdmin, undefined); });
t('valores hostiles rechazados uno a uno (HTML en tema, color no hexadecimal, atajo con script, credencial dentro del respaldo)', async () => {
  const data = { gltTheme: '<img src=x onerror=alert(1)>', gltCustomPalette: { bg: 'red;background:url(//x)' }, gltCanvasHotkeys: { brush: '<script>' }, gltRefPixabayKey: 'robada', gltColorSets: { sets: [{ id: 'a', name: 'x', colors: [{ hex: 'javascript:alert(1)' }] }] }, gltRefHideAI: true };
  const body = { format: 'glt-backup', schema: 1, createdAt: 'x', glt: {}, categories: [], data }; const txt = JSON.stringify({ ...body, integrity: { alg: 'SHA-256', digest: await B.digest(body) } });
  const r = await B.analyze(txt, {}); assert.deepEqual(r.changes.map(c => c.key), ['gltRefHideAI']); assert.deepEqual(r.rejected.map(x => x.key).sort(), ['gltCanvasHotkeys', 'gltColorSets', 'gltCustomPalette', 'gltRefPixabayKey', 'gltTheme']);
  assert(/credencial/.test(r.rejected.find(x => x.key === 'gltRefPixabayKey').reason)); });
t('respaldo de otra versión e ID de GLT: se acepta con aviso', async () => { const b = JSON.parse(await exportText()); delete b.integrity; b.glt = { version: '4.5.0', versionName: '4.5.0' }; const txt = JSON.stringify({ ...b, integrity: { alg: 'SHA-256', digest: await B.digest(b) } });
  const r = await B.analyze(txt, {}); assert(r.changes.length && r.warnings.some(w => /4\.5\.0/.test(w))); });
t('aplicar: punto de restauración, solo categorías marcadas, preferencias ajenas y desconocidas intactas', async () => {
  const cur = { gltTheme: 'night', gltCanvasShortcutsEnabled: false, otraExtension: 'ajeno', gltNuevaDeOtraVersion: 7, gltRefPixabayKey: 'mia' };
  const io = memIO(cur), r = await B.analyze(await exportText(), cur), out = await B.apply(r.changes, { categories: ['temas'], io });
  assert(out.applied >= 3 && io.s.gltTheme === 'saved:Mi tema' && io.s.gltCanvasShortcutsEnabled === false && io.s.otraExtension === 'ajeno' && io.s.gltNuevaDeOtraVersion === 7 && io.s.gltRefPixabayKey === 'mia', JSON.stringify(io.s).slice(0, 200));
  assert.equal(io.s.gltBackupRestorePoint.values.gltTheme, 'night'); });
t('fallo durante la escritura: se revierte todo (valores previos y claves nuevas retiradas)', async () => {
  const cur = { gltTheme: 'night', otraExtension: 'ajeno' }, io = memIO(cur, { failOnSet: 2 }), r = await B.analyze(await exportText(), cur);
  await rejects(() => B.apply(r.changes, { categories: all, io }), /revertida/); assert.equal(io.s.gltTheme, 'night'); assert(!('gltColorSets' in io.s) && !('gltCanvasHotkeys' in io.s), JSON.stringify(Object.keys(io.s))); assert.equal(io.s.otraExtension, 'ajeno'); });
t('restaurar el punto anterior deshace la importación', async () => { const cur = { gltTheme: 'night' }, io = memIO(cur), r = await B.analyze(await exportText(), cur); await B.apply(r.changes, { categories: all, io });
  const x = await B.restorePoint({ io }); assert.equal(io.s.gltTheme, 'night'); assert(!('gltColorSets' in io.s) && !('gltBackupRestorePoint' in io.s) && x.restored > 5); });
t('clasificación de claves sensibles (patrón de nombre)', () => { for (const k of ['gltRefPixabayKey', 'gltMiToken', 'gltOAuthState', 'gltPassword', 'gltSessionX', 'gltRefDeviantAuth']) assert(B.isSensitive(k), k); for (const k of ['gltTheme', 'gltColorSets', 'glt:module:Lienzo:config']) assert(!B.isSensitive(k), k); });

(async () => { for (const [n, f] of run) { try { await f(); pass++; console.log('  ok    ' + n); } catch (e) { fail++; console.log('  FALLO ' + n + ': ' + e.message); } }
  console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0); })();
