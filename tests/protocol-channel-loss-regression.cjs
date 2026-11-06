// S4 (b): canal ausente, repeticiones y mensajes viejos.
// 1) Sin mundo principal no hay canal: ninguna orden sale y no hay respaldo por eventos de document.
// 2) Un mensaje repetido o con secuencia antigua no se ejecuta dos veces (sin trazos duplicados).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const L = path.join(__dirname, '..', 'Modulos', 'Lienzo');
class MouseEvent extends Event { constructor(t, o = {}) { super(t, o); this._r = o.relatedTarget ?? null; } get relatedTarget() { return this._r; } }

// ---------- 1. Solo el mundo aislado (el principal no llegó) ----------
{
  const document = new EventTarget(), seen = []; document.createElement = () => new EventTarget();
  const orig = document.dispatchEvent.bind(document); document.dispatchEvent = e => { seen.push(e.type); return orig(e); };
  const ctx = { window: {}, document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout, console, Map, Set, Object, Array, Number, String, JSON, Math, Date, Promise };
  vm.createContext(ctx);
  for (const f of ['protocol-contract.js', 'protocol-channel.js', 'protocol-adapter.js']) vm.runInContext(fs.readFileSync(path.join(L, f), 'utf8'), ctx);
  const ch = ctx.window.GLTProtocolChannel, P = ctx.window.GLTStrokeProtocol;
  assert.strictEqual(ch.paired, false, 'sin principal no hay emparejamiento');
  assert.strictEqual(ch.command({ kind: 'enable', value: true }), false, 'la orden no sale');
  assert.strictEqual(P.event({ type: 'stroke:start', strokeId: 1, tool: 1, color: '#000000', size: 5, opacity: 1, point: [1, 1] }), false, 'el adaptador rechaza el trazo');
  assert(!seen.some(t => t.startsWith('glt:protocol')), 'ningún respaldo por eventos glt:protocol-* de document: ' + seen.join());
  assert.deepStrictEqual([...new Set(seen)].sort(), ['glt-protocol:offer'], 'solo la oferta del intercambio');
  console.log('PASS sin canal: ninguna orden y sin respaldo inseguro');
}

// ---------- 2. Repeticiones, secuencias viejas y saludo tardío ----------
// Mismo trazo dos veces en contextos nuevos: sin repeticiones (control) y con la orden 'move' repetida tal cual y con una
// secuencia antigua. Las tramas deben ser idénticas (salvo el identificador de trazo, que es aleatorio por carga).
(async () => {
  class WS extends EventTarget { constructor(u) { super(); this.url = u; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function run(withReplay) {
    let channel = null, lastMove = null;
    const document = new EventTarget(); document.createElement = () => { const el = new EventTarget(); el.addEventListener('glt-protocol:to-main', e => { channel = el; if (e.detail?.data?.kind === 'move') lastMove = e.detail; }); return el; };
    const ctx = { window: { WebSocket: WS }, location: { pathname: '/draw', search: '' }, document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console };
    vm.createContext(ctx);
    for (const f of ['protocol-contract.js', 'protocol-channel.js', 'size-policy.js', 'ws-protocol-main.js']) vm.runInContext(fs.readFileSync(path.join(L, f), 'utf8'), ctx);
    const ch = ctx.window.GLTProtocolChannel; assert(ch.paired, 'canal emparejado');
    let leaked = null; document.addEventListener('glt-protocol:offer', e => { leaked = e.relatedTarget; });
    document.dispatchEvent(new CustomEvent('glt-protocol:hello')); assert.strictEqual(leaked, null, 'un hello tardío no reabre el intercambio');
    const ws = new ctx.window.WebSocket('wss://garticphone.com/socket'); ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#000000",5,10],30,40]}]');
    ch.command({ kind: 'enable', value: true }); const mark = ws.sent.length;
    ch.command({ kind: 'start', strokeId: 70, sourceStrokeId: 70, tool: 'brush', color: '#171717', opacity: 1, size: 6, point: [100, 100] });
    ch.command({ kind: 'move', strokeId: 70, sourceStrokeId: 70, points: [[110, 100], [120, 110]] });
    if (withReplay) { channel.dispatchEvent(new CustomEvent('glt-protocol:to-main', { detail: lastMove })); channel.dispatchEvent(new CustomEvent('glt-protocol:to-main', { detail: { ...lastMove, seq: 1 } })); }
    ch.command({ kind: 'move', strokeId: 70, sourceStrokeId: 70, points: [[140, 120]] });
    ch.command({ kind: 'end', strokeId: 70, sourceStrokeId: 70 }); await wait(900);
    const n = ws.sent.length; if (withReplay) { channel.dispatchEvent(new CustomEvent('glt-protocol:to-main', { detail: lastMove })); await wait(400); }
    assert.strictEqual(ws.sent.length, n, 'una repetición tardía no genera tramas'); assert.strictEqual(ch.stats().rejected, 0, 'ningún mensaje del principal rechazado');
    return ws.sent.slice(mark, n).map(x => { const p = JSON.parse(x.slice(2))[2]; return JSON.stringify({ d: p.d, v: Array.isArray(p.v) ? [p.v[0], ...p.v.slice(2)] : p.v }); });
  }
  const control = await run(false), replayed = await run(true);
  assert(control.length >= 1, 'el trazo de control se envió');
  assert.deepStrictEqual(replayed, control, 'con repeticiones: mismas tramas que el control (sin duplicados)');
  console.log('PASS repeticiones, secuencias viejas y saludo tardío ignorados: tramas idénticas al control', JSON.stringify({ tramas: control.length }));
})().catch(e => { console.error(e); process.exit(1); });
