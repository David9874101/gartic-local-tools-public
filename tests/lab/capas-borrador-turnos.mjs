// Capas · Borrador de un turno anterior (punto B, 2026-11-13): ¿se pierde el proyecto guardado al pasar por turnos posteriores sin
// restaurarlo? Extensión real + Gartic falso, solo loopback, presupuesto de 150 s. Sin red ni partidas; 0 tramas esperadas.
// node tests/lab/capas-borrador-turnos.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/capas-borrador-turnos.json')),evDir=path.join(path.dirname(output),'capas-validacion-evidencias');
fs.mkdirSync(evDir,{recursive:true});
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-capasv-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.').replace("'Network.enable',","'Network.enable', 'Emulation.setDeviceMetricsOverride', 'Emulation.clearDeviceMetricsOverride',");
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now(),evid={};let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence??{}).slice(0,320));};
const frameTxt=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p),K=p=>page.cdp.send('Input.dispatchKeyEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>150000)throw Error('presupuesto de 280 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const feat=()=>I("if(!window.__capT){window.__capT=true;window.GLTNativeCanvas.registerFeature({id:'capas-test',mount(a){window.__a=a;return null;}});}true");
 const mounted=async()=>{await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(600);await feat();await sleep(200);};
 const estado=st=>{for(const c of game.conns)c.write(frameTxt('42[2,11,'+JSON.stringify(st)+']'));};
 const ruta=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);};
 const fresh=async(extra={})=>{await ruta();estado({screen:5,turnNum:round,draw:[],...extra});await mounted();};
 const off=async()=>{await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open")||await lc()!=='ACTIVE',2000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");await until(async()=>await lc()==='LOADED',8000);await sleep(200);};
 const on=async()=>{await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();await sleep(500);};
 let G;const geo=async()=>{G=await I("(()=>{const r=window.__a.surface.getBoundingClientRect();return [r.left,r.top,r.width/window.__a.surface.width]})()");};const P=(x,y)=>[G[0]+x*G[2],G[1]+y*G[2]];
 const line=async pts=>{const q=pts.map(p=>P(...p));await M({type:'mouseMoved',x:q[0][0],y:q[0][1]});await M({type:'mousePressed',x:q[0][0],y:q[0][1],button:'left',buttons:1,clickCount:1});
  for(let i=1;i<q.length;i++)await M({type:'mouseMoved',x:q[i][0],y:q[i][1],button:'left',buttons:1});await M({type:'mouseReleased',x:q.at(-1)[0],y:q.at(-1)[1],button:'left',buttons:0,clickCount:1});await sleep(120);};
 const setCapas=v=>I(`new Promise(res=>chrome.storage.local.set({gltCapas:{activo:${v}}},()=>{window.GLTNativeCanvas.remountFeatures();res(true)}))`);
 const proyecto=()=>I('window.GLTCapas.proyecto');
 const dom=()=>I("({ventanas:document.querySelectorAll('#glt-capas').length,lienzos:document.querySelectorAll('canvas.glt-capas-lienzo').length,pausa:document.querySelectorAll('.glt-capas-pausa').length,modo:document.querySelector('#glt-capas .glt-capas-estado')?.dataset.modo||null,estado:document.querySelector('#glt-capas .glt-capas-estado')?.textContent||null})");
 const boton=re=>I(`(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent)||new RegExp(${JSON.stringify(re)}).test(b.title));if(!b||b.disabled)return false;b.click();return true})()`);
 const ctrlZ=async()=>{for(const type of ['rawKeyDown','keyUp'])await K({type,key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});await sleep(250);};
 // Fidelidad: diferencia entre el lienzo de cada capa y su reconstrucción desde el historial (GLTTurnRender sobre las operaciones efectivas).
 const fidelidad=etq=>I(`(()=>{const p=window.GLTCapas.proyecto,cs=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')).sort((a,b)=>a.style.zIndex-b.style.zIndex);const out=[];
   p.documento.capas.forEach((c,i)=>{const h=c.historial,k=h.map(e=>!!e.vaciar).lastIndexOf(true),ops=h.slice(k+1).filter(e=>e.v).map(e=>e.v),cv=cs[i],o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;
    window.GLTTurnRender.draw(o.getContext('2d',{willReadFrequently:true}),ops,true);const a=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,b=o.getContext('2d').getImageData(0,0,o.width,o.height).data;let n=0,mx=0;
    for(let j=0;j<a.length;j+=4){const d=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]),Math.abs(a[j+3]-b[j+3]));if(d>3)n++;if(d>mx)mx=d;}out.push({capa:c.nombre,ops:ops.length,pxDistintos:n,max:mx});});return {etq:${JSON.stringify(etq)},capas:out}})()`);
 const png=async(nombre,expr)=>{const u=await I(expr);if(u)fs.writeFileSync(path.join(evDir,nombre),Buffer.from(u.split(',')[1],'base64'));};
 const listeners=async()=>{let n=0;for(const e of ['document','window']){const {result}=await page.cdp.send('Runtime.evaluate',{expression:e});const r=await page.cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId});n+=r.listeners.length;}return n;};
 await sleep(1400);

 const guardado=()=>I("new Promise(r=>chrome.storage.local.get('gltCapas:borrador',d=>{const p=(x=>typeof x==='string'?JSON.parse(x):x)(d['gltCapas:borrador']);r(p?{turno:p.turno,ops:p.documento.capas.reduce((n,c)=>n+c.historial.length,0)}:null);}))");
 const ofrece=()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))");
 await setCapas(true);await fresh();await until(async()=>(await dom()).modo==='local',6000);await geo();const f0=frames().length;
 await line([[150,200],[400,260]]);await line([[150,300],[400,360]]);await sleep(700);const gA=await guardado(),turnoA=gA?.turno;
 check('B0 turno A: el proyecto (2 trazos) queda guardado',gA?.ops===2,gA);
 // Turno nuevo por el protocolo (sin cambio de ruta): A se guarda y solo se ofrece.
 estado({screen:5,turnNum:round+50,draw:[]});await sleep(1500);const gB=await guardado();
 check('B1 turno nuevo B sin editar: el almacenamiento sigue con A y se ofrece restaurarlo',gB?.ops===2&&gB.turno===turnoA&&await ofrece(),{guardado:gB,ofrece:await ofrece()});
 // Siguiente pantalla de dibujo (cambio de ruta, Lienzo se vuelve a montar) SIN haber restaurado ni editado en B.
 await fresh();await until(async()=>(await dom()).modo==='local',6000).catch(()=>{});await sleep(800);const gC=await guardado(),oC=await ofrece();
 check('B2 turno C tras pasar por B sin tocar nada: A sigue guardado y se ofrece',gC?.ops===2&&gC.turno===turnoA&&oC,{guardado:gC,ofrece:oC});
 // Recarga en C sin editar.
 await page.reload();await sleep(1500);estado({screen:5,turnNum:round,draw:[]});await sleep(300);await mounted().catch(()=>{});await sleep(1200);const gR=await guardado(),oR=await ofrece();
 check('B3 tras recargar en C: A sigue recuperable',gR?.ops===2&&gR.turno===turnoA&&oR,{guardado:gR,ofrece:oR});
 check('B4 0 tramas de dibujo en toda la prueba',frames().length===f0,{tramas:frames().length-f0});
}catch(e){check('sin excepción',false,String(e?.stack||e).slice(0,300));}
finally{try{await chrome?.close();}catch{}try{game?.close?.();}catch{}fs.rmSync(T,{recursive:true,force:true});}
const p=rows.filter(r=>r.ok).length;fs.writeFileSync(output,JSON.stringify({rows,ms:Date.now()-started},null,1));console.log(`${p}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=p===rows.length?0:1;
