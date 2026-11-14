// Capas · EXP17, primera apertura de la vista «Como se publicará» tras cargar la página (estadística; una ejecución por navegador nuevo).
// Extensión real + Gartic simulado (solo loopback, sin red ni partidas). Proyecto de referencia (1283 → plan de 1190), solo lectura.
// Abre la vista UNA vez y compara, sin tolerancia, lo que muestra con el plan pintado aparte en lienzos nuevos (R1 y R2) y con la página
// del álbum real de 1190. Registra el estado de verificación que declara la vista (si existe) para comprobar que nunca declara «verificada»
// algo distinto del plan. P1 · no pasa nada por un «1 px»: se registra; la comprobación estricta es la coherencia del estado declarado.
// --sintetico N: proyecto de N acciones derivado del de referencia (la referencia es entonces el plan del diagnóstico, no el álbum real).
// node tests/lab/capas-vista-primera.mjs [--sintetico 3000] [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import crypto from 'node:crypto';import {arnes} from './capas-envio-comun.mjs';
const RUTA='C:/GarticPhoneMod/1283trasosconborrador.json',sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha(),REAL=JSON.parse(fs.readFileSync(RUTA,'utf8'));
const SES='C:/GarticPhoneMod/research-tools/results/fidelity/real/exp14-1190-20261114-112914/sesion.jsonl';
const ALBUM=fs.readFileSync(SES,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).find(o=>o&&o.dir==='in'&&o.code===9&&Array.isArray(o.listas)&&o.listas[0]?.length===1190)?.listas[0];
if(!ALBUM)throw Error('no se encontró la página real de 1190 en la evidencia');
const args=process.argv.slice(2),NS=args.includes('--sintetico')?Number(args[args.indexOf('--sintetico')+1]):0;
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
function sintetico(n){const p=JSON.parse(JSON.stringify(REAL)),todas=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>({c:c.id,e})));let sec=0;
 for(const c of p.documento.capas){c.historial=[];c.rehacer=[];}const porId=Object.fromEntries(p.documento.capas.map(c=>[c.id,c]));
 for(let i=0;i<n;i++){const x=todas[i%todas.length],e=JSON.parse(JSON.stringify(x.e));e.local='o'+(++sec);delete e.publicada;porId[x.c].historial.push(e);}
 if(p.documento.sec!==undefined)p.documento.sec=sec;const {schema,integridad,...c}=p;return {schema,...c,integridad:fnv(canon(c))};}
const PROY=NS?sintetico(NS):REAL;
const h=await arnes('capas-vista-primera',{presupuestoMs:200000});const {I,check,evid,until,tramas,listos,turno,boton,page}=h;
const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const comp=()=>I('window.GLTCapas.composicion');
const comparar=()=>I(`(()=>{const W=1516,H=848,v=document.querySelector('canvas.glt-capas-publicacion');if(!v)return null;const leer=c=>{const l=document.createElement('canvas');l.width=W;l.height=H;const x=l.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);return x.getImageData(0,0,W,H).data;};
 const pintar=L=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,L,false);return leer(c);};
 const dif=(A,B)=>{let px=0,max=0;const donde=[];for(let p=0;p<W*H;p++){let m=0;for(let k=0;k<4;k++)m=Math.max(m,Math.abs(A[p*4+k]-B[p*4+k]));if(m){px++;max=Math.max(max,m);if(donde.length<3)donde.push([p%W,Math.floor(p/W),m,[...A.slice(p*4,p*4+3)],[...B.slice(p*4,p*4+3)]]);}}return {px,max,donde};};
 const V=leer(v),plan=window.GLTCapas.composicion.calculo.vistaPublicacion,L=__L__;const R1=pintar(L),R2=pintar(L);return {vistaR1:dif(V,R1),r1r2:dif(R1,R2),vistaAlbum:__NS__?null:dif(V,pintar(__A__))};})()`.replace('__L__','window.__vistaLista').replace('__A__',JSON.stringify(ALBUM)).replace('__NS__',String(NS)));
try{
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:false}},()=>r(true)))`);
 await w();await turno({extra:{configs:{speed:7}}});await w();await turno({extra:{configs:{speed:7}}});
 await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(()=>hay('Restaurar borrador'),10000);if(!(await boton('Restaurar borrador')))throw Error('sin Restaurar');await until(()=>hay('Sustituir el actual'),3000);if(!(await boton('Sustituir')))throw Error('sin confirmar');
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},NS?170000:120000);
 // Referencia: el álbum real (proyecto de referencia) o el plan admitido que exporta el diagnóstico de la composición (sintético).
 if(NS){const d=await I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),5000);})`);
  if(!d?.calculo?.plan)throw Error('sin plan en el diagnóstico');evid.plan=d.calculo.plan.length;await I(`(()=>{window.__vistaLista=${JSON.stringify(d.calculo.plan)};return true})()`);}
 const f0=tramas().length;
 if(!(await boton('^Ver como se publicará$')))throw Error('sin botón «Ver como se publicará»');await until(async()=>!!(await comp())?.calculo?.vistaPublicacion,5000);
 // Estado declarado: se espera a que la vista termine su verificación (si la tiene) antes de medir.
 // La verificación debe TERMINAR (revisión EXP17: una vista que se quedara «pendiente» pasaba P1b sin decir nada).
 await until(async()=>{const v=(await comp()).calculo.vistaPublicacion;return !('verificacion' in v)||v.verificacion!=='pendiente';},10000).catch(()=>{});
 const vp=(await comp()).calculo.vistaPublicacion;evid.vista=vp;
 if(!NS)await I(`(()=>{window.__vistaLista=${JSON.stringify(ALBUM)};return true})()`);
 const r=await comparar();evid.primera=r;
 check('P1a la referencia es estable: el plan pintado dos veces en lienzos nuevos da 0 px',r.r1r2.px===0,r.r1r2);
 // Nunca se declara «verificada» una vista que no coincide exactamente con el plan.
 check('P1t la verificación termina: «verificada» o «no verificada», nunca «pendiente»',vp.verificacion==='verificada'||vp.verificacion==='no-verificada',{verificacion:vp.verificacion??'(sin estado)',pasosMs:vp.pasosMs});
 check('P1b coherencia del estado declarado: «verificada» ⇒ 0 px frente al plan y al álbum real',vp.verificacion!=='verificada'||(r.vistaR1.px===0&&(NS||r.vistaAlbum.px===0)),{verificacion:vp.verificacion??'(sin estado)',vistaR1:r.vistaR1,vistaAlbum:r.vistaAlbum});
 check('Z nada sale a Gartic al abrir la vista y ningún «listo» (15)',tramas().length===f0&&listos().length===0);
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
check('Z2 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0);
await h.fin();
