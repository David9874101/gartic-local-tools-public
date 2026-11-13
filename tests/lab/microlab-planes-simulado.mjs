// Laboratorio de microparches · planes de validación (escala128, alfa20) con la extensión REAL y el Gartic simulado (loopback, sin
// red; Chrome temporal del laboratorio). Ensayo del mismo procedimiento que se usa en la partida real: elegir el plan en el panel,
// «Enviar N», confirmar, esperar las N escrituras; comprueba tramas, orden, ids, opacidades, tiempo y ausencia de READY.
// --externo PLAN.json: carga un plan de repintado (pinceles + rectángulos) con GLTMicrolab.cargarPlan y lo envía entero.
// node tests/lab/microlab-planes-simulado.mjs --plan escala128|alfa20 | --externo PLAN.json [--glt CARPETA] [--lab research-tools] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),EXT=opt('--externo',null),PLAN=EXT?'externo':opt('--plan','escala128'),output=opt('--out',path.join(repo,'tests/results/microlab-planes-'+PLAN+'.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-microlab-')),sleep=ms=>new Promise(r=>setTimeout(r,ms)),started=Date.now(),PRESUPUESTO=240000;
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(lab,'lib/ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(lab,'lib/fake-game.mjs')));
const rows=[];const check=(n,ok,ev)=>{rows.push({name:n,ok:!!ok,evidence:ev});console.log((ok?'ok ':'FALLO ')+n+' '+JSON.stringify(ev??{}).slice(0,400));};
const game=await startFakeGame(),ext=path.join(T,'ext');prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});
const chrome=await launchExtChrome(ext,{});let page;
const frame=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>PRESUPUESTO)throw Error('presupuesto agotado');if(await f())return true;await sleep(60);}throw Error('espera agotada');};
const salientes=()=>game.inbound.map(f=>{try{const a=JSON.parse(f.t.slice(2));return {code:a[1],p:a[2]};}catch{return null;}}).filter(Boolean);
try{
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e);await page.main('true');
 await until(()=>I("!!window.GLTMicrolab&&!!window.GLTCore?.windows"));
 const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
 if(await I("window.GLTLifecycle.status('Lienzo').state")!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await I("window.GLTLifecycle.status('Lienzo').state")==='ACTIVE');}
 await I("document.querySelector('.glt-core-options [name=microlab]').click();true");await sleep(800);
 await until(()=>page.main("typeof ws==='object'&&ws.readyState===1"));
 await page.main(`ws.send('42[2,18,{"speed":1}]')`);await sleep(300);
 for(const c of game.conns)c.write(frame('42[2,11,{"screen":5,"turnNum":0,"draw":[],"background":[]}]'));
 await page.main("window.__draw('/es/draw?1')");
 await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"),12000);await until(()=>I("!!document.querySelector('.glt-ml')"),6000);await sleep(1200);
 check('plan por defecto: micro8',await I("window.GLTMicrolab.plan")==='micro8');let plan;
 if(EXT){const vs=JSON.parse(fs.readFileSync(EXT,'utf8')),r=await I(`window.GLTMicrolab.cargarPlan('ensayo',${JSON.stringify(vs)})`);check('plan externo validado y cargado',r.ok===true&&r.operaciones===vs.length,r);plan={ops:vs,presupuestoMs:r.presupuestoMs};await sleep(900);}
 else{plan=await I(`JSON.parse(JSON.stringify(window.GLTMicrolabNucleo.PLANES[${JSON.stringify(PLAN)}]))`);
  // Elegir el plan con el desplegable del panel (evento change real del control).
  await I(`(()=>{const s=document.querySelector('.glt-ml select[name=plan]');s.value=${JSON.stringify(PLAN)};s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await sleep(900);}
 const n=plan.ops.length,vec=p=>Array.isArray(p[2])?[p[0],...p.slice(2)]:[6,[p[0],1,p[5]??10],...p.slice(1,5)];
 check('plan elegido y botón con su número de operaciones',await I("window.GLTMicrolab.plan")===PLAN&&await I(`[...document.querySelectorAll('.glt-ml button')].some(b=>b.textContent==='Enviar ${n} microparches'&&!b.disabled)`));
 const g=await I("[...document.querySelectorAll('.glt-ml-g li')].map(l=>({ok:l.dataset.ok==='true',t:l.textContent}))");
 check('guardas: todas ✓ salvo la declaración',g.length===11&&g.filter(x=>!x.ok).length===1&&/declaracion/.test(g.find(x=>!x.ok)?.t),g.filter(x=>!x.ok));
 check('vista previa del plan con tinta',await I("(()=>{const c=document.querySelector('.glt-ml-previa canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let k=0;for(let i=0;i<d.length;i+=4)if(d[i]!==255||d[i+1]!==255||d[i+2]!==255)k++;return k>0&&c.width===192})()"));
 const boton=re=>I(`(()=>{const b=[...document.querySelectorAll('.glt-ml button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent));if(!b||b.disabled)return false;b.click();return true})()`);
 const antes=salientes().filter(x=>x.code===7).length;
 await boton('^Enviar '+n+' microparches$');await I("document.querySelectorAll('.glt-ml-conf input[type=checkbox]').forEach(c=>c.checked=true);true");
 await I("(()=>{const b=[...document.querySelectorAll('.glt-ml button')].find(b=>/^Confirmar y enviar$/.test(b.textContent));b.click();b.click();return true})()");
 await until(()=>I("/^(Enviado|Interrumpido|Bloqueado)/.test(document.querySelector('.glt-ml-estado')?.textContent||'')"),plan.presupuestoMs+8000);
 const r=await I("window.GLTMicrolab.resultado"),tr=salientes().filter(x=>x.code===7).slice(antes);
 check('resultado: enviado, plan correcto',r.ok===true&&r.estado==='enviado'&&r.plan===PLAN,{estado:r.estado,motivo:r.motivo});
 check(n+' tramas del plan (d:1 completas), en orden, una sola vez',tr.length===n&&tr.every((x,i)=>x.p.d===1&&x.p.t===0&&JSON.stringify([x.p.v[0],...x.p.v.slice(2)])===JSON.stringify(vec(plan.ops[i]))),{tramas:tr.length,d3:tr.filter(x=>x.p.d!==1).length,primeraDistinta:tr.findIndex((x,i)=>!plan.ops[i]||JSON.stringify([x.p.v[0],...x.p.v.slice(2)])!==JSON.stringify(vec(plan.ops[i])))});
 const ids=tr.map(x=>x.p.v[1]);
 check('ids consecutivos = ids registrados; dentro del presupuesto',ids.every((v,i)=>!i||v===ids[i-1]+1)&&JSON.stringify(r.ops.map(o=>o.id))===JSON.stringify(ids)&&r.msTotal<plan.presupuestoMs,{ms:r.msTotal,msPorOp:+(r.msTotal/n).toFixed(1),presupuesto:plan.presupuestoMs});
 check('ningún READY (15)',!salientes().some(x=>x.code===15));
 await sleep(800);
 check('segundo envío bloqueado y plan fijado',await I("(()=>{const b=[...document.querySelectorAll('.glt-ml button')].find(b=>/^Enviar /.test(b.textContent)),s=document.querySelector('.glt-ml select[name=plan]');return !!b&&b.disabled&&s.disabled})()"));
}catch(e){check('ejecución sin excepciones',false,{error:String(e?.message||e)});}
finally{try{page?.close();}catch{}await chrome.close();game.close();fs.rmSync(T,{recursive:true,force:true});}
const ok=rows.every(r=>r.ok);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({ok,plan:PLAN,ms:Date.now()-started,rows},null,1));
console.log(`${ok?'OK':'FALLO'} microlab-planes-simulado ${PLAN} ${rows.filter(r=>r.ok).length}/${rows.length} en ${Math.round((Date.now()-started)/1000)} s`);process.exit(ok?0:1);
