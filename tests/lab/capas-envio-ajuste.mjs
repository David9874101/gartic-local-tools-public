// Capas · El envío obedece al ajuste «Enviar las capas a Gartic automáticamente» (2026-11-13). Extensión real + Gartic simulado (solo
// loopback, sin red ni partidas). Con el ajuste DESACTIVADO, nada sale por sí solo: ni al restaurar o importar, ni al terminar el cálculo,
// ni al acercarse el final del turno, ni en un turno nuevo, ni en una capa ya en vivo. «Enviar ahora» solo existe cuando hay algo listo
// y actúa una vez, en ese momento. Nunca «listo» (15). node tests/lab/capas-envio-ajuste.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';
import {arnes} from './capas-envio-comun.mjs';
const PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-envio-ajuste',{presupuestoMs:280000});const {I,check,evid,sleep,until,tramas,listos,estado,turno,sync,boton,proyecto,trazos,round}=h;
const LENTO={configs:{speed:1}};const reloj=t=>estado({screen:5,turnNum:round(),draw:[],configs:{speed:1},elapsedTime:t});
const comp=()=>I('window.GLTCapas.composicion');
const ajustes=(o)=>I(`new Promise(r=>chrome.storage.local.set({gltCapas:${JSON.stringify(o)}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))`);
const hayEnviar=()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Enviar ahora')");
const quieto=async(ms,f0)=>{const t=Date.now();while(Date.now()-t<ms){if(tramas().length!==f0)return false;await sleep(100);}return tramas().length===f0;};
const restaurar=async()=>{await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);};
const lista_=async(ms=20000)=>until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},ms);
try{
 // ═══ E1. Composición con el ajuste desactivado: restaurar, calcular y llegar al momento en que el automático empezaría ═══
 const f0=tramas().length;await ajustes({activo:true,envio:false,repintado:true});
 await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)}},()=>r(true)))`);
 await turno({transcurrido:0,extra:LENTO});await restaurar();await lista_();let s=await sync();
 check('E1 restaurar y calcular con el envío automático desactivado: plan listo, nada sale',(await quieto(3000,f0))&&s.composicion?.estado==='lista'&&/desactivado/i.test(s.motivo),{motivo:s.motivo,tramas:tramas().length-f0});
 reloj(200000);await sleep(800);s=await sync();
 check('E2 al llegar el momento en que el automático empezaría (≈100 s restantes) sigue sin salir nada',(await quieto(3500,f0))&&s.estado!=='enviando',{motivo:s.motivo,estado:s.estado,tramas:tramas().length-f0});
 reloj(0);await sleep(600);
 // ═══ E3. «Enviar ahora» mientras se prepara: no debe quedar una orden pendiente que dispare el envío después ═══
 await I("(()=>{const p=window.__a.activePainter;p.setTool('brush');p.setColor('#123456');p.setSize(6);p.setOpacity(1);const cv=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto'),r=cv.getBoundingClientRect(),k=r.width/cv.width;const ev=(t,x,y,b)=>cv.dispatchEvent(new PointerEvent(t,{clientX:r.left+x*k,clientY:r.top+y*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));ev('pointerdown',100,780,1);ev('pointermove',160,790,1);ev('pointerup',160,790,0);return true})()");
 await sleep(250);s=await sync();const botonPreparando=await hayEnviar();let pulsado=false;if(botonPreparando)pulsado=await boton('^Enviar ahora$');
 await lista_();await sleep(300);await I("window.__a.activePainter.undo()");await lista_();
 check('E3 sin «Enviar ahora» mientras se prepara la composición, y ninguna orden pendiente se dispara al terminar el cálculo ni tras editar',!botonPreparando&&(await quieto(3000,f0)),{estadoAlPreparar:s.composicion?.estado,botonPreparando,pulsado,tramas:tramas().length-f0});
 // ═══ E4. Turno nuevo y restaurar en él: tampoco sale nada ═══
 await turno({transcurrido:0,extra:LENTO});await restaurar().catch(()=>{});await lista_().catch(()=>{});await sleep(300);
 check('E4 turno nuevo + restaurar el borrador: nada sale con el ajuste desactivado',await quieto(3000,f0),{motivo:(await sync())?.motivo,tramas:tramas().length-f0});
 // ═══ E5. Capa en vivo (sin composición): tras un envío manual, lo nuevo NO sale solo con el ajuste desactivado ═══
 await ajustes({activo:true,envio:false,repintado:false});await turno({transcurrido:0});await trazos(3,{y0:200});await sleep(1300);
 const f5=tramas().length;s=await sync();const b5=await boton('^Enviar ahora$');await until(async()=>(await sync())?.pendientes===0&&!(await sync()).enCurso,15000);const f5b=tramas().length;
 await trazos(2,{y0:420,col:'#2020E0'});await sleep(1500);s=await sync();
 check('E5 manual: «Enviar ahora» envía la capa una vez; después, lo nuevo de la capa en vivo espera (ajuste desactivado)',b5&&f5b>f5&&tramas().length===f5b&&s.pendientes>0,{enviadas:f5b-f5,despues:tramas().length-f5b,pendientes:s.pendientes,motivo:s.motivo});
 // Con el ajuste activado (cambiado en el almacenamiento, como desde la casilla), la capa en vivo vuelve a enviar al momento.
 await I("new Promise(r=>chrome.storage.local.get('gltCapas',d=>chrome.storage.local.set({gltCapas:{...d.gltCapas,envio:true}},()=>r(true))))");
 await until(async()=>(await sync())?.pendientes===0&&!(await sync()).enCurso,15000).catch(()=>{});
 check('E6 al activar el ajuste, lo pendiente de la capa en vivo sale (comportamiento con envío automático)',tramas().length>f5b,{nuevas:tramas().length-f5b,motivo:(await sync())?.motivo});
 check('E7 en toda la batería: ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,400)});}
await h.fin();
