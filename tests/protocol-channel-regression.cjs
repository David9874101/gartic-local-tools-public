// S4 (b): contrato v1 del canal del protocolo. Las dos copias (protocol-contract.js en el mundo aislado y la mínima de
// ws-protocol-main.js) coinciden; el contrato rechaza datos mal formados; el principal ignora sobres y órdenes inválidos.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { loadProtocolMain } = require('./lib/protocol-channel.cjs');
const L = path.join(__dirname, '..', 'Modulos', 'Lienzo'), main = fs.readFileSync(path.join(L, 'ws-protocol-main.js'), 'utf8'), contract = fs.readFileSync(path.join(L, 'protocol-contract.js'), 'utf8');
const list = (src, re) => JSON.parse('[' + re.exec(src)[1].replace(/'/g, '"') + ']').sort();
assert.deepStrictEqual(list(main, /COMMANDS:new Set\(\[([^\]]+)\]\)/), list(contract, /COMMANDS=new Set\(\[([^\]]+)\]\)/), 'misma lista de órdenes en los dos mundos');
for (const ev of ['glt-protocol:offer', 'glt-protocol:hello', 'glt-protocol:to-main', 'glt-protocol:to-iso']) assert(main.includes(`'${ev}'`) && contract.includes(`'${ev}'`), 'mismo evento en los dos mundos: ' + ev);
console.log('PASS contrato idéntico en ambos mundos');

class WS extends EventTarget { constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(d); } }
const context = { window: { WebSocket: WS }, location: { pathname: '/draw', search: '' }, Date, Math, JSON, Promise, Uint8Array, Map, WeakSet, Set, Array, Number, String, Object, console };
const iso = loadProtocolMain(context), C = context.window.GLTProtocolContract;
const rejects = f => { try { f(); return false; } catch { return true; } };
const okStatus = { observed: false, enabled: false, socketOpen: false, turn: null, queued: 0, sent: 0, captured: 0, lastError: '' };
assert(!rejects(() => C.fromMain.status(okStatus)), 'estado válido aceptado');
assert(rejects(() => C.fromMain.status({ ...okStatus, enabled: 'sí' })), 'estado con tipo erróneo');
assert(rejects(() => C.fromMain.status({ ...okStatus, x: 'a'.repeat(1001) })), 'estado con texto demasiado largo');
assert(rejects(() => C.fromMain.status({ ...okStatus, x: new Array(2001).fill(0) })), 'estado con lista demasiado larga');
assert(rejects(() => C.fromMain.status({ ...okStatus, x: new Map() })), 'estado con objeto no plano');
assert(rejects(() => C.fromMain.result({ requestId: 'a b', ok: true })) && rejects(() => C.fromMain.result({ requestId: 'r', ok: 1 })), 'resultado mal formado');
assert(rejects(() => C.fromMain.dispatch({ stage: 'x', d: 1, packetId: 1 })) && rejects(() => C.fromMain.history({ stage: 'written', kind: 'undo', key: 'k', packetId: 1.5 })), 'envío e historial mal formados');
assert(rejects(() => C.envelope({ v: 1, seq: 3, kind: 'status' }, 3, C.FROM_MAIN)), 'secuencia repetida');
console.log('PASS el contrato rechaza datos mal formados');

// El estado real cabe en el contrato y llega sin rechazos; las órdenes válidas se ejecutan y las inválidas se ignoran.
const s = iso.status(); assert(s && typeof s.observed === 'boolean' && iso.stats().rejected === 0, 'estado real aceptado');
assert.strictEqual(iso.request({ kind: 'space', w: 800, h: 480 }), true, 'orden válida ejecutada con resultado');
assert.strictEqual(iso.request({ kind: 'eval', code: '1' }), null, 'orden desconocida: ni ejecución ni resultado');
assert.strictEqual(iso.request({ kind: 'space', w: 800, h: 480, strokeId: 1.5 }), null, 'cabecera inválida: ignorada');
console.log('PASS el mundo principal solo ejecuta órdenes con cabecera válida');
