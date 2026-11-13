// Capas · «Detener envío» y paradas de una publicación (2026-11-13). Extensión real + Gartic simulado (solo loopback, sin red ni partidas).
// Con el envío AUTOMÁTICO ACTIVADO (el caso más exigente): detener a mitad (doble clic) no reenvía ni continúa solo; lo escrito queda
// (no se retira); continuar exige «Comprobar y reanudar» con la lista del servidor y completa sin duplicados. También: capa sin composición,
// pestaña oculta de verdad (otra pestaña delante), cambio de turno, recarga a mitad y arranque del reloj detenido (OBRA MAESTRA).
// Nunca «listo» (15). node tests/lab/capas-detener.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8')),PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-detener',{presupuestoMs:295000});const {chrome,page,I,game,check,evid,sleep,until,tramas,listos,lista,estado,turno,sync,boton,proyecto,sinId,round,trazos}=h;
const LENTO={configs:{speed:1}},comp=()=>I('window.GLTCapas.composicion');
const igualPlan=L=>JSON.stringify(sinId(L))===JSON.stringify(sinId(PLAN));
const hay=t=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent===${JSON.stringify(t)})`);
const quieto=async(ms,f0)=>{const t=Date.now();while(Date.now()-t<ms){if(tramas().length!==f0)return false;await sleep(100);}return true;};
const diag=()=>I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),3000);})`);
const relojDOM=modo=>page.main(`(()=>{document.getElementById('gartic-time-sim')?.remove();if(${JSON.stringify(modo)}==='ninguno')return true;const d=document.createElement('div');d.id='gartic-time-sim';d.className=${JSON.stringify(modo)}==='detenido'?'time lock':'time';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()`);
// Turno intermedio vacío: al cambiar de turno Capas guarda el proyecto montado; el borrador de prueba se escribe después y el turno vacío
// no lo sustituye (proyecto vacío con borrador de otro turno ofrecido).
const escribir=envio=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:${envio},repintado:true}},()=>r(true)))`);
const preparar=async({extra=LENTO,envio=true}={})=>{await escribir(envio);await turno({transcurrido:0,extra});await sleep(400);await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:${envio},repintado:true}},()=>r(true)))`);
 await turno({transcurrido:0,extra});await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},20000);await sleep(500);};
const arrancar=async(f0,n=30)=>{await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=n,30000);};
try{
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:true,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 // ═══ D1. Composición, automático ACTIVADO: «Detener envío» a mitad, con doble clic ═══
 await preparar();let f0=tramas().length;await arrancar(f0);
 const botonDurante=await hay('Detener envío');
 await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Detener envío');b.click();b.click();return true})()");
 await until(async()=>(await sync())?.estado==='pausado',8000);await sleep(400);const tras=tramas().length,recibidas=lista(f0);let s=await sync();
 const sinMas=await quieto(4000,tras);
 check('D1 «Detener envío» existe durante el envío; doble clic = una parada; no sale nada más ni se continúa solo (automático activado)',botonDurante&&sinMas&&recibidas.length<321&&recibidas.length>=30&&/detenido por el usuario/.test(s.motivo)&&/lista del servidor/.test(s.motivo),{recibidas:recibidas.length,motivo:s.motivo});
 const c1=await comp(),dg1=await diag();
 check('D2 lo escrito queda en Gartic (no se retira ni se borra): escritas = recibidas, 0 comprobadas todavía, álbum sin verificar; se ofrece «Comprobar y reanudar» y no «Enviar ahora»',
  s.escritas===recibidas.length&&(s.verificadas||0)===0&&(await hay('Comprobar y reanudar'))&&!(await hay('Enviar ahora'))&&/sin verificar/.test(dg1?.album||''),{escritas:s.escritas,recibidas:recibidas.length,libro:c1.libro?.estados,ultimoInicio:dg1?.inicios?.at(-1)});
 // ═══ D3. Continuar solo por la acción explícita «Comprobar y reanudar» (conciliación con la lista del turno; socket intacto) ═══
 await boton('^Comprobar y reanudar$');await until(async()=>(await sync())?.estado==='verificacion',80000);let L=lista(f0);
 check('D3 «Comprobar y reanudar» concilia con la lista del turno y completa el plan de 321 en orden, sin duplicados ni reenvíos',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length});
 // ═══ D4. Capa sin composición (envío por capas), automático activado y plazo encima: detener no deja que el automático siga ═══
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:true,repintado:false}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 await turno({transcurrido:0});await trazos(40,{y0:150,dx:30});await sleep(1200);f0=tramas().length;
 await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=20,20000);
 await I("[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Detener envío')?.click();true");await until(async()=>(await sync())?.estado==='pausado',8000);await sleep(400);
 const t4=tramas().length;h.tiempo(70000);await sleep(800);s=await sync();
 const p4=await proyecto(),est4={};for(const o of p4.libro.ops)est4[o.estado]=(est4[o.estado]||0)+1;
 check('D4 envío por capas detenido con el plazo encima (automático activado): no sale nada más; lo no escrito queda cancelado en el libro y continuar exige la conciliación',(await quieto(3500,t4))&&(est4.cancelada||0)+(est4.no_enviada||0)>0&&/lista del servidor/.test(s.motivo)&&(await hay('Comprobar y reanudar')),{libro:est4,motivo:s.motivo,enviadas:t4-f0});
 // ═══ D5. Pestaña oculta DE VERDAD (otra pestaña delante) a mitad de la composición ═══
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:true,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 await preparar();f0=tramas().length;await arrancar(f0,20);const otra=await chrome.openPage('about:blank',{newTab:true});await otra.cdp.send('Page.bringToFront');
 await until(()=>I('document.hidden'),5000);await until(async()=>(await sync())?.estado==='pausado',10000).catch(()=>{});const t5=tramas().length;await sleep(2500);s=await sync();
 check('D5 pestaña oculta a mitad: se detiene («pestaña oculta»), no sigue enviando a ritmo limitado y exige la lista',s.estado==='pausado'&&/pestaña oculta/.test(s.motivo)&&tramas().length===t5&&lista(f0).length<321,{motivo:s.motivo,recibidas:lista(f0).length});
 try{otra.close();}catch{}await page.cdp.send('Page.bringToFront');await until(()=>I('!document.hidden'),5000);
 // ═══ D6. Cambio de turno a mitad ═══
 await preparar();f0=tramas().length;await arrancar(f0,20);estado({screen:5,turnNum:round()+40,draw:[],configs:{speed:1}});
 await sleep(1500);const t6=tramas().length;await sleep(2000);
 check('D6 cambio de turno a mitad: se detiene y no sale nada más',tramas().length===t6&&lista(f0).length<321,{enviadas:t6-f0});
 // ═══ D7. Recarga a mitad: lo enviado queda incierto; nada sale solo y continuar exige la lista ═══
 await preparar();f0=tramas().length;await arrancar(f0,20);const rT=round();await page.cdp.send('Page.reload',{});await sleep(2000);const t7=tramas().length;
 await page.main(`window.__draw('/es/draw?${rT}')`).catch(()=>{});await sleep(400);estado({screen:5,turnNum:rT,draw:lista(f0),configs:{speed:1},elapsedTime:30000});
 await until(()=>I("window.GLTNativeCanvas?.state==='ACTIVE'"),10000);await sleep(1500);await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await sleep(2000);s=await sync();
 check('D7 recarga a mitad: tras restaurar, nada sale solo y continuar exige la lista del servidor',(await quieto(3000,tramas().length))&&tramas().length===t7&&/lista del servidor|Conexión perdida|recarga/.test(s?.motivo||''),{motivo:s?.motivo,escritas:s?.escritas});
 const p7=await proyecto(),e7={};for(const o of p7.libro.ops)e7[o.estado]=(e7[o.estado]||0)+1;evid.d7={libro:e7,motivo:s?.motivo};
 const clic7=await boton('^Comprobar y reanudar$');await sleep(3000);const L7=lista(f0),s7=await sync();
 check('D7b tras la recarga, el libro recuerda lo escrito y «Comprobar y reanudar» nunca duplica (ids únicos, nada fuera del plan)',(e7.escrita||0)+(e7.verificada||0)>0&&new Set(L7.map(v=>v[1])).size===L7.length&&L7.length<=321&&L7.every((v,i)=>JSON.stringify([v[0],0,...v.slice(2)])===JSON.stringify([PLAN[i][0],0,...PLAN[i].slice(2)])),{libro:e7,clic:clic7,recibidas:L7.length,motivo:s7?.motivo});
 // ═══ D8. OBRA MAESTRA: el reloj detenido arranca durante el envío ═══
 await preparar({extra:{configs:{speed:7}}});await relojDOM('detenido');await sleep(1200);f0=tramas().length;s=await sync();const t0=s.temporal;
 await arrancar(f0,20);await relojDOM('marcha');await until(async()=>(await sync())?.estado==='verificacion',80000);L=lista(f0);const dg8=await diag();
 check('D8 el reloj detenido arranca a mitad: el envío sigue sin duplicar (321 = plan), queda registrado en el diagnóstico y nunca «listo»',t0==='ILIMITADO_CONFIRMADO'&&igualPlan(L)&&!!dg8?.inicios?.at(-1)?.relojArranco&&listos().length===0,{temporalInicio:t0,final:L.length,inicio:dg8?.inicios?.at(-1)});
 check('D9 en toda la batería: ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
