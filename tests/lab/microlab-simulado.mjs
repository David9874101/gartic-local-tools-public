// Laboratorio de microparches · humo con la extensión REAL y el Gartic simulado (loopback, sin red; Chrome temporal del laboratorio).
// Monta Lienzo y el laboratorio, comprueba la ventana del gestor de Core, las 11 guardas, la vista previa, el diálogo, el envío de
// las 8 tramas al servidor simulado (sin READY), el bloqueo del segundo envío y el JSON exportado. Presupuesto: 3 min.
// node tests/lab/microlab-simulado.mjs [--glt CARPETA] [--lab research-tools] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/microlab-simulado.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-microlab-')),sleep=ms=>new Promise(r=>setTimeout(r,ms)),started=Date.now(),PRESUPUESTO=180000;
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(lab,'lib/ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(lab,'lib/fake-game.mjs')));
const rows=[];const check=(n,ok,ev)=>{rows.push({name:n,ok:!!ok,evidence:ev});console.log((ok?'ok ':'FALLO ')+n+' '+JSON.stringify(ev??{}).slice(0,400));};
const game=await startFakeGame(),ext=path.join(T,'ext');prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});
const chrome=await launchExtChrome(ext,{});let page;
const frame=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>PRESUPUESTO)throw Error('presupuesto agotado');if(await f())return true;await sleep(60);}throw Error('espera agotada');};
const salientes=()=>game.inbound.map(f=>{try{const a=JSON.parse(f.t.slice(2));return {code:a[1],p:a[2]};}catch{return null;}}).filter(Boolean);
try{
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e);
 const avisos=[];await page.main("true");
 await until(()=>I("!!window.GLTMicrolab&&!!window.GLTCore?.windows"));
 check('carga: núcleo e integrador presentes, laboratorio desactivado por defecto',await I("window.GLTMicrolab.activo===false&&!!window.GLTMicrolabNucleo"));
  // Lienzo activo (interruptor de su sección en Core).
 const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
 if(await I("window.GLTLifecycle.status('Lienzo').state")!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await I("window.GLTLifecycle.status('Lienzo').state")==='ACTIVE');}
 check('sección de Core montada como details.glt-core-addon',await I("!!document.querySelector('.glt-core-options details.glt-core-addon.glt-microlab-addon')"));
 await I("document.querySelector('.glt-core-options [name=microlab]').click();true");
 await sleep(800);
 // Vestíbulo: el anfitrión elige LENTO (18 sin eco); el estado del turno 0 llega y el cliente navega a /draw.
 await until(()=>page.main("typeof ws==='object'&&ws.readyState===1"));
 await page.main(`ws.send('42[2,18,{"speed":1}]')`);await sleep(300);
 for(const c of game.conns)c.write(frame('42[2,11,{"screen":5,"turnNum":0,"draw":[],"background":[]}]'));
 await page.main("window.__draw('/es/draw?1')");
 await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"),12000);
 await until(()=>I("!!document.querySelector('.glt-ml')"),6000);
 check('ventana del gestor de Core (no un sistema propio)',await I("(()=>{const v=window.GLTCore.windows.list().find(w=>w.id==='microlab');return !!v&&!!document.querySelector('#glt-capa-ventanas .glt-v .glt-ml')})()"));
 await sleep(1200);
 const guardas=()=>I("[...document.querySelectorAll('.glt-ml-g li')].map(l=>({ok:l.dataset.ok==='true',t:l.textContent}))");
 let g=await guardas();
 check('11 guardas visibles; todas ✓ salvo la declaración',g.length===11&&g.filter(x=>!x.ok).length===1&&/declaracion/.test(g.find(x=>!x.ok)?.t),g.filter(x=>!x.ok));
 check('reloj desglosado en el panel (speed 1 por ajuste 18, 300 s)',await I("/speed 1 \\(ajuste 18 enviado\\) · duración 300\\.0 s/.test(document.querySelector('.glt-ml small:not(.glt-ml-previa small)')?.textContent||[...document.querySelectorAll('.glt-ml small')].map(s=>s.textContent).join('|'))"));
 check('vista previa: 293 px de tinta (1+8+8+4+256+16; los parches 6 y 8 caen dentro), como el recuento del álbum real',await I("(()=>{if(!window.GLTTurnRender)return false;const c=document.querySelector('.glt-ml-previa canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]!==255||d[i+1]!==255||d[i+2]!==255)n++;return n===293})()"),await I("(()=>{const c=document.querySelector('.glt-ml-previa canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0,a=0;for(let i=0;i<d.length;i+=4){if(d[i+3])a++;if(d[i]!==255||d[i+1]!==255||d[i+2]!==255)n++;}return {tr:!!window.GLTTurnRender,n,a,w:c.width}})()"));
 const relojTxt=()=>I("document.querySelector('.glt-ml-reloj')?.textContent");const r0=await relojTxt();await sleep(1300);
 check('la línea del reloj avanza sin cambios de guardas',/transcurrido/.test(r0)&&(await relojTxt())!==r0);
 const boton=re=>I(`(()=>{const b=[...document.querySelectorAll('.glt-ml button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent));if(!b||b.disabled)return false;b.click();return true})()`);
 const antes=salientes().filter(x=>x.code===7).length;
 check('botón principal habilitado',await boton('^Enviar 8 microparches$'));
 check('diálogo: sin marcar las dos confirmaciones no envía',await boton('^Confirmar y enviar$')&&(await sleep(400),salientes().filter(x=>x.code===7).length===antes));
 await I("document.querySelectorAll('.glt-ml-conf input[type=checkbox]').forEach(c=>c.checked=true);true");
 // Clic doble: dos pulsaciones seguidas sobre «Confirmar y enviar».
 await I("(()=>{const b=[...document.querySelectorAll('.glt-ml button')].find(b=>/^Confirmar y enviar$/.test(b.textContent));b.click();b.click();return true})()");
 await until(()=>I("/^Enviado/.test(document.querySelector('.glt-ml-estado')?.textContent||'')"),15000);
 const r=await I("window.GLTMicrolab.resultado");
 const tr=salientes().filter(x=>x.code===7).slice(antes);
 const plan=await I("JSON.parse(JSON.stringify(window.GLTMicrolabNucleo.PLAN))");
 check('8 tramas tipo 6 del plan, en orden, una sola vez pese al clic doble',tr.length===8&&tr.every((x,i)=>x.p.d===1&&x.p.t===0&&JSON.stringify([x.p.v[0],...x.p.v.slice(2)])===JSON.stringify([6,[plan[i][0],1,10],...plan[i].slice(1)])),{tramas:tr.length,ms:r?.msTotal});
 check('ids registrados = ids de las tramas; < 12 s',JSON.stringify(r.ops.map(o=>o.id))===JSON.stringify(tr.map(x=>x.p.v[1]))&&r.msTotal<12000,{ids:r.ops.map(o=>o.id),ms:r.msTotal});
 check('ningún READY (15) ni Listo',!salientes().some(x=>x.code===15));
 await sleep(800);g=await guardas();
 check('segundo envío bloqueado: sesión usada y turno ya no vacío',await I("(()=>{const b=[...document.querySelectorAll('.glt-ml button')].find(b=>/^Enviar 8/.test(b.textContent));return !!b&&b.disabled})()")&&g.some(x=>!x.ok&&/sesion/.test(x.t)),g.filter(x=>!x.ok).map(x=>x.t));
 // Exportar: se captura el Blob que crea el integrador (mismo mundo aislado).
 await I("(()=>{window.__blobs=[];const o=URL.createObjectURL;URL.createObjectURL=b=>{window.__blobs.push(b);return o.call(URL,b)};return true})()");
 await boton('^Exportar resultado$');await sleep(300);
 const exp=JSON.parse(await I("window.__blobs.at(-1).text()"));
 check('exportación: formato, estado enviado, plan con ids, reloj desglosado; ruta sin consulta ni código de sala',exp.formato==='glt-microlab-v1'&&exp.estado==='enviado'&&exp.plan.length===8&&exp.plan.every(p=>Number.isInteger(p.idEscrito))&&exp.preflight.guardas.find(x=>x.id==='tiempo').valores.duracionMs===300000&&exp.ruta==='/es/draw'&&!/\?|lobby\/|[?&]c=/.test(JSON.stringify(exp)),{ruta:exp.ruta,estado:exp.estado,formato:exp.formato,ids:exp.plan?.map(p=>p.idEscrito),dur:exp.preflight?.guardas?.find(x=>x.id==='tiempo')?.valores?.duracionMs,origen:JSON.stringify(exp).includes(game.origin)});
 // Desactivar el laboratorio: no queda ventana ni listener del panel.
 await I("document.querySelector('.glt-core-options [name=microlab]').click();true");await sleep(600);
 check('al desactivarlo no queda su ventana',await I("!window.GLTCore.windows.list().some(w=>w.id==='microlab')&&!document.querySelector('.glt-ml')"));
}catch(e){check('ejecución sin excepciones',false,{error:String(e?.message||e)});}
finally{try{page?.close();}catch{}await chrome.close();game.close();fs.rmSync(T,{recursive:true,force:true});}
const ok=rows.every(r=>r.ok);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({ok,ms:Date.now()-started,rows},null,1));
console.log(`${ok?'OK':'FALLO'} microlab-simulado ${rows.filter(r=>r.ok).length}/${rows.length} en ${Math.round((Date.now()-started)/1000)} s`);process.exit(ok?0:1);
