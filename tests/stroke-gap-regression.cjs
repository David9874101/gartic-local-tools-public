'use strict';
const { loadProtocolMain } = require('./lib/protocol-channel.cjs');
// D3: la separación entre muestras no corta un trazo: lo pintado y lo enviado conservan los mismos puntos.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
class Evt { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; this.data = opts.data; } }
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ??= []).push(f); } dispatchEvent(e) { for (const f of this.l[e.type] || []) f(e); return true; } }
class Socket extends Target { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(data) { this.sent.push(data); } }
const doc = new Target();
const context = { window: { WebSocket: Socket }, document: doc, CustomEvent: Evt, Event: Evt, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, setTimeout, setInterval: () => 0, clearTimeout, location: { pathname: '/draw', search: '?1' } };
context.globalThis = context; context.window.location = context.location; context.window.setTimeout = setTimeout;
vm.createContext(context);
const iso = loadProtocolMain(context), ws = new context.window.WebSocket('wss://garticphone.com/socket');
ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#000000",5,10],30,40]}]');
const cmd = x => iso.command(x), wait = ms => new Promise(r => setTimeout(r, ms)), frames = from => ws.sent.slice(from).map(x => JSON.parse(x.slice(2))[2]).filter(p => p && p.v);
const end = v => { let x = v[3], y = v[4]; for (let i = 5; i + 1 < v.length; i += 2) { x += v[i]; y += v[i + 1]; } return [x, y]; };
// Pintor: un puntero sin botón pulsado significa que el trazo ya terminó, aunque no llegara pointerup.
function painterEnv() { const on = {}, log = []; class ImageData { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
  const ctx = { save() {}, restore() {}, setTransform() {}, fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo(x, y) { log.push([x, y]); }, stroke() {}, arc() {}, fill() {}, putImageData() {}, getImageData(x, y, w, h) { const o = new ImageData(w, h); o.data[0] = this.n = (this.n || 0) + 1; return o; } };
  const canvas = { width: 800, height: 480, getContext: () => ctx, addEventListener(t, f) { const g = on[t]; on[t] = g ? (e => { g(e); f(e); }) : f; }, hasPointerCapture: () => false, setPointerCapture() {}, releasePointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 480 }) };
  const w = { addEventListener() {} }, sb = { window: w, ImageData, AbortController, document: { addEventListener() {} }, console }; vm.createContext(sb); vm.runInContext((fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/size-policy.js'),'utf8')+'\n;'+fs.readFileSync(path.join(__dirname, '../Modulos/Lienzo/painter.js'), 'utf8')), sb);
  const wire = []; w.GLTCanvasProxy = { beginStroke: o => { wire.push(['start']); return 1; }, moveStroke: (i, p) => wire.push(['move', ...p]), endStroke: () => wire.push(['end']), stagePixelChange() {}, record() {} };
  const p = new w.GLTPainter(canvas), ev = (x, y, buttons = 1) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons, isPrimary: true, offsetX: x, offsetY: y, clientX: x, clientY: y, preventDefault() {} }); return { p, on, ev, log, wire }; }
(async () => { let bad = 0; const t = async (n, f) => { try { await f(); console.log('  ok   ' + n); } catch (e) { bad++; console.log('  FALLO ' + n + ' · ' + String(e.message).split('\n')[0]); } };
  cmd({ kind: 'space', w: 1516, h: 848, gameW: 1516, gameH: 848 }); cmd({ kind: 'enable', value: true });
  const send = async (id, pts) => { const m = ws.sent.length; cmd({ kind: 'start', strokeId: id, sourceStrokeId: id, tool: 'brush', color: '#171717', opacity: 1, size: 6, point: pts[0] }); for (const q of pts.slice(1)) cmd({ kind: 'move', strokeId: id, sourceStrokeId: id, points: [q] }); cmd({ kind: 'end', strokeId: id, sourceStrokeId: id }); await wait(500); return frames(m).at(-1).v; };
  await t('salto de 111 px: el trazo llega a su final', async () => assert.deepStrictEqual(end(await send(10, [[100, 100], [211, 100], [300, 100]])), [300, 100]));
  await t('salto de 700 px en diagonal', async () => assert.deepStrictEqual(end(await send(11, [[50, 50], [550, 450], [600, 470]])), [600, 470]));
  await t('varios saltos seguidos conservan todos los puntos', async () => { const v = await send(12, [[100, 100], [300, 100], [300, 300], [100, 300]]); assert.strictEqual((v.length - 3) / 2, 4); });
  await t('trazo denso sin cambios', async () => { const P = []; for (let i = 0; i < 40; i++) P.push([100 + i * 5, 200]); const v = await send(13, P); assert.strictEqual((v.length - 3) / 2, 40); });
  await t('el registro de integridad no cuenta rechazos', async () => assert.strictEqual(iso.status?.()?.strokeIntegrity?.rejectedSegments ?? 0, 0));
  await t('puntero sin botón: el trazo se cierra y el punto no se dibuja ni se envía', async () => { const e = painterEnv(); e.on.pointerdown(e.ev(10, 10)); e.on.pointermove(e.ev(20, 10)); const n = e.log.length; e.on.pointermove(e.ev(700, 400, 0)); assert.strictEqual(e.p.active, null); assert.strictEqual(e.log.length, n); assert.deepStrictEqual(e.wire.at(-1), ['end']); assert(!JSON.stringify(e.wire).includes('700')); });
  await t('con botón pulsado el salto se dibuja y se envía', async () => { const e = painterEnv(); e.on.pointerdown(e.ev(10, 10)); e.on.pointermove(e.ev(700, 400)); assert.notStrictEqual(e.p.active, null); assert(JSON.stringify(e.wire).includes('700')); });
  console.log(bad ? `${bad} fallos` : 'correctas'); process.exit(bad ? 1 : 0); })();
