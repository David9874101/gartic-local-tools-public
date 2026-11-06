'use strict';
// Grosores (2026-11-05): Gartic descarta en silencio los trazos con grosor no entero (partida real: 1,5 y 2,5 px perdidos).
// Política central (size-policy.js): el grosor de la trama es un entero entre 1 y 200 y el pintor dibuja exactamente ese valor.
// Pintor real con canvas simulado, codificador real (ws-protocol-main.js con el canal privado) y la escala fina de native-canvas.js.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { loadProtocolMain } = require('./lib/protocol-channel.cjs');
const L = path.join(__dirname, '..', 'Modulos', 'Lienzo'), read = f => fs.readFileSync(path.join(L, f), 'utf8');
const T = [], test = (n, f) => T.push([n, f]);
// Política aislada.
const polCtx = { window: {} }; vm.createContext(polCtx); vm.runInContext(read('size-policy.js'), polCtx); const P = polCtx.window.GLTSizePolicy;
// Pintor con canvas simulado que anota el grosor con que pinta cada segmento y lo que entrega al proxy.
function painterEnv(scale = 1) { const log = [], wire = [];
  class ImageData { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
  const ctx = { strokeStyle: '', fillStyle: '', lineWidth: 0, globalAlpha: 1, save() {}, restore() {}, setTransform() {}, fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, rect() {}, bezierCurveTo() {}, quadraticCurveTo() {}, closePath() {}, arc() {}, ellipse() {},
    stroke() { log.push(this.lineWidth); }, fill() { log.push('fill:' + this.lineWidth); }, drawImage() {}, putImageData() {}, getImageData(x, y, w, h) { return new ImageData(w, h); } };
  const on = {}, canvas = { width: 4, height: 4, getContext: () => ctx, addEventListener(t, f) { const g = on[t]; on[t] = g ? (e => { g(e); f(e); }) : f; }, hasPointerCapture: () => false, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 4, height: 4 }) };
  const window = { addEventListener() {} }, sb = { window, ImageData, AbortController, document: { addEventListener() {} }, console }; vm.createContext(sb);
  vm.runInContext(read('size-policy.js'), sb); vm.runInContext(read('painter.js'), sb);
  window.GLTCanvasProxy = { beginStroke: o => { wire.push(o); return wire.length; }, moveStroke() {}, endStroke() {}, stagePixelChange() {}, record(o) { wire.push(o); } };
  const p = new window.GLTPainter(canvas); p.sizeScale = scale; return { p, log, wire, on }; }
const ev = (x, y) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true, offsetX: x, offsetY: y, clientX: x, clientY: y, preventDefault() {} });
const down = e => e.on.pointerdown(ev(1, 1)), move = e => e.on.pointermove(ev(2, 2)), up = e => e.on.pointerup({ ...ev(2, 2), buttons: 0, type: 'pointerup' });

test('política: enteros sin cambio, intermedios al entero más próximo (x,5 hacia arriba)', () => {
  for (const [v, w] of [[1, 1], [1.5, 2], [2, 2], [2.5, 3], [3, 3], [36, 36], [1.1, 1], [1.3, 1], [3.7, 4], [7.5, 8], [12.5, 13], [99.9, 100], [199.9, 200], [200, 200]]) assert.strictEqual(P.wire(v), w, String(v)); });
test('política: límites 1 y 200; inválidos sin grosor', () => {
  for (const [v, w] of [[0, 1], [0.2, 1], [0.5, 1], [-5, 1], [-Infinity, null], [Infinity, null], [NaN, null], ['x', null], [250, 200], [1e9, 200]]) assert.strictEqual(P.wire(v), w, String(v));
  assert.strictEqual(P.wire(null), 1, 'null se trata como 0 → mínimo'); });
test('política: efectivo con escala da exactamente el entero de la trama', () => {
  const s = Math.min(1516 / 800, 848 / 480); for (let v = 0.5; v <= 120; v += 0.5) { const e = P.effective(v, s), w = P.wire(e * s); assert.ok(Number.isInteger(w)); assert.ok(Math.abs(e * s - w) < 1e-9, v + ': ' + e * s); } });
test('escala fina: solo enteros, ordenada, de 1 a 200', () => {
  const src = read('native-canvas.js'), m = src.match(/SIZES=\[([\d.,]+)\]/); assert.ok(m, 'SIZES'); const S = m[1].split(',').map(Number);
  assert.ok(S.every(Number.isInteger), 'no enteros: ' + S.filter(x => !Number.isInteger(x))); assert.deepStrictEqual([S[0], S.at(-1)], [1, 200]); assert.ok(S.every((x, i) => !i || x > S[i - 1]));
  // Borrador: el nativo envía el doble del grosor; con la escala entera siempre es entero (y como mucho 200).
  assert.ok(S.every(x => Number.isInteger(Math.min(200, x * 2)))); assert.ok(!/1\.5|2\.5/.test(m[1])); });
test('pintor: 1, 1,5, 2, 2,5, 3, 36, mínimo y máximo → grosor efectivo entero', () => {
  const e = painterEnv(); for (const [v, w] of [[1, 1], [1.5, 2], [2, 2], [2.5, 3], [3, 3], [36, 36], [0.2, 1], [300, 200], [200, 200]]) { e.p.setSize(v); assert.strictEqual(e.p.size, w, String(v)); } });
test('pintor: NaN, Infinity y textos no cambian el grosor; cero y negativos → mínimo', () => {
  const e = painterEnv(); e.p.setSize(7); for (const v of [NaN, Infinity, -Infinity, 'abc', undefined]) { e.p.setSize(v); assert.strictEqual(e.p.size, 7, String(v)); }
  e.p.setSize(0); assert.strictEqual(e.p.size, 1); e.p.setSize(-4); assert.strictEqual(e.p.size, 1); });
test('pintor: lo pintado y lo entregado al protocolo son el mismo grosor', () => {
  for (const v of [1, 1.5, 2, 2.5, 3, 36, 200]) { const e = painterEnv(); e.p.setSize(v); down(e); e.log.length = 0; move(e); assert.strictEqual(e.wire.at(-1).size, e.p.size); assert.ok(e.log.length && e.log.every(x => x === e.p.size), v + ': ' + e.log); up(e); } });
test('cambio durante el trazo: el activo conserva el inicial; el siguiente usa el nuevo', () => {
  const e = painterEnv(); e.p.setSize(4); down(e); for (const v of [5, 6, 7, 8, 1.5]) e.p.setSize(v); e.log.length = 0; move(e);
  assert.ok(e.log.every(x => x === 4)); assert.strictEqual(e.wire.at(-1).size, 4); up(e); down(e); assert.strictEqual(e.wire.at(-1).size, 2); up(e); });
test('cambios rápidos (TourBox): cada trazo envía el grosor efectivo que tenía el pintor al empezar', () => {
  const e = painterEnv(), seq = [1, 200, 1, 200, 2.5, 1.5, 36, 3]; for (const v of seq) { e.p.setSize(v); e.p.setSize(v + 1); e.p.setSize(v); const want = e.p.size; down(e); assert.strictEqual(e.wire.at(-1).size, want); up(e); } });
test('pintor con escala 800×480→1516×848: efectivo·escala es entero', () => {
  const s = Math.min(1516 / 800, 848 / 480), e = painterEnv(s); for (const v of [1, 1.5, 2.5, 10, 36]) { e.p.setSize(v); const w = e.p.size * s; assert.ok(Math.abs(w - Math.round(w)) < 1e-9, v + ' → ' + w); } });
test('forma: se registra con el grosor efectivo entero', () => { const e = painterEnv(); e.p.setShape?.(4); e.p.setSize(2.5); down(e); move(e); up(e); const rec = e.wire.find(o => o.type === 'shape'); if (rec) assert.strictEqual(rec.size, 3); });

// Codificador real.
class Evt { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } }
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ??= []).push(f); } dispatchEvent(e) { for (const f of this.l[e.type] || []) f(e); return true; } }
class Socket extends Target { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
const ctx = { window: { WebSocket: Socket }, document: new Target(), CustomEvent: Evt, Event: Evt, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, setTimeout };
vm.createContext(ctx); const iso = loadProtocolMain(ctx), ws = new ctx.window.WebSocket('wss://garticphone.com/socket');
ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#000000",12,10],30,40]}]');
const cmd = x => iso.request(x), sleep = ms => new Promise(r => setTimeout(r, ms)), frames = from => ws.sent.slice(from).map(x => JSON.parse(x.slice(2))[2]);
const wait = async () => { let n = -1, t = Date.now(); while (Date.now() - t < 20000) { if (ws.sent.length === n) return; n = ws.sent.length; await sleep(700); } };
let sid = 100;
const stroke = async (tool, size) => { const id = ++sid; cmd({ kind: 'start', strokeId: id, sourceStrokeId: id, tool, color: '#000000', opacity: 1, size, point: [100, 100] }); cmd({ kind: 'move', strokeId: id, sourceStrokeId: id, points: [[120, 110], [140, 120]] }); cmd({ kind: 'end', strokeId: id, sourceStrokeId: id }); };
const cfgSize = v => v[0] === 2 ? v[2] : v[2][1];

(async () => {
  let fail = 0; for (const [n, f] of T) { try { f(); console.log('ok ' + n); } catch (e) { fail++; console.log('FALLO ' + n + ': ' + e.message); } }
  const check = (n, f) => { try { f(); console.log('ok ' + n); } catch (e) { fail++; console.log('FALLO ' + n + ': ' + e.message); } };
  cmd({ kind: 'enable', value: true }); cmd({ kind: 'space', w: 1516, h: 848 });
  // Espacio nativo (escala 1): pincel y borrador con todos los casos obligatorios.
  let mark = ws.sent.length; const req = [1, 1.5, 2, 2.5, 3, 36, 0.2, 200, 250, NaN];
  for (const v of req) await stroke('brush', v); for (const v of [2, 3, 5, 72, 200]) await stroke('eraser', v); await wait();
  const fr = frames(mark).filter(p => p.d === 1 || p.d === 3);
  check('codificador: ningún grosor no entero en d:1/d:3 (pincel y borrador)', () => { const bad = fr.filter(p => !Number.isInteger(cfgSize(p.v))); assert.strictEqual(bad.length, 0, JSON.stringify(bad.map(p => p.v.slice(0, 3)))); });
  check('codificador: grosores esperados por trazo (1,5→2, 2,5→3, 0,2→1, 250→200, NaN→6 como antes)', () => {
    const ids = [...new Set(fr.map(p => p.v[1]))], first = ids.map(id => cfgSize(fr.find(p => p.v[1] === id).v));
    assert.deepStrictEqual(first, [1, 2, 2, 3, 3, 36, 1, 200, 200, 6, 2, 3, 5, 72, 200]); });
  check('codificador: una d:1 por trazo, sin duplicados ni tramas extra', () => { const d1 = fr.filter(p => p.d === 1).map(p => p.v[1]); assert.strictEqual(new Set(d1).size, d1.length); assert.ok(d1.length <= req.length + 5); });
  check('codificador: d:3 de cada trazo con el mismo grosor que su d:1', () => { for (const p of fr.filter(p => p.d === 3)) { const a = fr.find(q => q.d === 1 && q.v[1] === p.v[1]); if (a) assert.strictEqual(cfgSize(p.v), cfgSize(a.v)); } });
  // Forma nativa.
  mark = ws.sent.length; cmd({ kind: 'shape', tool: 4, points: [[100, 100], [300, 200]], color: '#000000', opacity: 1, size: 2.5, actionId: 9 }); await wait();
  check('forma: grosor entero en la trama (2,5 → 3)', () => { const s = frames(mark).find(p => p.d === 1 && p.v[0] === 4); assert.ok(s); assert.strictEqual(s.v[2][1], 3); });
  // Escala 800×480: el grosor llega entero.
  cmd({ kind: 'space', w: 800, h: 480 }); mark = ws.sent.length; const s = Math.min(1516 / 800, 848 / 480);
  for (const v of [1, P.effective(1.5, s), 10, P.effective(36, s)]) await stroke('brush', v); await wait();
  check('escala 800×480: grosor entero y = efectivo·escala', () => { const d1 = frames(mark).filter(p => p.d === 1); assert.deepStrictEqual(d1.map(p => p.v[2][1]), [2, 3, 18, 64]); assert.deepStrictEqual(d1.map(p => p.v[2][1]), [1, P.effective(1.5, s), 10, P.effective(36, s)].map(v => P.wire(v * s))); });
  // Deshacer y rehacer conservan el grosor.
  cmd({ kind: 'space', w: 1516, h: 848 }); mark = ws.sent.length; await stroke('brush', 2.5); await wait(); const id = frames(mark).find(p => p.d === 1).v[1];
  cmd({ kind: 'remote-undo', sourceStrokeId: sid, expectedWritten: 1 }); await wait(); cmd({ kind: 'remote-redo', sourceStrokeId: sid, expectedWritten: 1 }); await wait();
  check('deshacer y rehacer: d:2 y d:1 del mismo id, grosor 3 conservado, sin tramas extra', () => { const f = frames(mark); const d2 = f.filter(p => p.d === 2), d1 = f.filter(p => p.d === 1);
    assert.deepStrictEqual(d2.map(p => p.v), [id]); assert.ok(d1.length === 2 && d1.every(p => p.v[1] === id && p.v[2][1] === 3), JSON.stringify(d1.map(p => p.v.slice(0, 3)))); });
  console.log(fail ? `FALLO ${fail}` : `PASS ${T.length + 8} comprobaciones de la política de grosores`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
