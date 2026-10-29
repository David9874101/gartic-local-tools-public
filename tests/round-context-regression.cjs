'use strict';
// Regresión v4.6.24 (P0-A): GLT debía poder transmitir desde la primera interacción de una ronda sin un punto nativo.
// Fallo real: el estado de la ronda puede no llegar como "42[2,…{turnNum}]" (p. ej. evento binario 451-[…]) y GLT se
// quedaba esperando una trama nativa. Fuentes legítimas: eventos Socket.IO 42/45n- con turnNum y la ruta /draw?N que
// el propio cliente fija como turnNum+1 (bundle: a.replace("/draw","/draw?"+(e.turnNum+1))).
const fs = require('fs'), vm = require('vm'), assert = require('assert');
class Evt { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; this.data = opts.data; } }
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ??= []).push(f); } dispatchEvent(e) { for (const f of this.l[e.type] || []) f(e); return true; } }
class Socket extends Target { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
function world(path, search) {
  const doc = new Target();
  const ctx = { window: { WebSocket: Socket }, document: doc, location: { pathname: path, search }, CustomEvent: Evt, Event: Evt, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, setTimeout };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../Modulos/Lienzo/ws-protocol-main.js', 'utf8'), ctx);
  let status = null; doc.addEventListener('glt:protocol-status', e => status = e.detail);
  const cmd = x => { let ok = null; const id = Math.random(); doc.addEventListener('glt:protocol-result', e => { if (e.detail?.requestId === id) ok = e.detail.ok; }); doc.dispatchEvent(new Evt('glt:protocol-command', { detail: { ...x, requestId: id } })); return ok; };
  const ws = new ctx.window.WebSocket('wss://garticphone.com/socket.io/?EIO=4&transport=websocket');
  return { ctx, ws, cmd, get status() { return status; }, incoming: raw => ws.dispatchEvent(new Evt('message', { data: raw })) };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function strokeTurn(w) {
  const mark = w.ws.sent.length;
  w.cmd({ kind: 'start', strokeId: 1, sourceStrokeId: 1, tool: 'brush', color: '#000000', opacity: 1, size: 6, point: [10, 10] });
  w.cmd({ kind: 'end', strokeId: 1, sourceStrokeId: 1 }); await wait(350);
  const f = w.ws.sent.slice(mark).map(x => JSON.parse(x.slice(2)));
  return f[0] ? { header: f[0].slice(0, 2), t: f[0][2].t } : null;
}
(async () => {
  // A) Estado de ronda como evento binario de Socket.IO (451-[…]) en vez de 42[…].
  const a = world('/lobby', '');
  a.incoming('40{"sid":"x"}'); a.incoming('451-[2,11,{"screen":5,"turnNum":2,"img":{"_placeholder":true,"num":0}}]');
  assert.strictEqual(a.status?.serverTurn, 2, 'turnNum de un evento binario 451-');
  assert.strictEqual(a.cmd({ kind: 'enable', value: true }), true);
  assert.deepStrictEqual(await strokeTurn(a), { header: [2, 7], t: 2 });
  // B) Sin ningún mensaje con turnNum (p. ej. llegó por long-polling antes de abrir el WebSocket): la ruta /draw?4 → turno 3.
  const b = world('/draw', '?4');
  b.incoming('40{"sid":"y"}'); b.incoming('42[2,5,{"ready":true}]');
  assert.strictEqual(b.cmd({ kind: 'enable', value: true }), true, 'activación con la ruta de la ronda y el socket del juego');
  assert.deepStrictEqual(await strokeTurn(b), { header: [2, 7], t: 3 });
  // C) Cambio de ronda solo por la ruta (SPA): /draw?6 → turno 5 en el siguiente envío.
  b.ctx.location.search = '?6';
  assert.strictEqual((await strokeTurn(b)).t, 5, 'el turno sigue la ruta de la ronda actual');
  // D) Fuera de una pantalla de dibujo y sin estado del servidor no se puede activar.
  const d = world('/lobby', ''); d.incoming('40{"sid":"z"}');
  assert.strictEqual(d.cmd({ kind: 'enable', value: true }), false, 'sin contexto de ronda no se transmite');
  console.log('PASS contexto de ronda: eventos 451-, ruta /draw?N y cambio de ronda sin trama nativa');
})().catch(e => { console.error(e); process.exit(1); });
