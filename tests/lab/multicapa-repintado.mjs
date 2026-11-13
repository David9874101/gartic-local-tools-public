// Publicación multicapa · comparación local del repintado optimizado (laboratorio/multicapa/optimizador.mjs) con el prototipo de
// 930 operaciones. Página local sin red (Chrome del sistema, sin extensión, sin Gartic): 0 envíos por construcción.
// node tests/lab/multicapa-repintado.mjs [--proyecto RUTA.json] [--out ARCHIVO] [--rapido]
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
import {instalarMulticapa} from '../../laboratorio/multicapa/optimizador.mjs';import {validarOp} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),require=createRequire(import.meta.url),{chromium}=require('playwright');
const args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d,file=opt('--proyecto','C:/GarticPhoneMod/speedpaintFail.json'),out=opt('--out',path.join(repo,'tests/results/multicapa-repintado-'+path.basename(file,'.json')+'.json'));
const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p=>p&&fs.existsSync(p));
const bytes=fs.readFileSync(file),sha=crypto.createHash('sha256').update(bytes).digest('hex'),doc=JSON.parse(bytes).documento,started=Date.now();
const rows=[],check=(n,ok,ev)=>{rows.push({name:n,ok:!!ok,evidence:ev});console.log((ok?'ok ':'FALLO ')+n+' '+JSON.stringify(ev??{}).slice(0,700));};
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(chrome?{executablePath:chrome}:{})});const res={proyecto:path.basename(file),sha256:sha,variantes:{}};
try{const page=await browser.newPage();await page.setContent('<html><body></body></html>');await page.addScriptTag({path:path.join(repo,'Modulos/Lienzo/turn-render.js')});await page.evaluate(`(${instalarMulticapa.toString()})();true`);
 const D=JSON.stringify(doc),J=e=>page.evaluate(e);
 res.referencias=await J(`GLTMulticapaLab.referencias(${D})`);
 check('referencias: desviación propia de publicar plano sin borradores y daño sin corregir',true,res.referencias);
 // Modelo plano: ¿capa transparente compuesta sobre blanco = dibujo directo sobre blanco? (el álbum real coincidió con el directo)
 res.modelos=await J(`GLTMulticapaLab.modelos(${JSON.stringify(doc.capas.filter(c=>c.visible).flatMap(c=>c.historial.filter(e=>e.v&&e.v[0]!==2).map(e=>e.v)))})`);
 check('modelo plano directo frente a capa compuesta (informativo)',true,res.modelos);
 const V=[['exacto-referencia',{tol:0,modo:'entero',soloZona:false}],['exacto-elegido',{tol:0,modo:'elegido',soloZona:false}],['exacto-zona',{tol:0,modo:'elegido',soloZona:true}],
  ['tol1-entero',{tol:1,modo:'entero',soloZona:false}],['tol1-elegido',{tol:1,modo:'elegido',soloZona:false}],['tol1-zona',{tol:1,modo:'elegido',soloZona:true}],['tol2-zona',{tol:2,modo:'elegido',soloZona:true}],['tol1-zona-directo',{tol:1,modo:'directo',soloZona:true}],
  ['exacto-cambios',{tol:0,modo:'elegido',soloZona:'cambios'}],['tol1-cambios',{tol:1,modo:'elegido',soloZona:'cambios'}],['tol2-cambios',{tol:2,modo:'elegido',soloZona:'cambios'}]];
 for(const [id,o] of V){if(args.includes('--rapido')&&/exacto-(elegido|zona)|tol2/.test(id))continue;const r=await J(`(()=>{const r=GLTMulticapaLab.planificar(${D},${JSON.stringify(o)});return r})()`);
  const invalidas=r.plan.map(validarOp).filter(Boolean).length,soloTipos=r.plan.every(v=>v[0]===1||v[0]===6),sinBorradores=!r.plan.some(v=>v[0]===2);res.variantes[id]={...r,plan:undefined,invalidas};
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out.replace(/\.json$/,'-plan-'+id+'.json'),JSON.stringify(r.plan));
  check(id+': plan válido (solo pincel 1 y rectángulo 6, sin borradores) y error ≤ tolerancia en lo corregido',invalidas===0&&soloTipos&&sinBorradores&&(o.soloZona?r.dentroDeZona.max<=o.tol&&r.fueraIgualAPublicacionNormal!==false:r.metricas.max<=o.tol),{ops:r.ops,dentroDeZona:r.dentroDeZona,fueraIgualNormal:r.fueraIgualAPublicacionNormal,pxZona:r.enZona,originales:r.originales,predictores:r.predictores,parches:r.parches,porArea:r.parchesPorArea,px:r.metricas.px,max:r.metricas.max,mayoresDe1:r.metricas.mayoresDe1,fueraDeZona:r.metricas.fueraDeZona,hist:r.metricas.hist,elegidos:r.elegidos,ms:r.ms,envioEstimadoS:+((r.ops-1)*.141).toFixed(1)});}
 // Sintéticos con borrador entre capas: en la zona de cambios, 0 px; fuera, idéntico a publicar sin borradores; con tolerancia 1, ≤ 1.
 if(!args.includes('--sin-sinteticos')){const br=(c,x,y,g=12,a=10,dx=70,dy=0)=>[1,0,[c,g,a],x,y,dx,dy],re=(c,x,y,w,h,a=10)=>[6,0,[c,1,a],x,y,x+w,y+h],er=(x,y,g=16,dx=0,dy=60)=>[2,0,g,x,y,dx,dy];
  const mk=ls=>({capas:ls.map((vs,i)=>({id:'c'+i,visible:true,opacidad:1,historial:vs.map((v,k)=>({local:i+'-'+k,v}))}))});
  const S={uniforme:mk([[re('#E8BCA0',30,20,120,100)],[br('#000000',40,70),er(80,40)]]),'dos-tonos':mk([[re('#E8BCA0',30,20,50,100),re('#AD7091',80,20,70,100)],[br('#000000',40,70),er(80,40)]]),
   'inferior-translucida':mk([[br('#205080',35,70,30,5),br('#C04020',50,50,24,3,40,40)],[br('#000000',40,70,3),er(80,40,8)]]),'trazo-posterior':mk([[re('#E8BCA0',30,20,120,100)],[br('#000000',40,70),er(80,40),br('#0040F0',40,82,2)]]),
   'cuatro-capas':mk([[re('#E8BCA0',30,20,120,100)],[br('#008050',40,65,25,5)],[br('#000000',40,70),er(80,40)],[br('#F00020',45,70,2)]]),'borrador-diagonal':mk([[re('#E8BCA0',30,20,60,100),br('#7A4A9A',60,30,20,6,60,80)],[br('#000000',40,40,3,10,80,60),er(60,90,8,50,-55)]]),
   'dos-borradores':mk([[re('#FFE0B0',20,20,200,120,10),re('#B0D0FF',120,20,100,120,5)],[br('#101010',30,60,4,10,180,0),br('#101010',30,100,4,10,180,0),er(70,50,10,0,20),er(160,90,10,20,20)]])};
  for(const [n,d] of Object.entries(S))for(const tol of [0,1]){const r=await J(`GLTMulticapaLab.planificar(${JSON.stringify(d)},{tol:${tol},modo:'elegido',soloZona:'cambios'})`);
   check(`sintético ${n} tol ${tol}: zona ≤ ${tol}, fuera idéntico, plan válido`,r.dentroDeZona.max<=tol&&r.fueraIgualAPublicacionNormal===true&&r.plan.every(v=>validarOp(v)===null&&(v[0]===1||v[0]===6)),{ops:r.ops,parches:r.parches,predictores:r.predictores,zona:r.enZona,dentro:r.dentroDeZona,total:{px:r.metricas.px,max:r.metricas.max}});}}
 check('documento original intacto',crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')===sha);
}catch(e){check('ejecución sin excepciones',false,{error:String(e?.stack||e).slice(0,600)});}
finally{await browser.close();}
const ok=rows.every(r=>r.ok);fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify({ok,ms:Date.now()-started,...res,rows},null,1));
console.log(`${ok?'OK':'FALLO'} multicapa-repintado ${rows.filter(r=>r.ok).length}/${rows.length} en ${Math.round((Date.now()-started)/1000)} s`);process.exit(ok?0:1);
