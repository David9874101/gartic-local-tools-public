// Escrituras en chrome.storage tras recargar la extensión (contexto invalidado). Extensión real + Gartic falso, loopback,
// presupuesto 120 s. Solo diagnóstico: informa de cómo falla la API y qué rutas de GLT dejan rechazos sin capturar.
// node tests/lab/context-storage.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/context-storage.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-ctxst-')),sleep=ms=>new Promise(r=>setTimeout(r,ms)),started=Date.now();
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(lab,'lib/fake-game.mjs')));
const game=await startFakeGame(),ext=path.join(T,'ext'),out={};let chrome,page;
try{prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});page=await chrome.openPage(game.origin+'/es/lobby');await sleep(1500);
 const I=e=>page.isolated(e);
 await page.main("window.__draw('/es/draw?1')");await sleep(250);game.turn(1);for(let i=0;i<80&&!await I("window.GLTNativeCanvas.state==='ACTIVE'");i++)await sleep(50);await sleep(600);
 out.antes={runtimeId:await I('!!chrome.runtime?.id'),errores:page.errors.length};
 // Espía síncrono (no cambia la semántica: si la API lanza, lanza igual) para contar llamadas reales de GLT.
 await I("window.__calls=[];const o=chrome.storage.local.set;chrome.storage.local.set=function(...a){window.__calls.push(Object.keys(a[0]||{}).join(','));return o.apply(this,a);};true");
 await chrome.install(ext);await sleep(800);
 out.api=await I(`(async()=>{const r={runtimeId:chrome.runtime?.id??null,storage:typeof chrome.storage?.local?.set};try{const p=chrome.storage.local.set({__ctxProbe:1});r.sincrono='sin excepción';r.promesa=p instanceof Promise;try{await p;r.resultado='resuelta';}catch(e){r.resultado='rechazada: '+String(e.message).slice(0,80);}}catch(e){r.sincrono='excepción: '+String(e.message).slice(0,80);}return r;})()`);
 const e0=page.errors.length;
 // Rutas reales de GLT tras invalidar: un trazo (native-extras guarda el color reciente) y el interruptor de atajos.
 const rutas={},M=p=>page.cdp.send('Input.dispatchMouseEvent',p);
 const ruta=async(nombre,f)=>{const n=page.errors.length,c0=await I('window.__calls.length');let r;try{r=await f();}catch(e){r='fallo: '+e.message.slice(0,60);}await sleep(900);rutas[nombre]={accion:r,llamadas:(await I('window.__calls')).slice(c0),nuevosErrores:page.errors.slice(n).map(x=>String(x).slice(0,200))};};
 await ruta('trazo → native-extras pushRecent',async()=>{const [x,y]=await I("(()=>{const r=document.querySelector('.glt-native-stage').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");await M({type:'mouseMoved',x,y});await M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});await M({type:'mouseMoved',x:x+60,y,button:'left',buttons:1});await M({type:'mouseReleased',x:x+60,y,button:'left',buttons:0,clickCount:1});return 'ok';});
 await ruta('interruptor de atajos → canvas-shortcuts',()=>I("(()=>{const b=[...document.querySelectorAll('input[type=checkbox]')].find(x=>/atajo/i.test(x.closest('label,div,details')?.textContent||''));if(!b)return 'sin control';b.click();return 'ok'})()"));
 out.rutas=rutas;out.erroresTrasRecarga=page.errors.slice(e0).map(x=>String(x.text||x.message||x).slice(0,200));
}catch(e){out.arnes=String(e.stack||e).slice(0,400);}
finally{page?.close();await chrome?.close();game.close();fs.rmSync(T,{recursive:true,force:true});out.ms=Date.now()-started;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(out,null,1));console.log(JSON.stringify(out,null,1).slice(0,3000));}
