// Capas · Importar o restaurar un proyecto: el libro solo se conserva si es de ESTE turno de ESTA partida. Toda partida empieza en
// el turno 0, así que coincidir el número de turno no basta (origen probable del historial=1/libro=1 en un turno limpio). La función
// se extrae del fuente real (capas-lienzo.js) y se evalúa con un Libro real del núcleo y la lista del servidor simulada.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..');
let ok = 0; const t = (n, f) => { f(); ok++; console.log('PASS ' + n); };
(async () => {
  const { Libro } = await import(pathToFileURL(path.join(R, 'Modulos/Lienzo/capas/nucleo/libro.mjs')).href);
  const src = fs.readFileSync(path.join(R, 'Modulos/Lienzo/capas/capas-lienzo.js'), 'utf8');
  const a = src.indexOf('function identidadLibro('), b = src.indexOf('function sustituir(', a); assert.ok(a > 0 && b > a, 'identidadLibro en el fuente');
  const sustituir = src.slice(b, src.indexOf('\n  const dosPasos', b));
  assert.match(sustituir, /mismoTurno&&id\.ok\?r\.libro:/, 'el libro solo se conserva con identidad comprobada');
  assert.match(sustituir, /if\(id&&!id\.ok&&!id\.otra\)\{say\('No se restaura: '\+id\.motivo,5000\);return;\}/, 'sin decidir: no cambia nada');
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(src.slice(a, b) + ';this.identidadLibro=identidadLibro;', ctx);
  const id = (lb, turno) => JSON.parse(JSON.stringify(ctx.identidadLibro(lb, turno)));
  const lista = (turn, items, extra = {}) => { ctx.window.GLTStrokeProtocol = { turnLog: () => ({ turn, base: { background: [] }, overflow: false, items: items.map(v => ({ o: 's', v })), ...extra }) }; };
  // Libro con dos operaciones entregadas (escritas) en el turno 0 de una partida A.
  const forma = (x, c = '#ABCDEF') => [6, 0, [c, 1, 10], x, 40, x + 1, 41];
  const lb = new Libro({ turno: 0, sigRef: 7000000 }); const plan = { ops: [{ local: 'o1', capa: 'c1', v: forma(140) }, { local: 'o2', capa: 'c1', v: forma(150) }], capas: ['c1'], turno: 0, huella: 'h1' };
  lb.abrir(plan); let pid = 123860; const enviado = [];
  for (const o of plan.ops) { lb.encolada(o.local); const op = lb.ops.get(o.local), idG = ++pid; lb.despacho({ stage: 'scheduled', d: 1, packetId: idG, ref: op.ref }); lb.despacho({ stage: 'written', d: 1, packetId: idG, ref: op.ref }); enviado.push([6, idG, ...o.v.slice(2)]); }
  lb.cerrar('completo');
  t('misma partida: lo entregado consta en la lista del servidor → se conserva', () => { lista(0, enviado); const r = id(lb, 0); assert.strictEqual(r.ok, true, r.motivo); });
  t('otra partida con el mismo turno 0 (lista vacía) → no se conserva; se avisa', () => { lista(0, []); const r = id(lb, 0); assert.deepStrictEqual([r.ok, r.otra], [false, true]); assert.match(r.motivo, /no constan/); });
  t('mismo id pero otro contenido en el servidor → no cuenta como presente', () => { lista(0, enviado.map(v => [v[0], v[1], ['#000000', 1, 10], ...v.slice(3)])); assert.strictEqual(id(lb, 0).otra, true); });
  t('coincidencia parcial → no se decide (no se toca nada)', () => { lista(0, [enviado[0]]); const r = id(lb, 0); assert.deepStrictEqual([r.ok, !!r.otra], [false, false]); });
  t('sin lista del servidor del turno → espera, no se decide', () => { ctx.window.GLTStrokeProtocol = { turnLog: () => null }; const r = id(lb, 0); assert.deepStrictEqual([r.ok, r.espera], [false, true]); });
  t('lista de otro turno o desbordada → espera', () => { lista(1, enviado); assert.strictEqual(id(lb, 0).espera, true); lista(0, enviado, { overflow: true }); assert.strictEqual(id(lb, 0).espera, true); });
  t('libro sin nada entregado → no depende de la partida', () => { const v = new Libro({ turno: 0, sigRef: 7000000 }); ctx.window.GLTStrokeProtocol = { turnLog: () => null }; assert.strictEqual(id(v, 0).ok, true); });
  console.log(`OK capas-identidad-libro-regression ${ok}/7`);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
