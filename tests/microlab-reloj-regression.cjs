// Laboratorio de microparches · Reloj del turno ligado a la RONDA, no solo al número de turno. Emisor REAL en vm.
// Reproduce el caso del Chrome del usuario (exp8): speed 3 por «ajuste 18 enviado», inicio ≈ 15 s tras cargar y 0 s restantes en un
// turno recién empezado. Toda partida empieza en el turno 0: una segunda partida en la misma página heredaba el inicio de la primera.
// Uso: node tests/microlab-reloj-regression.cjs [carpeta de GLT]   (con la carpeta de exp8 debe FALLAR: es el control negativo)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), { pathToFileURL } = require('url');
const R = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..'), L = path.join(R, 'Modulos', 'Lienzo');
class MouseEvent extends Event { constructor(t, o = {}) { super(t, o); this._r = o.relatedTarget ?? null; } get relatedTarget() { return this._r; } }
class WS extends EventTarget { constructor(u) { super(); this.url = u; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
let ok = 0; const t = (n, f) => { f(); ok++; console.log('PASS ' + n); };
(async () => {
  const { restante, duracionTurno } = await import(pathToFileURL(path.join(R, 'Modulos/Lienzo/capas/nucleo/reloj.mjs')).href);
  const document = new EventTarget(); document.createElement = () => new EventTarget(); let ahora = 0; const location = { pathname: '/lobby', search: '' };
  let tick = null;
  const c = { window: { WebSocket: WS }, location, document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout, setInterval: f => { tick = tick || f; return 0; }, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, performance: { now: () => ahora } };
  vm.createContext(c); for (const f of ['protocol-contract.js', 'protocol-channel.js', 'size-policy.js', 'ws-protocol-main.js']) vm.runInContext(fs.readFileSync(path.join(L, f), 'utf8'), c);
  const ch = c.window.GLTProtocolChannel, ws = new c.window.WebSocket('wss://server.garticphone.com/socket.io/?EIO=3&transport=websocket');
  const st = () => { let s; const off = ch.on('status', v => { s = v; }); ch.query(); off(); return JSON.parse(JSON.stringify(s)); };
  const entra = d => ws.dispatchEvent(Object.assign(new Event('message'), { data: d })), ruta = p => { location.pathname = p; st(); };
  const queda = s => { const r = s.reloj, a = { speed: r.speed, pantalla: 'dibujo', turnNum: s.turn, inicioMs: r.turno === s.turn ? r.inicio : null, origen: r.turno === s.turn ? r.origen : null, ahoraMs: ahora };
    return { ...restante(a), duracion: duracionTurno(a) }; };
  ruta('/lobby');
  // Partida 1: el anfitrión elige RÁPIDO (18 sin eco) y empieza; el turno 0 llega a los 15 385,7 ms de cargar la página.
  ahora = 9000; ws.send('42[2,18,{"speed":3}]');
  ahora = 15385.7; entra('42[2,11,{"screen":5,"turnNum":0,"draw":[]}]'); ruta('/draw');
  t('partida 1: inicio por evento y 75 s de turno', () => { const s = st(), q = queda(s); assert.deepStrictEqual([s.reloj.speed, s.reloj.inicio, s.reloj.origen, q.duracion], [3, 15385.7, 'evento', 75000]); assert.strictEqual(q.ms, 75000); });
  // Fin de la partida 1 (álbum) y vuelta al vestíbulo; el anfitrión vuelve a pulsar RÁPIDO y empieza la partida 2 en el turno 0.
  ahora = 95000; ruta('/book'); ahora = 140000; ruta('/lobby'); ahora = 150000; ws.send('42[2,18,{"speed":3}]');
  ahora = 160000; entra('42[2,11,{"screen":5,"turnNum":0,"draw":[]}]'); ruta('/draw');
  ahora = 170000;
  t('partida 2 en la misma página: el inicio es el de su propio turno 0 (no 15 385,7)', () => { const s = st(), q = queda(s);
    assert.strictEqual(s.reloj.inicio, 160000, 'inicio heredado de la partida anterior: ' + s.reloj.inicio); assert.deepStrictEqual([q.clase, q.ms], ['B', 65000]); });
  t('la llegada a /draw de esta ronda se anota y es posterior al inicio', () => { const r = st().reloj; assert.strictEqual(r.llegada, 160000); assert.ok(r.llegada >= r.inicio); });
  // Partida 3 sin tocar ajustes (sin trama 18): basta con la ronda para no heredar el inicio.
  ahora = 200000; ruta('/book'); ahora = 210000; ruta('/lobby'); ahora = 220000; entra('42[2,11,{"screen":5,"turnNum":0,"draw":[]}]'); ruta('/draw');
  t('partida 3 sin ajuste 18: inicio propio por la ronda', () => { const r = st().reloj; assert.deepStrictEqual([r.inicio, r.speed, r.llegadaCarga], [220000, 3, false]); });
  // Un segundo estado del mismo turno (otro paquete o reconexión sin elapsedTime) no reinicia el reloj: eso daría MÁS tiempo del real.
  ahora = 225000; entra('42[2,11,{"screen":5,"turnNum":0,"draw":[[6,1,["#000000",1,10],1,1,2,2]]}]');
  t('otro estado del mismo turno y ronda no rejuvenece el inicio', () => assert.strictEqual(st().reloj.inicio, 220000));
  // Un preset en el vestíbulo deja la velocidad desconocida: nunca se interpreta como ilimitado.
  ahora = 300000; ruta('/lobby'); ws.send('42[2,26,4]');
  t('preset: velocidad desconocida, sin inicio de turno', () => { const r = st().reloj; assert.deepStrictEqual([r.speed, r.inicio, r.turno], [null, null, null]); assert.match(r.speedFuente, /preset 4/); });
  // Un ajuste 18 que llega del servidor (jugador invitado) también se anota.
  entra('42[2,18,{"speed":1}]');
  t('ajuste 18 recibido', () => { const r = st().reloj; assert.deepStrictEqual([r.speed, r.speedFuente], [1, 'ajuste 18 recibido']); });
  // Socket.io nuevo (recarga o reconexión): los ajustes vistos antes ya no se dan por vigentes.
  new c.window.WebSocket('wss://server.garticphone.com/socket.io/?EIO=3&transport=websocket');
  t('socket nuevo: velocidad desconocida', () => assert.strictEqual(st().reloj.speed, null));
  console.log(`OK microlab-reloj-regression ${ok}/8`);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
