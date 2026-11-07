// Capas (experimental) · Genera capas-nucleo.js (script clásico para el mundo aislado) a partir de los módulos del núcleo
// (nucleo/*.mjs, la ÚNICA fuente de sus reglas, probada por tests/capas-nucleo). No reescribe ninguna regla: quita las líneas import
// y la palabra export, encierra cada módulo en su propio ámbito y une sus exportaciones en window.GLTCapasNucleo.
// Uso: node Modulos/Lienzo/capas/empaquetar.mjs [--comprobar]   (--comprobar: falla si capas-nucleo.js no está al día)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const AQUI=path.dirname(fileURLToPath(import.meta.url)),ORDEN=['geometria','reloj','documento','captura','libro','planificador','sincronizar','envio'];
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
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const out=path.join(AQUI,'capas-nucleo.js'),txt=empaquetar();
 if(process.argv.includes('--comprobar')){const ok=fs.existsSync(out)&&fs.readFileSync(out,'utf8')===txt;console.log(ok?'capas-nucleo.js al día':'capas-nucleo.js DESACTUALIZADO: node Modulos/Lienzo/capas/empaquetar.mjs');process.exitCode=ok?0:1;}
 else{fs.writeFileSync(out,txt);console.log('escrito',out,txt.length,'bytes');}}
