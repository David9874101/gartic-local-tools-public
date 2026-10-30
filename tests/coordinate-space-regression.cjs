'use strict';
// Regresión v4.6.24: proyección local → canvas de juego (1516×848, medido en el álbum).
// La escala debe ser UNIFORME (misma en x e y) y aplicarse también al grosor; antes x×1.895, y×1.767 y grosor ×1.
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
let status = null; doc.addEventListener('glt:protocol-status', e => status = e.detail);
const cmd = x => { let ok = null; const id = Math.random(); doc.addEventListener('glt:protocol-result', e => { if (e.detail?.requestId === id) ok = e.detail.ok; }); doc.dispatchEvent(new Evt('glt:protocol-command', { detail: { ...x, requestId: id } })); return ok; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = from => ws.sent.slice(from).map(x => JSON.parse(x.slice(2))[2]);
const abs = v => { let x = v[3], y = v[4]; const p = [[x, y]]; for (let i = 5; i + 1 < v.length; i += 2) { x += v[i]; y += v[i + 1]; p.push([x, y]); } return p; };

(async () => {
  cmd({ kind: 'enable', value: true });
  // Cuadrado local 200×200 centrado: en el juego debe seguir siendo un cuadrado (lados iguales).
  let mark = ws.sent.length;
  cmd({ kind: 'start', strokeId: 5, sourceStrokeId: 5, tool: 'brush', color: '#000000', opacity: 1, size: 10, point: [300, 140] });
  cmd({ kind: 'move', strokeId: 5, sourceStrokeId: 5, points: [[400, 140], [500, 140], [500, 240], [500, 340], [400, 340], [300, 340], [300, 240], [300, 140]] });
  cmd({ kind: 'end', strokeId: 5, sourceStrokeId: 5 }); await wait(500);
  // Último estado acumulado del trazo: d:3 final o, si el planificador fusionó el trazo en cola, un único d:1 completo.
  const last = frames(mark).filter(p => p.d === 3 || p.d === 1).at(-1).v;
  const pts = abs(last), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  assert.ok(Math.abs(w - h) <= 1, `cuadrado deformado en el juego: ${w}×${h}`);
  const s = status.space.scale;
  assert.ok(Math.abs(s - 848 / 480) < 1e-9, 'escala uniforme = min(1516/800, 848/480)');
  assert.ok(Math.abs(w - 200 * s) <= 1, `lado ${w} ≠ 200·${s.toFixed(3)}`);
  assert.strictEqual(last[2][1], Math.round(10 * s * 10) / 10, 'el grosor se escala igual que las coordenadas');
  // Centro local (400,240) → centro del canvas de juego (758,424).
  assert.deepStrictEqual([Math.round((Math.max(...xs) + Math.min(...xs)) / 2), Math.round((Math.max(...ys) + Math.min(...ys)) / 2)], [758, 424]);
  // Espacio configurable para el lienzo integrado: con 1516×848 la proyección es la identidad.
  assert.strictEqual(cmd({ kind: 'space', w: 1516, h: 848 }), true);
  mark = ws.sent.length;
  cmd({ kind: 'start', strokeId: 6, sourceStrokeId: 6, tool: 'eraser', size: 24, point: [100, 100] });
  cmd({ kind: 'end', strokeId: 6, sourceStrokeId: 6 }); await wait(400);
  const er = frames(mark)[0].v;
  assert.deepStrictEqual([er[2], er[3], er[4]], [24, 100, 100], 'identidad en espacio nativo (borrador tamaño 24 como el nativo)');
  assert.strictEqual(cmd({ kind: 'space', w: 50, h: 50 }), false, 'espacio inválido rechazado');
  console.log('PASS proyección uniforme local→1516×848, grosor escalado y espacio nativo identidad');
})().catch(e => { console.error(e); process.exit(1); });
