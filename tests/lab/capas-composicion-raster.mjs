// Capas · Composición: diagnóstico del ráster del planificador bajo presión de lienzos (Chrome sin ventana, sin red).
// Misma entrada (speedpaintFail normalizado, instantánea) y misma configuración; solo cambia cuántos lienzos 2D vivos hay en la página
// antes de planificar (la página real de Gartic con Capas tiene muchos). Mide operaciones, predictores elegidos, determinismo del ráster
// (el mismo dibujo pintado dos veces) y la validación. node tests/lab/capas-composicion-raster.mjs [--vivos 0,40,120,250] [--flags "--disable-gpu …"] [--out]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),require=createRequire(path.join(repo,'tests/x.js')),{chromium}=require('playwright');
const args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d,VIVOS=opt('--vivos','0,40,120,250').split(',').map(Number);
const output=opt('--out',path.join(repo,'tests/results/capas-composicion-raster.json')),proy=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&fs.existsSync(p));
const FLAGS=(opt('--flags','')||'').split(' ').filter(Boolean);
const browser=await chromium.launch({headless:true,args:['--no-sandbox',...FLAGS],...(chrome?{executablePath:chrome}:{})});const res=[];
try{for(const n of VIVOS){const page=await browser.newPage();await page.setContent('<html><body></body></html>');
  for(const f of ['Modulos/Lienzo/turn-render.js','Modulos/Lienzo/capas/capas-nucleo.js','Modulos/Lienzo/capas/capas-repintado.js'])await page.addScriptTag({path:path.join(repo,f)});
  const r=await page.evaluate(({proy,n,FLAGS})=>{const N=window.GLTCapasNucleo;window.__vivos=[];
   for(let i=0;i<n;i++){const c=document.createElement('canvas');c.width=1516;c.height=848;const x=c.getContext('2d');x.fillStyle='#'+(i%9)+'0'+(i%7)+'0F0';x.fillRect(0,0,1516,848);x.beginPath();x.arc(700,400,300,0,6);x.stroke();window.__vivos.push(c);}
   const doc=N.Documento.importar(proy.documento),snap=N.instantanea(doc),RP=window.GLTCapasRepintado.crearRepintado(),d=N.documentoDe(snap);
   const sinB=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),A=RP.pix(RP.flat(sinB)),B=RP.pix(RP.flat(sinB));let det=0;for(let i=0;i<A.length;i++)if(A[i]!==B[i]){det++;}
   const p=RP.planificar(d,{tol:0,modo:'elegido',soloZona:'cambios'}),v=N.validarComposicion(snap,p);
   const C=RP.pix(RP.flat(sinB));let det2=0;for(let i=0;i<A.length;i++)if(A[i]!==C[i])det2++;
   const gl=document.createElement('canvas').getContext('webgl'),ext=gl?.getExtension('WEBGL_debug_renderer_info');return {flags:FLAGS.join(' '),gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):(gl?'webgl sin info':'sin webgl'),vivos:n,huella:snap.huella,ops:p.ops,predictores:p.predictores,parches:p.parches,elegidos:p.elegidos.join(','),zona:p.enZona,fueraIgual:p.fueraIgualAPublicacionNormal,ms:p.ms,valido:v.ok,motivos:v.motivos,rasterDistintoAntes:det,rasterDistintoDespues:det2};},{proy,n,FLAGS});
  console.log(JSON.stringify(r));res.push(r);await page.close();}}
finally{await browser.close();}
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(res,null,1));
