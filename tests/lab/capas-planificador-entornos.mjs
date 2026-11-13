// Capas · Planificador multicapa por ENTORNO (navegador y ráster), con la extensión MV3 real y el Gartic simulado (solo loopback).
// Mide en el mismo arranque: (1) si la PÁGINA lee el lienzo con exactitud desde el content script (Brave Shields lo altera), (2) lo que
// devuelve el servicio oculto para speedpaintFail en el turno 0 y (3) lo que decide Capas. No envía nada.
//   --espera aceptado   → 321 (126 pinceles, 6 predictores, 195 rectángulos), ráster 0745481a, lecturas exactas en el documento oculto
//   --espera bloqueado  → composición bloqueada por el ráster (sin validar o no determinista), sin botón de envío y sin tramas
//   --pagina alterada|exacta → lo que se exige de las lecturas hechas en la página (para probar Shields activo o desactivado)
// Variantes: GLT_LAB_BROWSER (ejecutable), GLT_LAB_FLAGS (opciones de arranque), GLT_LAB_PREFS (preferencias del perfil temporal).
// node tests/lab/capas-planificador-entornos.mjs --nombre chrome --espera aceptado [--pagina exacta]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d,NOMBRE=opt('--nombre','chrome'),ESPERA=opt('--espera','aceptado'),PAGINA=opt('--pagina',null);
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8')),PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8'));
if(!args.includes('--out'))process.argv.push('--out',path.join(repo,`tests/results/capas-planificador-entornos-${NOMBRE}.json`));
const h=await arnes('capas-planificador-entornos',{presupuestoMs:200000});const {chrome,page,I,check,evid,sleep,until,tramas,listos,turno,sync,boton,proyecto,sinId}=h;
const comp=()=>I('window.GLTCapas.composicion');
try{
 // (1) Lecturas del lienzo EN LA PÁGINA, desde el content script (lo que el planificador sufría antes): color sólido y dependencia del contenido.
 const pag=await I(`(()=>{let alt=0;for(const o of [undefined,{willReadFrequently:true}]){const c=document.createElement('canvas');c.width=256;c.height=256;const x=c.getContext('2d',o);x.fillStyle='#7F6F6E';x.fillRect(0,0,256,256);const d=x.getImageData(0,0,256,256).data;for(let i=0;i<d.length;i+=4)if(d[i]!==127||d[i+1]!==111||d[i+2]!==110||d[i+3]!==255)alt++;}
  const pinta=e=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,400,300);window.GLTTurnRender.draw(x,[[1,0,['#E02020',28,3],40,40,60,10,60,-10,40,25],[1,0,['#2040E0',18,5],160,100,80,-30,40,20]],false);if(e){x.fillStyle='#000';x.fillRect(380,280,20,20);}return x.getImageData(0,0,400,300).data;};
  const a=pinta(false),b=pinta(true);let dep=0;for(let y=0;y<300;y++)for(let x=0;x<400;x++){if(x>=380&&y>=280)continue;const i=(y*400+x)*4;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])dep++;}
  return {solidoAlterado:alt,dependeDelContenido:dep,exactas:!alt&&!dep};})()`);
 const nav=await page.main("({ua:navigator.userAgent.slice(0,140),brave:!!navigator.brave})");
 const gpu=await chrome.swEval("(()=>{try{const c=new OffscreenCanvas(8,8),g=c.getContext('webgl'),e=g?.getExtension('WEBGL_debug_renderer_info');return e?String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)).slice(0,140):null}catch{return null}})()").catch(()=>null);
 evid.entorno={nombre:NOMBRE,navegador:nav,gpu,flags:process.env.GLT_LAB_FLAGS||null,prefs:!!process.env.GLT_LAB_PREFS,pagina:pag};
 console.log('entorno',JSON.stringify(evid.entorno));
 if(PAGINA==='alterada')check(`${NOMBRE}: en la página, las lecturas del lienzo están ALTERADAS (Shields activo)`,!pag.exactas&&pag.solidoAlterado>0,pag);
 if(PAGINA==='exacta')check(`${NOMBRE}: en la página, las lecturas del lienzo son exactas`,pag.exactas,pag);
 // (2) y (3) El fixture desde Capas, turno 0.
 await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:true,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))`);
 await turno({transcurrido:0,extra:{configs:{speed:1}},numero:0});await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);
 await until(async()=>{const c=await comp();return !!c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},60000);
 const c=await comp(),s=await sync(),diag=await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')];return {enviar:b.some(x=>x.textContent==='Enviar ahora'),panel:document.querySelector('#glt-capas .glt-capas-envio-motivo')?.textContent||''}})()");
 const sonda=await I(`new Promise(r=>chrome.runtime.sendMessage({type:'gltCapasPlan',op:'planificar',solicitud:crypto.randomUUID(),snap:(()=>{const N=window.GLTCapasNucleo;return N.solicitudDe(N.instantanea(N.Documento.importar(${JSON.stringify(PROY.documento)})))})()},x=>r(x&&x.ok?{huella:x.raster.antes.huella,modo:x.raster.antes.modo,determinista:x.raster.antes.determinista&&x.raster.despues.determinista,lecturas:x.raster.antes.lecturas,ops:x.res.ops,predictores:x.res.predictores,parches:x.res.parches,plan:x.res.plan}:{error:x?.error,detalle:x?.detalle})))`);
 evid.resultado={instantanea:c.instantanea,calculo:c.calculo,raster:c.raster,politica:s.motivo,sonda:{...sonda,plan:undefined}};
 console.log('resultado',JSON.stringify(evid.resultado).slice(0,900));
 check(`${NOMBRE}: misma instantánea del fixture (294b3172a5476848)`,c.instantanea==='294b3172a5476848',c.instantanea);
 check(`${NOMBRE}: en el documento oculto las lecturas son exactas (aunque la página las altere)`,sonda.lecturas?.exactas===true,sonda.lecturas);
 if(ESPERA==='aceptado'){
  check(`${NOMBRE}: ráster validado 0745481a, determinista`,c.raster?.huella==='0745481a'&&c.raster.determinista&&c.raster.lecturasExactas,c.raster);
  check(`${NOMBRE}: 321 operaciones = 126 pinceles (6 predictores) + 195 rectángulos; 0 px en la zona borrada`,c.calculo.estado==='lista'&&c.calculo.operaciones===321&&c.calculo.pinceles===126&&c.calculo.predictores===6&&c.calculo.rectangulos===195&&c.calculo.fidelidad?.dentroDeZona?.px===0&&c.calculo.fidelidad.fueraIgualAPublicacionNormal===true,c.calculo);
  check(`${NOMBRE}: plan idéntico al validado en el álbum real`,JSON.stringify(sinId(sonda.plan||[]))===JSON.stringify(sinId(PLAN)),{n:sonda.plan?.length});
  check(`${NOMBRE}: Capas lo da por publicable sin pedir cambios de configuración`,s.composicion?.estado==='lista'&&!/Shields|huellas|flags/i.test(s.motivo),{motivo:s.motivo});}
 else{
  check(`${NOMBRE}: composición BLOQUEADA por el ráster, con el motivo exacto`,c.calculo.estado==='bloqueada'&&/ráster sin validar|no es determinista|ráster cambió/.test(c.calculo.motivo||''),{motivo:c.calculo.motivo,raster:c.raster,ops:c.calculo.operaciones});
  check(`${NOMBRE}: no se achaca a las lecturas (son exactas): el motivo es el ráster`,!/altera las lecturas/.test(c.calculo.motivo||''),{motivo:c.calculo.motivo});
  check(`${NOMBRE}: envío en pausa y sin «Enviar ahora»`,s.estado==='pausado'&&!diag.enviar,{sync:s.motivo,diag});}
 check(`${NOMBRE}: nada enviado (0 tramas, 0 «listo»)`,tramas().length===0&&listos().length===0,{tramas:tramas().length});
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,700)});}
evid.errores=page.errors.slice(0,8);
await h.fin();
