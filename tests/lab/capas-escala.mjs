// Capas · EXP10, publicación escalable (2026-11-13). Extensión real + Gartic simulado (solo loopback, sin red ni partidas). Proyecto real del
// usuario (1283 → 1190 operaciones) en un turno sin límite simulado (OBRA MAESTRA: velocidad 7 + reloj detenido). S1: sin el permiso explícito
// la compuerta lo bloquea con su motivo. S2: con el permiso, se publica entero por lotes y el álbum reconstruido es IDÉNTICO en RGBA al plan
// base; ids consecutivos, sin duplicados, progreso por lotes, 0 «listo». Un servidor falso que acepta 1190 operaciones NO demuestra que
// Gartic real las acepte. node tests/lab/capas-escala.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';
import {arnes} from './capas-envio-comun.mjs';
const REAL=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/1283trasosconborrador.json','utf8'));
const h=await arnes('capas-escala',{presupuestoMs:295000});const {page,I,check,evid,sleep,until,tramas,listos,lista,turno,sync,boton,proyecto}=h;
const OBRA={configs:{speed:7}},comp=()=>I('window.GLTCapas.composicion');
const ajustes=o=>I(`new Promise(r=>chrome.storage.local.get('gltCapas',d=>chrome.storage.local.set({gltCapas:{...(d.gltCapas||{}),...${JSON.stringify(o)}}},()=>r(true))))`);
const escribir=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(REAL)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:false}},()=>r(true)))`);
const relojDetenido=()=>page.main("(()=>{document.getElementById('gartic-time-sim')?.remove();const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
const canales=(A,B)=>I(`(()=>{const W=1516,H=848,pix=ops=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,ops,false);const l=document.createElement('canvas');l.width=W;l.height=H;const y=l.getContext('2d',{willReadFrequently:true});y.drawImage(c,0,0);return y.getImageData(0,0,W,H).data;};
 const a=pix(${JSON.stringify(A)}),b=pix(${JSON.stringify(B)});let d=0,m=0;for(let i=0;i<a.length;i++){const k=Math.abs(a[i]-b[i]);if(k){d++;if(k>m)m=k;}}return {canales:d,max:m};})()`);
const diag=()=>I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),4000);})`);
try{
 await escribir();await turno({transcurrido:0,extra:OBRA});await sleep(400);await escribir();await turno({transcurrido:0,extra:OBRA});await relojDetenido();
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');
 await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},90000);await sleep(1200);
 // ═══ S1. Sin el permiso explícito: la compuerta bloquea, con su motivo ═══
 let c=await comp(),s=await sync();const f0=tramas().length;evid.s1={calculo:c.calculo,motivo:s.motivo,temporal:s.temporal};
 const panel1=await I("document.querySelector('#glt-capas .glt-capas-envio')?.textContent||''");
 // EXP15: 1190 está validado en Gartic real (2026-11-14) → publicable SIN el permiso experimental (antes, bloqueado por la compuerta).
 check('S1 EXP15: 1190 operaciones en turno sin límite, SIN permiso experimental: publicable («Enviar ahora» disponible) y nada sale solo',
  c.calculo.estado==='lista'&&c.calculo.operaciones===1190&&s.temporal==='ILIMITADO_CONFIRMADO'&&s.capacidad?.ok===true&&(await I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Enviar ahora')"))&&tramas().length===f0,{ops:c.calculo.operaciones,motivo:s.motivo,temporal:s.temporal});
 check('S1b EXP15: el panel muestra técnica, límite de seguridad (1190) y el nuevo máximo validado en Gartic real (1190, 2026-11-14): este plan, dentro de lo validado',
  /Capacidad técnica: publicable y recuperable/.test(panel1)&&/Límite de seguridad: 1190 operaciones/.test(panel1)&&/Validado en Gartic real: 1190 operaciones \(2026-11-14\)/.test(panel1)&&/1190 → dentro de lo validado/.test(panel1)&&!/EXPERIMENTAL/.test(panel1)&&s.capacidad?.validacion?.estado==='dentro-de-lo-validado'&&s.capacidad?.validacion?.probado===true,{panel:panel1.slice(0,700)});
 // ═══ S2. Con el permiso: capacidad comprobada, publicación completa por lotes, álbum idéntico al plan base ═══
 await ajustes({sinVerificar:true});await sleep(1500);s=await sync();
 const panel=await I("document.querySelector('#glt-capas .glt-capas-envio')?.textContent||''");
 check('S2a con el permiso: capacidad comprobada (recuperación y almacenamiento), aviso visible del modo experimental y del arranque del reloj',
  s.estado==='local'&&s.capacidad?.ok===true&&s.capacidad.limites.some(l=>l.nombre==='recuperacion'&&l.ok)&&s.capacidad.limites.some(l=>l.nombre==='persistencia'&&l.ok)&&/PERMITIDAS/.test(panel)&&s.capacidad.validacion?.estado==='dentro-de-lo-validado'&&s.avisos.some(a=>/arranca el reloj/.test(a)),{motivo:s.motivo,limites:s.capacidad?.limites,avisos:s.avisos});
 const dg=await diag(),plan=dg?.calculo?.plan,base=dg?.calculo?.planBase;
 await boton('^Enviar ahora$');await until(async()=>(await sync())?.estado==='enviando',8000);const lotes=new Set();const t0=Date.now();
 await until(async()=>{const q=await sync();const m=/lote (\d+)\/(\d+)/.exec(q?.motivo||'');if(m)lotes.add(m[1]+'/'+m[2]);return q?.estado==='verificacion';},260000);const ms=Date.now()-t0;
 const L=lista(f0),T=tramas().slice(f0),cmp=await canales(L,base);evid.s2={ms,lotes:[...lotes].slice(-3),tramas:T.length};
 check('S2b publicación completa de 1190 por lotes: un solo envío = plan, ids consecutivos, sin duplicados ni borradores, y el álbum reconstruido es idéntico en RGBA al plan base (1283)',
  T.length===plan.length&&L.length===plan.length&&JSON.stringify(L.map(v=>[v[0],...v.slice(2)]))===JSON.stringify(plan.map(v=>[v[0],...v.slice(2)]))&&L.every((v,i)=>i===0||v[1]===L[i-1][1]+1)&&new Set(L.map(v=>v[1])).size===L.length&&!L.some(v=>v[0]===2)&&cmp.canales===0&&lotes.size>=10,
  {tramas:T.length,plan:plan?.length,base:base?.length,albumFrenteABase:cmp,lotesVistos:lotes.size,ultimoLote:[...lotes].at(-1),segundos:Math.round(ms/1000)});
 check('S3 en toda la batería: ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
