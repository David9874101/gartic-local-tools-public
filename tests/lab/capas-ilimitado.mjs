// Capas · Turno sin límite (OBRA MAESTRA) con la composición, 2026-11-13. Extensión real + Gartic simulado (solo loopback, sin red ni
// partidas). El simulado imita lo que el bundle de referencia muestra del cliente de Gartic: velocidad 7 («decisión del anfitrión», la que
// impone OBRA MAESTRA) y el reloj de la pantalla de dibujo DETENIDO (elemento .time con la clase lock) hasta que arranca (evento 25).
// Comprueba los tres estados temporales, que DESCONOCIDO sigue bloqueado, el envío manual sin contador de segundos (321, un envío,
// ids consecutivos), la parada por socket sin reenvío y la reanudación SOLO por acción explícita, y la transición a un turno limitado.
// Nunca «listo» (15). node tests/lab/capas-ilimitado.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8')),PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-ilimitado',{presupuestoMs:290000});const {page,I,game,check,evid,sleep,until,tramas,listos,lista,estado,turno,sync,boton,proyecto,sinId,round}=h;
const OBRA={configs:{speed:7}};const comp=()=>I('window.GLTCapas.composicion');
const relojDOM=async(modo)=>page.main(`(()=>{document.getElementById('gartic-time-sim')?.remove();if(${JSON.stringify(modo)}==='ninguno')return true;const d=document.createElement('div');d.id='gartic-time-sim';d.className=${JSON.stringify(modo)}==='detenido'?'time lock':'time';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()`);
const hayEnviar=()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Enviar ahora')");
const quieto=async(ms,f0)=>{const t=Date.now();while(Date.now()-t<ms){if(tramas().length!==f0)return false;await sleep(100);}return true;};
const igualPlan=L=>JSON.stringify(sinId(L))===JSON.stringify(sinId(PLAN));
const preparar=async({extra=OBRA,participantes=1,envio=true}={})=>{await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:${envio},repintado:true}},()=>r(true)))`);
 await turno({transcurrido:0,extra,participantes});await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},20000);await sleep(500);};
try{
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:true,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 // ═══ U1. OBRA MAESTRA en solitario, reloj detenido, automático ACTIVADO: no hay plazo, nada sale solo; «Enviar ahora» disponible ═══
 let f0=tramas().length;await preparar();await relojDOM('detenido');await sleep(1200);let s=await sync();
 check('U1 velocidad 7 + reloj detenido en solitario: ILIMITADO_CONFIRMADO, composición lista, nada sale solo (automático activado) y se ofrece «Enviar ahora»',s.temporal==='ILIMITADO_CONFIRMADO'&&s.composicion?.estado==='lista'&&/sin límite/.test(s.motivo)&&(await hayEnviar())&&(await quieto(3500,f0)),{temporal:s.temporal,motivo:s.motivo});
 // ═══ U2. El reloj arranca (evento 25): DESCONOCIDO, bloqueado ═══
 await relojDOM('marcha');await sleep(1200);s=await sync();
 check('U2 el reloj detenido arranca: DESCONOCIDO, sin «Enviar ahora» y nada sale',s.temporal==='DESCONOCIDO'&&!(await hayEnviar())&&s.sinReloj&&(await quieto(2000,f0)),{temporal:s.temporal,motivo:s.motivo});
 // ═══ U3. Sin reloj visible: DESCONOCIDO. Reloj detenido otra vez: ILIMITADO ═══
 await relojDOM('ninguno');await sleep(1000);s=await sync();const u3a=s.temporal;await relojDOM('detenido');await sleep(1000);s=await sync();
 check('U3 velocidad 7 sin ver el reloj: DESCONOCIDO; con el reloj detenido visible: ILIMITADO_CONFIRMADO',u3a==='DESCONOCIDO'&&s.temporal==='ILIMITADO_CONFIRMADO',{sinReloj:u3a,conReloj:s.temporal});
 // ═══ U4. Envío manual en ILIMITADO: doble clic, un envío, 321 = plan, ids consecutivos, sin borrador ni deshacer ═══
 await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Enviar ahora');b.click();b.click();return true})()");
 await until(async()=>(await sync())?.estado==='enviando',6000);await until(async()=>(await sync())?.estado==='verificacion',80000);
 let L=lista(f0),T=tramas().slice(f0);const dg=await I("window.GLTCapas.envio");
 check('U4 «Enviar ahora» en turno sin límite: un solo envío de 321 d:1 idénticas al plan, ids consecutivos, sin borradores',T.length===321&&T.every(x=>x.p.d===1)&&igualPlan(L)&&!L.some(v=>v[0]===2)&&L.every((v,i)=>i===0||v[1]===L[i-1][1]+1),{tramas:T.length,motivo:dg?.motivo});
 // ═══ U5. Multijugador con reloj detenido: DESCONOCIDO ═══
 await preparar({participantes:2});await relojDOM('detenido');f0=tramas().length;await sleep(1200);s=await sync();
 check('U5 reloj detenido pero 2 participantes: DESCONOCIDO, sin «Enviar ahora», nada sale',s.temporal==='DESCONOCIDO'&&!(await hayEnviar())&&(await quieto(2000,f0)),{temporal:s.temporal,motivo:s.motivo});
 // ═══ U6. Contradicción: velocidad RÁPIDO con reloj detenido ═══
 await preparar({extra:{configs:{speed:3}}});await relojDOM('detenido');f0=tramas().length;await sleep(1200);s=await sync();
 check('U6 velocidad 3 con reloj detenido (contradicción): DESCONOCIDO y nada sale',s.temporal==='DESCONOCIDO'&&(await quieto(2000,f0)),{temporal:s.temporal,motivo:s.motivo});
 // ═══ U7. ILIMITADO con el automático DESACTIVADO: corte de socket a mitad; ni reenvío ni continuación sin acción explícita ═══
 await preparar({envio:false});await relojDOM('detenido');await sleep(1200);f0=tramas().length;s=await sync();const u7a=s.temporal;
 await boton('^Enviar ahora$');await until(async()=>(tramas().length-f0)>=40,30000);for(const k of game.conns)k.destroy();
 await until(async()=>(await sync())?.estado==='pausado',10000);const tras=tramas().length,recibidas=lista(f0);await sleep(2500);
 estado({screen:5,turnNum:round(),draw:recibidas,configs:{speed:7}});await sleep(800);await relojDOM('detenido');await sleep(2500);s=await sync();
 check('U7a corte en ILIMITADO: se detiene («envío parcial»), no se reenvía ni se continúa solo tras reconectar',u7a==='ILIMITADO_CONFIRMADO'&&tramas().length===tras&&/parcial/.test(s.motivo)&&recibidas.length<321,{motivo:s.motivo,recibidas:recibidas.length});
 const clic=await boton('^Comprobar y reanudar$');const vistos=new Set();await until(async()=>{const q=await sync();vistos.add(q?.estado+': '+String(q?.motivo).slice(0,90));return q?.estado==='verificacion';},80000).catch(()=>{});evid.u7b={clic,vistos:[...vistos].slice(0,8)};L=lista(f0);
 check('U7b «Comprobar y reanudar» (acción explícita): completa el plan de 321 sin duplicados ni desorden',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length,...evid.u7b});
 // ═══ U8. Transición a un turno LIMITADO (LENTO, sin reloj detenido): nada heredado del turno sin límite ═══
 await relojDOM('marcha');await preparar({extra:{configs:{speed:1}}});f0=tramas().length;await sleep(1200);s=await sync();
 check('U8 turno siguiente LENTO: LIMITADO_CONFIRMADO, cuenta atrás normal y nada sale todavía',s.temporal==='LIMITADO_CONFIRMADO'&&/envío automático en \d+ s/.test(s.motivo)&&(await quieto(2000,f0)),{temporal:s.temporal,motivo:s.motivo});
 const d=await I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(r);return o.call(URL,b);};[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición')?.click();setTimeout(()=>r(null),3000);})`);
 const dj=d?JSON.parse(d):null;evid.diag={envioAutomatico:dj?.envioAutomatico,temporal:dj?.temporal,relojGartic:dj?.relojGartic,inicios:dj?.inicios};
 check('U9 el diagnóstico registra ajuste, estado temporal y reloj de Gartic',dj&&dj.envioAutomatico===true&&dj.temporal==='LIMITADO_CONFIRMADO'&&dj.relojGartic===false&&Array.isArray(dj.inicios),evid.diag);
 check('U10 en toda la batería: ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
