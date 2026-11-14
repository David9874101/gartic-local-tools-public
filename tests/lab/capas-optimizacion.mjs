// Capas · Optimización EXACTA del plan de composición (fase B, 2026-11-13). Extensión real + Gartic simulado (solo loopback, sin red ni
// partidas). O1: un plan que ya cabe (speedpaintFail, 321) no se toca. O2/O3: un proyecto cuyo plan base supera 400 (speedpaintFail + trazos
// tapados en la capa superior) pasa a publicable sin perder un píxel; se envía y el álbum reconstruido es IDÉNTICO (RGBA, 4 canales) a la
// imagen del plan base. O4: el proyecto real del usuario sigue bloqueado, con el motivo. Nunca «listo».
// node tests/lab/capas-optimizacion.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';
import {arnes} from './capas-envio-comun.mjs';
const PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8')),REAL=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/1283trasosconborrador.json','utf8'));
const h=await arnes('capas-optimizacion',{presupuestoMs:295000});const {I,check,evid,sleep,until,tramas,listos,lista,turno,sync,boton,proyecto,trazos}=h;
const LENTO={configs:{speed:1}},comp=()=>I('window.GLTCapas.composicion');
const escribir=p=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(p)},gltCapas:{activo:true,envio:false,repintado:true}},()=>r(true)))`);
// Turno intermedio: el borrador de prueba se escribe antes y después (el proyecto vacío del turno intermedio no lo sustituye).
const preparar=async(p)=>{const n=p.documento.capas.reduce((k,c)=>k+c.historial.length,0);await escribir(p);await turno({transcurrido:0,extra:LENTO});await sleep(400);await escribir(p);await turno({transcurrido:0,extra:LENTO});
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((k,c)=>k+c.historial.length,0)||0)===n,10000);};
const calculado=async(ms=60000)=>until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},ms);
const diag=()=>I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),3000);})`);
// Imagen RGBA completa de dos listas de operaciones con el renderizador de la extensión (sobre blanco), y número de canales distintos.
const canales=(A,B)=>I(`(()=>{const W=1516,H=848,pix=ops=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,ops,false);const l=document.createElement('canvas');l.width=W;l.height=H;const y=l.getContext('2d',{willReadFrequently:true});y.drawImage(c,0,0);return y.getImageData(0,0,W,H).data;};
 const a=pix(${JSON.stringify(A)}),b=pix(${JSON.stringify(B)});let d=0,m=0;for(let i=0;i<a.length;i++){const k=Math.abs(a[i]-b[i]);if(k){d++;if(k>m)m=k;}}return {canales:d,max:m};})()`);
try{
 // ═══ O1. Un plan que ya cabe no se optimiza ═══
 await preparar(PROY);await calculado();let c=await comp();
 check('O1 speedpaintFail (321 ≤ 400): plan intacto, sin optimización',c.calculo.estado==='lista'&&c.calculo.operaciones===321&&!c.calculo.optimizacion,{ops:c.calculo.operaciones,opt:c.calculo.optimizacion});
 // ═══ O2. Proyecto cerca de 400: trazos tapados en la capa superior, en una zona vacía y lejos de los borradores ═══
 await I("(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')].find(f=>f.dataset.capa==='c151');f?.click();return !!f})()");await sleep(400);
 await trazos(90,{x0:1180,y0:700,dx:2,dy:0.5,col:'#2060E0',size:4,pts:4,paso:6});
 await trazos(7,{x0:1150,y0:665,dx:0,dy:20,col:'#20A040',size:40,pts:2,paso:260});
 await sleep(1200);await calculado(90000);c=await comp();const o=c.calculo.optimizacion;
 const panel=await I("document.querySelector('#glt-capas .glt-capas-composicion')?.textContent||''");evid.o2={calculo:c.calculo,panel};
 check('O2 plan base > 400 → optimizado sin pérdida ≤ 400: publicable, con la prueba de imagen idéntica y el panel lo dice',c.calculo.estado==='lista'&&o?.valida===true&&o.base>400&&c.calculo.operaciones<=400&&/optimizada sin pérdida/.test(panel),{base:o?.base,ops:c.calculo.operaciones,omitidos:o?.originalesOmitidos,ms:o?.ms,motivo:c.calculo.motivo,panel});
 // ═══ O3. Envío y álbum idéntico al plan base ═══
 const dg=await diag(),plan=dg?.calculo?.plan,base=dg?.calculo?.planBase;const f0=tramas().length;
 await boton('^Enviar ahora$');await until(async()=>(await sync())?.estado==='enviando',8000);await until(async()=>(await sync())?.estado==='verificacion',90000);
 const L=lista(f0),T=tramas().slice(f0),cmp=await canales(L,base),cmp2=await canales(plan,base);
 check('O3 un solo envío = el plan optimizado (ids consecutivos, sin borradores) y el álbum reconstruido es idéntico en RGBA al plan base',T.length===plan.length&&L.length===plan.length&&L.every((v,i)=>i===0||v[1]===L[i-1][1]+1)&&!L.some(v=>v[0]===2)&&cmp.canales===0&&cmp2.canales===0,{tramas:T.length,plan:plan?.length,base:base?.length,albumFrenteABase:cmp,planFrenteABase:cmp2});
 // ═══ O4. El proyecto real sigue bloqueado y lo explica ═══
 await preparar(REAL);await calculado(90000);c=await comp();
 // EXP10: el tamaño ya no lo decide la validación (el plan optimizado es exacto y queda «lista»); lo bloquea la compuerta de la política.
 await sleep(800);const s4=await sync();
 check('O4 proyecto real: optimizado sin pérdida (1283 → 1190) y, por encima de 400 sin permiso explícito, bloqueado por la compuerta con su motivo',c.calculo.estado==='lista'&&c.calculo.optimizacion?.valida&&c.calculo.optimizacion.base===1283&&c.calculo.operaciones<1283&&/sin verificación en Gartic real/.test(s4?.motivo||''),{ops:c.calculo.operaciones,motivo:s4?.motivo});
 check('O5 en toda la batería: ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
