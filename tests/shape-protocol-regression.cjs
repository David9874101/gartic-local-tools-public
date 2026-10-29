'use strict';
// Regresión v4.6.24: formas nativas (bundle de Gartic: 3 línea, 4 rectángulo, 5 elipse, 6 rectángulo relleno, 7 elipse rellena).
// Formato del cliente: un único d:1 [tool,id,[color,grosor,alpha],x1,y1,x2,y2] al soltar.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
class Evt { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } }
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ??= []).push(f); } dispatchEvent(e) { for (const f of this.l[e.type] || []) f(e); return true; } }
class Socket extends Target { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
const doc = new Target();
const context = { window: { WebSocket: Socket }, document: doc, CustomEvent: Evt, Event: Evt, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, setTimeout };
vm.createContext(context);
vm.runInContext(fs.readFileSync(__dirname + '/../Modulos/Lienzo/ws-protocol-main.js', 'utf8'), context);
const ws = new context.window.WebSocket('wss://garticphone.com/socket');
ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#000000",12,10],30,40]}]');
const cmd = x => { let ok = null; const id = Math.random(); doc.addEventListener('glt:protocol-result', e => { if (e.detail?.requestId === id) ok = e.detail.ok; }); doc.dispatchEvent(new Evt('glt:protocol-command', { detail: { ...x, requestId: id } })); return ok; };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  cmd({ kind: 'enable', value: true });
  cmd({ kind: 'space', w: 1516, h: 848 });
  const mark = ws.sent.length;
  assert.strictEqual(cmd({ kind: 'shape', tool: 6, points: [[100, 120], [300, 400]], color: '#0050cd', opacity: 0.5, size: 12, actionId: 7 }), true);
  assert.strictEqual(cmd({ kind: 'shape', tool: 9, points: [[0, 0], [10, 10]], color: '#000000', opacity: 1, size: 4 }), false, 'herramienta fuera de 3–7 rechazada');
  await wait(300);
  const p = ws.sent.slice(mark).map(x => JSON.parse(x.slice(2))[2]);
  assert.strictEqual(p.length, 1); assert.strictEqual(p[0].d, 1);
  assert.deepStrictEqual([p[0].v[0], p[0].v[2], ...p[0].v.slice(3)], [6, ['#0050CD', 12, 5], 100, 120, 300, 400], 'formato nativo de forma');
  const m2 = ws.sent.length;
  cmd({ kind: 'remote-undo', actionId: 7 }); await wait(150); cmd({ kind: 'remote-redo', actionId: 7 }); await wait(200);
  const h = ws.sent.slice(m2).map(x => JSON.parse(x.slice(2))[2]);
  assert.deepStrictEqual(h.map(x => x.d), [2, 1]); assert.deepStrictEqual(h[1].v, p[0].v, 'rehacer reenvía la forma idéntica');
  console.log('PASS formas nativas: d:1 [tool,id,[color,grosor,alpha],x1,y1,x2,y2], deshacer y rehacer');
})().catch(e => { console.error(e); process.exit(1); });
