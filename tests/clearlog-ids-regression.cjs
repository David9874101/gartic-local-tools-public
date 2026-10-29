'use strict';
// Regresión v4.6.24: "Limpiar registro" no debe reutilizar sourceStrokeId ni actionId.
// MAIN agrupa el historial remoto por 's:<sourceStrokeId>' y 'a:<actionId>' y solo vacía esos grupos al cambiar de turno
// (ws-protocol-main.js:17-20,72). Un id reutilizado tras clearLog hacía que deshacer B emitiera d:2 también sobre A.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const load = (ctx, f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
const events = [], history = [];
const noop = () => {};
const window = { addEventListener: noop, dispatchEvent: noop };
window.GLTStrokeProtocol = {
  status: () => ({ observed: true, socketOpen: true, enabled: true }), subscribe: noop, enable: noop, bootstrapWhite: noop,
  event: op => { events.push(op); return true; }, cancelPending: noop, nativeHistory: (kind, h) => history.push({ kind, ...h }),
};
const ctx = vm.createContext({ window, document: { addEventListener: noop, dispatchEvent: noop }, performance: { now: () => 0 }, structuredClone, console });
load(ctx, 'Modulos/Lienzo/document.js');
load(ctx, 'Modulos/Lienzo/proxy.js');
const proxy = window.GLTCanvasProxy;
assert.equal(proxy.setMirrorEnabled(true), true, 'proxy activo con el stub del protocolo');

function drawStroke(y) {
  const id = proxy.beginStroke({ tool: 'brush', color: '#000000', opacity: 1, size: 6, device: 'mouse', point: [10, y] });
  proxy.moveStroke(id, [[20, y], [30, y]]); proxy.endStroke(id); return id;
}
const lasso = () => { proxy.record({ type: 'lasso', tool: 'lasso', color: '#3366FF', opacity: 1, points: [[10, 10], [60, 10], [30, 50]] }); return events.filter(e => e.type === 'lasso').at(-1).actionId; };

const strokeA = drawStroke(10), lassoA = lasso();
proxy.clearLog();
const strokeB = drawStroke(40), lassoB = lasso();

assert.notEqual(strokeB, strokeA, `sourceStrokeId reutilizado tras clearLog (A=${strokeA}, B=${strokeB})`);
assert.ok(Number.isInteger(lassoA) && Number.isInteger(lassoB), 'el lazo recibe actionId del ledger');
assert.notEqual(lassoB, lassoA, `actionId reutilizado tras clearLog (A=${lassoA}, B=${lassoB})`);

// Deshacer tras limpiar debe apuntar solo a acciones posteriores a la limpieza.
proxy.record({ type: 'undo' });
const h = history.at(-1);
assert.ok(h, 'deshacer remoto solicitado');
assert.ok(h.actionId !== lassoA && h.sourceStrokeId !== strokeA, `deshacer apunta a una acción anterior a clearLog: ${JSON.stringify(h)}`);
console.log(`PASS clearLog sin reutilizar ids (trazo ${strokeA}→${strokeB}, lazo ${lassoA}→${lassoB})`);

// Ctrl+Z sobre una acción ANTERIOR a clearLog: el pintor la conserva en su pila de deshacer, así que el
// historial remoto debe seguir pudiendo retirarla (si no, local y remoto divergen).
{
  const before = history.length;
  proxy.clearLog();
  proxy.record({ type: 'undo' });
  const h2 = history[before];
  assert.ok(h2, 'deshacer tras clearLog sin acciones nuevas debe seguir solicitando el deshacer remoto');
  assert.ok(h2.actionId !== undefined || h2.sourceStrokeId !== undefined, 'el deshacer remoto identifica la acción');
  console.log('PASS deshacer remoto de una acción anterior a clearLog');
}
