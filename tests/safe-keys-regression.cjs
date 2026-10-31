// Contaminación de prototipos: GLTCore.safeKey rechaza claves reservadas y caracteres de control, y las paletas de temas
// guardadas viven en un diccionario sin prototipo con búsquedas por Object.hasOwn.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..');
const el = () => ({ style: { setProperty() {} }, dataset: {}, append() {}, addEventListener() {}, setAttribute() {}, classList: { add() {}, toggle() {} } });
const ctx = { window: {}, document: { getElementById: () => null, documentElement: el(), createElement: el, addEventListener() {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }),
  EventTarget, CustomEvent, Event, structuredClone, Map, Set, Object, Array, String, Number, JSON, console };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(root, 'core.js'), 'utf8'), ctx);
const k = ctx.window.GLTCore.safeKey;
for (const bad of ['__proto__', 'constructor', 'prototype', '', 'a\u0000b', 'x\u007f', 'a'.repeat(65), 5, null, {}]) assert.strictEqual(k(bad), false, 'rechaza ' + JSON.stringify(bad));
for (const ok of ['Mi tema', 'toString', 'Violeta personal', 'ñandú 2']) assert.strictEqual(k(ok), true, 'acepta ' + ok);
assert.strictEqual(k('a'.repeat(49), 48), false, 'respeta el máximo indicado');
console.log('PASS GLTCore.safeKey');
const content = fs.readFileSync(path.join(root, 'content.js'), 'utf8');
assert(/savedPalettes=Object\.create\(null\)/.test(content), 'paletas guardadas sin prototipo');
assert(/Object\.hasOwn\(savedPalettes,theme\.slice\(6\)\)/.test(content), 'búsqueda de tema guardado con hasOwn');
assert(/GLTCore\?\.safeKey\(name,48\)\)\{paletteName\.setCustomValidity/.test(content), 'la interfaz valida el nombre');
assert(/Object\.entries\(data\.gltSavedPalettes\|\|\{\}\)\)if\(window\.GLTCore\?\.safeKey\(name,48\)/.test(content), 'la carga valida los nombres importados');
console.log('PASS paletas de temas a salvo de claves reservadas');
