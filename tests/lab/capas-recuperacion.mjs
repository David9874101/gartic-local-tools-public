// Capas · Recuperación EXACTA de una publicación interrumpida (EXP9, 2026-11-13). Extensión real + Gartic simulado (solo loopback, sin red ni
// partidas). El servidor simulado devuelve tras cada recarga la lista draw con lo que de verdad recibió (como Gartic). Envío automático
// ACTIVADO en todo momento (lo más exigente): nada se reanuda solo. Nunca «listo» (15).
// node tests/lab/capas-recuperacion.mjs [--glt CARPETA] [--out ARCHIVO] [--solo R1,R6]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
// EXP17: R1–R7 y R8 no caben juntos en el presupuesto de un proceso (295 s; cada batería ≤ 5 min por norma del proyecto): sin --solo se
// ejecutan R1–R7 y R8 va en su propia invocación (--solo R8). Medido: R8 aislado pasa en ≈60 s en todas sus ejecuciones (3 antes de EXP17 y 2 después); no es un fallo del producto.
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),args=process.argv.slice(2),solo=args.includes('--solo')?args[args.indexOf('--solo')+1].split(','):['R1','R3','R4','R5','R6','R7'],quiero=x=>solo.includes(x)||(x==='R1'&&solo.includes('R2'));
// R2 es la continuación de R1 (mismo bloque). Un nombre desconocido se rechaza: antes «--solo R2» no ejecutaba nada y daba éxito (revisión EXP17).
const CASOS=['R1','R2','R3','R4','R5','R6','R7','R8'];if(solo.some(x=>!CASOS.includes(x))){console.error('caso desconocido en --solo: '+solo.filter(x=>!CASOS.includes(x)).join(','));process.exit(2);}
const PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8')),PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-recuperacion',{presupuestoMs:295000});const {page,I,check,evid,sleep,until,tramas,listos,lista,estado,turno,sync,boton,proyecto,round}=h;
const LENTO={configs:{speed:1}},comp=()=>I('window.GLTCapas.composicion');
const sinIdL=L=>L.map(v=>JSON.stringify([v[0],0,...v.slice(2)])),igualPlan=L=>JSON.stringify(sinIdL(L))===JSON.stringify(sinIdL(PLAN));
const hay=t=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent===${JSON.stringify(t)})`);
const quieto=async(ms,f0)=>{const t=Date.now();while(Date.now()-t<ms){if(tramas().length!==f0)return false;await sleep(100);}return true;};
const escribir=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:true,repintado:true}},()=>r(true)))`);
const preparar=async()=>{await escribir();await turno({transcurrido:0,extra:LENTO});await sleep(400);await escribir();await turno({transcurrido:0,extra:LENTO});
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');
 await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},20000);await sleep(400);};
// Recarga: el servidor simulado manda el estado del turno con la lista que recibió (L) o la que se le indique; después se restaura el borrador.
// lista0: función que devuelve la lista del servidor (se evalúa tras recargar, con lo que de verdad llegó).
const recargar=async(lista0,{antesDelEstado=null}={})=>{const rT=round();await page.cdp.send('Page.reload',{});await sleep(1500);await page.main(`window.__draw('/es/draw?${rT}')`).catch(()=>{});await sleep(400);
 const L0=typeof lista0==='function'?await lista0():lista0;if(antesDelEstado)await antesDelEstado();
 // El estado se manda con el socket de la página recargada ya abierto (antes se podía perder) y se espera a que la lista quede aprendida.
 await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);await sleep(300);estado({screen:5,turnNum:rT,draw:L0,configs:{speed:1},elapsedTime:30000});
 await until(()=>I(`(()=>{const t=window.GLTStrokeProtocol?.turnLog?.();return !!t?.base&&t.turn===${rT}})()`),8000);await until(()=>I("window.GLTNativeCanvas?.state==='ACTIVE'"),10000);
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),10000);await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await sleep(1500);};
const panel=()=>I("document.querySelector('#glt-capas .glt-capas-composicion')?.textContent||''");
const terminar=async(ms=90000)=>{try{return await until(async()=>(await sync())?.estado==='verificacion',ms);}catch(e){const s=await sync().catch(()=>null);throw Error('espera agotada: '+JSON.stringify({estado:s?.estado,motivo:s?.motivo,composicion:s?.composicion?.estado,temporal:s?.temporal}));}};
try{
 if(quiero('R1')){// ═══ R1/R2. Recarga a mitad; recuperación exacta con la lista del servidor ═══
  await preparar();let f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=60,30000);await recargar(()=>lista(f0));const L1=lista(f0);
  const t1=tramas().length,quieto1=await quieto(3000,t1),p1=await panel(),s1=await sync();
  check('R1 tras recargar a mitad (automático activado): «Publicación interrumpida» con plan, escritas, comprobadas, confirmado y pendientes; nada sale solo; botón «Comprobar y reanudar»',
   quieto1&&/Publicación interrumpida · plan 321 · escritas \d+ · comprobadas \d+ · confirmado \d+\/321 \(\d+ %\) · pendientes \d+/.test(p1)&&(await hay('Comprobar y reanudar')),{panel:p1,motivo:s1?.motivo,recibidas:L1.length});
  await boton('^Comprobar y reanudar$');await terminar();let L=lista(f0);
  check('R2 «Comprobar y reanudar» concilia por contenido con la lista del servidor y completa EXACTAMENTE el plan de 321: sin duplicados ni omisiones, ids únicos',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length,primerTramo:L1.length});}
 if(quiero('R3')){// ═══ R3. Dos recargas seguidas (la segunda durante la continuación) ═══
  await preparar();const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=40,30000);await recargar(()=>lista(f0));await boton('^Comprobar y reanudar$');
  const f1=tramas().length;await until(async()=>(tramas().length-f1)>=40,30000);await recargar(()=>lista(f0));
  await boton('^Comprobar y reanudar$');await terminar();const L=lista(f0);
  check('R3 dos recargas (la segunda a mitad de la continuación): completa exactamente el plan, sin duplicados',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length});}
 if(quiero('R4')){// ═══ R4. El servidor tiene una operación que no es del plan ═══
  await preparar();const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=30,30000);const ajena=[1,199999,['#000000',3,10],5,5,1,1];await recargar(()=>{const L=lista(f0);return [...L.slice(0,10),ajena,...L.slice(10)];});
  const t=tramas().length;await boton('^Comprobar y reanudar$');await sleep(1500);const s=await sync();
  check('R4 lista del servidor con una operación ajena en medio: no se reanuda, motivo exacto, nada sale',tramas().length===t&&/Publicación interrumpida: la operación 11 del servidor no coincide/.test(s.motivo),{motivo:s.motivo});}
 if(quiero('R5')){// ═══ R5. Editar tras recargar invalida continuar el plan anterior ═══
  await preparar();const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=30,30000);await recargar(()=>lista(f0));
  const p5=await proyecto(),s5=await sync();evid.r5={composiciones:p5.libro.composiciones?.length,ops:p5.libro.ops?.length,planes:p5.libro.planes?.map(p=>p.motivo),motivoAntes:s5?.motivo};console.log('R5 antes',JSON.stringify(evid.r5).slice(0,400));
  await I("(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')].find(f=>f.dataset.capa==='c151');f?.click();return true})()");await sleep(300);
  const g=await I("(()=>{const c=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto');const r=c.getBoundingClientRect();return [r.left,r.top,r.width/c.width]})()"),M=p=>page.cdp.send('Input.dispatchMouseEvent',p),Pt=(x,y)=>({x:g[0]+x*g[2],y:g[1]+y*g[2]});
  await M({type:'mousePressed',...Pt(1200,700),button:'left',buttons:1,clickCount:1});await M({type:'mouseMoved',...Pt(1260,720),button:'left',buttons:1});await M({type:'mouseReleased',...Pt(1260,720),button:'left',buttons:0,clickCount:1});await sleep(900);
  const t=tramas().length;await boton('^Comprobar y reanudar$');await sleep(1500);const s=await sync();
  check('R5 editar después de recargar: el plan anterior no se continúa (motivo exacto) y nada sale; el dibujo sigue editable',tramas().length===t&&/el proyecto cambió/.test(s.motivo),{motivo:s.motivo});}
 if(quiero('R6')){// ═══ R6. Colisión de ids tras recargar: el emisor no debe reutilizar ids que ya están en la lista del servidor ═══
  await preparar();const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=3,30000);
  // Recarga ANTES del primer guardado con ids: el libro no conoce ningún id y la lista del servidor decide. El servidor tiene esas
  // operaciones con ids que caen justo en el rango que el emisor elegirá ahora (nextId aleatorio tras la recarga).
  let n0=null,Lsrv=[];await recargar(async()=>{await sleep(2000);await until(()=>I('Number.isInteger(window.GLTStrokeProtocol?.status?.()?.strokeId)'),8000);n0=await I('window.GLTStrokeProtocol.status().strokeId');
   Lsrv=lista(f0).map((v,i)=>{const w=JSON.parse(JSON.stringify(v));w[1]=n0+i;return w;});return Lsrv;});
  const g0=tramas().length;await boton('^Comprobar y reanudar$');await terminar();const nuevos=tramas().slice(g0).map(x=>x.p.v[1]),colision=nuevos.filter(id=>Lsrv.some(v=>v[1]===id));
  evid.r6={n0,servidor:Lsrv.map(v=>v[1]),nuevosPrimeros:nuevos.slice(0,5)};
  check('R6 tras recargar, los ids nuevos no repiten ningún id que ya está en la lista del servidor',nuevos.length>0&&colision.length===0,{colisiones:colision.length,n0,servidorIds:Lsrv.map(v=>v[1]),primerosNuevos:nuevos.slice(0,4)});
  // R6b (revisión EXP17): además de no colisionar, servidor + reenviado = el plan EXACTO, sin duplicados ni omisiones.
  const todo6=[...Lsrv,...tramas().slice(g0).map(x=>x.p.v)];check('R6b tras recargar: servidor + reenviado = plan exacto de 321, ids únicos',igualPlan(todo6)&&new Set(todo6.map(v=>v[1])).size===todo6.length,{servidor:Lsrv.length,nuevos:todo6.length-Lsrv.length});}
 if(quiero('R7')){// ═══ R7. El servidor no guardó la última operación recibida (sufijo perdido): se concilia el prefijo y se reenvía esa una sola vez ═══
  await preparar();const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=40,30000);let L0=null;await recargar(()=>{L0=lista(f0).slice(0,-1);return L0;});
  const p7=await panel(),b7=await hay('Comprobar y reanudar'),s7=await sync(),pr7=await proyecto(),av7=await I("[...document.querySelectorAll('*')].filter(e=>/No se restaura|restaurado/.test(e.textContent)&&e.children.length===0).map(e=>e.textContent).slice(0,3)");evid.r7={panel:p7,boton:b7,motivo:s7?.motivo,srv:L0.length,libroOps:pr7?.libro?.ops?.length,comp:pr7?.libro?.composiciones?.length,avisos:av7};console.log('R7 antes',JSON.stringify(evid.r7).slice(0,500));
  const g0=tramas().length;await boton('^Comprobar y reanudar$');await terminar();const nuevos=tramas().slice(g0).map(x=>x.p.v),srvMasNuevos=[...L0,...nuevos];
  check('R7 sufijo perdido en el servidor: continúa desde la primera ausente; servidor + reenviado = plan exacto, sin duplicados',b7&&igualPlan(srvMasNuevos)&&new Set(srvMasNuevos.map(v=>v[1])).size===srvMasNuevos.length,{boton:b7,servidor:L0.length,nuevos:nuevos.length,motivo:s7?.motivo});}
 if(quiero('R8')){// ═══ R8. Doble clic síncrono en «Comprobar y reanudar» ═══
  await preparar();const f0=tramas().length;await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=40,30000);let L0=null;await recargar(()=>{L0=lista(f0);return L0;});
  const b8=await hay('Comprobar y reanudar'),s8=await sync();console.log('R8 antes',JSON.stringify({boton:b8,motivo:s8?.motivo}).slice(0,400));
  const g0=tramas().length,dc=await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Comprobar y reanudar');if(!b)return false;b.click();b.click();return true})()");await terminar();
  const nuevos=tramas().slice(g0).map(x=>x.p.v),todo=[...L0,...nuevos];
  check('R8 doble clic en «Comprobar y reanudar»: un solo envío, plan exacto, sin duplicados',dc&&igualPlan(todo)&&new Set(todo.map(v=>v[1])).size===todo.length,{dobleClic:dc,servidor:L0.length,nuevos:nuevos.length});}
 check('R9 en toda la batería: ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
