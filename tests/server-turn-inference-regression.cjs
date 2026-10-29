'use strict';
// Regresión v4.6.24: activación sin punto nativo de calibración.
// El cliente de Gartic emite 42[2,7,{t:turnNum,d,v}] solo si r.current==turnNum, y turnNum llega del servidor por el
// mismo evento (42[2,<código>,{…turnNum…}]). GLT aprende canal y turno de esos mensajes entrantes; no fabrica nada.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
class Evt { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; this.data = opts.data; } }
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ??= []).push(f); } dispatchEvent(e) { for (const f of this.l[e.type] || []) f(e); return true; } }
class Socket extends Target { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
const doc = new Target();
const context = { window: { WebSocket: Socket }, document: doc, CustomEvent: Evt, Event: Evt, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, setTimeout };
vm.createContext(context);
vm.runInContext(fs.readFileSync(__dirname + '/../Modulos/Lienzo/ws-protocol-main.js', 'utf8'), context);
let status = null; doc.addEventListener('glt:protocol-status', e => status = e.detail);
const cmd = x => { let ok = null; const id = Math.random(); doc.addEventListener('glt:protocol-result', e => { if (e.detail?.requestId === id) ok = e.detail.ok; }); doc.dispatchEvent(new Evt('glt:protocol-command', { detail: { ...x, requestId: id } })); return ok; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ws = new context.window.WebSocket('wss://garticphone.com/socket.io/?EIO=4&transport=websocket');
const incoming = raw => ws.dispatchEvent(new Evt('message', { data: raw }));
const out = from => ws.sent.slice(from).map(x => JSON.parse(x.slice(2)));

(async () => {
  assert.strictEqual(cmd({ kind: 'enable', value: true }), false, 'sin estado del servidor ni trama nativa no se puede activar');
  incoming('42[2,11,{"screen":5,"turnNum":3,"users":[]}]');
  assert.strictEqual(status.serverTurn, 3); assert.strictEqual(status.inferred, true);
  assert.strictEqual(cmd({ kind: 'enable', value: true }), true, 'activación con canal y turno del servidor (sin punto nativo)');
  let mark = ws.sent.length;
  cmd({ kind: 'start', strokeId: 1, sourceStrokeId: 1, tool: 'brush', color: '#000000', opacity: 1, size: 6, point: [100, 100] });
  cmd({ kind: 'end', strokeId: 1, sourceStrokeId: 1 }); await wait(400);
  const [first] = out(mark);
  assert.deepStrictEqual(first.slice(0, 2), [2, 7], 'cabecera Socket.IO del cliente nativo (evento 2, código 7)');
  assert.strictEqual(first[2].t, 3, 'turno tomado del servidor');
  assert.ok(first[2].v[1] >= 100000, 'ids GLT fuera del rango del contador nativo');
  // Nueva ronda anunciada por el servidor: el turno cambia y el historial remoto del turno anterior se descarta.
  incoming('42[2,11,{"screen":5,"turnNum":4}]');
  assert.strictEqual(status.turn ?? status.serverTurn, 4);
  mark = ws.sent.length;
  cmd({ kind: 'remote-undo', sourceStrokeId: 1 }); await wait(150);
  assert.strictEqual(out(mark).length, 0, 'deshacer no alcanza trazos de la ronda anterior');
  cmd({ kind: 'start', strokeId: 2, sourceStrokeId: 2, tool: 'brush', color: '#000000', opacity: 1, size: 6, point: [50, 50] });
  cmd({ kind: 'end', strokeId: 2, sourceStrokeId: 2 }); await wait(400);
  assert.strictEqual(out(mark)[0][2].t, 4, 'los trazos nuevos usan el turno nuevo');
  // Una trama nativa real sigue siendo autoritativa.
  ws.send('42[2,7,{"t":4,"d":1,"v":[1,9,["#000000",12,10],10,10]}]');
  assert.strictEqual(status.inferred, false);
  console.log('PASS activación por estado del servidor (turno 3→4), sin trama nativa previa');
})().catch(e => { console.error(e); process.exit(1); });
