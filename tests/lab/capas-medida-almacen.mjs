// Capas · EXP10, medición del estado recuperable frente a chrome.storage.local (2026-11-13). Extensión real + Gartic simulado (solo
// loopback, sin red ni partidas). Mide, no decide: tamaño real del borrador guardado (proyecto + libro con la composición congelada y el
// registro de cada operación) antes de enviar, lote a lote y al terminar; bytes en uso de la extensión; coste de escribirlo; y lo compara
// con la estimación de la capacidad («persistencia»). El proyecto de referencia (1283trasosconborrador.json) solo se lee.
//  REF   proyecto real (1283 → 1190 operaciones), publicación completa en OBRA MAESTRA simulada con el permiso explícito.
//  S3000 sintético de 3000 acciones: tamaño inicial y crecimiento por operación en los primeros lotes (después «Detener envío»).
// node tests/lab/capas-medida-almacen.mjs --caso REF|S3000 [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import crypto from 'node:crypto';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),caso=args.includes('--caso')?args[args.indexOf('--caso')+1]:'REF',RUTA='C:/GarticPhoneMod/1283trasosconborrador.json';
const sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha(),REAL=JSON.parse(fs.readFileSync(RUTA,'utf8'));
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
function sintetico(n){const p=JSON.parse(JSON.stringify(REAL)),todas=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>({c:c.id,e})));let sec=0;
 for(const c of p.documento.capas){c.historial=[];c.rehacer=[];}const porId=Object.fromEntries(p.documento.capas.map(c=>[c.id,c]));
 for(let i=0;i<n;i++){const x=todas[i%todas.length],e=JSON.parse(JSON.stringify(x.e));e.local='o'+(++sec);delete e.publicada;porId[x.c].historial.push(e);}
 if(p.documento.sec!==undefined)p.documento.sec=sec;const {schema,integridad,...c}=p;return {schema,...c,integridad:fnv(canon(c))};}
const h=await arnes('capas-medida-almacen-'+caso,{presupuestoMs:295000});const {page,I,check,evid,sleep,until,tramas,listos,turno,sync,boton}=h;
const comp=()=>I('window.GLTCapas.composicion');
// Tamaño del borrador TAL COMO ESTÁ GUARDADO (lo que una recarga recuperaría), su desglose y los bytes en uso de toda la extensión.
const medir=()=>I(`new Promise(r=>chrome.storage.local.get('gltCapas:borrador',d=>chrome.storage.local.getBytesInUse(null,u=>{const p=(x=>typeof x==='string'?JSON.parse(x):x)(d['gltCapas:borrador']);if(!p){r({uso:u});return;}
 const L=p.libro||{},J=x=>x==null?0:JSON.stringify(x).length,ops=L.ops||[],comps=L.composiciones||[];
 r({uso:u,cuota:chrome.storage.local.QUOTA_BYTES||10485760,borrador:J(p),documento:J(p.documento),libro:J(L),libroOps:J(ops),nOps:ops.length,libroComposiciones:J(comps),libroPlanes:J(L.planes),libroHuellas:J(L.huellas),
  maxOp:ops.reduce((m,o)=>Math.max(m,J(o)),0),estados:ops.reduce((a,o)=>(a[o.estado]=(a[o.estado]||0)+1,a),{})});})))`);
// Coste de escribir un objeto del mismo tamaño en el almacenamiento (clave temporal que se borra).
const costeEscritura=()=>I(`new Promise(r=>chrome.storage.local.get('gltCapas:borrador',d=>{const p=(x=>typeof x==='string'?JSON.parse(x):x)(d['gltCapas:borrador']),t0=performance.now();const s0=performance.now();JSON.stringify(p);const ser=performance.now()-s0;
 chrome.storage.local.set({'glt-medida-tmp':p},()=>{const ms=performance.now()-t0,err=chrome.runtime.lastError?.message||null;chrome.storage.local.remove('glt-medida-tmp',()=>r({ms:Math.round(ms),serializarMs:Math.round(ser),err}));});}))`);
const preparar=async p=>{const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(p)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:true}},()=>r(true)))`);
 await w();await turno({transcurrido:0,extra:{configs:{speed:7}}});await sleep(400);await w();await turno({transcurrido:0,extra:{configs:{speed:7}}});
 await page.main("(()=>{document.getElementById('gartic-time-sim')?.remove();const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},90000);await sleep(12000);};// 12 s: la cuota se mide cada 10 s
const muestras=[];
try{
 await preparar(caso==='S3000'?sintetico(3000):REAL);const c=await comp(),s0=await sync(),m0=await medir();
 const pers=s0.capacidad?.limites?.find(l=>l.nombre==='persistencia');evid.antes={ops:c.calculo.operaciones,medida:m0,estimacion:pers,persistencia:c.calculo.persistencia,coste:await costeEscritura()};
 const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(await sync())?.estado==='enviando',8000);const t0=Date.now();
 const objetivo=caso==='S3000'?160:Infinity;
 await until(async()=>{await sleep(1500);const q=await sync(),m=await medir(),k=tramas().length-f0;muestras.push({s:Math.round((Date.now()-t0)/1000),enviadas:k,lote:/lote (\d+\/\d+)/.exec(q?.motivo||'')?.[1]||null,borrador:m.borrador,libroOps:m.libroOps,nOps:m.nOps,uso:m.uso});
  if(k>=objetivo){await I("[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Detener envío')?.click();true");return true;}return q?.estado==='verificacion';},260000).catch(e=>{evid.espera=String(e).slice(0,200);});
 await sleep(3000);const mf=await medir();evid.final={medida:mf,coste:await costeEscritura(),enviadas:tramas().length-f0};
 // Al abrir el plan el libro salta de golpe (registro de cada operación + plan congelado); después crece poco por operación enviada.
 const m1=muestras[0],crec=m1&&evid.final.enviadas>m1.enviadas?(mf.borrador-m1.borrador)/(evid.final.enviadas-m1.enviadas):null;evid.apertura=m1?m1.borrador-m0.borrador:null;evid.porOperacionEnviada=crec;
 evid.extrapolacion=caso==='S3000'?{final3000:Math.round(mf.borrador+crec*(c.calculo.operaciones-evid.final.enviadas))}:null;
 evid.muestras=muestras.filter((x,i)=>i%5===0||i===muestras.length-1);
 const finalMax=caso==='S3000'?evid.extrapolacion.final3000:mf.borrador;
 check('M1 medición completa: borrador guardado antes y después, desglose y coste de escritura',m0.borrador>0&&mf.borrador>0&&!evid.final.coste.err,{antes:m0.borrador,final:mf.borrador,finalMax,porOperacion:crec&&Math.round(crec),estimacion:pers?.valor,cuota:mf.cuota,uso:mf.uso});
 check('M2 la medida de «persistencia» cubre el máximo real del estado recuperable',pers?.valor>=finalMax,{estimacion:pers?.valor,maximoReal:finalMax,ratio:pers?.valor&&+(pers.valor/finalMax).toFixed(2)});
 check('M2b la medida del estado recuperable en la página es breve (< 250 ms, una vez por composición)',(c.calculo.persistencia?.ms??1e9)<250,c.calculo.persistencia);
 check('M3 ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
check('M4 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0,{sha:SHA0.slice(0,16)});
await h.fin();
