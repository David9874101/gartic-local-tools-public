// Ejecutar una batería existente con copias temporales de los helpers y resultados propios.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {spawn} from 'node:child_process';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),lab=path.resolve(repo,'../research-tools'),suite=process.argv[2]||'confirm';
const sources={plans:null,confirm:'fidelity/test-d6-confirm.mjs',guard:'test-lienzo-guard.mjs',lifecycle:'test-module-lifecycle.mjs',drain:'fidelity/test-d6-drain.mjs'};if(!(suite in sources))throw Error('suite no admitida');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-d61-existing-'));let stdout='',stderr='';const start=Date.now();
try{fs.mkdirSync(path.join(T,'lib'));fs.mkdirSync(path.join(T,'fidelity'));fs.mkdirSync(path.join(T,'results/fidelity/d6'),{recursive:true});
 let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // No administrar otros navegadores.');
 for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));
 fs.writeFileSync(path.join(T,'lib/ext-lab.mjs'),helper);for(const n of ['fake-game.mjs','lab-probe.js'])fs.copyFileSync(path.join(lab,'lib',n),path.join(T,'lib',n));
 if(suite==='plans'){
  const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'lib/ext-lab.mjs'))),{startHarnessServer}=await import(pathToFileURL(path.join(lab,'lib/harness/server.mjs'))),{openLabSession,runPlan}=await import(pathToFileURL(path.join(lab,'lib/plan-runner.mjs')));
  const ext=path.join(T,'ext');prepareExtension(repo,ext,'http://127.0.0.1:1');let chrome,server,session;
  try{chrome=await launchExtChrome(ext,{});server=await startHarnessServer({libDir:path.join(lab,'lib'),gltDir:repo});session=await openLabSession({endpoint:chrome.endpoint,origin:server.origin});const flows=[];
   for(const n of ['glt-core','glt-lifecycle','glt-ready'])flows.push(...await runPlan(JSON.parse(fs.readFileSync(path.join(lab,`plans/${n}.plan.json`),'utf8')),{session,outDir:path.join(T,'plan-results'),shots:false}));
   const checks=flows.flatMap(f=>f.steps.filter(s=>s.name)),passed=checks.filter(s=>s.status==='passed').length,code=flows.some(f=>f.status!=='passed')||session.log.exceptions.length?1:0;
   stdout=`${passed}/${checks.length} correctas; ${session.log.exceptions.length} excepciones`;console.log(stdout);fs.mkdirSync(path.join(repo,'tests/results'),{recursive:true});fs.writeFileSync(path.join(repo,'tests/results/d61-existing-plans.json'),JSON.stringify({suite,code,elapsedMs:Date.now()-start,stdout,flows,log:session.log},null,2));process.exitCode=code;
  }finally{await session?.close();await server?.close();await chrome?.close();}
 }else{
 const source=path.join(T,sources[suite]);fs.copyFileSync(path.join(lab,sources[suite]),source);
 const child=spawn(process.execPath,[source,'--glt',repo,...(suite==='confirm'?['--n','1']:suite==='drain'?['--only','corta,reactivar,sincola,ui,listo,parcial,recursos']:[])],{cwd:T,stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>{stdout+=b;});child.stderr.on('data',b=>{stderr+=b;});const code=await new Promise(r=>child.once('exit',r));
 console.log(stdout.split('\n').filter(x=>/FALLO|correctas|PASS|FAIL/.test(x)).join('\n'));if(stderr)console.log(stderr);
 fs.mkdirSync(path.join(repo,'tests/results'),{recursive:true});fs.writeFileSync(path.join(repo,`tests/results/d61-existing-${suite}.json`),JSON.stringify({suite,code,elapsedMs:Date.now()-start,stdout,stderr},null,2));process.exitCode=code||0;
 }
}finally{fs.rmSync(T,{recursive:true,force:true});}
