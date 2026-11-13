// Capas · COMPOSICIÓN (repintado multicapa) integrada, con la extensión real y el Gartic simulado (solo loopback, sin red ni partidas).
// speedpaintFail.json restaurado en un turno LENTO (300 s): cálculo del plan en la página (debe ser el de 321 validado en real), edición
// libre antes de enviar (invalida y recalcula), tiempo insuficiente (no se inicia), «Enviar ahora» con doble clic (un solo envío), envío
// completo idéntico al plan, capas inferiores cerradas después, y corte de socket a mitad (sin reenvío automático; «Comprobar y reanudar»
// con la lista del servidor completa sin duplicados). Ningún «listo» (15). node tests/lab/capas-composicion.mjs [--glt] [--out]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8')),PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-composicion',{presupuestoMs:290000});const {page,I,game,check,evid,sleep,until,tramas,listos,lista,estado,turno,sync,boton,proyecto,sinId,round}=h;
const LENTO={configs:{speed:1}};const reloj=t=>estado({screen:5,turnNum:round(),draw:[],configs:{speed:1},elapsedTime:t});
const comp=()=>I('window.GLTCapas.composicion');
const igualPlan=L=>JSON.stringify(sinId(L))===JSON.stringify(sinId(PLAN));
const preparar=async()=>{await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:true,repintado:true}},()=>r(true)))`);
 await turno({transcurrido:0,extra:LENTO});await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);};
const lista_=async(ms=20000)=>until(async()=>(await comp())?.calculo?.estado==='lista'&&(await comp()).calculo.snapshot===(await comp()).instantanea,ms);
try{
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:true,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 // ═══ A. Cálculo y edición libre ═══
 let f0=tramas().length;await preparar();await lista_();let c=await comp(),s=await sync();
 evid.A={calculo:c.calculo,politica:s.composicion,motivo:s.motivo};
 check('A1 speedpaintFail con el ajuste: la página calcula la composición validada (321 operaciones, zona exacta, ráster validado) sin enviar nada',c.calculo.operaciones===321&&c.raster?.huella==='0745481a'&&c.raster?.determinista===true&&c.calculo.fidelidad?.dentroDeZona?.px===0&&tramas().length===f0&&s.composicion?.estado==='lista',{calculo:c.calculo,raster:c.raster,motivo:s.motivo});
 const panel=await I("[...document.querySelectorAll('#glt-capas .glt-capas-composicion')].map(e=>e.textContent).join('|')");
 check('A2 el panel lo resume sin diagnóstico técnico (operaciones, tiempo, fidelidad prevista)',/321 operaciones/.test(panel)&&/≈\d+ s/.test(panel),{panel});
 const h0=c.instantanea;await I("(()=>{const p=window.__a.activePainter;p.setTool('brush');p.setColor('#123456');p.setSize(6);p.setOpacity(1);const cv=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto'),r=cv.getBoundingClientRect(),k=r.width/cv.width;const ev=(t,x,y,b)=>cv.dispatchEvent(new PointerEvent(t,{clientX:r.left+x*k,clientY:r.top+y*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));ev('pointerdown',100,780,1);ev('pointermove',160,790,1);ev('pointermove',220,780,1);ev('pointerup',220,780,0);return true})()");
 await sleep(300);c=await comp();const h1=c.instantanea;
 check('A3 seguir dibujando cambia la instantánea e invalida el plan (no se envía el viejo)',h1!==h0&&c.calculo.snapshot!==h1&&tramas().length===f0,{h0,h1,calculo:c.calculo.snapshot});
 await I("window.__a.activePainter.undo()");await sleep(300);c=await comp();
 check('A4 deshacer vuelve a la misma instantánea',c.instantanea===h0,{h:c.instantanea});
 await lista_();c=await comp();check('A5 y el plan recalculado vuelve a ser el de 321',c.calculo.operaciones===321&&c.calculo.snapshot===h0,c.calculo);
 // ═══ B. Tiempo insuficiente ═══
 reloj(270000);await sleep(1500);s=await sync();
 check('B1 con 30 s restantes no se inicia: «no cabe», y no sale nada',s.estado==='pausado'&&/No cabe/.test(s.motivo)&&tramas().length===f0,{motivo:s.motivo});
 const sinBoton=await I("![...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Enviar ahora')");
 check('B2 sin «Enviar ahora» cuando no cabe',sinBoton,{});
 reloj(0);await until(async()=>(await sync())?.estado==='local',5000);
 // ═══ C. Envío completo con doble clic ═══
 await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Enviar ahora');b.click();b.click();return true})()");
 await until(async()=>(await sync())?.estado==='enviando',6000);const tC=Date.now();await until(async()=>(await sync())?.estado==='verificacion',80000);const msC=Date.now()-tC;
 let L=lista(f0),T=tramas().slice(f0);s=await sync();c=await comp();
 evid.C={ms:msC,tramas:T.length,libro:c.libro};
 check('C1 doble clic: un solo envío; 321 tramas d:1, idénticas al plan validado y en su orden',T.length===321&&T.every(x=>x.p.d===1)&&igualPlan(L),{tramas:T.length,lista:L.length,ms:msC});
 check('C2 ningún borrador, ningún deshacer, ids consecutivos',!L.some(v=>v[0]===2)&&L.every((v,i)=>i===0||v[1]===L[i-1][1]+1),{primero:L[0]?.[1],ultimo:L.at(-1)?.[1]});
 check('C3 libro: composición escrita (transporte), 321 ids; el panel dice «álbum no verificado»',c.libro?.estado==='escrita'&&c.libro.estados.escrita===321&&/no verificado/.test(await I("document.querySelector('#glt-capas .glt-capas-composicion')?.textContent||''")),c.libro&&{estado:c.libro.estado,estados:c.libro.estados});
 const p=await proyecto();check('C4 todas las entradas (también los borradores) quedan publicadas; el historial original intacto (130 entradas)',p.documento.capas.every(x=>x.historial.every(e=>e.publicada))&&p.documento.capas.reduce((n,x)=>n+x.historial.length,0)===130&&p.documento.capas[1].historial.filter(e=>e.v?.[0]===2).length===10,{});
 s=await sync();check('C5 tras enviar: las capas inferiores quedan cerradas y nada pendiente',s.filas[0].tipo==='enviada'&&s.pendientes===0,{filas:s.filas.map(f=>f.tipo)});
 // ═══ D. Corte de socket a mitad y reanudación con la lista del servidor ═══
 f0=tramas().length;await preparar();await lista_();
 await boton('^Enviar ahora$');await until(async()=>((await sync())?.escritas||0)>=40||(tramas().length-f0)>=40,30000);
 for(const k of game.conns)k.destroy();await until(async()=>(await sync())?.estado==='pausado',10000);s=await sync();const tras=tramas().length;await sleep(2500);
 const recibidas=lista(f0);c=await comp();evid.D={recibidas:recibidas.length,motivo:s.motivo,libro:c.libro};
 check('D1 corte: se detiene, «envío parcial», lista del servidor exigida, y no se reenvía nada solo',/parcial/.test(s.motivo)&&/lista del servidor/.test(s.motivo)&&tramas().length===tras&&recibidas.length<321,{motivo:s.motivo,recibidas:recibidas.length});
 const btn=await I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Comprobar y reanudar')");check('D2 se ofrece «Comprobar y reanudar»',btn,{});
 estado({screen:5,turnNum:round(),draw:recibidas,configs:{speed:1},elapsedTime:60000});await sleep(900);
 await boton('^Comprobar y reanudar$');await until(async()=>(await sync())?.estado==='verificacion',80000);
 L=lista(f0);c=await comp();evid.D.final=L.length;
 check('D3 reanudada con la lista: el álbum tiene exactamente el plan de 321, en orden y sin duplicados',igualPlan(L)&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length,libro:c.libro?.estados});
 check('D4 en toda la batería: ningún «listo» (código 15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,600)});}
evid.errores=page.errors.slice(0,8);check('sin excepciones de página de capas',!page.errors.some(e=>/capas|GLTCapas|envio|composici/i.test(e)),page.errors.slice(0,3));
await h.fin();
