// Capas · Composición: genera una PÁGINA DE DIAGNÓSTICO DEL RÁSTER autocontenida (sin red, sin Gartic, sin la extensión) para abrirla
// con doble clic en el Chrome del usuario. Lleva dentro el renderizador (turn-render.js), el núcleo (capas-nucleo.js), el planificador
// (capas-repintado.js) y speedpaintFail.json. Mide, por separado:
//  1. Lectura de píxeles: un rectángulo sólido debe leerse EXACTO con cualquier ráster; si no, el navegador altera las lecturas
//     (protección contra huellas) y ninguna predicción por píxeles es fiable.
//  2. WebGL: disponible o no, y si el adaptador está oculto (antes se confundía con «sin GPU»).
//  3. Determinismo: el mismo dibujo en dos lienzos y leído dos veces.
//  4. Sonda del producto (huella, modo) en el hilo principal y en un worker con OffscreenCanvas (rasterizador aislado).
//  5. Planificador completo sobre speedpaintFail con la misma configuración que el integrador.
// Uso: node tests/lab/diagnostico-raster.mjs [--out ARCHIVO.html]   ·   --probar [flags…]: lo abre en Chrome sin ventana y muestra el JSON.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const out=path.resolve(opt('--out',path.join(repo,'tests/results/diagnostico-raster-glt.html')));
const leer=f=>fs.readFileSync(path.join(repo,f),'utf8'),proy=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8')).documento;
const TR=leer('Modulos/Lienzo/turn-render.js'),NU=leer('Modulos/Lienzo/capas/capas-nucleo.js'),RE=leer('Modulos/Lienzo/capas/capas-repintado.js');
const esc=s=>s.replace(/<\/script/gi,'<\\/script');
const pagina=`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>GLT · Diagnóstico del ráster</title>
<style>:root{color-scheme:light dark}body{font:14px/1.45 system-ui,sans-serif;margin:24px;max-width:900px}pre{white-space:pre-wrap;background:#8881;padding:12px;border-radius:8px}button{font:inherit;padding:6px 14px}</style></head>
<body><h1>GLT · Diagnóstico del ráster del lienzo</h1><p>Página local: no usa la red ni Gartic. Tarda unos segundos. Al terminar, pulsa «Copiar» o «Descargar» y envía el resultado.</p>
<p><button id="copiar" disabled>Copiar</button> <button id="bajar" disabled>Descargar JSON</button></p><pre id="out">Midiendo…</pre>
<script>${esc(TR)}</script><script>${esc(NU)}</script><script>${esc(RE)}</script>
<script id="tr-src" type="text/plain">${esc(TR)}</script>
<script>
const PROY=${JSON.stringify(proy)};
const fnv=P=>{let h=0x811c9dc5;for(let i=0;i<P.length;i++){h^=P[i];h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');};
function lecturas(){const r={};
 // 1a. Rectángulo sólido en lienzo por defecto y en uno de CPU: cada píxel debe ser exactamente #7F6F6E opaco.
 for(const [k,o] of [['porDefecto',undefined],['cpu',{willReadFrequently:true}]]){const c=document.createElement('canvas');c.width=256;c.height=256;const x=c.getContext('2d',o);x.fillStyle='#7F6F6E';x.fillRect(0,0,256,256);
  const d=x.getImageData(0,0,256,256).data;let mal=0,max=0;for(let i=0;i<d.length;i+=4){const m=Math.max(Math.abs(d[i]-127),Math.abs(d[i+1]-111),Math.abs(d[i+2]-110),Math.abs(d[i+3]-255));if(m){mal++;if(m>max)max=m;}}
  const d2=x.getImageData(0,0,256,256).data;let rep=0;for(let i=0;i<d.length;i++)if(d[i]!==d2[i])rep++;r[k]={pixelesAlterados:mal,maxAlteracion:max,segundaLecturaDistinta:rep};}
 // 1b. Mismo contenido en dos lienzos: ¿se lee igual?
 const dib=()=>{const c=document.createElement('canvas');c.width=300;c.height=200;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,300,200);window.GLTTurnRender.draw(x,[[1,0,['#E02020',28,3],40,40,60,10,60,-10,40,25],[1,0,['#2040E0',18,5],60,100,80,-30,40,20]],false);return x.getImageData(0,0,300,200).data;};
 const a=dib(),b=dib();let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;r.mismoDibujoDosLienzos={bytesDistintos:n,huella:fnv(a)};return r;}
function webgl(){const r={};try{const g=document.createElement('canvas').getContext('webgl');r.webgl=!!g;if(g){const e=g.getExtension('WEBGL_debug_renderer_info');r.adaptador=e?String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)):'(oculto por el navegador)';g.getExtension('WEBGL_lose_context')?.loseContext();}}catch(e){r.webgl=false;r.error=String(e);}
 r.webgpu=!!navigator.gpu;return r;}
function enWorker(){return new Promise(res=>{const src=document.getElementById('tr-src').textContent;
 const codigo='self.window=self;'+src+';onmessage=()=>{try{const W=1516,H=848,S=[[1,0,["#E02020",28,3],40,40,60,10,60,-10,40,25],[1,0,["#2040E0",18,5],60,100,80,-30,40,20],[1,0,["#20A040",3,10],20,20,150,60,-40,50],[1,0,["#FFD3C9",8,10],100,30,-50,70,30,20],[1,0,["#202020",24,1],200,60,90,40],[6,0,["#7F6F6E",1,10],10,130,30,150]];'+
  'const h=P=>{let x=0x811c9dc5;for(let i=0;i<P.length;i++){x^=P[i];x=Math.imul(x,16777619)>>>0;}return x.toString(16).padStart(8,"0");};const pinta=o=>{const c=new OffscreenCanvas(W,H),x=c.getContext("2d",o);x.fillStyle="#fff";x.fillRect(0,0,W,H);self.GLTTurnRender.draw(x,S,false);return h(x.getImageData(0,0,W,H).data);};'+
  'postMessage({huella:pinta(),huellaCpu:pinta({willReadFrequently:true})});}catch(e){postMessage({error:String(e)});}};';
 try{const w=new Worker(URL.createObjectURL(new Blob([codigo],{type:'text/javascript'})));const t=setTimeout(()=>res({error:'sin respuesta'}),15000);w.onmessage=e=>{clearTimeout(t);w.terminate();res(e.data);};w.onerror=e=>{clearTimeout(t);res({error:String(e.message||e)});};w.postMessage(1);}catch(e){res({error:String(e)});}});}
async function medir(){const N=window.GLTCapasNucleo,RP=window.GLTCapasRepintado.crearRepintado(),doc=N.Documento.importar(PROY),snap=N.instantanea(doc),sinB=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2));
 const r={formato:'glt-diagnostico-raster-v1',fecha:new Date().toISOString(),navegador:navigator.userAgent,pantalla:{dpr:devicePixelRatio},rasterValidado:[...N.RASTER_VALIDADO],lecturas:lecturas(),webgl:webgl()};
 r.worker=await enWorker();
 const antes=RP.sonda(sinB),t=performance.now(),p=RP.planificar(N.documentoDe(snap),{tol:0,modo:'elegido',soloZona:'cambios'}),despues=RP.sonda(sinB),v=N.validarComposicion(snap,p,{raster:{antes,despues}});
 r.sonda={antes,despues};r.plan={instantanea:snap.huella,operaciones:p.ops,predictores:p.predictores,rectangulos:p.parches,elegidos:p.elegidos.join(','),zona:p.enZona,dentroDeZona:p.dentroDeZona,fueraIgual:p.fueraIgualAPublicacionNormal,frenteALaVista:{px:p.metricas.px,max:p.metricas.max},ms:Math.round(performance.now()-t),aceptado:v.ok,motivos:v.motivos};
 const L=r.lecturas;r.conclusion=L.porDefecto.pixelesAlterados||L.cpu.pixelesAlterados||L.porDefecto.segundaLecturaDistinta?'el navegador ALTERA las lecturas de píxeles (protección contra huellas o similar)':
  N.RASTER_VALIDADO.includes(antes.huella)?'ráster validado':antes.modo==='cpu'?'lienzo 2D sin acelerar (ráster de CPU)':'ráster acelerado distinto del validado';
 return r;}
medir().then(r=>{const t=JSON.stringify(r,null,1);document.getElementById('out').textContent=t;window.__diag=r;
 const c=document.getElementById('copiar'),b=document.getElementById('bajar');c.disabled=b.disabled=false;c.onclick=()=>navigator.clipboard.writeText(t);
 b.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'application/json'}));a.download='glt-diagnostico-raster.json';a.click();};})
 .catch(e=>{document.getElementById('out').textContent='Error: '+(e.stack||e);window.__diag={error:String(e)};});
</script></body></html>`;
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,pagina);console.log('escrito',out,Math.round(pagina.length/1024),'KB');
if(args.includes('--probar')){const require=createRequire(path.join(repo,'tests/x.js')),{chromium}=require('playwright');
 const flags=args.slice(args.indexOf('--probar')+1).filter(a=>a.startsWith('--')&&a!=='--out');
 const b=await chromium.launch({headless:true,args:flags,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const p=await b.newPage();await p.goto(pathToFileURL(out).href);await p.waitForFunction(()=>window.__diag,null,{timeout:60000});const r=await p.evaluate(()=>window.__diag);
  console.log(JSON.stringify({flags:flags.join(' ')||'(por defecto)',conclusion:r.conclusion,lecturas:r.lecturas,webgl:r.webgl,worker:r.worker,sonda:r.sonda?.antes&&{huella:r.sonda.antes.huella,modo:r.sonda.antes.modo,det:r.sonda.antes.determinista},plan:r.plan&&{ops:r.plan.operaciones,pred:r.plan.predictores,fueraIgual:r.plan.fueraIgual,aceptado:r.plan.aceptado}}));}
 finally{await b.close();}}
