// Capas · EXP10, límites por capacidad (2026-11-13). Extensión real + Gartic simulado (solo loopback, sin red ni partidas). Un caso por invocación.
//  S3  barrera contra la carrera socket viejo / estado nuevo: corte a mitad y estado recibido enseguida → no se reanuda; tras recargar con
//      margen → completa exactamente el plan.
//  S5  almacenamiento casi lleno → bloqueo por persistencia (el progreso no sería recuperable); al liberar espacio → admitido.
//  S7  almacenamiento lleno DURANTE el envío → checkpoint no guardado → parada; al liberar, se reanuda y completa exactamente.
//  S6  proyecto de 3000 acciones: planificación y optimización en el documento oculto, capacidad, dos lotes y «Detener envío», sin duplicados.
// node tests/lab/capas-escala-limites.mjs --caso S3|S5|S6|S7 [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),args=process.argv.slice(2),caso=args.includes('--caso')?args[args.indexOf('--caso')+1]:'S3';
const PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8')),PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const REAL=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/1283trasosconborrador.json','utf8'));
// Integridad del proyecto (misma regla que capas-lienzo.js), solo para preparar el sintético de 3000 acciones.
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
function sintetico(n){const p=JSON.parse(JSON.stringify(REAL)),todas=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>({c:c.id,e})));let sec=0;
 for(const c of p.documento.capas){c.historial=[];c.rehacer=[];}const porId=Object.fromEntries(p.documento.capas.map(c=>[c.id,c]));
 for(let i=0;i<n;i++){const x=todas[i%todas.length],e=JSON.parse(JSON.stringify(x.e));e.local='o'+(++sec);delete e.publicada;porId[x.c].historial.push(e);}
 if(p.documento.sec!==undefined)p.documento.sec=sec;const {schema,integridad,...c}=p;return {schema,...c,integridad:fnv(canon(c))};}
const h=await arnes('capas-escala-limites-'+caso,{presupuestoMs:295000});const {page,I,game,check,evid,sleep,until,tramas,listos,lista,estado,turno,sync,boton,round}=h;
const comp=()=>I('window.GLTCapas.composicion'),hay=t=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent===${JSON.stringify(t)})`);
const sinIdL=L=>L.map(v=>JSON.stringify([v[0],0,...v.slice(2)])),igualPlan=L=>JSON.stringify(sinIdL(L))===JSON.stringify(sinIdL(PLAN));
const preparar=async(p,{extra={configs:{speed:1}},envio=false,sinVerificar=false}={})=>{const n=p.documento.capas.reduce((k,c)=>k+c.historial.length,0),w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(p)},gltCapas:{activo:true,envio:${envio},repintado:true,sinVerificar:${sinVerificar}}},()=>r(true)))`);
 await w();await turno({transcurrido:0,extra});await sleep(400);await w();await turno({transcurrido:0,extra});
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');
 await until(async()=>((await I('window.GLTCapas.proyecto'))?.documento.capas.reduce((k,c)=>k+c.historial.length,0)||0)===n,20000);
 await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},90000);await sleep(800);};
try{
 if(caso==='S3'){await preparar(PROY);const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=40,30000);
  for(const k of game.conns)k.destroy();await until(async()=>(await sync())?.estado==='pausado',10000);
  // El cliente reconecta enseguida y el «servidor» manda el estado nada más abrirse el socket nuevo (< 2 s tras el corte).
  await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);const L1=lista(f0);estado({screen:5,turnNum:round(),draw:L1,configs:{speed:1},elapsedTime:20000});await sleep(500);
  const t1=tramas().length;await boton('^Comprobar y reanudar$');await sleep(1500);let s=await sync();
  check('S3a la lista del servidor llegó enseguida tras el corte (< 2 s): no se reanuda, motivo explícito, nada sale',tramas().length===t1&&/llegó \d+ ms después del corte/.test(s.motivo),{motivo:s.motivo});
  // Recarga con margen: el estado llega más tarde (> 2 s desde el inicio de la página) y se concilia por contenido.
  // Por estados y eventos (2026-11-14): ruta coherente con el turno como en Gartic real (/draw?N ↔ turnNum N−1; la incoherente del arnés
  // creaba un cambio de turno fantasma tras recargar), la lista del servidor cuando el reloj de la PÁGINA pasa la barrera de 2 s, y cada
  // pulsación de la restauración comprobada (antes se ignoraba que «Sustituir» no estuviera y el fallo aparecía después como «Nada que enviar»).
  const rT=round();await page.cdp.send('Page.reload',{});await until(async()=>{try{return await page.main('!!window.__draw');}catch{return false;}},10000);await page.main(`window.__draw('/es/draw?${rT+1}')`);
  await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);await until(()=>I('performance.now()>3000'),10000);estado({screen:5,turnNum:rT,draw:lista(f0),configs:{speed:1},elapsedTime:30000});
  await until(()=>I("window.GLTNativeCanvas?.state==='ACTIVE'"),10000);await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),10000);
  if(!(await boton('Restaurar borrador')))throw Error('S3b: no se pudo pulsar «Restaurar borrador»');await until(()=>hay('¿Sustituir el actual?'),3000);if(!(await boton('Sustituir')))throw Error('S3b: no se pudo confirmar la restauración');
  await until(async()=>(await I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Comprobar y reanudar')")),10000);if(!(await boton('^Comprobar y reanudar$')))throw Error('S3b: sin «Comprobar y reanudar»');
  await until(async()=>(await sync())?.estado==='verificacion',90000).catch(async e=>{const q=await sync(),c=await comp();throw Error('S3b sin completar: '+JSON.stringify({motivo:q?.motivo,estado:q?.estado,cap:q?.capacidad?.motivos,calc:c?.calculo?.estado,pers:c?.calculo?.persistencia,planes:(await I('window.GLTCapas.proyecto'))?.libro?.planes?.map(p=>p.motivo)}).slice(0,700));});const L=lista(f0);
  check('S3b tras recargar con margen: concilia y completa exactamente el plan de 321, sin duplicados',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length,primerTramo:L1.length});}
 if(caso==='S5'){// 9,9 MB de relleno en el almacenamiento de la extensión (cuota de 10 MB): el proyecto con su libro ya no cabe.
  await preparar(PROY);
  // Relleno calculado con lo que de verdad está en uso: deja libres unos 300 KB (menos que el proyecto con su libro).
  const relleno=await I("new Promise(r=>chrome.storage.local.getBytesInUse(null,u=>{const Q=chrome.storage.local.QUOTA_BYTES||10485760,n=Math.max(0,Q-u-300000);chrome.storage.local.set({'glt-prueba-relleno':'x'.repeat(n)},()=>r({n,ok:!chrome.runtime.lastError,err:chrome.runtime.lastError?.message||null}));}))");
  evid.relleno=relleno;if(!relleno.ok)throw Error('no se pudo escribir el relleno: '+relleno.err);await sleep(11000);let s=await sync();const t0=tramas().length;
  check('S5a almacenamiento casi lleno: bloqueado por persistencia (el progreso no sería recuperable), sin «Enviar ahora», nada sale',/no cabe en el almacenamiento libre/.test(s.motivo)&&!(await hay('Enviar ahora'))&&tramas().length===t0,{motivo:s.motivo,limites:s.capacidad?.limites});
  await I("new Promise(r=>chrome.storage.local.remove('glt-prueba-relleno',()=>r(true)))");await sleep(11000);s=await sync();
  check('S5b al liberar espacio: vuelve a ser publicable',s.capacidad?.ok===true&&(await hay('Enviar ahora')),{motivo:s.motivo});}
 if(caso==='S7'){// El almacenamiento se llena DURANTE el envío: el checkpoint falla → la composición se para (promete recuperación y ya no podría
  // cumplirla); nada más sale. Al liberar espacio, «Comprobar y reanudar» concilia con la lista del servidor y completa exactamente el plan.
  await preparar(PROY);const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=40,30000);
  const relleno=await I("new Promise(r=>chrome.storage.local.getBytesInUse(null,u=>{const Q=chrome.storage.local.QUOTA_BYTES||10485760,n=Math.max(0,Q-u-120);chrome.storage.local.set({'glt-prueba-relleno':'x'.repeat(n)},()=>r({n,ok:!chrome.runtime.lastError,err:chrome.runtime.lastError?.message||null}));}))");
  evid.relleno=relleno;if(!relleno.ok)throw Error('no se pudo escribir el relleno: '+relleno.err);
  await until(async()=>(await sync())?.estado==='pausado',20000);await sleep(1500);const t1=tramas().length;await sleep(2500);let q=await sync();const L1=lista(f0);
  const motivoPlan=(await I('window.GLTCapas.proyecto'))?.libro?.planes?.at(-1)?.motivo??null;
  check('S7a checkpoint no guardado a mitad: el envío se para, nada más sale, lo enviado es un prefijo exacto del plan sin duplicados',tramas().length===t1&&L1.length<PLAN.length&&L1.length>=40&&new Set(L1.map(v=>v[1])).size===L1.length&&JSON.stringify(sinIdL(L1))===JSON.stringify(sinIdL(PLAN).slice(0,L1.length)),{enviadas:L1.length,motivo:q.motivo,motivoPlan});
  await I("new Promise(r=>chrome.storage.local.remove('glt-prueba-relleno',()=>r(true)))");await sleep(1500);
  const t2=tramas().length;await boton('^Comprobar y reanudar$');await until(async()=>(await sync())?.estado==='verificacion',90000).catch(async e=>{const q=await sync();throw Error('sin completar: '+JSON.stringify({motivo:q?.motivo,estado:q?.estado,nuevas:tramas().length-t2,planes:(await I('window.GLTCapas.proyecto'))?.libro?.planes?.map(p=>p.motivo)}).slice(0,600));});const L=lista(f0);
  check('S7b al liberar espacio: «Comprobar y reanudar» completa exactamente el plan de 321, sin duplicados',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length,primerTramo:L1.length});}
 if(caso==='S6'){const P3=sintetico(3000);evid.bytesProyecto=JSON.stringify(P3).length;const t0=Date.now();
  // OBRA MAESTRA simulada (velocidad 7 + reloj detenido): 3000+ operaciones no caben en ningún turno limitado (≈440 s).
  await preparar(P3,{extra:{configs:{speed:7}},sinVerificar:true});await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");await sleep(1200);const c=await comp(),s=await sync();evid.s6={calculo:c.calculo,limites:s.capacidad?.limites,motivo:s.motivo,msHastaPlan:Date.now()-t0};
  check('S6a 3000 acciones: el documento oculto calcula el plan dentro del tiempo (exacto en la zona), se optimiza con presupuesto y la capacidad se evalúa',
   c.calculo.estado==='lista'&&c.calculo.operaciones>2000&&c.calculo.fidelidad?.dentroDeZona?.px===0&&!!c.calculo.optimizacion&&s.capacidad?.limites?.length===3,{ops:c.calculo.operaciones,optimizacion:c.calculo.optimizacion,limites:s.capacidad?.limites?.map(l=>l.nombre+':'+l.ok),motivo:s.motivo,bytesProyecto:evid.bytesProyecto});
  if(s.capacidad?.ok){const dg=await I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición')?.click();setTimeout(()=>r(null),5000);})`),plan=dg?.calculo?.plan||[];
   const f0=tramas().length,tE=Date.now();const pulsado=await boton('^Enviar ahora$');const ritmo=[];const reloj=setInterval(()=>ritmo.push([Date.now()-tE,tramas().length-f0]),2000);
   // EXP18: el envío va al ritmo del protocolo (medido ≈ 3,4 tramas/s): 110 tramas llevaban 32–34 s de un máximo de 40 y en baterías largas se
   // agotaba (intermitente, no del producto). Basta con estar en el lote 2 (≥ 50): se esperan 60 tramas, con 60 s de margen.
   try{await until(async()=>(tramas().length-f0)>=60,60000);}catch(e){clearInterval(reloj);evid.s6espera={pulsado,tramas:tramas().length-f0,ms:Date.now()-tE,ritmo,sync:await sync().then(x=>({estado:x?.estado,motivo:x?.motivo,accion:x?.accion?.tipo})).catch(()=>null)};throw e;}clearInterval(reloj);evid.s6ritmo=ritmo;const lote=(await sync())?.motivo;
   await I("[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Detener envío')?.click();true");await until(async()=>(await sync())?.estado==='pausado',10000);await sleep(600);const t1=tramas().length;await sleep(2500);const L=lista(f0);
   check('S6b envío por lotes (progreso «lote i/N»), «Detener envío» a mitad: se para, sin duplicados, lo enviado es un prefijo exacto del plan',/lote [2-9]\/\d+/.test(lote)&&tramas().length===t1&&new Set(L.map(v=>v[1])).size===L.length&&plan.length===c.calculo.operaciones&&L.length>0&&JSON.stringify(sinIdL(L))===JSON.stringify(sinIdL(plan).slice(0,L.length)),{lote,enviadas:L.length,plan:plan.length});}
  else check('S6b capacidad insuficiente: bloqueo explícito (no se recorta el dibujo)',/no publicable/i.test(s.motivo),{motivo:s.motivo});}
 check('S9 ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
finally{try{await I("new Promise(r=>chrome.storage.local.remove('glt-prueba-relleno',()=>r(true)))");}catch{}}
await h.fin();
