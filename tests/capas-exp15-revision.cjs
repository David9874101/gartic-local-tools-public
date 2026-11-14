// EXP15 · Ejecuta las regresiones de la revisión independiente (tests/capas-nucleo/exp15-revision.test.mjs) dentro de la suite Node.
const {execFileSync}=require('child_process'),path=require('path');
const out=execFileSync(process.execPath,[path.join(__dirname,'capas-nucleo','exp15-revision.test.mjs')],{encoding:'utf8'});
if(!/EXP15 revisión \(regresiones\): 9\/9/.test(out)){console.error(out);process.exit(1);}
console.log('PASS EXP15 revisión 9/9');
