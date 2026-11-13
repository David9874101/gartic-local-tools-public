'use strict';
// Laboratorio de microparches · camino completo hasta el socket SIN emisor nuevo: la orden que construye microlab.js (extraída del
// fuente), el adaptador y el canal reales y el emisor real (ws-protocol-main.js) con un WebSocket simulado. Comprueba que salen
// exactamente las 8 tramas 42[2,7,{t,d:1,v:[6,id,[color,1,10],x0,y0,x1,y1]}] del plan, en orden y sin nada más (ni READY ni 15),
// que el reloj sale del ajuste 18 y de la llegada a /draw, y que lo enviado queda en el registro del turno (el lienzo deja de estar vacío).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { loadProtocolMain } = require('./lib/protocol-channel.cjs');
const L = path.join(__dirname, '..', 'Modulos', 'Lienzo');
class Socket extends EventTarget { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
const location = { pathname: '/lobby', search: '', origin: 'https://garticphone.com' };
const context = { window: { WebSocket: Socket }, location, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, performance, setInterval: () => 0, queueMicrotask };
vm.createContext(context); const iso = loadProtocolMain(context);
for (const f of ['protocol-adapter.js', 'capas/capas-nucleo.js', 'microlab/microlab-nucleo.js']) vm.runInContext(fs.readFileSync(path.join(L, f), 'utf8'), context);
const W = context.window, P = W.GLTStrokeProtocol, M = W.GLTMicrolabNucleo;
const src = fs.readFileSync(path.join(L, 'microlab/microlab.js'), 'utf8');
const trozo = k => { const m = new RegExp('\\b' + k + ':(\\(?[a-z,]*\\)?=>[^\\n]*?),\\n').exec(src); assert.ok(m, k + ' en microlab.js'); return m[1]; };
const ordenesSrc = /\n const (ordenesDe=\(v,ref\)=>[^\n]*);\n/.exec(src); assert.ok(ordenesSrc, 'ordenesDe en microlab.js');
const enviar = vm.runInContext('((P,refs)=>{let usado=false;const ' + ordenesSrc[1] + ';return ' + trozo('enviar') + '})', context)(() => P, new Set()), cancelar = vm.runInContext('(P=>' + trozo('cancelar') + ')', context)(() => P);
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('PASS ' + n); };
(async () => {
  const ws = new W.WebSocket('wss://server01.garticphone.com/socket.io/?EIO=3&transport=websocket');
  const entra = d => ws.dispatchEvent(Object.assign(new Event('message'), { data: d }));
  ws.send('42[2,18,{"speed":1}]');
  entra('42[2,11,{"screen":5,"turnNum":0,"draw":[],"background":[]}]'); location.pathname = '/draw'; location.search = '?1';
  P.enable(true); P.setSpace(1516, 848, 1516, 848);
  const hechos = () => { W.GLTProtocolChannel.query(); const s = P.status(), tl = P.turnLog(), N = W.GLTCapasNucleo;
    const rh = { reloj: s.reloj, turn: s.turn, ronda: s.roundsEnded, ahora: performance.now(), duracion: N.duracionTurno({ speed: s.reloj.speed, pantalla: 'dibujo', turnNum: s.turn }) };
    return { origen: location.origin, pantalla: 'draw', turn: s.turn, ronda: s.roundsEnded, roundContext: s.roundContext, observed: s.observed, enabled: s.enabled, socketOpen: s.socketOpen, openSockets: s.openSockets, queued: s.queued, resync: s.resync?.state,
      oculta: false, space: { w: s.space.w, h: s.space.h, scale: s.space.scale }, modo: { secreto: false, referencia: false, base: tl?.base ? { background: tl.base.background.length, marks: tl.base.marks, floor: tl.base.floor } : null },
      lista: tl ? { turn: tl.turn, items: tl.items.length, overflow: tl.overflow, base: !!tl.base } : null, pixeles: { revisados: 1, conTinta: 0 }, capasActivas: false, declaracion: { privada: true, normal: true }, usado: false, enCurso: false, relojHechos: rh, reloj: M.reloj(rh) }; };
  await t('preflight con hechos del emisor real: todas las guardas pasan (speed 1 por ajuste 18, 300 s)', () => { const g = M.guardas(hechos()); assert.strictEqual(g.ok, true, g.motivo); const r = g.guardas.find(x => x.id === 'tiempo').valores; assert.deepStrictEqual([r.speed, r.speedFuente, r.duracionMs], [1, 'ajuste 18 enviado', 300000]); });
  const marca = ws.sent.length; let ref = 9000000;
  const r = JSON.parse(JSON.stringify(await M.transmitir({ hechos, enviar, cancelar, suscribir: fn => W.GLTProtocolChannel.on('dispatch', fn), referencia: () => ref++, ahora: () => performance.now(), esperar: ms => new Promise(x => setTimeout(x, ms)) })));
  const tramas = ws.sent.slice(marca);
  await t('8/8 escritas por el emisor existente en menos de 12 s', () => { assert.strictEqual(r.ok, true, r.motivo); assert.strictEqual(r.ops.length, 8); assert.ok(r.msTotal < 12000, r.msTotal); });
  await t('las tramas son exactamente las 8 formas del plan, en orden, con los ids que registra el laboratorio', () => {
    assert.strictEqual(tramas.length, 8, tramas.join('\n')); const p = tramas.map(x => { assert.ok(x.startsWith('42[2,7,')); return JSON.parse(x.slice(2))[2]; });
    assert.ok(p.every(x => x.t === 0 && x.d === 1)); assert.deepStrictEqual(p.map(x => [x.v[0], ...x.v.slice(2)]), JSON.parse(JSON.stringify(M.PLAN.map(q => [6, [q[0], 1, 10], ...q.slice(1)]))));
    assert.deepStrictEqual(p.map(x => x.v[1]), r.ops.map(o => o.id)); });
  await t('ninguna trama de READY (15) ni otra fabricada', () => assert.ok(!ws.sent.some(x => /^42\[2,15,/.test(x))));
  await t('capas:true: no entran en la resincronización automática', () => { W.GLTProtocolChannel.query(); assert.strictEqual(P.status().resync.intended, 0); });
  await t('después del envío el turno ya no está vacío (8 operaciones en el registro)', () => { const g = M.guardas({ ...hechos(), usado: false }); assert.strictEqual(g.bloqueo, 'vacio'); assert.strictEqual(P.turnLog().items.length, 8); });
  await t('una referencia ya usada se rechaza en el emisor (no hay segundo envío con las mismas)', () => { const n = ws.sent.length; enviar(M.vector(M.PLAN[0]), 9000000); return new Promise(x => setTimeout(x, 300)).then(() => assert.strictEqual(ws.sent.length, n)); });
  // Plan externo (2026-11-12): un pincel sale como UN d:1 completo (inicio + puntos + fin unidos por el emisor), con capas:true.
  await t('pincel del plan externo: una sola trama d:1 con todos los puntos, sin d:3 ni READY', async () => {
    const antes = ws.sent.length, v = [1, 0, ['#123456', 8, 7], 100, 100, 5, 0, 5, 5, -3, 2], ref = 9100001; let escritas = 0;
    const off = W.GLTProtocolChannel.on('dispatch', d => { if ((d.actionId ?? d.sourceStrokeId) === ref && d.stage === 'written') escritas++; });
    assert.strictEqual(enviar(v, ref), true); await new Promise(r => setTimeout(r, 600)); off();
    const tr = ws.sent.slice(antes).map(x => { try { return JSON.parse(String(x).slice(2)); } catch { return null; } }).filter(a => a && a[1] === 7);
    assert.strictEqual(tr.length, 1, JSON.stringify(tr)); assert.strictEqual(tr[0][2].d, 1); assert.strictEqual(JSON.stringify([tr[0][2].v[0], ...tr[0][2].v.slice(2)]), JSON.stringify([v[0], ...v.slice(2)])); assert.strictEqual(escritas, 1);
    assert.ok(!ws.sent.some(x => /^42\[2,15,/.test(String(x)))); });
  await t('plan externo: validación completa (rechaza borradores, decimales, fuera del lienzo y desplazamientos nulos)', () => {
    const ok = M.planExterno('p', [[1, 0, ['#000000', 3, 10], 10, 10, 5, 5], [6, 0, ['#FFFFFF', 1, 10], 0, 0, 1, 1]]); assert.strictEqual(ok.ok, true); assert.strictEqual(ok.plan.id, 'externo'); assert.strictEqual(ok.plan.ops.length, 2);
    for (const mal of [[[2, 0, 8, 10, 10, 5, 5]], [[1, 0, ['#000000', 3, 10], 10.5, 10, 5, 5]], [[1, 0, ['#000000', 3, 10], 10, 10, 5000, 5]], [[1, 0, ['#000000', 3, 10], 10, 10, 0, 0]], [[6, 0, ['#ffffff', 1, 10], 0, 0, 1, 1]], [[6, 0, ['#FFFFFF', 1, 11], 0, 0, 1, 1]], [[6, 5, ['#FFFFFF', 1, 10], 0, 0, 1, 1]], [[8, 0, ['#FFFFFF', 1, 10], 0, 0, 1, 1]], []])
      assert.strictEqual(M.planExterno('p', mal).ok, false, JSON.stringify(mal)); });
  console.log(`OK microlab-emisor-regression ${ok}/9`);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
