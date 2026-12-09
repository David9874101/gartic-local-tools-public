// Capas · EXP18, repintado incremental de la capa al terminar un trazo (2026-12-08). Extensión real + Gartic simulado (solo loopback, sin red
// ni partidas). Proyecto de N acciones derivado del de referencia (solo lectura). Entrada de ratón real por CDP.
//  I1 la premisa, en la página y con las operaciones reales de la capa: pintar un prefijo y después el resto, de una en una, en un lienzo de
//     CPU = pintarlo todo de una vez (0 canales), en varios puntos de corte.
//  Pasos (3 trazos, 1 borrador, deshacer, rehacer, 2 trazos, deshacer dos veces y un trazo): la huella de los píxeles de la capa en cada paso
//  se guarda en la evidencia para compararla entre versiones. MEDIDO (2026-12-08): idénticas en los 22 pasos con el repintado completo
//  (1288eee) y con el incremental (real y 3000). La capa difiere de reconstruirla en ≈ 30–90 px a ±1 con alfa bajo, igual en las dos
//  versiones: diferencia previa de la vista del editor, sin efecto en lo publicado (la lista sale del documento).
// node tests/lab/capas-repintado-incremental.mjs [--sintetico 3000] [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import crypto from 'node:crypto';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),NS=args.includes('--sintetico')?Number(args[args.indexOf('--sintetico')+1]):0;
const RUTA='C:/GarticPhoneMod/1283trasosconborrador.json',sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha(),REAL=JSON.parse(fs.readFileSync(RUTA,'utf8'));
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
function sintetico(n){const p=JSON.parse(JSON.stringify(REAL)),todas=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>({c:c.id,e})));let sec=0;
 for(const c of p.documento.capas){c.historial=[];c.rehacer=[];}const porId=Object.fromEntries(p.documento.capas.map(c=>[c.id,c]));
 for(let i=0;i<n;i++){const x=todas[i%todas.length],e=JSON.parse(JSON.stringify(x.e));e.local='o'+(++sec);delete e.publicada;porId[x.c].historial.push(e);}
 if(p.documento.sec!==undefined)p.documento.sec=sec;const {schema,integridad,...c}=p;return {schema,...c,integridad:fnv(canon(c))};}
const h=await arnes('capas-repintado-incremental',{presupuestoMs:200000});const {page,I,M,check,evid,until,tramas,listos,turno,boton,sleep,filaClic}=h;
const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
// Capa activa: su lienzo (el visible, con pointer-events) frente a reconstruirla entera desde el historial del proyecto.
const comparar=()=>I(`(()=>{const W=1516,H=848,d=window.GLTCapas.proyecto.documento,c=d.capas.find(x=>x.id===d.activa),cv=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(x=>x.style.pointerEvents==='auto');
 const k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true),ops=c.historial.slice(k+1).filter(e=>e.v).map(e=>e.v);
 // Reconstrucción entera y la MISMA transferencia que hace el producto (getImageData → putImageData en un lienzo de CPU → lectura): los
 // colores se guardan premultiplicados y ese viaje redondea el alfa bajo. La capa se lee de su propio contexto (de CPU: willReadFrequently).
 const o=document.createElement('canvas');o.width=W;o.height=H;const ox=o.getContext('2d',{willReadFrequently:true});window.GLTTurnRender.draw(ox,ops,true);
 const t=document.createElement('canvas');t.width=W;t.height=H;const tx=t.getContext('2d',{willReadFrequently:true});tx.putImageData(ox.getImageData(0,0,W,H),0,0);const A=tx.getImageData(0,0,W,H).data;
 const B=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data;
 let px=0;const ej=[];for(let i=0;i<A.length;i+=4)if(A[i]!==B[i]||A[i+1]!==B[i+1]||A[i+2]!==B[i+2]||A[i+3]!==B[i+3]){px++;if(ej.length<4)ej.push([(i/4)%W,Math.floor(i/4/W),[...A.slice(i,i+4)],[...B.slice(i,i+4)]]);}let hh=0x811c9dc5;for(let i=0;i<B.length;i++){hh^=B[i];hh=Math.imul(hh,16777619)>>>0;}return {ops:ops.length,px,ej,huella:hh.toString(16)};})()`);
const tecla=async(code,key,vk,mod=0)=>{await page.cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',code,key,windowsVirtualKeyCode:vk,modifiers:mod});await page.cdp.send('Input.dispatchKeyEvent',{type:'keyUp',code,key,windowsVirtualKeyCode:vk,modifiers:mod});};
try{
 const P=NS?sintetico(NS):REAL;
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(P)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:false}},()=>r(true)))`);
 await w();await turno({extra:{configs:{speed:7}}});await w();await turno({extra:{configs:{speed:7}}});
 await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(()=>hay('Restaurar borrador'),10000);await boton('Restaurar borrador');await until(()=>hay('Sustituir el actual'),3000);await boton('Sustituir');
 const util=()=>I("(()=>{const d=window.GLTCapas.proyecto.documento,c=d.capas.find(x=>x.id===d.activa);return !!c&&c.visible&&!c.bloqueada})()");
 for(let i=0;i<8&&!(await util());i++){await filaClic(i,'Activar');await sleep(120);}if(!(await util()))throw Error('sin capa dibujable');
 await sleep(800);const pt=await I("(()=>{const r=document.querySelector('.glt-native-stage').getBoundingClientRect();return [r.left+r.width*0.35,r.top+r.height*0.5]})()");
 const trazo=async k=>{const [x,y]=[pt[0]+k*23,pt[1]+(k%3)*17];await M({type:'mouseMoved',x,y});await M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});for(let j=1;j<=12;j++)await M({type:'mouseMoved',x:x+j*5,y:y+(j%2)*6,button:'left',buttons:1});await M({type:'mouseReleased',x:x+60,y,button:'left',buttons:0,clickCount:1});await sleep(350);};
 const pasos=[];const medir=async n=>{const r=await comparar();pasos.push({paso:n,...r});};
 await medir('inicio');for(let k=0;k<3;k++){await trazo(k);await medir('trazo '+(k+1));}
 await tecla('KeyE','e',69);await until(()=>I("window.__a.activePainter.tool==='eraser'"),3000);await sleep(250);await trazo(1);await medir('borrador');
 await tecla('KeyB','b',66);await until(()=>I("window.__a.activePainter.tool==='brush'"),3000).catch(()=>{});await sleep(250);
 await tecla('KeyZ','z',90,2);await sleep(400);await medir('deshacer');await tecla('KeyY','y',89,2);await sleep(400);await medir('rehacer');
 for(let k=4;k<6;k++){await trazo(k);await medir('trazo '+k);}
 await tecla('KeyZ','z',90,2);await sleep(300);await tecla('KeyZ','z',90,2);await sleep(400);await medir('deshacer ×2');await trazo(7);await medir('trazo tras deshacer');
 evid.pasos=pasos;
 const pre=await I(`(()=>{const W=1516,H=848,d=window.GLTCapas.proyecto.documento,c=d.capas.find(x=>x.id===d.activa),k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true),ops=c.historial.slice(k+1).filter(e=>e.v).map(e=>e.v);
  const nuevo=()=>{const o=document.createElement('canvas');o.width=W;o.height=H;return o.getContext('2d',{willReadFrequently:true});},R=window.GLTTurnRender;
  const ref=nuevo();R.draw(ref,ops,true);const A=ref.getImageData(0,0,W,H).data,out=[];
  for(const corte of [...new Set([0,1,Math.floor(ops.length/2),ops.length-3,ops.length-1].filter(x=>x>=0&&x<ops.length))]){const x=nuevo();R.draw(x,ops.slice(0,corte),true);x.getImageData(0,0,1,1);for(const v of ops.slice(corte))R.draw(x,[v],true);const B=x.getImageData(0,0,W,H).data;let px=0;for(let i=0;i<A.length;i++)if(A[i]!==B[i]){px++;}out.push({corte,canales:px});}
  return {ops:ops.length,cortes:out};})()`);evid.premisa=pre;
 check(`I1 premisa: prefijo + resto (de una en una) = todo de una vez, 0 canales, ${pre.cortes.length} cortes de ${pre.ops} operaciones`,pre.cortes.length>=3&&pre.cortes.every(c=>c.canales===0),pre);
 check('I2 los pasos cambian de verdad la capa (trazos y borrador añaden; deshacer quita)',pasos[1].ops===pasos[0].ops+1&&pasos[4].ops===pasos[3].ops+1&&pasos[5].ops===pasos[4].ops-1,pasos.map(p=>p.ops));
 check('Z nada sale a Gartic y ningún «listo» (15)',tramas().length===0&&listos().length===0);
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
check('Z2 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0);
await h.fin();
