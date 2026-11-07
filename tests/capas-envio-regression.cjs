// Capas (experimental) · Envío automático (nucleo/envio.mjs, puro): frontera de abajo arriba, capa en vivo, cuenta atrás con el reloj,
// detector (opacidad de capa, borrador sobre lo enviado, ocultas, sin reloj), divergencias, reanudación probada sin duplicados ni
// desorden, aviso antes de «Listo» y el paquete capas-nucleo.js con el mismo comportamiento. Sin navegador ni red.
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..'), imp = m => import(pathToFileURL(path.join(R, 'Modulos/Lienzo/capas/nucleo', m + '.mjs')).href);
let ok = 0; const t = (n, f) => { f(); ok++; console.log('PASS ' + n); };
(async () => {
  const { Documento } = await imp('documento'), { Libro } = await imp('libro'), E = await imp('envio');
  const pincel = (x, y, n = 3, g = 12, col = '#E02020', a = 10) => { const v = [1, 0, [col, g, a], x, y]; for (let i = 1; i < n; i++) v.push(10, 3); return v; };
  const borrador = (x, y, g = 20) => [2, 0, g, x, y, 30, 0, 30, 0];
  const relojA = ms => ({ clase: 'A', ms }), T = 75000;
  // Simula el envío completo de un plan en el libro (como harían el emisor y el integrador): programado y escrito.
  let pid = 500;
  const enviar = (doc, libro, plan, { cortarTras = null } = {}) => { libro.abrir(plan); let k = 0; for (const o of plan.ops) { libro.encolada(o.local); const ref = libro.ops.get(o.local).ref, id = ++pid; libro.despacho({ stage: 'scheduled', d: 1, packetId: id, ref }); if (cortarTras === null || k < cortarTras) libro.despacho({ stage: 'written', d: 1, packetId: id, ref }); else libro.despacho({ stage: 'cancelled', d: 1, packetId: id, ref }); k++; } libro.cerrar('fin'); E.marcarEnviadas(doc, libro); };
  const nuevo = () => { const doc = new Documento({ turno: 1 }), libro = new Libro({ turno: 1 }); return { doc, libro }; };

  t('una capa con tiempo: LOCAL con cuenta atrás y nada que hacer', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); for (let i = 0; i < 20; i++) doc.dibujar(a, pincel(100 + i * 10, 100));
    const s = E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T }); assert.equal(s.estado, 'local'); assert.equal(s.accion, null); assert.equal(s.pendientes, 20); assert(s.envioEnMs > 40000 && s.envioEnMs < 50000, s.envioEnMs); });
  t('sin tiempo suficiente: enviar la capa más baja (motivo tiempo)', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'), b = doc.crear('B'); doc.dibujar(a, pincel(10, 10)); doc.dibujar(b, pincel(20, 20));
    const s = E.estadoEnvio({ doc, libro, reloj: relojA(5000), turnoMs: T }); assert.equal(s.accion.tipo, 'enviar'); assert.equal(s.accion.capa, a); assert.equal(s.accion.motivo, 'tiempo'); assert.equal(s.plan.ops.length, 1); });
  t('tras enviar la capa baja queda EN VIVO: lo nuevo se envía al momento aunque sobre tiempo; la de encima sigue local', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'), b = doc.crear('B'); doc.dibujar(a, pincel(10, 10)); doc.dibujar(b, pincel(20, 20));
    enviar(doc, libro, E.planDe(doc, libro, a)); assert.equal(E.frontera(doc, libro), 0); let s = E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T }); assert.equal(s.estado, 'local'); assert.equal(s.filas[0].tipo, 'en-vivo');
    doc.dibujar(a, pincel(30, 30)); s = E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T }); assert.equal(s.accion?.motivo, 'en-vivo'); assert.equal(s.accion.capa, a); assert.equal(s.plan.ops.length, 1); });
  t('al enviar la de encima, la de abajo deja de admitir trazos (tapadaPorPublicado) y lo enviado no se deshace ni se mueve', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'), b = doc.crear('B'); doc.dibujar(a, pincel(10, 10)); doc.dibujar(b, pincel(20, 20));
    enviar(doc, libro, E.planDe(doc, libro, a)); enviar(doc, libro, E.planDe(doc, libro, b)); assert.throws(() => doc.dibujar(a, pincel(1, 1)), /encima/); assert.equal(doc.deshacer(b), false); assert.throws(() => doc.mover(b, 0)); assert.throws(() => doc.eliminar(b)); });
  t('opacidad de capa < 1: PAUSADO con el motivo, sin acción (no se salta ni se degrada)', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(10, 10)); doc.opacidad(a, .5);
    const s = E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }); assert.equal(s.estado, 'pausado'); assert.equal(s.accion, null); assert(/opacidad/.test(s.motivo)); });
  t('borrador que toca lo enviado de una capa inferior: PAUSADO; si no lo toca, se envía', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'), b = doc.crear('B'); doc.dibujar(a, pincel(100, 100, 5, 20)); enviar(doc, libro, E.planDe(doc, libro, a));
    doc.dibujar(b, borrador(100, 100)); let s = E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }); assert.equal(s.estado, 'pausado'); assert(/borrador/i.test(s.motivo));
    doc.deshacer(b); doc.dibujar(b, borrador(900, 700)); s = E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }); assert.equal(s.accion?.capa, b); });
  t('borrador dentro de la propia capa (sin nada debajo enviado): se envía', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(100, 100, 5, 20)); doc.dibujar(a, borrador(100, 100));
    const s = E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }); assert.equal(s.accion?.capa, a); assert.equal(s.plan.ops.length, 2); });
  t('capa oculta por debajo de la que se envía: aviso; después queda EXCLUIDA («no se enviará»)', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'), b = doc.crear('B'); doc.dibujar(a, pincel(10, 10)); doc.dibujar(b, pincel(20, 20)); doc.visible(a, false);
    let s = E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }); assert.equal(s.accion?.capa, b); assert(s.avisos.some(x => /oculta/.test(x)));
    enviar(doc, libro, s.plan); s = E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }); assert.equal(s.filas[0].tipo, 'excluida'); assert(s.avisos.some(x => /no se enviarán/.test(x))); });
  t('sin reloj fiable (clase C): PAUSADO sin envío automático; «Enviar ahora» (opcional) sí envía', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(10, 10));
    let s = E.estadoEnvio({ doc, libro, reloj: { clase: 'C', ms: null, motivo: 'multijugador' }, turnoMs: T }); assert.equal(s.estado, 'pausado'); assert(s.sinReloj); assert.equal(s.accion, null);
    s = E.estadoEnvio({ doc, libro, reloj: { clase: 'C', ms: null }, turnoMs: T, forzar: true }); assert.equal(s.accion?.motivo, 'manual'); });
  t('vaciar una capa ya enviada: ERROR de divergencia (Gartic conserva lo enviado)', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(10, 10)); enviar(doc, libro, E.planDe(doc, libro, a)); doc.vaciar(a);
    const s = E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T }); assert.equal(s.estado, 'error'); assert(/no se puede retirar/.test(s.motivo)); });
  t('envío en curso: ENVIANDO n/m; bloqueo del integrador: PAUSADO; anomalía del libro: ERROR', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(10, 10));
    assert.equal(E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T, enCurso: { capa: a, total: 3, escritas: 1 } }).estado, 'enviando');
    assert.equal(E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T, bloqueo: 'socket perdido' }).estado, 'pausado');
    libro.anomalias.push({ motivo: 'escritura no solicitada' }); assert.equal(E.estadoEnvio({ doc, libro, reloj: relojA(1000), turnoMs: T }).estado, 'error'); });
  t('todo enviado: VERIFICACIÓN PENDIENTE (escrito ≠ aceptado); tras conciliar con la lista del servidor: VERIFICADO', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(10, 10)); const plan = E.planDe(doc, libro, a); enviar(doc, libro, plan);
    let s = E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T }); assert.equal(s.estado, 'verificacion'); const o = [...libro.ops.values()][0], v = JSON.parse(JSON.stringify(o.v)); v[1] = o.idGartic; libro.conciliar([v]);
    s = E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T }); assert.equal(s.estado, 'verificado'); });
  t('reanudación tras parada: un sufijo cancelado se libera y se replanifica con otra huella; sin duplicados', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); for (let i = 0; i < 5; i++) doc.dibujar(a, pincel(10 + i * 30, 10));
    enviar(doc, libro, E.planDe(doc, libro, a), { cortarTras: 2 }); const r = E.reanudable(doc, libro); assert(r.ok); assert.equal(r.liberadas.length, 3);
    const p2 = E.planDe(doc, libro, a, { sal: 'r1' }); assert.equal(p2.ops.length, 3); libro.abrir(p2); assert.equal(new Set([...libro.ops.values()].map(o => o.local)).size, 5); });
  t('reanudación con estado incierto o con un hueco en medio: NO (motivo)', () => { let { doc, libro } = nuevo(); let a = doc.crear('A'); for (let i = 0; i < 3; i++) doc.dibujar(a, pincel(10 + i * 30, 10));
    const p = E.planDe(doc, libro, a); libro.abrir(p); for (const o of p.ops) libro.encolada(o.local); libro.cerrar('recarga', { sinInfo: true }); let r = E.reanudable(doc, libro); assert(!r.ok); assert(/incierto/.test(r.motivo));
    ({ doc, libro } = nuevo()); a = doc.crear('A'); for (let i = 0; i < 3; i++) doc.dibujar(a, pincel(10 + i * 30, 10)); enviar(doc, libro, E.planDe(doc, libro, a));
    const ops = [...libro.ops.values()].sort((x, y) => x.ref - y.ref); const lista = ops.filter((o, k) => k !== 0).map(o => { const v = JSON.parse(JSON.stringify(o.v)); v[1] = o.idGartic; return v; }); libro.conciliar(lista);
    r = E.reanudable(doc, libro, { conLista: true }); assert(!r.ok); assert(/Orden no reproducible/.test(r.motivo)); });
  t('antes de «Listo»: con pendientes o envío en curso pide decisión; sin nada pendiente, nada', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'); doc.dibujar(a, pincel(10, 10));
    let g = E.antesDeListo(E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T })); assert(g && g.pendientes === 1); enviar(doc, libro, E.planDe(doc, libro, a));
    g = E.antesDeListo(E.estadoEnvio({ doc, libro, reloj: relojA(60000), turnoMs: T })); assert.equal(g, null); });
  t('el plan conserva la operación capturada (solo el id va a 0) y no toca el documento', () => { const { doc, libro } = nuevo(); const a = doc.crear('A'), v = pincel(10, 10, 6, 7, '#2040E0', 6); doc.dibujar(a, v); const antes = JSON.stringify(doc.exportar());
    const p = E.planDe(doc, libro, a); assert.deepEqual(p.items[0], v); assert.equal(JSON.stringify(doc.exportar()), antes); });
  // El paquete del mundo aislado expone lo mismo.
  const c = {}; c.window = c; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(R, 'Modulos/Lienzo/capas/capas-nucleo.js'), 'utf8'), c);
  t('capas-nucleo.js expone la política de envío', () => { for (const k of ['estadoEnvio', 'planDe', 'frontera', 'marcarEnviadas', 'reanudable', 'antesDeListo']) assert.equal(typeof c.GLTCapasNucleo[k], 'function', k); });
  console.log(`TODO PASS · ${ok}/${ok}`);
})().catch(e => { console.error('FAIL', e.stack || e); process.exit(1); });
