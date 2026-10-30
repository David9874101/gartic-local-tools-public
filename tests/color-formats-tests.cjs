'use strict';
// Pruebas de Modulos/Lienzo/color-formats.js: conversiones HSV/RGB/HEX, importación de cada formato y exportación.
// .cls se valida con los conjuntos REALES instalados con CLIP STUDIO PAINT (si existen en el equipo); .aco, .ase y .gpl
// con fixtures escritas byte a byte según la especificación publicada (aquí, con un escritor independiente del lector).
const fs = require('fs'), path = require('path'), assert = require('assert');
const C = require(path.resolve(__dirname, '..', 'Modulos', 'Lienzo', 'color-formats.js'));
let pass = 0, fail = 0; const results = [];
const t = (name, fn) => { try { fn(); pass++; results.push(['ok', name]); } catch (e) { fail++; results.push(['FALLO', name + ': ' + e.message]); } };

// ---------- Conversiones ----------
t('HEX normalizado (#RGB, sin #, minúsculas, inválidos)', () => {
  assert.equal(C.normHex('#abc'), '#AABBCC'); assert.equal(C.normHex('0050cd'), '#0050CD'); assert.equal(C.normHex(' #FF0013 '), '#FF0013');
  for (const bad of ['#12', 'xyzxyz', '#1234567', '', null, 12]) assert.equal(C.normHex(bad), null); });
t('HSV→RGB en los vértices del cubo', () => {
  const cases = [[0, 1, 1, '#FF0000'], [60, 1, 1, '#FFFF00'], [120, 1, 1, '#00FF00'], [180, 1, 1, '#00FFFF'], [240, 1, 1, '#0000FF'], [300, 1, 1, '#FF00FF'], [0, 0, 1, '#FFFFFF'], [0, 0, 0, '#000000'], [0, 0, 0.5, '#808080'], [360, 1, 1, '#FF0000'], [-120, 1, 1, '#0000FF']];
  for (const [h, s, v, x] of cases) assert.equal(C.hsvToHex(h, s, v), x, `${h},${s},${v}`); });
t('RGB→HSV→RGB es exacto en 140 608 colores muestreados (paso 5 por canal)', () => {
  let n = 0; for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) { const hex = C.rgbToHex(r, g, b), q = C.hexToHsv(hex); assert.equal(C.hsvToHex(q.h, q.s, q.v), hex); n++; }
  assert.ok(n > 140000); });
t('RGB→HSV conocidos', () => { const q = C.hexToHsv('#0050CD'); assert.ok(Math.abs(q.h - 216.6) < 0.1 && Math.abs(q.s - 1) < 1e-9 && Math.abs(q.v - 205 / 255) < 1e-9); assert.deepEqual(C.hexToHsv('#808080'), { h: 0, s: 0, v: 128 / 255 }); });
t('Lab D50 → sRGB (blanco, negro, rojo de referencia)', () => { assert.equal(C.labToHex(100, 0, 0), '#FFFFFF'); assert.equal(C.labToHex(0, 0, 0), '#000000');
  const r = C.hexToRgb(C.labToHex(54.29, 80.81, 69.89)); assert.ok(r.r >= 250 && r.g <= 12 && r.b <= 12, JSON.stringify(r)); });

// ---------- Escritor independiente para fixtures binarias ----------
class W { constructor() { this.a = []; } u8(x) { this.a.push(x & 255); return this; } u16(x) { return this.u8(x >> 8).u8(x); } u32(x) { return this.u16(x >>> 16).u16(x & 0xffff); }
  f32(x) { const b = Buffer.alloc(4); b.writeFloatBE(x); this.a.push(...b); return this; } str(s) { for (const c of s) this.u8(c.charCodeAt(0)); return this; }
  u16le(x) { return this.u8(x).u8(x >> 8); } u32le(x) { return this.u16le(x & 0xffff).u16le(x >>> 16); } utf16be(s) { for (const c of s) this.u16(c.charCodeAt(0)); return this; } buf() { return new Uint8Array(this.a); } }

// ---------- .aco ----------
const acoV1V2 = (() => { const w = new W(), cols = [[0, 65535, 0, 0, 'Rojo'], [0, 0, 32896, 65535, 'Azul medio'], [1, 21845, 65535, 65535, 'Verde HSB']];
  w.u16(1).u16(cols.length); for (const [sp, a, b, c] of cols) w.u16(sp).u16(a).u16(b).u16(c).u16(0);
  w.u16(2).u16(cols.length); for (const [sp, a, b, c, nm] of cols) w.u16(sp).u16(a).u16(b).u16(c).u16(0).u16(0).u16(nm.length + 1).utf16be(nm).u16(0); return w.buf(); })();
t('ACO v1+v2 (RGB y HSB, nombres de v2)', () => { const r = C.importFile('paleta.aco', acoV1V2); assert.equal(r.kind, 'aco');
  assert.deepEqual(r.sets[0].colors, [{ hex: '#FF0000', name: 'Rojo' }, { hex: '#0080FF', name: 'Azul medio' }, { hex: '#00FF00', name: 'Verde HSB' }]); assert.equal(r.sets[0].name, 'paleta'); });
t('ACO solo v1 (sin nombres)', () => { const w = new W(); w.u16(1).u16(1).u16(0).u16(0).u16(65535).u16(0).u16(0); const r = C.parseACO(w.buf()); assert.deepEqual(r.sets[0].colors, [{ hex: '#00FF00' }]); });
t('ACO CMYK avisa de conversión aproximada', () => { const w = new W(); w.u16(1).u16(1).u16(2).u16(0).u16(65535).u16(65535).u16(65535); const r = C.parseACO(w.buf()); assert.equal(r.sets[0].colors[0].hex, '#00FFFF'); assert.ok(r.warnings.some(x => /CMYK/.test(x))); });
t('ACO truncado → error claro', () => { assert.throws(() => C.parseACO(acoV1V2.subarray(0, 9)), /truncado/); });

// ---------- .ase ----------
const ase = (() => { const w = new W(), blocks = [];
  const color = (nm, model, vals, type = 2) => { const b = new W(); b.u16(nm.length + 1).utf16be(nm).u16(0).str(model); for (const v of vals) b.f32(v); b.u16(type); return [0x0001, b.buf()]; };
  const gs = nm => { const b = new W(); b.u16(nm.length + 1).utf16be(nm).u16(0); return [0xC001, b.buf()]; };
  blocks.push(color('Suelto', 'RGB ', [0, 0, 1]), gs('Piel'), color('Claro', 'RGB ', [1, 0.8, 0.6]), color('Gris', 'Gray', [0.5]), color('Tinta', 'CMYK', [0, 0, 0, 1]), [0xC002, new Uint8Array(0)]);
  w.str('ASEF').u16(1).u16(0).u32(blocks.length); for (const [type, data] of blocks) { w.u16(type).u32(data.length); w.a.push(...data); } return w.buf(); })();
t('ASE con grupo, colores sueltos, RGB/Gray/CMYK', () => { const r = C.importFile('x.ase', ase); assert.equal(r.kind, 'ase'); assert.equal(r.sets.length, 2);
  assert.deepEqual(r.sets[0].colors, [{ hex: '#0000FF', name: 'Suelto' }]); assert.equal(r.sets[1].name, 'Piel');
  assert.deepEqual(r.sets[1].colors.map(c => c.hex), ['#FFCC99', '#808080', '#000000']); assert.ok(r.warnings.some(x => /CMYK/.test(x))); });
t('ASE con firma errónea → error', () => { const b = Uint8Array.from(ase); b[0] = 0x58; assert.throws(() => C.parseASE(b), /ASEF/); });

// ---------- .gpl ----------
const gpl = 'GIMP Palette\r\nName: Prueba GLT\nColumns: 4\n# comentario\n255   0   0\tRojo\n  0 128 255\tUntitled\n17 176 60 Verde nativo\nlínea rota\n';
t('GPL con nombre, columnas, comentarios, CRLF y Untitled', () => { const r = C.importFile('p.gpl', Buffer.from(gpl)); assert.equal(r.kind, 'gpl'); assert.equal(r.sets[0].name, 'Prueba GLT');
  assert.deepEqual(r.sets[0].colors, [{ hex: '#FF0000', name: 'Rojo' }, { hex: '#0080FF' }, { hex: '#11B03C', name: 'Verde nativo' }]); assert.equal(r.warnings.length, 1); });
t('GPL sin cabecera → error', () => assert.throws(() => C.parseGPL(Buffer.from('Name: x\n1 2 3')), /GIMP Palette/));

// ---------- JSON y HEX ----------
t('JSON propio de GLT (ida y vuelta)', () => { const sets = [{ name: 'A', colors: [{ hex: '#000000', name: 'Negro' }, { hex: '#FFFFFF' }] }, { name: 'B', colors: [{ hex: '#0050CD' }] }];
  const r = C.importFile('glt.json', Buffer.from(C.exportJSON(sets))); assert.deepEqual(r.sets, sets); });
t('JSON lista simple y objeto {name,colors}', () => { assert.deepEqual(C.parseJSON(Buffer.from('["#f00","00ff00"]')).sets[0].colors, [{ hex: '#FF0000' }, { hex: '#00FF00' }]);
  assert.equal(C.parseJSON(Buffer.from('{"name":"Mi","colors":[{"hex":"#123456","name":"x"}]}')).sets[0].name, 'Mi'); });
t('Lista HEX (Lospec .hex, comas, #RGB) sin falsos positivos', () => { const r = C.importFile('lospec.hex', Buffer.from('000000\n1D2B53\n7e2553, #008751 #abc\nid=1234567 colorFF00FF\n'));
  assert.deepEqual(r.sets[0].colors.map(c => c.hex), ['#000000', '#1D2B53', '#7E2553', '#008751', '#AABBCC']); });
t('Exportación GPL legible por el propio lector', () => { const s = { name: 'Exp', colors: [{ hex: '#11B03C', name: 'Verde' }, { hex: '#964112' }] }; const r = C.parseGPL(Buffer.from(C.exportGPL(s)));
  assert.equal(r.sets[0].name, 'Exp'); assert.deepEqual(r.sets[0].colors.map(c => c.hex), ['#11B03C', '#964112']); });
t('Límites: archivo de más de 4 MB rechazado', () => assert.throws(() => C.importFile('x.hex', new Uint8Array(4 * 1024 * 1024 + 1)), /grande/));

// ---------- .cls reales ----------
const CSP = 'C:/Program Files/CELSYS/CLIP STUDIO 1.5/CLIP STUDIO PAINT/Settings/PAINT';
const clsFiles = []; const walk = d => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.cls$/i.test(e.name)) clsFiles.push(p); } }; walk(CSP);
t(`CLS reales de CLIP STUDIO PAINT (${clsFiles.length} archivos): se leen completos y sin bytes sobrantes`, () => {
  if (!clsFiles.length) throw new Error('no hay archivos .cls reales en este equipo (no se puede declarar compatible)');
  for (const f of clsFiles) { const b = fs.readFileSync(f), r = C.importFile(path.basename(f), b); assert.equal(r.kind, 'cls', f); assert.ok(r.sets[0].colors.length > 0, f);
    // Cierre exacto: cabecera + 12 bytes + bytes de datos declarados = tamaño del archivo.
    const dv = new DataView(b.buffer, b.byteOffset, b.length), hlen = dv.getUint32(6, true), dlen = dv.getUint32(10 + hlen + 8, true); assert.equal(10 + hlen + 12 + dlen, b.length, f); } });
t('CLS real (español): nombre del conjunto, 48 colores, Negro y Blanco con nombre', () => {
  const f = clsFiles.find(x => /spanish[\\/]001Start\.cls$/i.test(x)); if (!f) throw new Error('falta spanish/001Start.cls');
  const r = C.importFile('001Start.cls', fs.readFileSync(f)); assert.equal(r.sets[0].name, 'Conjunto de colores predeterminado'); assert.equal(r.sets[0].colors.length, 48);
  assert.deepEqual(r.sets[0].colors.slice(0, 3), [{ hex: '#000000', name: 'Negro' }, { hex: '#FFFFFF', name: 'Blanco' }, { hex: '#FF3264' }]); });
t('CLS real (inglés, 002): 371 colores, primeros rojo/amarillo/verde', () => {
  const f = clsFiles.find(x => /english[\\/]002\.cls$/i.test(x)); if (!f) throw new Error('falta english/002.cls');
  const r = C.importFile('002.cls', fs.readFileSync(f)); assert.equal(r.sets[0].name, 'Additional color set'); assert.equal(r.sets[0].colors.length, 371);
  assert.deepEqual(r.sets[0].colors.slice(0, 3).map(c => c.hex), ['#FF0000', '#FFFF00', '#00FF00']); });
t('CLS truncado → error', () => { const f = clsFiles[0]; if (!f) throw new Error('sin .cls'); assert.throws(() => C.parseCLS(fs.readFileSync(f).subarray(0, 120)), /truncado/); });

for (const [s, n] of results) console.log((s === 'ok' ? '  ok    ' : '  FALLO ') + n);
console.log(`\n${pass} correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0);
