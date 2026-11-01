// Rutas de página de Gartic con y sin idioma. Evalúa el detector real (protocol-contract.js), exige que la copia del mundo
// principal sea idéntica y que no queden comprobaciones de ruta fuera del detector.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const L = path.join(__dirname, '..', 'Modulos', 'Lienzo'), read = f => fs.readFileSync(path.join(L, f), 'utf8');
const contract = read('protocol-contract.js'), main = read('ws-protocol-main.js'), canvas = read('native-canvas.js');
const lines = s => s.split('\n').map(x => x.trim()).filter(x => /^const (GAME_SCREENS|gameRoute)=/.test(x));
assert.strictEqual(lines(contract).length, 2, 'detector en protocol-contract.js');
assert.deepStrictEqual(lines(main), lines(contract), 'la copia de MAIN coincide con la del mundo aislado');
for (const [f, s] of [['native-canvas.js', canvas], ['ws-protocol-main.js', main]]) assert(!/\\\/\(?draw/.test(s), f + ': sin comprobaciones de ruta fuera del detector');
const ctx = { window: {}, Object, Set, String, Number, Array, Map }; vm.createContext(ctx); vm.runInContext(contract, ctx);
const route = ctx.window.GLTProtocolContract.gameRoute, sum = p => { const r = route(p); return r.kind + ':' + r.screen; };
// Reales: comprobadas en el sitio o en una partida. Sintéticas: solo estructura; no se afirma que existan.
const REAL = { '/draw': 'round:draw', '/es/draw': 'round:draw', '/lobby': 'other:lobby', '/es/lobby': 'other:lobby', '/pt/lobby': 'other:lobby', '/fr/lobby': 'other:lobby', '/de/lobby': 'other:lobby',
  '/de/start': 'other:start', '/fr/write': 'other:write', '/pt/waiting': 'other:waiting', '/en/draw': 'round:draw' };
const SYNTH = { '/': 'other:', '/draw/': 'round:draw', '/memory': 'round:memory', '/es/memory': 'round:memory', '/pt-BR/draw': 'round:draw', '/zh-CN/draw': 'round:draw', '/es': 'other:', '/es/': 'other:', '/book': 'other:book', '/es/book': 'other:book',
  '/es/reply': 'other:reply', '/rank': 'other:rank', '/mod': 'other:mod' };
const BAD = ['/es/es/draw', '/esx/draw', '/drawing', '/es/drawing', '/draw/x', '/es-/draw', '/e/draw', '/es-b/draw', '/es_ES/draw', '/1a/draw', '//draw', '/es//draw'];
for (const [p, want] of Object.entries({ ...REAL, ...SYNTH })) assert.strictEqual(sum(p), want, p);
for (const p of BAD) assert.strictEqual(route(p).kind, 'unknown', p + ' no es una ruta del juego');
for (const p of ['/es/es/draw', '/drawing', '/esx/draw']) assert.notStrictEqual(route(p).screen, 'draw', p + ' no habilita «Listo»');
assert.strictEqual(route('/pt-BR/draw').locale, 'pt-BR');
console.log('PASS rutas de página con y sin idioma');
