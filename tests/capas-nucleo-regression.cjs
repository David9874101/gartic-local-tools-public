// Capas (experimental) · Núcleo: las 197 pruebas de tests/capas-nucleo (102 + 79 de la composición + 14 del estado temporal + 2 del plan guardado a mitad + 7 de la validación del plan optimizado + 16 de la recuperación exacta, 2026-11-13) (módulos nucleo/*.mjs, única fuente de las reglas), el paquete
// capas-nucleo.js al día con esos módulos y el paquete cargado como script clásico con el mismo comportamiento que los módulos.
const {execFileSync} = require('child_process'), path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert'), {pathToFileURL} = require('url');
const R = path.join(__dirname, '..');
const out = execFileSync(process.execPath, [path.join(__dirname, 'capas-nucleo', 'todas.mjs')], { encoding: 'utf8' });
assert(/TODO PASS · 260\/260/.test(out), 'núcleo: ' + out.split('\n').filter(l => /FAIL|FALLOS|TODO/.test(l)).join(' | '));
console.log('PASS núcleo 260/260');
execFileSync(process.execPath, [path.join(R, 'Modulos/Lienzo/capas/empaquetar.mjs'), '--comprobar'], { stdio: 'pipe' });
console.log('PASS capas-nucleo.js al día con nucleo/*.mjs');
(async () => {
  const c = {}; c.window = c; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(R, 'Modulos/Lienzo/capas/capas-nucleo.js'), 'utf8'), c, { filename: 'capas-nucleo.js' });
  const N = c.GLTCapasNucleo, D = await import(pathToFileURL(path.join(R, 'Modulos/Lienzo/capas/nucleo/documento.mjs')).href), P = await import(pathToFileURL(path.join(R, 'Modulos/Lienzo/capas/nucleo/planificador.mjs')).href);
  const guion = (Doc, plan) => { const d = new Doc({ turno: 3 }), a = d.crear('A'), b = d.crear('B'); d.dibujar(a, [1, 0, ['#E02020', 30, 10], 100, 100, 50, 0, 50, 10]); d.dibujar(b, [2, 0, 20, 120, 100, 40, 0]); d.dibujar(b, [7, 0, ['#2040E0', 4, 6], 300, 300, 400, 380]); d.deshacer(b); d.rehacer(b); d.mover(a, 1); const p = plan(d, { hasta: d.capas[1].id }); return JSON.stringify([d.exportar(), p.items, p.huella, p.incidencias]); };
  assert.strictEqual(guion(N.Documento, N.planificar), guion(D.Documento, P.planificar), 'el paquete se comporta como los módulos');
  console.log('PASS paquete clásico = módulos (documento, historial, orden, plan, huella, detector)');
  console.log('OK capas-nucleo-regression');
})().catch(e => { console.error(e); process.exit(1); });
