// Capas (experimental) · R2: el pintor en modo local entrega sus llamadas a un sumidero (opts.sink) que las captura en formato del
// protocolo sin transmitir nada. Pintor REAL (painter.js) en vm sobre @napi-rs/canvas, conducido con eventos de puntero.
// 1) E1-C: las 100 operaciones dibujadas con el pintor y capturadas = las 100 tramas que Gartic real recibió (sesión de laboratorio).
// 2) La captura convierte igual que el emisor real (ws-protocol-main.js) en 800×480: 300 casos aleatorios.
// 3) Grosor fijado al empezar, cancelación, fin por pérdida de foco, cambios de herramienta, lazo/relleno «sin conversión», deshacer.
// 4) Modo normal (con proxy) y capa de boceto (local sin sink): las mismas llamadas que con painter.js de 810e430.
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), assert = require('assert'), {execFileSync} = require('child_process');
const {pathToFileURL} = require('url');
const REPO = path.join(__dirname, '..'), L = path.join(REPO, 'Modulos', 'Lienzo');
const {createCanvas, ImageData} = require(path.join(__dirname, 'node_modules', '@napi-rs', 'canvas'));
const SESION = 'C:/GarticPhoneMod/research-tools/results/fidelity/real/capas-e1c-m2-20261106-140007';
let BASE = null; try { BASE = execFileSync('git', ['-C', REPO, 'show', '810e430:Modulos/Lienzo/painter.js'], { encoding: 'utf8' }); } catch {}
const sinId = v => { const w = JSON.parse(JSON.stringify(v)); w[1] = 0; return JSON.stringify(w); };
const abs = v => { const p = [[v[3], v[4]]]; for (let i = 5; i + 1 < v.length; i += 2) { const q = p[p.length - 1]; p.push([q[0] + v[i], q[1] + v[i + 1]]); } return p; };

function entorno(codigoPintor, W = 1516, H = 848) {
  const document = new EventTarget(), ctx = { document, ImageData, AbortController, EventTarget, Event, console, Math, JSON, Array, Number, Object, Uint8Array, Map, Set };
  ctx.window = ctx; vm.createContext(ctx); window_add(ctx);
  vm.runInContext(fs.readFileSync(path.join(L, 'size-policy.js'), 'utf8'), ctx); vm.runInContext(codigoPintor, ctx, { filename: 'painter.js' });
  const lienzo = () => { const c = createCanvas(W, H), el = new EventTarget(); Object.assign(el, { width: W, height: H, getContext: () => c.getContext('2d'), getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H }), setPointerCapture() {}, hasPointerCapture: () => false, releasePointerCapture() {} }); return el; };
  return { ctx, lienzo, Painter: ctx.GLTPainter, pol: ctx.GLTSizePolicy };
}
function window_add(ctx) { const w = new EventTarget(); ctx.addEventListener = w.addEventListener.bind(w); ctx.removeEventListener = w.removeEventListener.bind(w); ctx.dispatchEvent = w.dispatchEvent.bind(w); }
const ev = (type, x, y, o = {}) => Object.assign(new Event(type, { cancelable: true }), { clientX: x, clientY: y, offsetX: x, offsetY: y, pointerId: 1, pointerType: 'pen', button: 0, buttons: 1, pressure: .5, isPrimary: true, ...o });
function trazo(el, pts, { cancelar = false } = {}) { el.dispatchEvent(ev('pointerdown', ...pts[0])); for (const p of pts.slice(1)) el.dispatchEvent(ev('pointermove', ...p)); const u = pts[pts.length - 1]; el.dispatchEvent(ev(cancelar ? 'pointercancel' : 'pointerup', ...u, { buttons: 0, pressure: 0 })); }

(async () => {
  const {crearCaptura} = await import(pathToFileURL(path.join(REPO, 'Modulos/Lienzo/capas/nucleo/captura.mjs')).href);
  const actual = fs.readFileSync(path.join(L, 'painter.js'), 'utf8');

  // ---- 1. E1-C a través del pintor ----
  if (fs.existsSync(SESION + '/sesion.jsonl')) {
    const plan = JSON.parse(fs.readFileSync(SESION + '/plan-E1-C.json', 'utf8')), reales = fs.readFileSync(SESION + '/sesion.jsonl', 'utf8').split('\n').filter(Boolean).map(x => { try { return JSON.parse(x); } catch { return {}; } }).filter(x => x.dir === 'out' && x.code === 7 && x.d === 1).map(x => x.v);
    const E = entorno(actual), el = E.lienzo(), capt = [], cap = crearCaptura({ politica: E.pol, alEvento: e => capt.push(e) }), p = new E.Painter(el, { localOnly: true, transparent: true, sink: cap });
    let proxy = 0; E.ctx.GLTCanvasProxy = new Proxy({}, { get: () => () => { proxy++; } });
    for (const o of plan.ops) { const v = o.v; p.setColor(v[2][0]); p.setSize(v[2][1]); p.setOpacity(v[2][2] / 10);
      if (v[0] === 1) { p.setTool('brush'); trazo(el, abs(v)); } else { p.setShape(v[0]); trazo(el, [[v[3], v[4]], [v[5], v[6]]]); } }
    assert.strictEqual(capt.length, 100, 'cien operaciones capturadas');
    const malas = capt.map((e, k) => e.tipo === 'op' && sinId(e.v) === sinId(reales[k]) ? null : k).filter(k => k !== null);
    assert.deepStrictEqual(malas, [], 'operaciones distintas de Gartic real: ' + malas.join());
    assert.strictEqual(proxy, 0, 'el pintor local no tocó el proxy (nada transmitido)');
    assert.strictEqual(p.undoStack.length, 100, 'una entrada de historial del pintor por operación capturada');
    console.log('PASS E1-C dibujado con el pintor (sumidero) = las 100 tramas reales de Gartic; 0 llamadas al proxy');
  } else console.log('AVISO sin la sesión real de E1-C: se omite la equivalencia con Gartic');

  // ---- 2. Captura frente al emisor real (800×480, escala 1,7667, 300 casos) ----
  {
    class MouseEvent extends Event { constructor(t, o = {}) { super(t, o); this._r = o.relatedTarget ?? null; } get relatedTarget() { return this._r; } }
    class WS extends EventTarget { constructor() { super(); this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
    const document = new EventTarget(); document.createElement = () => new EventTarget();
    const c = { window: { WebSocket: WS }, location: { pathname: '/draw', search: '' }, document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout, setInterval: () => 0, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, performance };
    vm.createContext(c); for (const f of ['protocol-contract.js', 'protocol-channel.js', 'size-policy.js', 'ws-protocol-main.js']) vm.runInContext(fs.readFileSync(path.join(L, f), 'utf8'), c);
    const ch = c.window.GLTProtocolChannel, ws = new c.window.WebSocket('wss://garticphone.com/'); ch.command({ kind: 'space', w: 800, h: 480 });
    ws.dispatchEvent(Object.assign(new Event('message'), { data: '42[2,11,{"screen":5,"turnNum":1,"draw":[]}]' })); ch.command({ kind: 'enable', value: true });
    const capt = [], cap = crearCaptura({ espacio: { w: 800, h: 480 }, politica: c.window.GLTSizePolicy, alEvento: e => capt.push(e) });
    let s = 99; const r = () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9E3779B9 | 0) >>> 0) / 4294967296, pt = () => [r() * 820 - 10, r() * 500 - 10];
    for (let k = 0; k < 300; k++) {
      if (r() < .3) { const sh = { tool: 3 + Math.floor(r() * 5), points: [[r() * 800, r() * 480], [r() * 800, r() * 480]], color: r() < .5 ? '#a1b2c3' : 'zz', opacity: r() * 1.2, size: r() * 120 };
        ch.command({ kind: 'shape', ...sh, actionId: 1000 + k }); cap.record({ type: 'shape', ...sh }); }
      else { const tool = r() < .2 ? 'eraser' : 'brush', st = { tool, color: '#0f0f0f', opacity: r(), size: r() * 90 + .3, point: [r() * 800, r() * 480] }, mv = Array.from({ length: 1 + Math.floor(r() * 12) }, pt);
        ch.command({ kind: 'start', strokeId: 5000 + k, sourceStrokeId: 5000 + k, ...st }); ch.command({ kind: 'move', strokeId: 5000 + k, sourceStrokeId: 5000 + k, points: mv }); ch.command({ kind: 'end', strokeId: 5000 + k, sourceStrokeId: 5000 + k });
        const id = cap.beginStroke(st); cap.moveStroke(id, mv); cap.endStroke(id); } }
    // El emisor escribe con su ritmo: se esperan sus tramas (d:1 completo por consolidación, o d:1 + d:3).
    for (let i = 0; i < 400; i++) { await new Promise(res => setTimeout(res, 150)); const st = (() => { let x; const off = ch.on('status', v => { x = v; }); ch.query(); off(); return x; })(); if (!st.queued) break; }
    const fin = new Map(); for (const raw of ws.sent) { const p = JSON.parse(raw.slice(2))[2]; if (p.d === 1 || p.d === 3) fin.set(p.v[1], p.v); }
    const emitidas = [...fin.values()], cOps = capt.filter(e => e.tipo === 'op').map(e => e.v);
    assert.strictEqual(cOps.length, emitidas.length, `mismas operaciones: captura ${cOps.length}, emisor ${emitidas.length}`);
    const dif = cOps.map((v, k) => sinId(v) === sinId(emitidas[k]) ? null : k).filter(k => k !== null);
    assert.deepStrictEqual(dif, [], 'captura distinta del emisor en: ' + dif.slice(0, 5).join() + ' ' + (dif.length ? sinId(cOps[dif[0]]) + ' ≠ ' + sinId(emitidas[dif[0]]) : ''));
    console.log('PASS captura = emisor real en', cOps.length, 'operaciones aleatorias en 800×480 (coordenadas, grosor, opacidad, color, borrador, formas, puntos fuera del lienzo)');
  }

  // ---- 3. Comportamiento del pintor con sumidero ----
  {
    const E = entorno(actual), el = E.lienzo(), capt = [], cap = crearCaptura({ politica: E.pol, alEvento: e => capt.push(e) }), p = new E.Painter(el, { localOnly: true, transparent: true, sink: cap });
    p.setColor('#112233'); p.setSize(10); p.setOpacity(.6);
    el.dispatchEvent(ev('pointerdown', 100, 100)); el.dispatchEvent(ev('pointermove', 150, 120)); p.setSize(40); p.setColor('#FF0000'); el.dispatchEvent(ev('pointermove', 200, 160)); el.dispatchEvent(ev('pointerup', 200, 160, { buttons: 0, pressure: 0 }));
    trazo(el, [[300, 300], [350, 320]]);
    assert.deepStrictEqual([capt[0].v[2], capt[1].v[2]], [['#112233', 10, 6], ['#FF0000', 40, 6]], 'el grosor y el color se fijan al empezar; el cambio vale para el siguiente');
    trazo(el, [[400, 400], [450, 450]], { cancelar: true }); assert.strictEqual(capt.length, 2, 'trazo cancelado: sin operación');
    el.dispatchEvent(ev('pointerdown', 500, 500)); el.dispatchEvent(ev('pointermove', 520, 510)); E.ctx.dispatchEvent(new Event('blur'));
    assert.strictEqual(capt.length, 3, 'pérdida de foco: el trazo termina y se captura'); assert.deepStrictEqual(abs(capt[2].v), [[500, 500], [520, 510]], 'con lo dibujado hasta entonces');
    p.setTool('eraser'); p.setSize(25); trazo(el, [[600, 100], [650, 100]]); assert.deepStrictEqual(capt[3].v.slice(0, 3), [2, 0, 25], 'borrador');
    p.setShape(7); p.setColor('#00AA00'); p.setOpacity(.3); trazo(el, [[700, 200], [800, 300]]); assert.deepStrictEqual(capt[4].v, [7, 0, ['#00AA00', 25, 3], 700, 200, 800, 300], 'elipse rellena');
    p.setTool('lasso'); trazo(el, [[100, 600], [200, 600], [200, 700], [100, 700]]); assert.strictEqual(capt[5].tipo, 'sin-conversion', 'lazo: sin conversión (no publicable)');
    p.setTool('fill'); p.setColor('#123456'); p.setOpacity(1); el.dispatchEvent(ev('pointerdown', 1400, 800)); assert.strictEqual(capt[6]?.tipo, 'sin-conversion', 'relleno: sin conversión (no publicable)');
    p.undo(); p.redo(); assert.deepStrictEqual(capt.slice(7).map(e => e.tipo), ['deshacer', 'rehacer'], 'deshacer y rehacer llegan a la captura');
    assert.strictEqual(p.undoStack.length, capt.filter(e => e.tipo === 'op' || e.tipo === 'sin-conversion').length, 'historial del pintor alineado con la captura');
    console.log('PASS pintor con sumidero: grosor fijado al empezar, cancelación, fin por foco, borrador, forma, lazo/relleno sin conversión, deshacer/rehacer');
  }

  // ---- 4. Modo normal y capa de boceto: mismas llamadas que 810e430 ----
  if (BASE) {
    const guion = (codigo, opts) => { const E = entorno(codigo), el = E.lienzo(), log = []; let n = 0;
      E.ctx.GLTCanvasProxy = { beginStroke: a => { log.push(['begin', a]); return ++n; }, moveStroke: (...a) => log.push(['move', ...a]), endStroke: (...a) => log.push(['end', ...a]), record: a => log.push(['record', a.type === 'fill' ? { ...a, runs: a.runs.length } : a]), stagePixelChange: c => log.push(['pixel', c.empty ? 'vacío' : [c.x, c.y, c.before.width, c.before.height]]) };
      const p = new E.Painter(el, opts); p.setColor('#334455'); p.setSize(12); trazo(el, [[50, 50], [120, 80], [200, 60]]); p.setSize(30); trazo(el, [[300, 300], [301, 300]]);
      trazo(el, [[400, 400], [450, 450]], { cancelar: true }); p.setTool('eraser'); trazo(el, [[60, 60], [190, 70]]); p.setShape(4); trazo(el, [[500, 100], [700, 300]]);
      p.setTool('fill'); el.dispatchEvent(ev('pointerdown', 900, 700)); p.undo(); p.redo(); p.clear(); return JSON.stringify(log); };
    assert.strictEqual(guion(actual, {}), guion(BASE, {}), 'modo normal: llamadas al proxy idénticas a 810e430');
    assert.strictEqual(guion(actual, { localOnly: true, transparent: true }), guion(BASE, { localOnly: true, transparent: true }), 'capa de boceto: idéntica a 810e430');
    assert.strictEqual(guion(actual, { localOnly: true, transparent: true }), '[]', 'capa de boceto: no informa a nadie');
    assert.strictEqual(guion(actual, { sink: { beginStroke() { throw Error('el sink no debe usarse sin localOnly'); } } }), guion(BASE, {}), 'sink sin localOnly se ignora (modo normal intacto)');
    console.log('PASS modo normal y capa de boceto: llamadas idénticas a 810e430; sink sin localOnly ignorado');
  } else console.log('AVISO sin git: se omite la comparación con 810e430');
  console.log('OK capas-r2-regression');
})().catch(e => { console.error(e); process.exit(1); });
