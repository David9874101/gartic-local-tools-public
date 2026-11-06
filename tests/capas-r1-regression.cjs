// Capas (experimental) · R1-a: las operaciones de capas (orden con capas:true) no se reenvían solas al reconectar y su marca no sale
// al servidor; las operaciones normales se comportan exactamente igual que en 810e430. Emisor y canal REALES en vm, con un WebSocket
// simulado. Control negativo: los mismos escenarios con los archivos de 810e430 (git) muestran el reenvío que R1-a corrige.
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), assert = require('assert'), {execFileSync} = require('child_process');
const REPO = path.join(__dirname, '..'), ACTUAL = path.join(REPO, 'Modulos', 'Lienzo');
const ARCH = ['protocol-contract.js', 'protocol-channel.js', 'size-policy.js', 'ws-protocol-main.js', 'protocol-adapter.js'];
let BASE = null;
try { BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'glt-r1-base-')); for (const f of ARCH) fs.writeFileSync(path.join(BASE, f), execFileSync('git', ['-C', REPO, 'show', '810e430:Modulos/Lienzo/' + f])); } catch { BASE = null; }
class MouseEvent extends Event { constructor(t, o = {}) { super(t, o); this._r = o.relatedTarget ?? null; } get relatedTarget() { return this._r; } }
class WS extends EventTarget { constructor(u) { super(); this.url = u; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } close() { this.readyState = 3; this.dispatchEvent(new Event('close')); } }
const wait = ms => new Promise(r => setTimeout(r, ms));
function cargar(dir) {
  const document = new EventTarget(); document.createElement = () => new EventTarget();
  const ctx = { window: { WebSocket: WS }, location: { pathname: '/draw', search: '' }, document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout, setInterval: () => 0, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console, performance };
  vm.createContext(ctx); for (const f of ARCH) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  const ch = ctx.window.GLTProtocolChannel; let n = 0;
  const req = op => { let ok = null; const id = 'r' + (++n); const off = ch.on('result', r => { if (r.requestId === id) ok = r.ok; }); ch.command({ ...op, requestId: id }); off(); return ok; };
  const status = () => { let s = null; const off = ch.on('status', v => { s = v; }); ch.query(); off(); return s; };
  const msg = (ws, data) => ws.dispatchEvent(Object.assign(new Event('message'), { data }));
  return { ctx, ch, req, status, msg, P: ctx.window.GLTStrokeProtocol, nuevo: () => new ctx.window.WebSocket('wss://garticphone.com/socket.io/') };
}
const tramas = ws => ws.sent.filter(x => x.startsWith('42[2,7,')).map(x => JSON.parse(x.slice(2))[2]);
const finales = ws => { const m = new Map(); for (const p of tramas(ws)) if (p.d === 1 || p.d === 3) m.set(p.v[1], p.v); return [...m.values()]; };
const forma = (ref, x, capas) => ({ kind: 'shape', tool: 4, points: [[x, 100], [x + 60, 160]], color: '#202020', opacity: 1, size: 4, actionId: ref, ...(capas ? { capas: true } : {}) });
const trazo = (L, ref, x, capas) => { L.req({ kind: 'start', strokeId: ref, sourceStrokeId: ref, tool: 'brush', color: '#E02020', opacity: 1, size: 6, point: [x, 300], ...(capas ? { capas: true } : {}) }); L.req({ kind: 'move', strokeId: ref, sourceStrokeId: ref, points: [[x + 20, 320], [x + 40, 300]] }); L.req({ kind: 'end', strokeId: ref, sourceStrokeId: ref }); };
// Espacio local = juego (1516×848, escala 1), como en Gartic real: las coordenadas de la trama son las de la orden.
const preparar = (dir) => { const L = cargar(dir), ws = L.nuevo(); assert.strictEqual(L.req({ kind: 'space', w: 1516, h: 848 }), true, 'espacio 1516×848'); L.msg(ws, '42[2,11,{"screen":5,"turnNum":1,"draw":[]}]'); assert.strictEqual(L.req({ kind: 'enable', value: true }), true, 'envío activo'); return { L, ws }; };

// Reconexión con operaciones normales (N) y de capas (C) mezcladas: N1 C1 N2 C2 N3 C3; corte tras 3 tramas escritas.
async function reconexion(dir, conCapas) {
  const { L, ws } = preparar(dir), ids = {};
  L.req(forma(1, 50, false)); L.req(forma(7000001, 200, conCapas)); trazo(L, 2, 350, false); trazo(L, 7000002, 500, conCapas); L.req(forma(3, 650, false)); L.req(forma(7000003, 800, conCapas));
  for (let i = 0; i < 60 && tramas(ws).length < 3; i++) await wait(20);
  const escritas = finales(ws); ws.close(); await wait(300);
  const ws2 = L.nuevo(); L.msg(ws2, '42[2,11,' + JSON.stringify({ screen: 5, turnNum: 1, draw: escritas }) + ']'); L.req({ kind: 'enable', value: true }); await wait(1500);
  const reenv = tramas(ws2).filter(p => p.d === 1).map(p => p.v), s = L.status();
  // Clasificar lo reenviado por su posición en el envío original (ids aleatorios por carga): forma en x=200/800 o trazo en x=500 = capas.
  const esCapas = v => (v[0] === 4 && (v[3] === 200 || v[3] === 800)) || (v[0] === 1 && v[3] === 500);
  return { escritas: escritas.length, reenviadas: reenv.length, capasReenviadas: reenv.filter(esCapas).length, normalesReenviadas: reenv.filter(v => !esCapas(v)).length, resync: s.resync, capas: s.capas };
}

(async () => {
  // 1. Reconexión mezclada.
  const r = await reconexion(ACTUAL, true);
  assert.strictEqual(r.capasReenviadas, 0, 'R1-a: ninguna operación de capas reenviada sola: ' + JSON.stringify(r));
  assert(r.normalesReenviadas >= 1, 'R1-a: las normales que faltan se siguen reenviando (comportamiento de RC1): ' + JSON.stringify(r));
  console.log('PASS reconexión mezclada: normales reenviadas como en RC1, capas no', JSON.stringify({ escritas: r.escritas, normales: r.normalesReenviadas, capas: r.capasReenviadas, resync: r.resync.state }));
  // 2. Las normales solas: mismo resultado de resincronización que 810e430.
  if (BASE) {
    const a = await reconexion(ACTUAL, false), b = await reconexion(BASE, false);
    assert.deepStrictEqual([a.escritas, a.reenviadas, a.resync.state], [b.escritas, b.reenviadas, b.resync.state], 'sin capas, la resincronización es idéntica a 810e430');
    console.log('PASS sin capas: resincronización idéntica a 810e430', JSON.stringify({ reenviadas: a.reenviadas, estado: a.resync.state }));
    // Control negativo: con 810e430 la marca no existe y las operaciones «de capas» se reenvían (el defecto que corrige R1-a).
    const c = await reconexion(BASE, true);
    assert(c.capasReenviadas > 0, 'control negativo: 810e430 reenvía también las de capas: ' + JSON.stringify(c));
    console.log('PASS control negativo (810e430): reenvía', c.capasReenviadas, 'operaciones de capas; R1-a: 0');
  } else console.log('AVISO sin git: se omiten la comparación con 810e430 y el control negativo');

  // 3. La marca no viaja al servidor; formato idéntico al de una operación normal.
  { const { L, ws } = preparar(ACTUAL); L.req(forma(9, 100, false)); L.req(forma(7000100, 300, true)); trazo(L, 7000101, 500, true); await wait(900);
    assert(ws.sent.every(x => !x.includes('capas')), 'ninguna trama contiene la marca');
    const t = tramas(ws); assert.strictEqual(t.length, 3, 'tres tramas'); assert(t.every(p => Object.keys(p).join() === 't,d,v'), 'tramas {t,d,v}');
    const s = L.status().capas; assert.deepStrictEqual([s.aceptadas, s.programadas, s.escritas, s.consolidadas], [2, 3, 2, 1], 'recuento de capas: ' + JSON.stringify(s));
    console.log('PASS la marca no sale al servidor (tramas {t,d,v}) y el estado distingue programadas/escritas/consolidadas', JSON.stringify(s)); }

  // 4. Referencias: únicas, enteras y nunca reutilizadas tras cancelarse; las normales no cambian.
  { const { L, ws } = preparar(ACTUAL);
    assert.strictEqual(L.req(forma(7000200, 100, true)), true, 'primera vez: aceptada');
    assert.strictEqual(L.req(forma(7000200, 300, true)), false, 'referencia repetida: rechazada');
    L.req({ kind: 'cancel-pending', actionId: 7000201 }); assert.strictEqual(L.req(forma(7000201, 500, true)), false, 'referencia cancelada: rechazada');
    assert.notStrictEqual(L.req(forma('x', 700, true)), true, 'referencia no entera: no aceptada (la rechaza ya el contrato del canal)');
    assert.strictEqual(L.req(forma(55, 900, false)), true, 'normal'); assert.strictEqual(L.req(forma(55, 1000, false)), true, 'normal con la misma referencia: igual que en RC1');
    assert.strictEqual(L.req({ kind: 'start', strokeId: 7000200, sourceStrokeId: 7000200, tool: 'brush', color: '#000000', opacity: 1, size: 5, point: [10, 10], capas: true }), false, 'la referencia usada por una forma no vale para un trazo');
    await wait(700); const s = L.status().capas; assert.strictEqual(s.rechazadas, 3, 'tres rechazos en el emisor (repetida, cancelada, cruzada): ' + JSON.stringify(s));
    console.log('PASS referencias únicas: repetida, cancelada, no entera y cruzada rechazadas; normales sin cambios', JSON.stringify({ rechazadas: s.rechazadas, ultimo: s.ultimoRechazo })); }

  // 5. Cancelar un trazo de capas no envía deshacer remoto (d:2).
  { const { L, ws } = preparar(ACTUAL); L.req({ kind: 'start', strokeId: 7000300, sourceStrokeId: 7000300, tool: 'brush', color: '#000000', opacity: 1, size: 5, point: [10, 10], capas: true });
    L.req({ kind: 'move', strokeId: 7000300, sourceStrokeId: 7000300, points: [[30, 30]] }); await wait(300); L.req({ kind: 'end', strokeId: 7000300, sourceStrokeId: 7000300, cancel: true }); await wait(700);
    assert(!tramas(ws).some(p => p.d === 2), 'sin d:2'); console.log('PASS cancelar un trazo de capas: sin d:2', JSON.stringify(tramas(ws).map(p => p.d))); }

  // 6. Contrato y adaptador: la marca es booleana y el adaptador solo la añade si se pide.
  { const { L } = preparar(ACTUAL); assert.strictEqual(L.req({ ...forma(7000400, 10, false), capas: 'si' }), null, 'capas no booleana: el contrato rechaza la orden');
    const P = L.P;
    P.event({ type: 'shape', tool: 4, points: [[1, 1], [9, 9]], color: '#000000', opacity: 1, size: 3, actionId: 7000401, capas: true });
    P.event({ type: 'shape', tool: 4, points: [[1, 1], [9, 9]], color: '#000000', opacity: 1, size: 3, actionId: 56 });
    await wait(600); const s = L.status().capas; assert.strictEqual(s.aceptadas, 1, 'el adaptador pasó la marca solo en la orden de capas: ' + JSON.stringify(s));
    console.log('PASS contrato (capas booleana) y adaptador (marca solo si se pide)'); }
  // 7. Modo normal: la misma secuencia (forma, pincel con varios move y pausa ≥1 s, borrador, trazo cancelado) da tramas idénticas
  //    en 810e430 y en esta rama (ids normalizados: la base de ids es aleatoria por carga).
  if (BASE) {
    const sec = async dir => { const { L, ws } = preparar(dir);
      L.req(forma(11, 100, false)); trazo(L, 12, 300, false);
      L.req({ kind: 'start', strokeId: 13, sourceStrokeId: 13, tool: 'brush', color: '#20A040', opacity: .5, size: 9, point: [600, 200] });
      L.req({ kind: 'move', strokeId: 13, sourceStrokeId: 13, points: [[610, 210]] }); await wait(1100); L.req({ kind: 'move', strokeId: 13, sourceStrokeId: 13, points: [[650, 260], [700, 300]] }); L.req({ kind: 'end', strokeId: 13, sourceStrokeId: 13 });
      L.req({ kind: 'start', strokeId: 14, sourceStrokeId: 14, tool: 'eraser', color: '#000000', opacity: 1, size: 30, point: [800, 400] }); L.req({ kind: 'move', strokeId: 14, sourceStrokeId: 14, points: [[900, 420]] }); L.req({ kind: 'end', strokeId: 14, sourceStrokeId: 14 });
      L.req({ kind: 'start', strokeId: 15, sourceStrokeId: 15, tool: 'brush', color: '#000000', opacity: 1, size: 5, point: [100, 600] }); L.req({ kind: 'move', strokeId: 15, sourceStrokeId: 15, points: [[150, 650]] }); await wait(400); L.req({ kind: 'end', strokeId: 15, sourceStrokeId: 15, cancel: true });
      await wait(2000); const ids = new Map(); return tramas(ws).map(p => { const id = Array.isArray(p.v) ? p.v[1] : p.v; if (!ids.has(id)) ids.set(id, ids.size); return JSON.stringify({ d: p.d, v: Array.isArray(p.v) ? [p.v[0], ids.get(id), ...p.v.slice(2)] : ids.get(id) }); }); };
    const a = await sec(ACTUAL), b = await sec(BASE);
    assert.deepStrictEqual(a, b, 'modo normal: tramas idénticas a 810e430');
    console.log('PASS modo normal: tramas idénticas a 810e430', JSON.stringify({ tramas: a.length, tipos: a.map(x => JSON.parse(x).d).join('') }));
  }
  console.log('OK capas-r1-regression');
})().catch(e => { console.error(e); process.exit(1); });
