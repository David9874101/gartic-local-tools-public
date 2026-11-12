// Capas (experimental) · Reloj del turno de solo lectura en status().reloj y su clasificación con el núcleo (E5). Emisor REAL en vm.
// El inicio del turno se anota al recibir su estado; configs.speed y elapsedTime solo si llegan junto a turnNum (sin verificar en
// tramas reales). El núcleo nunca da por confirmado un tiempo estimado: sin velocidad conocida, el tiempo es desconocido (C).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), {pathToFileURL} = require('url');
const L = path.join(__dirname, '..', 'Modulos', 'Lienzo');
class MouseEvent extends Event { constructor(t, o = {}) { super(t, o); this._r = o.relatedTarget ?? null; } get relatedTarget() { return this._r; } }
class WS extends EventTarget { constructor() { super(); this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
(async () => {
  const {restante} = await import(pathToFileURL(path.join(__dirname, '..', 'Modulos/Lienzo/capas/nucleo/reloj.mjs')).href);
  const document = new EventTarget(); document.createElement = () => new EventTarget(); let ahora = 1000;
  const c = { window: { WebSocket: WS }, location: { pathname: '/draw', search: '' }, document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout, setInterval: () => 0, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, performance: { now: () => ahora } };
  vm.createContext(c); for (const f of ['protocol-contract.js', 'protocol-channel.js', 'size-policy.js', 'ws-protocol-main.js']) vm.runInContext(fs.readFileSync(path.join(L, f), 'utf8'), c);
  const ch = c.window.GLTProtocolChannel, ws = new c.window.WebSocket('wss://garticphone.com/');
  const st = () => { let s; const off = ch.on('status', v => { s = v; }); ch.query(); off(); return JSON.parse(JSON.stringify(s)); }, msg = d => ws.dispatchEvent(Object.assign(new Event('message'), { data: d }));
  assert.deepStrictEqual(st().reloj, { turno: null, ronda: null, inicio: null, origen: null, llegada: 1000, llegadaRuta: null, llegadaCarga: true, speed: null, speedVisto: null, speedFuente: null }, 'sin estado del turno: todo desconocido salvo la llegada a /draw');
  msg('42[2,11,{"screen":5,"turnNum":1,"draw":[]}]'); let r = st().reloj;
  assert.deepStrictEqual([r.turno, r.inicio, r.origen, r.speed], [1, 1000, 'evento', null], 'turno nuevo: inicio = llegada del estado');
  ahora = 5000; msg('42[2,11,{"screen":5,"turnNum":1,"draw":[[1,5,["#000000",3,10],1,1]]}]'); assert.strictEqual(st().reloj.inicio, 1000, 'otro estado del mismo turno no reinicia el reloj');
  // Clasificación: sin velocidad conocida → C (desconocido), aunque el inicio sí se conozca.
  r = st().reloj; let k = restante({ speed: r.speed, inicioMs: r.inicio, origen: r.origen, ahoraMs: ahora });
  assert.strictEqual(k.clase, 'C', 'sin velocidad: desconocido'); assert.strictEqual(k.ms, null, 'sin cifra');
  // Estado completo (como al entrar o reconectar, según el bundle) con configs y elapsedTime.
  ahora = 20000; msg('42[2,1,' + JSON.stringify({ turnNum: 2, screen: 5, configs: { speed: 3, turns: 2 }, elapsedTime: 12000, draw: [] }) + ']'); r = st().reloj;
  assert.deepStrictEqual([r.turno, r.inicio, r.origen, r.speed], [2, 8000, 'servidor', 3], 'reconexión: inicio = ahora − elapsedTime del servidor; velocidad anotada');
  k = restante({ speed: r.speed, inicioMs: r.inicio, origen: r.origen, ahoraMs: ahora }); assert.deepStrictEqual([k.clase, k.ms], ['A', 63000], 'con dato del servidor y velocidad: A (75 s − 12 s)');
  ahora = 30000; msg('42[2,11,{"screen":5,"turnNum":3,"draw":[]}]'); r = st().reloj;
  assert.deepStrictEqual([r.turno, r.inicio, r.origen, r.speed], [3, 30000, 'evento', 3], 'turno siguiente: reinicia desde su llegada; la velocidad se conserva');
  k = restante({ speed: r.speed, inicioMs: r.inicio, origen: r.origen, ahoraMs: 40000 }); assert.deepStrictEqual([k.clase, k.ms], ['B', 65000], 'estimado (B): 75 s − 10 s');
  k = restante({ speed: r.speed, inicioMs: r.inicio, origen: r.origen, ahoraMs: 40000, multijugador: true }); assert.ok(k.clase === 'C' && k.cota, 'multijugador: solo cota superior');
  // Datos malformados o fuera de rango no cambian nada ni rompen.
  for (const d of ['42[2,11,{"turnNum":3,"elapsedTime":-5}]', '42[2,11,{"turnNum":3,"elapsedTime":"x","configs":{"speed":"3"}}]', '42[2,11,{"turnNum":3,"configs":null}]', '42[2,11,{"turnNum":4,"elapsedTime":1e12}]']) msg(d);
  r = st().reloj; assert.deepStrictEqual([r.speed, r.origen], [3, 'evento'], 'malformados: velocidad intacta, origen por evento');
  assert.strictEqual(ws.sent.length, 0, 'el reloj no envía nada');
  console.log('PASS reloj de solo lectura: inicio por evento, dato del servidor, velocidad; clasificación A/B/C sin falsas certezas');
  console.log('OK capas-reloj-regression');
})().catch(e => { console.error(e); process.exit(1); });
