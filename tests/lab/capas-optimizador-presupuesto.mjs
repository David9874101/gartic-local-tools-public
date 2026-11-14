// Capas · EXP10, presupuesto del optimizador exacto (2026-11-13). Chrome local sin red (todas las peticiones abortadas), sin extensión ni
// Gartic. Proyecto de referencia 1283trasosconborrador.json (solo lectura; SHA-256 comprobado al final). Si el optimizador agota su
// presupuesto de trabajo o de TIEMPO (en cualquier fase: omisión, reempaquetado o verificación), devuelve el PLAN BASE, con sus píxeles
// exactos, nunca un resultado a medias; sin agotarlo, el resultado optimizado es idéntico en RGBA al plan base.
// node tests/lab/capas-optimizador-presupuesto.mjs
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),RUTA='C:/GarticPhoneMod/1283trasosconborrador.json';
const sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha();
const {chromium}=createRequire(path.join(repo,'tests/x.js'))('playwright');
const {Documento}=await import(pathToFileURL(path.join(repo,'Modulos/Lienzo/capas/nucleo/documento.mjs')));
const C=await import(pathToFileURL(path.join(repo,'Modulos/Lienzo/capas/nucleo/composicion.mjs')));
let fallos=0,total=0;const ok=(n,c,d='')=>{total++;if(!c)fallos++;console.log(`${c?'PASS':'FAIL'} ${n}${d?' · '+JSON.stringify(d).slice(0,300):''}`);};
const snap=C.instantanea(Documento.importar(JSON.parse(fs.readFileSync(RUTA,'utf8')).documento));
const b=await chromium.launch({channel:'chrome',headless:true});
try{const pg=await b.newPage();await pg.route('**/*',r=>r.request().url().startsWith('about:')?r.continue():r.abort());
 for(const f of ['Modulos/Lienzo/turn-render.js','Modulos/Lienzo/capas/capas-nucleo.js','Modulos/Lienzo/capas/capas-repintado.js','Modulos/Lienzo/capas/capas-optimizador.js'])await pg.addScriptTag({content:fs.readFileSync(path.join(repo,f),'utf8')});
 const r=await pg.evaluate(async snap=>{const N=window.GLTCapasNucleo,RP=window.GLTCapasRepintado.crearRepintado(),O=window.GLTCapasOptimizador.crearOptimizador(RP);
  const base=RP.planificar(N.documentoDe(snap),{tol:0,modo:'elegido',soloZona:'cambios'}).plan,PB=RP.pix(RP.flat(base));
  const igual=plan=>{const Q=RP.pix(RP.flat(plan));if(Q.length!==PB.length)return false;for(let i=0;i<Q.length;i++)if(Q[i]!==PB[i])return false;return true;};
  const mismo=plan=>plan===base||JSON.stringify(plan)===JSON.stringify(base);
  const res=async(nombre,o)=>{const t=performance.now(),x=await O.optimizar(base,{maxOps:400,...o});return {nombre,ops:x.ops,estrategia:x.estrategia,agotado:x.presupuestoAgotado,ms:Math.round(performance.now()-t),igual:igual(x.plan),esBase:mismo(x.plan),trabajo:x.trabajo};};
  const libre=await res('sin agotar',{presupuestoTrabajo:150000,presupuestoMs:40000});
  const trabajo=await res('trabajo',{presupuestoTrabajo:1000,presupuestoMs:40000}),trabajo2=await res('trabajo',{presupuestoTrabajo:1000,presupuestoMs:40000});
  const tiempo=await res('tiempo fase 1',{presupuestoMs:50});
  // Presupuesto de tiempo que alcanza para la omisión pero no para reempaquetar y verificar: el corte llega en las fases 2/3.
  // Barrido justo por debajo de la duración completa: se busca un corte con la omisión TERMINADA (trabajo completo).
  // Corte DETERMINISTA en las fases 2/3: un reloj de prueba cuenta sus lecturas; en una ejecución completa se cuentan todas (n) y luego se
  // repite haciendo que la lectura n-k devuelva «tiempo agotado». Las últimas lecturas son las comprobaciones antes del reempaquetado y
  // antes de verificar cada candidato.
  let n=0;await O.optimizar(base,{maxOps:400,presupuestoTrabajo:150000,presupuestoMs:1e12,reloj:()=>{n++;return 0;}});
  const tarde=[];for(const k of [1,2,3,4]){let c=0;const t=performance.now(),x=await O.optimizar(base,{maxOps:400,presupuestoTrabajo:150000,presupuestoMs:1,reloj:()=>++c>=n-k+1?1e9:0});
   tarde.push({k,ops:x.ops,estrategia:x.estrategia,agotado:x.presupuestoAgotado,trabajo:x.trabajo,esBase:mismo(x.plan),igual:igual(x.plan),ms:Math.round(performance.now()-t)});}tarde.lecturas=n;
  return {base:base.length,libre,trabajo,trabajo2,tiempo,tarde,lecturas:n};},snap);
 console.log(JSON.stringify(r));
 ok('P1 sin agotar el presupuesto: plan optimizado (1283 → 1190) idéntico en RGBA al plan base',r.libre.ops===1190&&r.libre.igual&&!r.libre.agotado&&r.libre.estrategia!=='base',r.libre);
 ok('P2 presupuesto de trabajo agotado: devuelve EXACTAMENTE el plan base (1283), sin resultado a medias',r.trabajo.agotado==='trabajo'&&r.trabajo.esBase&&r.trabajo.estrategia==='base'&&r.trabajo.ops===r.base,r.trabajo);
 ok('P3 determinista: misma entrada y presupuesto → mismo resultado',JSON.stringify({...r.trabajo,ms:0})===JSON.stringify({...r.trabajo2,ms:0}));
 ok('P4 presupuesto de tiempo agotado en la omisión: plan base y el optimizador termina enseguida (< 2 s)',r.tiempo.agotado==='tiempo'&&r.tiempo.esBase&&r.tiempo.ms<2000,r.tiempo);
 const t23=r.tarde.filter(x=>x.agotado==='tiempo'&&x.trabajo===r.libre.trabajo);
 ok('P5 cortes de tiempo cerca del final: cada resultado es el plan base (si se agotó) o el optimizado verificado idéntico; nunca otro',r.tarde.every(x=>x.agotado?x.esBase&&x.estrategia==='base':x.igual&&x.ops===r.libre.ops),r.tarde.map(x=>[x.k,x.agotado,x.ops,x.trabajo]));
 ok('P5b al menos un corte observado con la omisión terminada (fases de reempaquetado/verificación) → plan base',t23.length>0&&t23.every(x=>x.esBase),t23.map(x=>[x.k,x.ms]));
}catch(e){ok('ejecución',false,String(e?.stack||e).slice(0,400));}
finally{await b.close();}
ok('P6 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0);
console.log(`${total-fallos}/${total}`);process.exitCode=fallos?1:0;
