// Capas · Composición: pruebas A/B del ráster por CONTEXTO DE EJECUCIÓN (2026-11-13). Misma instantánea (speedpaintFail), mismo
// planificador y misma sonda del producto; cambia UNA variable cada vez:
//   archivo local · http://127.0.0.1 · http://glt-prueba.test (un «sitio web») · content script de una extensión en ese sitio (como GLT en
//   Gartic) · página de la propia extensión (chrome-extension://) · documento oculto de la extensión (chrome.offscreen).
// Mide en cada caso: lectura exacta de un rectángulo sólido (si no, el navegador altera las lecturas), dependencia del contenido
// (dos dibujos que solo difieren en una zona deben leerse iguales fuera de ella), sonda y plan.
// Solo local: perfil temporal, sin ventana, y el navegador solo resuelve glt-prueba.test y 127.0.0.1 (el resto, sin resolver: sin red).
// node tests/lab/capas-raster-ab.mjs [--navegador brave|chrome] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import http from 'node:http';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),require=createRequire(path.join(repo,'tests/x.js')),{chromium}=require('playwright');
const args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d,NAV=opt('--navegador','brave');
const EXE=NAV==='brave'?path.join(process.env.LOCALAPPDATA,'BraveSoftware/Brave-Browser/Application/brave.exe'):'C:/Program Files/Google/Chrome/Application/chrome.exe';
const output=opt('--out',path.join(repo,`tests/results/capas-raster-ab-${NAV}.json`));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-raster-ab-')),EXT=path.join(T,'ext'),WEB=path.join(T,'web');fs.mkdirSync(EXT);fs.mkdirSync(WEB);
const SCR=['Modulos/Lienzo/turn-render.js','Modulos/Lienzo/capas/capas-nucleo.js','Modulos/Lienzo/capas/capas-repintado.js'];
for(const f of SCR)fs.copyFileSync(path.join(repo,f),path.join(EXT,path.basename(f)));
const proy=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8')).documento;
// Medición común (la misma en todos los contextos). Deja el resultado en window.__ab y en un atributo del documento (visible desde la página).
const MEDIR=`(()=>{const PROY=${JSON.stringify(proy)};
 const fnv=P=>{let h=0x811c9dc5;for(let i=0;i<P.length;i++){h^=P[i];h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');};
 function solido(o){const c=document.createElement('canvas');c.width=256;c.height=256;const x=c.getContext('2d',o);x.fillStyle='#7F6F6E';x.fillRect(0,0,256,256);const d=x.getImageData(0,0,256,256).data;let mal=0;for(let i=0;i<d.length;i+=4)if(d[i]!==127||d[i+1]!==111||d[i+2]!==110||d[i+3]!==255)mal++;return mal;}
 // Dependencia del contenido: A y B iguales salvo un cuadrado en una esquina; fuera de él, ¿se leen igual?
 function contenido(){const pinta=extra=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,400,300);window.GLTTurnRender.draw(x,[[1,0,['#E02020',28,3],40,40,60,10,60,-10,40,25],[1,0,['#2040E0',18,5],160,100,80,-30,40,20]],false);if(extra){x.fillStyle='#000';x.fillRect(380,280,20,20);}return x.getImageData(0,0,400,300).data;};
  const a=pinta(false),b=pinta(true);let n=0;for(let y=0;y<300;y++)for(let x=0;x<400;x++){if(x>=380&&y>=280)continue;const i=(y*400+x)*4;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;}return n;}
 const N=window.GLTCapasNucleo,RP=window.GLTCapasRepintado.crearRepintado(),snap=N.instantanea(N.Documento.importar(PROY)),sinB=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2));
 const antes=RP.sonda(sinB),p=RP.planificar(N.documentoDe(snap),{tol:0,modo:'elegido',soloZona:'cambios'}),despues=RP.sonda(sinB),v=N.validarComposicion(snap,p,{raster:{antes,despues}});
 const r={lecturasSonda:antes.lecturas,origen:location.origin,solidoPorDefecto:solido(),solidoCpu:solido({willReadFrequently:true}),fueraDeLaDiferencia:contenido(),instantanea:snap.huella,sonda:antes.huella,modo:antes.modo,determinista:antes.determinista,ops:p.ops,predictores:p.predictores,fueraIgual:p.fueraIgualAPublicacionNormal,aceptado:v.ok,motivos:v.motivos};
 window.__ab=r;document.documentElement.setAttribute('data-glt-ab',JSON.stringify(r));})();`;
fs.writeFileSync(path.join(EXT,'medir.js'),MEDIR);
fs.writeFileSync(path.join(EXT,'sw.js'),"chrome.runtime.onMessage.addListener((m,s)=>{if(s.id===chrome.runtime.id&&m?.ab)self.__ab=m.ab;});self.offscreenAB=async()=>{self.__ab=null;await chrome.offscreen.createDocument({url:'oculto.html',reasons:['DOM_PARSER'],justification:'prueba A/B del ráster'});};");
fs.writeFileSync(path.join(EXT,'oculto.html'),`<!doctype html><meta charset="utf-8"><body>${SCR.map(f=>`<script src="${path.basename(f)}"></script>`).join('')}<script src="medir.js"></script><script src="oculto.js"></script></body>`);
fs.writeFileSync(path.join(EXT,'oculto.js'),"chrome.runtime.sendMessage({ab:{...window.__ab,oculto:document.hidden,visibilidad:document.visibilityState}});");
fs.writeFileSync(path.join(EXT,'manifest.json'),JSON.stringify({manifest_version:3,name:'GLT prueba A/B del ráster',version:'1.0',permissions:['offscreen'],background:{service_worker:'sw.js'},content_scripts:[{matches:['http://glt-prueba.test/*'],js:SCR.map(f=>path.basename(f)).concat('medir.js'),run_at:'document_idle'}]}));
fs.writeFileSync(path.join(EXT,'pagina.html'),`<!doctype html><meta charset="utf-8"><body>${SCR.map(f=>`<script src="${path.basename(f)}"></script>`).join('')}<script src="medir.js"></script></body>`);
const pagina=`<!doctype html><meta charset="utf-8"><body>${SCR.map(f=>`<script>${fs.readFileSync(path.join(repo,f),'utf8').replace(/<\/script/gi,'<\\/script')}</script>`).join('')}<script>${MEDIR.replace(/<\/script/gi,'<\\/script')}</script></body>`;
fs.writeFileSync(path.join(WEB,'diag.html'),pagina);fs.writeFileSync(path.join(WEB,'vacia.html'),'<!doctype html><meta charset="utf-8"><title>vacía</title><body></body>');
const srv=http.createServer((q,s)=>{const f=path.join(WEB,path.basename(new URL(q.url,'http://x').pathname)||'vacia.html');if(!fs.existsSync(f)){s.writeHead(404);s.end();return;}s.writeHead(200,{'content-type':'text/html; charset=utf-8'});s.end(fs.readFileSync(f));});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const P=srv.address().port;
const ctx=await chromium.launchPersistentContext(path.join(T,'perfil'),{executablePath:EXE,headless:true,args:['--headless=new',`--disable-extensions-except=${EXT}`,`--load-extension=${EXT}`,'--host-resolver-rules=MAP glt-prueba.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-first-run','--disable-background-networking','--disable-component-update']});
const res=[];const espera=async(page,sel)=>{for(let i=0;i<600;i++){const v=await page.evaluate(sel).catch(()=>null);if(v)return v;await new Promise(r=>setTimeout(r,100));}return null;};
try{const casos=[['archivo local (página)',pathToFileURL(path.join(WEB,'diag.html')).href,'window.__ab'],[`http://127.0.0.1 (página)`,`http://127.0.0.1:${P}/diag.html`,'window.__ab'],
  ['http://glt-prueba.test (página)',`http://glt-prueba.test:${P}/diag.html`,'window.__ab'],['http://glt-prueba.test (content script de extensión)',`http://glt-prueba.test:${P}/vacia.html`,"JSON.parse(document.documentElement.getAttribute('data-glt-ab')||'null')"]];
 let sw=ctx.serviceWorkers()[0];const ext=ctx.pages()[0];
 for(const [n,u,sel] of casos){const page=await ctx.newPage();await page.goto(u);const r=await espera(page,sel);res.push({caso:n,...r});console.log(n.padEnd(52),JSON.stringify(r?{solido:[r.solidoPorDefecto,r.solidoCpu],fueraDif:r.fueraDeLaDiferencia,inst:r.instantanea,sonda:r.sonda,modo:r.modo,det:r.determinista,ops:r.ops,pred:r.predictores,fueraIgual:r.fueraIgual,aceptado:r.aceptado}:'sin resultado'));await page.close();}
 // Página de la extensión: su id sale de la lista de destinos (no hay service worker en esta extensión mínima).
 const cdp=await ctx.newCDPSession(ext);const {targetInfos}=await cdp.send('Target.getTargets');let id=(targetInfos.find(t=>t.url.startsWith('chrome-extension://'))||{}).url?.split('/')[2];
 if(!id){const pg=await ctx.newPage();await pg.goto('chrome://extensions').catch(()=>{});id=await pg.evaluate(()=>document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')?.id).catch(()=>null);await pg.close();}
 if(id){const page=await ctx.newPage();await page.goto(`chrome-extension://${id}/pagina.html`);const r=await espera(page,'window.__ab');res.push({caso:'página de la extensión',...r});console.log('página de la extensión (chrome-extension://)'.padEnd(52),JSON.stringify(r?{solido:[r.solidoPorDefecto,r.solidoCpu],fueraDif:r.fueraDeLaDiferencia,sonda:r.sonda,modo:r.modo,det:r.determinista,ops:r.ops,pred:r.predictores,fueraIgual:r.fueraIgual,aceptado:r.aceptado}:'sin resultado'));}
 else console.log('página de la extensión: no se encontró el id');
 // Documento oculto de la extensión (chrome.offscreen): donde podría calcular el producto sin depender del sitio.
 sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:10000}).catch(()=>null);
 if(sw){await sw.evaluate(()=>self.offscreenAB());let r=null;for(let i=0;i<600&&!r;i++){r=await sw.evaluate(()=>self.__ab);if(!r)await new Promise(x=>setTimeout(x,100));}
  res.push({caso:'documento oculto (chrome.offscreen)',...r});console.log('documento oculto de la extensión (chrome.offscreen)'.padEnd(52),JSON.stringify(r?{oculto:r.oculto,solido:[r.solidoPorDefecto,r.solidoCpu],fueraDif:r.fueraDeLaDiferencia,sonda:r.sonda,modo:r.modo,det:r.determinista,ops:r.ops,pred:r.predictores,fueraIgual:r.fueraIgual,aceptado:r.aceptado}:'sin resultado'));}
 else console.log('documento oculto: sin service worker');}
finally{await ctx.close();srv.close();}
// ── Aserciones (regresión) ──
const rows=[],check=(n,ok,ev)=>{rows.push({name:n,ok:!!ok,evidence:ev});console.log((ok?'ok ':'FALLO ')+n);};
const de=n=>res.find(r=>r.caso===n),valida=r=>!!r&&r.instantanea!==undefined?r.lecturasSonda?.exactas&&r.sonda==='0745481a'&&r.ops===321&&r.aceptado:!!r&&r.lecturasSonda?.exactas&&r.sonda==='0745481a'&&r.ops===321&&r.aceptado;
const alterada=r=>!!r&&r.lecturasSonda&&!r.lecturasSonda.exactas&&r.aceptado===false&&/altera las lecturas/.test(r.motivos?.[0]||'');
for(const r of res)check(`${NAV}: misma instantánea en «${r.caso}»`,!r.instantanea||r.instantanea==='294b3172a5476848',r.instantanea);
check(`${NAV}: archivo local → lecturas exactas, ráster validado, 321 aceptado`,valida(de('archivo local (página)')),de('archivo local (página)'));
const webs=['http://127.0.0.1 (página)','http://glt-prueba.test (página)','http://glt-prueba.test (content script de extensión)'];
if(NAV==='brave'){for(const w of webs)check(`brave: ${w} → lecturas alteradas detectadas y bloqueo con ese motivo`,alterada(de(w)),de(w)&&{lecturas:de(w).lecturasSonda,sonda:de(w).sonda,ops:de(w).ops,motivo:de(w).motivos?.[0]});
 for(const w of ['página de la extensión','documento oculto (chrome.offscreen)'])check(`brave: ${w} → lecturas exactas, ráster validado, 321 aceptado`,valida(de(w)),de(w)&&{lecturas:de(w).lecturasSonda,sonda:de(w).sonda,ops:de(w).ops});}
else for(const w of webs.slice(0,2))check(`${NAV}: ${w} → lecturas exactas, 321 aceptado (control)`,valida(de(w)),de(w)&&{sonda:de(w).sonda,ops:de(w).ops});
const ok=rows.filter(r=>r.ok).length;console.log(`${ok===rows.length?'OK':'FALLOS'} capas-raster-ab (${NAV}) ${ok}/${rows.length}`);process.exitCode=ok===rows.length?0:1;
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({navegador:NAV,res,rows},null,1));
