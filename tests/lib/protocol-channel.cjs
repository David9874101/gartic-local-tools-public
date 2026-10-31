// Carga ws-protocol-main.js en un contexto vm con el canal privado REAL del protocolo (S4 b): protocol-contract.js y
// protocol-channel.js (lado aislado) y después el mundo principal (con su copia mínima del contrato), como en manifest.json. Sustituye a los antiguos eventos
// glt:protocol-* sobre document. Devuelve el lado aislado: on(tipo, fn), command(orden), query() y request(orden), que
// añade un requestId y devuelve el resultado síncrono.
const fs = require('fs'), path = require('path'), vm = require('vm');
const LIENZO = path.join(__dirname, '..', '..', 'Modulos', 'Lienzo');
class MouseEvent extends Event { constructor(type, opts = {}) { super(type, opts); this._related = opts.relatedTarget ?? null; } get relatedTarget() { return this._related; } }
function loadProtocolMain(context) {
  const document = new EventTarget(); document.createElement = () => new EventTarget();
  Object.assign(context, { document, EventTarget, Event, CustomEvent, MouseEvent, Reflect, setTimeout, clearTimeout });
  if (!vm.isContext(context)) vm.createContext(context);
  for (const f of ['protocol-contract.js', 'protocol-channel.js', 'ws-protocol-main.js']) vm.runInContext(fs.readFileSync(path.join(LIENZO, f), 'utf8'), context);
  const ch = context.window.GLTProtocolChannel; if (!ch?.paired) throw new Error('el canal del protocolo no se emparejó');
  let n = 0;
  const request = op => { let ok = null; const id = 'test-' + (++n); const off = ch.on('result', r => { if (r.requestId === id) ok = r.ok; }); ch.command({ ...op, requestId: id }); off(); return ok; };
  const status = () => { let s = null; const off = ch.on('status', v => { s = v; }); ch.query(); off(); return s; };
  return { on: ch.on, command: ch.command, query: ch.query, request, status, stats: ch.stats };
}
module.exports = { loadProtocolMain };
