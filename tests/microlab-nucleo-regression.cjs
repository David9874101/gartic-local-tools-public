// Laboratorio de microparches · núcleo puro (microlab-nucleo.js): reloj desglosado, guardas basadas en hechos y transmisión de las 8
// formas con un emisor simulado (escrituras, cancelaciones, cambios de turno, presupuesto de 12 s, clics dobles). Sin navegador ni red.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const R = path.join(__dirname, '..');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('PASS ' + n); };
const c = { window: {} }; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(R, 'Modulos/Lienzo/microlab/microlab-nucleo.js'), 'utf8'), c);
const M = c.window.GLTMicrolabNucleo, J = v => JSON.parse(JSON.stringify(v));
const relojH = (o = {}) => ({ reloj: { turno: 0, ronda: 1, inicio: 100000, origen: 'evento', llegada: 100400, speed: 3, speedFuente: 'ajuste 18 enviado', ...(o.reloj || {}) }, turn: 0, ronda: 1, ahora: 110000, duracion: 75000, ...o, ...(o.reloj ? { reloj: { turno: 0, ronda: 1, inicio: 100000, origen: 'evento', llegada: 100400, speed: 3, speedFuente: 'ajuste 18 enviado', ...o.reloj } } : {}) });
const base = (o = {}) => { const rh = relojH(o.relojHechos || {}); return { origen: 'https://garticphone.com', pantalla: 'draw', turn: 0, ronda: 1, roundContext: true, observed: true, enabled: true, socketOpen: true, openSockets: 1, queued: 0, resync: 'idle', oculta: false,
  space: { w: 1516, h: 848, scale: 1 }, modo: { secreto: false, referencia: false, base: { background: 0, marks: 0, floor: 0 } }, lista: { turn: 0, items: 0, overflow: false, base: true }, pixeles: { revisados: 2, conTinta: 0 }, capasActivas: false,
  declaracion: { privada: true, normal: true }, usado: false, enCurso: false, relojHechos: rh, reloj: M.reloj(rh), ...o }; };
(async () => {
  await t('plan: exactamente las 8 formas tipo 6 de la prueba real, opacas y grosor 1', () => {
    assert.strictEqual(M.PLAN.length, 8); assert.deepStrictEqual(J(M.vector(M.PLAN[0])), [6, 0, ['#ABCDEF', 1, 10], 140, 40, 141, 41]); assert.deepStrictEqual(J(M.vector(M.PLAN[7])), [6, 0, ['#FFE7D5', 1, 10], 220, 107, 221, 108]); assert.strictEqual(M.LIMITES.ops, 8); assert.strictEqual(M.LIMITES.presupuestoMs, 12000); });
  await t('reloj: inicio, duración, transcurrido y restante por separado (speed 3 = 75 s)', () => { const r = M.reloj(relojH()); assert.deepStrictEqual([r.estado, r.duracionMs, r.transcurridoMs, r.restanteMs, r.inicioMs], ['suficiente', 75000, 10000, 65000, 100000]); });
  await t('reloj: el caso del usuario (inicio de otra ronda) no se presenta como «0 s»: es contradictorio', () => {
    const r = M.reloj(relojH({ reloj: { inicio: 15385.7, llegada: 160000 }, ahora: 170000 })); assert.strictEqual(r.estado, 'contradictorio'); assert.strictEqual(r.ok, false); assert.match(r.motivo, /no corresponde a la llegada/); });
  await t('reloj: la llegada a /draw puede ser algo anterior al evento (orden no medido en real)', () => assert.strictEqual(M.reloj(relojH({ reloj: { llegada: 99700 } })).estado, 'suficiente'));
  await t('reloj: página cargada dentro del turno → contradictorio (el inicio sería el de la carga)', () => { const r = M.reloj(relojH({ reloj: { llegadaCarga: true } })); assert.strictEqual(r.estado, 'contradictorio'); assert.match(r.motivo, /cargó/); });
  await t('reloj: turno ya vencido según la duración → contradictorio, no insuficiente', () => { const r = M.reloj(relojH({ reloj: { inicio: 0, llegada: 300 }, ahora: 170000 })); assert.strictEqual(r.estado, 'contradictorio'); });
  await t('reloj: velocidad desconocida, preset o reloj condicionado → desconocido (nunca ilimitado)', () => {
    for (const o of [{ reloj: { speed: null, speedFuente: 'preset 4: velocidad no observada' } }, { duracion: null, reloj: { speed: 4 } }]) { const r = M.reloj(relojH(o)); assert.deepStrictEqual([r.estado, r.ok, r.ilimitado], ['desconocido', false, false]); } });
  await t('reloj: inicio de otro turno u otra ronda → desconocido', () => { assert.strictEqual(M.reloj(relojH({ ronda: 2 })).estado, 'desconocido'); assert.strictEqual(M.reloj(relojH({ turn: 1 })).estado, 'desconocido'); });
  await t('reloj: dato del servidor (reconexión) no exige la llegada', () => { const r = M.reloj(relojH({ reloj: { origen: 'servidor', llegada: null, inicio: 90000 } })); assert.deepStrictEqual([r.estado, r.restanteMs], ['suficiente', 55000]); });
  await t('reloj: menos de 20 s → insuficiente', () => assert.strictEqual(M.reloj(relojH({ ahora: 160000 })).estado, 'insuficiente'));
  await t('guardas: todo correcto → ok', () => { const g = M.guardas(base()); assert.strictEqual(g.ok, true, g.motivo); assert.strictEqual(g.guardas.length, 11); });
  const bloquea = async (n, o, id) => t('guarda ' + id + ': ' + n, () => { const g = M.guardas(base(o)); assert.strictEqual(g.ok, false); assert.strictEqual(g.bloqueo, id, g.motivo); });
  await bloquea('fuera de Gartic', { origen: 'https://example.invalid' }, 'origen');
  await bloquea('envío ya usado en esta sesión', { usado: true }, 'sesion');
  await bloquea('envío en curso (clic doble)', { enCurso: true }, 'sesion');
  await bloquea('fuera de /draw', { pantalla: 'memory' }, 'turno');
  await bloquea('dos sockets abiertos', { openSockets: 2 }, 'socket');
  await bloquea('socket cerrado', { socketOpen: false }, 'socket');
  await bloquea('SECRETO', { modo: { secreto: true, referencia: false, base: { background: 0, marks: 0, floor: 0 } } }, 'modo');
  await bloquea('turno con fondo', { modo: { secreto: false, referencia: false, base: { background: 3, marks: 0, floor: 0 } } }, 'modo');
  await bloquea('sin estado del servidor del turno', { modo: { secreto: false, referencia: false, base: null } }, 'modo');
  await bloquea('el turno ya tiene operaciones', { lista: { turn: 0, items: 1, overflow: false, base: true } }, 'vacio');
  await bloquea('tinta visible sin historial (no se deduce del historial)', { pixeles: { revisados: 2, conTinta: 12 } }, 'vacio');
  await bloquea('lienzo no legible', { pixeles: null }, 'vacio');
  await bloquea('Capas activo', { capasActivas: true }, 'vacio');
  await bloquea('cola no vacía', { queued: 1 }, 'cola');
  await bloquea('escala distinta', { space: { w: 1516, h: 848, scale: 0.5 } }, 'espacio');
  await bloquea('pestaña oculta', { oculta: true }, 'visible');
  await bloquea('velocidad desconocida', { relojHechos: { reloj: { speed: null } } }, 'tiempo');
  await bloquea('sin declaración del usuario', { declaracion: { privada: true, normal: false } }, 'declaracion');
  await t('el botón se ofrece con todo verificado salvo la declaración', () => { assert.strictEqual(M.listoParaConfirmar(base({ declaracion: null })), true); assert.strictEqual(M.listoParaConfirmar(base({ declaracion: null, queued: 2 })), false); });

  // Emisor simulado: cada orden se programa y se escribe a los 135 ms (como la separación del planificador real).
  const sim = (o = {}) => { let ahora = 0, fn = null; const enviadas = [], canceladas = []; let pid = 123862; const h = { ...base(), ...(o.hechos || {}) };
    const dep = { hechos: () => (o.cambia ? o.cambia(h, enviadas.length, ahora) : h), referencia: (() => { let r = 9000000; return () => r++; })(), ahora: () => ahora, signal: o.signal,
      suscribir: f => { fn = f; return () => { fn = null; }; }, cancelar: ref => canceladas.push(ref),
      enviar: (v, ref) => { if (o.rechaza) return false; enviadas.push({ v, ref }); const id = ++pid; fn?.({ stage: 'scheduled', actionId: ref, packetId: id }); if (!o.sinEscritura?.(enviadas.length)) queueMicrotask(() => { ahora += 135; fn?.({ stage: o.cancela?.(enviadas.length) ? 'cancelled' : 'written', actionId: ref, packetId: id }); if (o.duplica) fn?.({ stage: 'written', actionId: ref, packetId: id }); }); return true; },
      esperar: async ms => { ahora += ms * (o.lento || 1); await new Promise(r => setImmediate(r)); } };
    return { dep, enviadas, canceladas, h, avanza: ms => { ahora += ms; } }; };
  await t('transmisión: 8/8 escritas, en orden, ids y etapas registrados', async () => { const s = sim(), r = J(await M.transmitir(s.dep));
    assert.deepStrictEqual([r.ok, r.estado, r.ops.length], [true, 'enviado', 8]); assert.deepStrictEqual(r.ops.map(o => o.id), [123863, 123864, 123865, 123866, 123867, 123868, 123869, 123870]);
    assert.ok(r.ops.every(o => o.estado === 'escrita' && o.etapas.length === 2)); assert.deepStrictEqual(J(s.enviadas.map(e => e.v.slice(3))), J(M.PLAN.map(p => p.slice(1)))); });
  await t('transmisión: preflight fallido → no envía nada', async () => { const s = sim({ hechos: { queued: 3 } }), r = await M.transmitir(s.dep); assert.strictEqual(r.estado, 'bloqueado'); assert.strictEqual(s.enviadas.length, 0); });
  await t('transmisión: cambio de turno a mitad → se detiene, cancela lo pendiente y no reintenta', async () => {
    const s = sim({ cambia: (h, n) => (n >= 3 ? { ...h, turn: 1 } : h), sinEscritura: n => n === 3 }), r = J(await M.transmitir(s.dep));
    assert.deepStrictEqual([r.ok, r.estado, s.enviadas.length], [false, 'interrumpido', 3]); assert.match(r.motivo, /turno/); assert.deepStrictEqual(s.canceladas, [s.enviadas[2].ref]); });
  await t('transmisión: socket perdido → se detiene', async () => { const s = sim({ cambia: (h, n) => (n >= 2 ? { ...h, socketOpen: false } : h), sinEscritura: n => n === 2 }), r = await M.transmitir(s.dep); assert.match(r.motivo, /WebSocket/); assert.strictEqual(s.enviadas.length, 2); });
  await t('transmisión: presupuesto de 12 s agotado → se detiene sin enviar más', async () => { const s = sim({ sinEscritura: n => n === 1, lento: 100 }), r = await M.transmitir(s.dep); assert.match(r.motivo, /12 s/); assert.strictEqual(s.enviadas.length, 1); });
  await t('transmisión: el emisor cancela una operación → se detiene', async () => { const s = sim({ cancela: n => n === 4 }), r = J(await M.transmitir(s.dep)); assert.strictEqual(r.ok, false); assert.strictEqual(r.ops.length, 4); assert.strictEqual(r.ops[3].estado, 'cancelada'); });
  await t('transmisión: escritura duplicada → anomalía y parada', async () => { const s = sim({ duplica: true }), r = await M.transmitir(s.dep); assert.match(r.motivo, /duplicada/); assert.strictEqual(s.enviadas.length, 1); });
  await t('transmisión: orden rechazada por el emisor → parada', async () => { const s = sim({ rechaza: true }), r = J(await M.transmitir(s.dep)); assert.strictEqual(r.ops[0].estado, 'rechazada'); assert.strictEqual(r.ok, false); });
  await t('transmisión: Lienzo desactivado (señal) → parada', async () => { const ac = { aborted: false }; const s = sim({ signal: ac, cambia: (h, n) => { if (n >= 2) ac.aborted = true; return h; }, sinEscritura: n => n === 2 }), r = await M.transmitir(s.dep); assert.match(r.motivo, /desactivaron/); });
  await t('transmisión: el turno se queda con menos de 5 s → parada', async () => { const s = sim({ cambia: (h, n) => (n >= 5 ? { ...h, relojHechos: { ...h.relojHechos, ahora: 171000 } } : h), sinEscritura: n => n === 5 }), r = await M.transmitir(s.dep); assert.match(r.motivo, /Tiempo/); assert.strictEqual(s.enviadas.length, 5); });
  // Planes de validación (2026-11-12).
  await t('planes: micro8 intacto; escala128 = 128 opacos de color único dentro del lienzo; alfa20 = 20 con opacidades 1–10', () => {
    const P = M.PLANES; assert.deepStrictEqual(J(P.micro8.ops), J(M.PLAN)); assert.strictEqual(P.micro8.presupuestoMs, 12000);
    assert.strictEqual(P.escala128.ops.length, 128); assert.strictEqual(new Set(P.escala128.ops.map(p => p[0])).size, 128); assert.strictEqual(new Set(P.escala128.ops.map(p => parseInt(p[0].slice(1, 3), 16))).size, 128);
    assert.strictEqual(P.alfa20.ops.length, 20); assert.deepStrictEqual([...new Set(P.alfa20.ops.map(p => p[5]))].sort((a, b) => a - b), [1, 2, 3, 5, 7, 8, 10]);
    for (const pl of Object.values(P)) for (const p of pl.ops) { const v = J(M.vector(p)); assert.ok(v[0] === 6 && v[2][1] === 1 && Number.isInteger(v[2][2]) && v[2][2] >= 1 && v[2][2] <= 10 && /^#[0-9A-F]{6}$/.test(v[2][0]));
      assert.ok(v.slice(3).every(Number.isInteger) && v[3] >= 0 && v[4] >= 0 && v[5] <= 1516 && v[6] <= 848 && v[5] > v[3] && v[6] > v[4]); }
    assert.ok(P.escala128.minimoMs >= P.escala128.presupuestoMs + 10000 && P.escala128.presupuestoMs >= 128 * 141 * 2); assert.strictEqual(M.planDe('desconocido').id, 'micro8'); });
  await t('transmisión escala128: 128/128 en orden; el plan no se mezcla con micro8', async () => { const s = sim(); s.dep.plan = 'escala128'; const r = J(await M.transmitir(s.dep));
    assert.deepStrictEqual([r.ok, r.plan, r.ops.length, s.enviadas.length], [true, 'escala128', 128, 128]); assert.deepStrictEqual(J(s.enviadas.map(e => e.v.slice(3))), J(M.PLANES.escala128.ops.map(p => p.slice(1, 5)))); assert.match(r.motivo, /128\/128/); });
  await t('transmisión alfa20: la opacidad del plan llega al vector', async () => { const s = sim(); s.dep.plan = 'alfa20'; const r = J(await M.transmitir(s.dep));
    assert.strictEqual(r.ok, true); assert.deepStrictEqual(J(s.enviadas.map(e => e.v[2][2])), J(M.PLANES.alfa20.ops.map(p => p[5]))); });
  await t('transmisión escala128: su presupuesto (45 s) también corta', async () => { const s = sim({ sinEscritura: n => n === 1, lento: 400 }); s.dep.plan = 'escala128'; const r = await M.transmitir(s.dep); assert.match(r.motivo, /45 s/); assert.strictEqual(s.enviadas.length, 1); });
  console.log(`OK microlab-nucleo-regression ${ok}`);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
