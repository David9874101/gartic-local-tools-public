// Capas (experimental) · Genera capas-nucleo.js (script clásico para el mundo aislado) a partir de los módulos del núcleo
// (nucleo/*.mjs, la ÚNICA fuente de sus reglas, probada por tests/capas-nucleo). No reescribe ninguna regla: quita las líneas import
// y la palabra export, encierra cada módulo en su propio ámbito y une sus exportaciones en window.GLTCapasNucleo.
// También genera capas-repintado.js desde repintado.mjs (planificador de repintado multicapa, con canvas: fuera del núcleo puro) en
// window.GLTCapasRepintado, con el mismo método (sin importaciones; solo se quita «export»).
// Uso: node Modulos/Lienzo/capas/empaquetar.mjs [--comprobar]   (--comprobar: falla si algún archivo generado no está al día)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const AQUI=path.dirname(fileURLToPath(import.meta.url)),ORDEN=['geometria','reloj','documento','captura','libro','planificador','sincronizar','composicion','envio','verificacion'];
export function empaquetar(){const partes=[],todas=[];
 for(const m of ORDEN){let s=fs.readFileSync(path.join(AQUI,'nucleo',m+'.mjs'),'utf8');const exp=[];
  s=s.replace(/^import\s*\{([^}]*)\}\s*from\s*'\.\/(\w+)\.mjs';?/gm,(_,n,de)=>{if(!ORDEN.includes(de)||ORDEN.indexOf(de)>=ORDEN.indexOf(m))throw Error(`${m}: importación no admitida de ${de}`);return `const {${n}}=M.${de};`;});
  if(/^\s*import\s/m.test(s))throw Error(`${m}: importación externa no admitida en el núcleo`);
  s=s.replace(/^(\s*)export\s+(const|let|function|class)\s+([A-Za-z_$][\w$]*)/gm,(_,sp,k,n)=>{exp.push(n);return `${sp}${k} ${n}`;});
  if(/\bexport\b/.test(s.replace(/\/\/.*$/gm,'')))throw Error(`${m}: forma de export no admitida`);
  for(const n of exp){if(todas.includes(n))throw Error('Nombre exportado repetido: '+n);todas.push(n);}
  partes.push(`// ── ${m}.mjs ──\nM.${m}=(()=>{\n${s.trim()}\nreturn {${exp.join(',')}};})();`);}
 return `// GENERADO por Modulos/Lienzo/capas/empaquetar.mjs desde nucleo/*.mjs. NO EDITAR A MANO: se edita el módulo y se regenera.\n`+
  `// Núcleo de capas (experimental): modelo, historiales, captura, reloj, planificador y libro. Sin DOM, temporizadores ni envíos.\n`+
  `(()=>{'use strict';if(window.GLTCapasNucleo)return;const M={};\n${partes.join('\n')}\n`+
  `window.GLTCapasNucleo=Object.freeze({${ORDEN.map(m=>`...M.${m}`).join(',')}});\n})();\n`;}
export function empaquetarRepintado(){let s=fs.readFileSync(path.join(AQUI,'repintado.mjs'),'utf8');
 if(/^\s*import\s/m.test(s))throw Error('repintado.mjs: importación no admitida');
 const exp=[];s=s.replace(/^export\s+function\s+([A-Za-z_$][\w$]*)/gm,(_,n)=>{exp.push(n);return `function ${n}`;});
 if(exp.join()!=='crearRepintado'||/\bexport\b/.test(s.replace(/\/\/.*$/gm,'')))throw Error('repintado.mjs: solo se admite «export function crearRepintado»');
 return `// GENERADO por Modulos/Lienzo/capas/empaquetar.mjs desde repintado.mjs. NO EDITAR A MANO: se edita el módulo y se regenera.\n`+
  `(()=>{'use strict';if(window.GLTCapasRepintado)return;\n${s.trim()}\nwindow.GLTCapasRepintado=Object.freeze({crearRepintado});\n})();\n`;}
// capas-optimizador.js desde optimizar.mjs (optimizador exacto del plan, 2026-11-13): mismo método, window.GLTCapasOptimizador.
export function empaquetarOptimizador(){let s=fs.readFileSync(path.join(AQUI,'optimizar.mjs'),'utf8');
 if(/^\s*import\s/m.test(s))throw Error('optimizar.mjs: importación no admitida');
 const exp=[];s=s.replace(/^export\s+function\s+([A-Za-z_$][\w$]*)/gm,(_,n)=>{exp.push(n);return `function ${n}`;});
 if(exp.join()!=='crearOptimizador'||/export/.test(s.replace(/\/\/.*$/gm,'')))throw Error('optimizar.mjs: solo se admite «export function crearOptimizador»');
 return `// GENERADO por Modulos/Lienzo/capas/empaquetar.mjs desde optimizar.mjs. NO EDITAR A MANO: se edita el módulo y se regenera.
`+
  `(()=>{'use strict';if(window.GLTCapasOptimizador)return;
${s.trim()}
window.GLTCapasOptimizador=Object.freeze({crearOptimizador});
})();
`;}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const salidas=[['capas-nucleo.js',empaquetar()],['capas-repintado.js',empaquetarRepintado()],['capas-optimizador.js',empaquetarOptimizador()]];let mal=0;
 for(const [n,txt] of salidas){const out=path.join(AQUI,n);
  if(process.argv.includes('--comprobar')){const ok=fs.existsSync(out)&&fs.readFileSync(out,'utf8')===txt;if(!ok)mal++;console.log(ok?`${n} al día`:`${n} DESACTUALIZADO: node Modulos/Lienzo/capas/empaquetar.mjs`);}
  else{fs.writeFileSync(out,txt);console.log('escrito',out,txt.length,'bytes');}}
 process.exitCode=mal?1:0;}
