// Ciclo de vida de módulos: máquina de estados, carreras, errores y Resource Manager, con módulos de prueba.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ctx = { window: new EventTarget(), document: new EventTarget(), setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame: f => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, AbortController, Promise, Error, Set, Map, Object, String, Date, console, URL: { createObjectURL: () => 'blob:x', revokeObjectURL: u => { revoked.push(u); } } };
const revoked = []; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core-lifecycle.js'), 'utf8'), ctx);
const { createManager, createScope } = ctx.window.GLTLifecycle, sleep = ms => new Promise(r => setTimeout(r, ms));
const make = (over = {}) => { const calls = []; const spec = { id: 'm', load: () => { calls.push('load'); }, enable: () => { calls.push('enable'); }, disable: () => { calls.push('disable'); }, unload: () => { calls.push('unload'); }, ...over }; return { calls, spec }; };
const manager = (o = {}) => { const events = [], saved = []; const m = createManager({ emit: e => events.push(e.state), persist: async (id, on) => { saved.push([id, on]); }, stepMs: 60, ...o }); return { m, events, saved }; };
(async () => {
  { // Secuencia normal e idempotencia
    const { m, events } = manager(), { calls, spec } = make(); m.define(spec);
    await m.set('m', true); assert.strictEqual(m.status('m').state, 'ACTIVE'); await m.set('m', true); await m.set('m', true);
    assert.deepStrictEqual(calls, ['load', 'enable'], 'activar dos veces no repite nada');
    await m.set('m', false); await m.set('m', false); assert.strictEqual(m.status('m').state, 'LOADED');
    await m.set('m', true); assert.deepStrictEqual(calls, ['load', 'enable', 'disable', 'enable'], 'load solo una vez');
    await m.unload('m'); assert.strictEqual(m.status('m').state, 'UNLOADED'); assert.deepStrictEqual(calls.slice(-2), ['disable', 'unload']);
    assert.deepStrictEqual(events.slice(0, 4), ['LOADING', 'LOADED', 'ENABLING', 'ACTIVE']); }
  { // Definir dos veces no inicializa dos veces
    const { m } = manager(), { calls, spec } = make(); m.define(spec); m.define(spec); await m.set('m', true); assert.strictEqual(calls.filter(c => c === 'load').length, 1); }
  { // Cambios rápidos: solo cuenta el último, sin operaciones solapadas
    let active = 0, peak = 0; const { m } = manager(); const { calls, spec } = make({ enable: async () => { calls.push('enable'); active++; peak = Math.max(peak, active); await sleep(5); active--; }, disable: async () => { calls.push('disable'); active++; peak = Math.max(peak, active); await sleep(5); active--; } });
    m.define(spec); const all = []; for (let i = 0; i < 21; i++) all.push(m.set('m', i % 2 === 0)); await Promise.all(all); await m.whenIdle('m');
    assert.strictEqual(peak, 1, 'una operación cada vez'); assert.strictEqual(m.status('m').state, 'ACTIVE', 'último deseo (activo)'); assert(calls.length < 8, 'no ejecuta 21 cambios: ' + calls.length); }
  { // Desactivar durante la activación: se cancela sin ERROR y la tarea queda fuera de generación
    let seen = null, c = null; const { m } = manager(); const { spec } = make({ enable: async x => { c = x; await new Promise((ok, ko) => { x.signal.addEventListener('abort', () => ko(Error('abortado'))); }); } });
    m.define(spec); const p = m.set('m', true); await sleep(5); await m.set('m', false); await p; seen = m.status('m').state; assert.strictEqual(seen, 'LOADED'); assert.strictEqual(c.isCurrent(), false, 'tarea antigua fuera de generación'); assert.throws(() => c.res.timeout(() => {}, 1), /liberado/); }
  { // Fallo parcial en enable: libera lo adquirido y queda en ERROR; sin reintentos automáticos
    let released = 0, tries = 0; const { m } = manager(); const { spec } = make({ enable: x => { tries++; x.res.release(() => { released++; }); if (tries === 1) throw Error('fallo'); } });
    m.define(spec); await m.set('m', true); assert.strictEqual(m.status('m').state, 'ERROR'); assert.strictEqual(released, 1); await sleep(20); assert.strictEqual(tries, 1, 'sin reintento automático'); await m.set('m', true); assert.strictEqual(tries, 1, 'ERROR no se reactiva solo');
    await m.restart('m'); assert.strictEqual(m.status('m').state, 'ACTIVE'); assert.strictEqual(m.status('m').error, null); }
  { // Fallo en load y en disable: la limpieza se hace igualmente
    let rel = 0; const a = manager(); const x = make({ load: c => { c.res.release(() => { rel++; }); throw Error('load'); } }); a.m.define(x.spec); await a.m.set('m', true); assert.strictEqual(a.m.status('m').state, 'ERROR'); assert.strictEqual(rel, 1);
    const b = manager(); const y = make({ enable: c => { c.res.release(() => { rel++; }); }, disable: () => { throw Error('disable'); } }); b.m.define(y.spec); await b.m.set('m', true); await b.m.set('m', false); assert.strictEqual(b.m.status('m').state, 'ERROR'); assert.strictEqual(rel, 2); }
  { // Tiempo límite
    const { m } = manager(); const { spec } = make({ enable: () => new Promise(() => {}) }); m.define(spec); await m.set('m', true); assert.strictEqual(m.status('m').state, 'ERROR'); assert.match(m.status('m').error, /tiempo/); }
  { // Limpieza parcial: un fallo no impide liberar lo demás, y queda visible
    const order = []; const { m } = manager(); const { spec } = make({ enable: x => { x.res.release(() => order.push('a')); x.res.release(() => { order.push('b'); throw Error('mal'); }); x.res.release(() => order.push('c')); } });
    m.define(spec); await m.set('m', true); await m.set('m', false); assert.deepStrictEqual(order, ['c', 'b', 'a'], 'orden inverso y completo'); assert.strictEqual(m.status('m').state, 'LOADED'); assert.strictEqual(m.status('m').cleanupFailures.length, 1); }
  { // Reinicio de un módulo sin tocar el otro
    const { m } = manager(), a = make(), b = make({ id: 'n' }); m.define(a.spec); m.define(b.spec); await m.set('m', true); await m.set('n', true); await m.restart('m');
    assert.deepStrictEqual(a.calls, ['load', 'enable', 'disable', 'enable']); assert.deepStrictEqual(b.calls, ['load', 'enable'], 'el otro módulo no se toca'); assert.strictEqual(m.status('m').state, 'ACTIVE'); }
  { // Persistencia solo si se pide
    const { m, saved } = manager(), { spec } = make(); m.define(spec); await m.set('m', true); assert.strictEqual(saved.length, 0); await m.set('m', false, { persist: true }); assert.deepStrictEqual(saved, [['m', false]]); }
  { // Estado que falla o contexto invalidado
    let ok = true; const { m, saved } = manager({ alive: () => ok }); const { calls, spec } = make({ status: () => { throw Error('x'); } }); m.define(spec); await m.set('m', true); assert.strictEqual(m.status('m').detail.phase, 'error de estado');
    assert.strictEqual(m.checkContext(), false); ok = false; assert.strictEqual(m.checkContext(), true); assert.strictEqual(m.checkContext(), false, 'solo una vez'); await m.whenIdle('m'); assert.strictEqual(m.status('m').state, 'LOADED'); assert(calls.includes('disable')); await m.set('m', true, { persist: true }); assert.strictEqual(m.status('m').state, 'LOADED', 'no reactiva'); assert.strictEqual(saved.length, 0, 'no escribe'); }
  { // Fallo al guardar tras cortar la entrada: el módulo vuelve a lo guardado, sin quedarse detenido y aparentando estar activo
    const logs = []; let fails = true, writes = 0; const { m } = manager({ persist: async () => { if (fails) throw Error('guardado imposible'); writes++; }, log: (l, id, t) => logs.push([l, id, t]) }), { calls, spec } = make({ quiesce: () => { calls.push('quiesce'); } }); m.define(spec); await m.set('m', true);
    let st = await m.set('m', false, { persist: true }); assert.strictEqual(st.saveFailed, true); assert.strictEqual(st.state, 'ACTIVE', 'sigue lo guardado'); assert.strictEqual(st.desired, true); assert.deepStrictEqual(calls, ['load', 'enable', 'quiesce', 'disable', 'enable'], 'el corte se deshace'); assert.ok(logs.some(x => x[0] === 'warn' && /No se pudo guardar/.test(x[2])), 'queda registrado');
    fails = false; st = await m.set('m', false, { persist: true }); assert.strictEqual(st.saveFailed, false); assert.strictEqual(st.state, 'LOADED', 'se recupera al reintentar'); assert.strictEqual(writes, 1);
    fails = true; st = await m.set('m', true, { persist: true }); assert.strictEqual(st.state, 'LOADED', 'activar sin guardar tampoco cambia nada'); assert.strictEqual(st.saveFailed, true); assert.strictEqual(calls.filter(x => x === 'enable').length, 2, 'ni siquiera empieza a activar'); }
  { // Dos fallos seguidos: el resultado es lo guardado, no el penúltimo cambio
    let hold = []; const { m } = manager({ persist: () => new Promise((_, ko) => hold.push(ko)) }), { spec } = make({ quiesce() {} }); m.define(spec); await m.set('m', true);
    const a = m.set('m', false, { persist: true }), b = m.set('m', true, { persist: true }); await sleep(0); hold[0](Error('x')); await sleep(0); hold[1](Error('x')); await Promise.all([a, b]); await m.whenIdle('m'); const s = m.status('m'); assert.strictEqual(s.state, 'ACTIVE'); assert.strictEqual(s.desired, true); }
  { // Contexto invalidado: el cambio se rechaza sin cortar nada, drain termina al acabar y keep sigue, y nada se reactiva
    let ok = true, finish = null, lost = 0; const { m, saved } = manager({ alive: () => ok, onInvalid: () => lost++ }), q = []; const a = make({ id: 'a', quiesce: () => q.push('a'), contextLost: 'drain', drain: d => { finish = d; } }), b = make({ id: 'b', contextLost: 'keep' }), c = make({ id: 'c' }); for (const x of [a, b, c]) { m.define(x.spec); await m.set(x.spec.id, true); }
    ok = false; const st = await m.set('a', false, { persist: true }); assert.strictEqual(st.state, 'ACTIVE', 'el cambio se rechaza'); assert.deepStrictEqual(q, [], 'sin cortar la entrada'); assert.strictEqual(saved.length, 0); assert.strictEqual(lost, 1, 'un solo aviso'); await m.whenIdle('c'); assert.strictEqual(m.status('c').state, 'LOADED', 'stop'); assert.strictEqual(m.status('b').state, 'ACTIVE', 'keep'); assert.strictEqual(m.status('a').state, 'ACTIVE', 'drain sigue');
    finish(); await sleep(5); await m.whenIdle('a'); assert.strictEqual(m.status('a').state, 'LOADED', 'drain termina'); await m.set('a', true, { persist: true }); await m.restart('a'); await m.set('c', true); assert.strictEqual(m.status('a').state, 'LOADED', 'no reactiva'); assert.strictEqual(m.status('c').state, 'LOADED'); assert.strictEqual(saved.length, 0); }
  { // El contexto muere mientras se guarda: lo cortado termina de desactivarse y no se reactiva
    let ok = true; const { m } = manager({ alive: () => ok, persist: async () => { ok = false; throw Error('Extension context invalidated.'); } }), { spec } = make({ quiesce() {} }); m.define(spec); await m.set('m', true); const st = await m.set('m', false, { persist: true }); await m.whenIdle('m'); assert.strictEqual(st.saveFailed, true); assert.strictEqual(m.status('m').state, 'LOADED'); assert.strictEqual(m.invalidated, 'contexto de la extensión invalidado'); }
  { // restart() posterior a un guardado pendiente: una reversión obsoleta no pisa el estado más reciente
    const hold = []; const { m } = manager({ persist: () => new Promise((_, ko) => hold.push(ko)) }), { spec } = make(); m.define(spec); await m.set('m', false); const a = m.set('m', true, { persist: true }); await sleep(0); const b = m.restart('m'); await sleep(0); hold[0](Error('x')); await Promise.all([a, b]); await m.whenIdle('m'); assert.strictEqual(m.status('m').desired, true, 'restart gana'); assert.strictEqual(m.status('m').state, 'ACTIVE', 'restart gana'); }
  { // Guardados que terminan desordenados: se aplican en orden y manda lo guardado de verdad
    const log = [], gate = []; const { m } = manager({ persist: (id, on) => new Promise((ok, ko) => { log.push(on); gate.push({ ok, ko, on }); }) }), { spec } = make({ quiesce() {} }); m.define(spec); await m.set('m', true); const a = m.set('m', false, { persist: true }), b = m.set('m', true, { persist: true }); await sleep(0); assert.deepStrictEqual(log, [false], 'un guardado cada vez'); gate[0].ok(); await sleep(0); assert.deepStrictEqual(log, [false, true]); gate[1].ko(Error('x')); await Promise.all([a, b]); await m.whenIdle('m'); const s = m.status('m'); assert.strictEqual(s.desired, false, 'vale lo último guardado'); assert.strictEqual(s.state, 'LOADED'); }
  { // Un módulo en ERROR se puede reactivar a petición; el arranque no reintenta solo
    let bad = true; const { m } = manager(), { spec } = make({ enable: () => { if (bad) throw Error('x'); } }); m.define(spec); await m.set('m', true); assert.strictEqual(m.status('m').state, 'ERROR'); await m.set('m', true); assert.strictEqual(m.status('m').state, 'ERROR', 'sin petición no reintenta'); bad = false; assert.strictEqual((await m.set('m', true, { persist: true })).state, 'ACTIVE'); }
  { // Lo que el módulo guarda además de su interruptor va en la misma escritura
    const seen = [], { m } = manager({ persist: async (id, on, also) => { seen.push(also); } }), { spec } = make({ alsoSave: on => on ? { extra: 1 } : null }); m.define(spec); await m.set('m', true, { persist: true }); await m.set('m', false, { persist: true }); assert.deepStrictEqual(seen, [{ extra: 1 }, null]); }
  { // Recursos: ámbito
    const s = createScope(), t = new EventTarget(); let hits = 0, fired = 0; s.res.listen(t, 'x', () => hits++); t.dispatchEvent(new Event('x')); let obs = 0; s.res.observe({ disconnect() { obs++; } }); const u = s.res.objectUrl({}); const c = s.res.abortable(); s.res.timeout(() => fired++, 5); await sleep(15);
    assert.strictEqual(fired, 1); assert.deepStrictEqual({ ...s.counts() }, { listener: 1, observer: 1, url: 1, task: 1 }, 'el temporizador disparado ya no cuenta'); s.res.timeout(() => fired++, 5);
    await s.releaseAll(); await s.releaseAll(); t.dispatchEvent(new Event('x')); await sleep(15); assert.strictEqual(hits, 1, 'listener retirado'); assert.strictEqual(obs, 1, 'liberación idempotente'); assert.strictEqual(fired, 1, 'temporizador cancelado'); assert(c.signal.aborted); assert(revoked.includes(u.url)); assert.throws(() => s.res.interval(() => {}, 5), /liberado/); }
  console.log('PASS ciclo de vida de módulos');
})().catch(e => { console.error(e); process.exit(1); });
