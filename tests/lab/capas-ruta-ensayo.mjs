// Capas · Ensayo en Gartic SIMULADO de la ruta de validación real progresiva (2026-11-14). Extensión real + servidor falso en loopback,
// sin red ni partidas. NO valida nada en Gartic real: comprueba que la automatización y los criterios de cada paso funcionan antes de pedir
// autorización. Un paso por invocación (≤ 5 min). Los pasos de 1190 y de 3000 ya los ensayan capas-escala (S2) y capas-escala-limites (S6).
//  400  turno NORMAL SLOW (reloj limitado), SIN permiso: dentro del límite de seguridad, experimental (supera lo validado: 353).
//  600  OBRA MAESTRA (reloj detenido), plan base 630 → ≈600 publicadas tras el optimizador; sin permiso → bloqueado por seguridad;
//       con permiso → publicado y experimental.
// Criterios (los mismos que en real): lista final = plan; álbum reconstruido = plan base en los 4 canales; ids consecutivos; sin
// duplicados; 0 «listo»; clasificación técnica/seguridad/validado/experimental correcta.
// node tests/lab/capas-ruta-ensayo.mjs --paso 400|600 [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),paso=args.includes('--paso')?args[args.indexOf('--paso')+1]:'400';
const PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
// Proyecto multicapa real (speedpaintFail, plan 321) + pinceles opacos, distintos y disjuntos en la última capa visible.
function proyecto(extra){const p=JSON.parse(JSON.stringify(PROY)),c=p.documento.capas.filter(c=>c.visible).at(-1);let sec=Math.max(p.documento.sec||0,...p.documento.capas.flatMap(c=>c.historial.map(e=>Number(e.local.slice(1))||0)));
 for(let i=0;i<extra;i++)c.historial.push({local:'o'+(++sec),publicada:false,v:[1,0,['#'+(0x102030+i*113).toString(16).padStart(6,'0').toUpperCase(),2,10],1400+(i%8)*12,12+Math.floor(i/8)*12,2,0]});
 p.documento.sec=sec;const {schema,integridad,...cc}=p;return {schema,...cc,integridad:fnv(canon(cc))};}
const h=await arnes('capas-ruta-ensayo-'+paso,{presupuestoMs:290000});const {page,I,check,evid,until,tramas,listos,lista,turno,sync,boton}=h;
const comp=()=>I('window.GLTCapas.composicion'),hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const diag=()=>I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),5000);})`);
const canales=(A,B)=>I(`(()=>{const W=1516,H=848,pix=ops=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,ops,false);const l=document.createElement('canvas');l.width=W;l.height=H;const y=l.getContext('2d',{willReadFrequently:true});y.drawImage(c,0,0);return y.getImageData(0,0,W,H).data;};
 const a=pix(${JSON.stringify(A)}),b=pix(${JSON.stringify(B)});let d=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])d++;return d;})()`);
const ajustes=o=>I(`new Promise(r=>chrome.storage.local.get('gltCapas',d=>chrome.storage.local.set({gltCapas:{...(d.gltCapas||{}),...${JSON.stringify(o)}}},()=>r(true))))`);
try{
 const OBRA=paso==='600',extra=paso==='400'?79:309,P=proyecto(extra),cfg={configs:{speed:OBRA?7:1}};
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(P)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:false}},()=>r(true)))`);
 await w();await turno({extra:cfg});await w();await turno({extra:cfg});
 if(OBRA)await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(()=>hay('Restaurar borrador'),10000);if(!(await boton('Restaurar borrador')))throw Error('sin «Restaurar borrador»');await until(()=>hay('Sustituir el actual'),3000);if(!(await boton('Sustituir')))throw Error('sin confirmar');
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},120000);
 await until(async()=>(await sync())?.capacidad?.tecnica?.limites?.some(l=>l.nombre==='persistencia'&&l.ok),15000);
 let c=await comp(),s=await sync();const ops=c.calculo.operaciones;evid.plan={ops,optimizacion:c.calculo.optimizacion,capacidad:s.capacidad};
 const panel=()=>I("document.querySelector('#glt-capas .glt-capas-envio')?.textContent||''");
 if(paso==='400'){check('R400a plan de 400 exactas, técnica OK, dentro del límite de seguridad (400) y EXPERIMENTAL (supera lo validado: 353)',ops===400&&s.capacidad.tecnica.ok&&s.capacidad.seguridad.ok&&!s.capacidad.seguridad.superado&&s.capacidad.experimental.es&&!s.capacidad.validacion.probado,{ops,seguridad:s.capacidad.seguridad,experimental:s.capacidad.experimental});}
 else{check('R600a plan > 400 (tras el optimizador), técnica OK, BLOQUEADO por seguridad sin permiso, sin «Enviar ahora»',ops>400&&s.capacidad.tecnica.ok&&!s.capacidad.seguridad.ok&&!(await hay('^Enviar ahora$'))&&/Límite de seguridad: 400/.test(await panel()),{ops,motivo:s.motivo});
  await ajustes({sinVerificar:true});await until(async()=>(await sync())?.capacidad?.seguridad?.permiso===true,5000);s=await sync();
  check('R600b con el permiso: publicable, experimental «sin validar con permiso» y avisado en el panel',s.capacidad.ok&&s.capacidad.validacion.estado==='sin-validar-con-permiso'&&/EXPERIMENTAL/.test(await panel()),{estado:s.capacidad.validacion.estado});}
 const dg=await diag(),plan=dg?.calculo?.plan,base=dg?.calculo?.planBase||plan;const f0=tramas().length,t0=Date.now();
 await until(()=>hay('^Enviar ahora$'),10000);if(!(await boton('^Enviar ahora$')))throw Error('sin «Enviar ahora»');
 await until(async()=>(await sync())?.estado==='verificacion',250000);const ms=Date.now()-t0,L=lista(f0),T=tramas().slice(f0),d=await canales(L,base);
 evid.envio={ms,msPorOp:+(ms/L.length).toFixed(1),enviadas:L.length,plan:plan.length,base:base.length,canalesDistintos:d};
 check(`R${paso}c envío completo: lista final = plan, ids consecutivos, sin duplicados ni reescrituras`,T.length===plan.length&&JSON.stringify(L.map(v=>[v[0],...v.slice(2)]))===JSON.stringify(plan.map(v=>[v[0],...v.slice(2)]))&&L.every((v,i)=>!i||v[1]===L[i-1][1]+1)&&new Set(L.map(v=>v[1])).size===L.length,evid.envio);
 check(`R${paso}d álbum reconstruido = plan base en los 4 canales (0 canales distintos)`,d===0,{canalesDistintos:d,base:base.length});
 check(`R${paso}e ningún «listo» (15)`,listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
