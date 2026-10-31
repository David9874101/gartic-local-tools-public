'use strict';
const { loadProtocolMain } = require('./lib/protocol-channel.cjs');
// Regresión v4.6.24: paridad con el protocolo nativo observado (REA_FINDINGS, sesión real sin GLT).
// 1) Rehacer = un solo d:1 idéntico al último d:3. 2) Sin d:3 final idéntico al anterior (nativo: 0 duplicados).
// 3) Un trazo cancelado no deja un trazo parcial remoto: se retira con d:2 sobre su id.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
class Evt { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; this.data = opts.data; } }
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ??= []).push(f); } dispatchEvent(e) { for (const f of this.l[e.type] || []) f(e); return true; } }
class Socket extends Target { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(data) { this.sent.push(data); } }
const doc = new Target();
const context = { window: { WebSocket: Socket }, document: doc, CustomEvent: Evt, Event: Evt, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, setTimeout };
vm.createContext(context);
const iso = loadProtocolMain(context);
const ws = new context.window.WebSocket('wss://garticphone.com/socket');
ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#000000",5,10],30,40]}]');
const cmd = x => iso.command(x);
const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = from => ws.sent.slice(from).map(x => JSON.parse(x.slice(2))[2]);
const brush = (id, x, y) => cmd({ kind: 'start', strokeId: id, sourceStrokeId: id, tool: 'brush', color: '#171717', opacity: 1, size: 6, point: [x, y] });

(async () => {
  cmd({ kind: 'enable', value: true });

  // 1+2: movimientos con pausa > 135 ms para forzar un flush periódico y luego soltar SIN puntos nuevos.
  let mark = ws.sent.length;
  brush(70, 100, 100);
  cmd({ kind: 'move', strokeId: 70, sourceStrokeId: 70, points: [[110, 100]] }); await wait(150);
  cmd({ kind: 'move', strokeId: 70, sourceStrokeId: 70, points: [[120, 100], [130, 110]] }); await wait(10);
  await wait(400);
  cmd({ kind: 'end', strokeId: 70, sourceStrokeId: 70 }); await wait(400);
  const stroke = frames(mark).filter(p => Array.isArray(p.v) && p.v[1] === frames(mark)[0].v[1]);
  const d3 = stroke.filter(p => p.d === 3);
  assert.ok(d3.length >= 1, 'al menos un d:3 periódico');
  for (let i = 1; i < d3.length; i++) assert.notDeepStrictEqual(d3[i].v, d3[i - 1].v, 'd:3 consecutivos idénticos (el nativo no los envía)');
  assert.strictEqual(d3.at(-1).v.length, 5 + 2 * 3, 'el último d:3 contiene los 3 movimientos acumulados');
  const lastV = d3.at(-1).v;

  mark = ws.sent.length;
  cmd({ kind: 'remote-undo', sourceStrokeId: 70 }); await wait(120);
  cmd({ kind: 'remote-redo', sourceStrokeId: 70 }); await wait(300);
  const hist = frames(mark);
  assert.deepStrictEqual(hist.map(p => p.d), [2, 1], 'deshacer = d:2; rehacer = un único d:1');
  assert.deepStrictEqual(hist[1].v, lastV, 'el d:1 de rehacer es idéntico al último d:3 (patrón nativo)');

  // 3: trazo cancelado tras escribirse su d:1 → d:2 sobre ese id y ningún d:3 posterior.
  mark = ws.sent.length;
  brush(71, 200, 200); await wait(200);
  cmd({ kind: 'move', strokeId: 71, sourceStrokeId: 71, points: [[210, 200]] });
  cmd({ kind: 'end', strokeId: 71, sourceStrokeId: 71, cancel: true }); await wait(500);
  const c = frames(mark), id = c[0].v[1];
  assert.strictEqual(c[0].d, 1);
  assert.deepStrictEqual(c.slice(1).map(p => p.d), [2], 'cancelar: solo un d:2 tras el d:1 escrito');
  assert.strictEqual(c[1].v, id, 'el d:2 retira exactamente el trazo cancelado');
  console.log('PASS paridad nativa: rehacer d:1 = último d:3, sin d:3 duplicados, cancelación sin trazo fantasma');
})().catch(e => { console.error(e); process.exit(1); });
