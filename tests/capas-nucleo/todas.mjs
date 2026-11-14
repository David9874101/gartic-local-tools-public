// Núcleo de capas · Ejecuta todas las baterías Node (sin navegador ni red; unos segundos). Uso: node laboratorio/capas/nucleo/pruebas/todas.mjs
import * as h from './comun.mjs';
for(const f of ['historiales','publicacion','interrupciones','inciertos','recuperacion','composicion','temporal','optimizacion','recuperacion-exacta','memoria','capacidad','verificacion']){console.log(`\n=== ${f}`);await import(`./${f}.test.mjs`);}
console.log(`\n${h.fallos?'FALLOS: '+h.fallos:'TODO PASS'} · ${h.total-h.fallos}/${h.total}`);process.exitCode=h.fallos?1:0;
