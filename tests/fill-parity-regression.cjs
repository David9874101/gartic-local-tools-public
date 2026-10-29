'use strict';
// Regresión v4.6.24: lazo y cubeta (Tool 8).
// 1) El lazo usa la regla nonzero como ctx.fill(): el centro de una estrella autocruzada se rellena.
// 2) Una cubeta del lienzo completo se transmite (antes se bloqueaba al superar el 80 %) y se puede deshacer.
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
const cmd = x => doc.dispatchEvent(new Evt('glt:protocol-command', { detail: x }));
const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = from => ws.sent.slice(from).map(x => JSON.parse(x.slice(2))[2]);
const rects = v => { const out = []; for (let i = 3; i + 3 < v.length; i += 5) out.push(v.slice(i, i + 4)); return out; };
const covers = (packets, [x, y]) => packets.some(p => rects(p.v).some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h));

(async () => {
  cmd({ kind: 'enable', value: true });
  // Pentagrama centrado en (400,250) local: el pentágono central solo se rellena con la regla nonzero.
  let mark = ws.sent.length;
  const star = [0, 2, 4, 1, 3].map(k => [400 + 180 * Math.sin(k * 2 * Math.PI / 5), 250 - 180 * Math.cos(k * 2 * Math.PI / 5)]);
  cmd({ kind: 'lasso', points: star, color: '#AA2288', opacity: 1, actionId: 900 }); await wait(400);
  const lasso = frames(mark).filter(p => p.d === 1 && p.v[0] === 8);
  assert.ok(lasso.length >= 1, 'el lazo se transmite como Tool 8');
  const s = 848 / 480, center = [Math.round(758 - 800 * s / 2 + 400 * s), Math.round(250 * s)];
  assert.ok(covers(lasso, center), `centro de la estrella sin rellenar en ${center} (regla par/impar)`);

  // Cubeta del lienzo local completo (filas [y, x0, x1]) → se transmite.
  mark = ws.sent.length;
  const runs = Array.from({ length: 480 }, (_, y) => [y, 0, 800]);
  cmd({ kind: 'fill', runs, color: '#88CCFF', opacity: 1, actionId: 901 }); await wait(1700);
  const fill = frames(mark).filter(p => p.d === 1 && p.v[0] === 8);
  assert.ok(fill.length >= 1, 'la cubeta completa se transmite (antes: bloqueada al 80 %)');
  assert.ok(covers(fill, [758, 424]) && covers(fill, [200, 100]), 'la cubeta cubre el centro y el área visible del lienzo');
  mark = ws.sent.length;
  cmd({ kind: 'remote-undo', actionId: 901 }); await wait(300);
  assert.deepStrictEqual(frames(mark).map(p => p.d), fill.map(() => 2), 'deshacer retira cada paquete Tool 8 de la cubeta con d:2');
  console.log(`PASS lazo nonzero (estrella rellena) y cubeta completa transmitida y deshacible (${fill.length} paquetes)`);
})().catch(e => { console.error(e); process.exit(1); });
