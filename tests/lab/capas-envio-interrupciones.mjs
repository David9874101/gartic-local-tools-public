// Capas · ENVÍO interrumpido (simulado): pérdida de socket y reconexión (sin reenvío automático; reanudación solo con la lista del
// servidor y sin duplicados), cambio de turno, fin de partida, desactivación de Lienzo (reanudación automática probada) y recarga con
// el proyecto recuperado. Extensión real + Gartic simulado (loopback). node tests/lab/capas-envio-interrupciones.mjs [--glt] [--out]
import {arnes} from './capas-envio-comun.mjs';
const h=await arnes('capas-envio-interrupciones');const {page,I,game,check,evid,sleep,until,lc,SW,tramas,listos,lista,estado,turno,tiempo,sync,trazos,boton,esperado,sinId,compararModelo,setCapas,round}=h;
const igual=(L,E)=>JSON.stringify(sinId(L))===JSON.stringify(E.map(v=>JSON.stringify(v)));
const sinDup=L=>new Set(L.map(v=>v[1])).size===L.length&&new Set(sinId(L)).size===L.length;
const escritas=async n=>until(async()=>((await sync())?.escritas||0)>=n,15000);
try{
 await setCapas(true);
 // ═══ G. Pérdida de socket a mitad del envío ═══
 let f0=tramas().length;await turno({transcurrido:0});await trazos(40,{y0:120,dx:30});tiempo(70000);await escritas(10);
 for(const c of game.conns)c.destroy();const tCorte=Date.now();await until(async()=>(await sync())?.estado==='pausado',8000);let s=await sync();
 const tras=tramas().length;await sleep(2500);const recibidas=lista(f0);evid.G={recibidasAlCortar:recibidas.length,estado:s.estado,motivo:s.motivo};
 check('G1 corte del socket: el envío se detiene (PAUSADO, motivo) y tras reconectar NO se reenvía nada automáticamente',s.estado==='pausado'&&/Conexión perdida/.test(s.motivo)&&tramas().length===tras,{motivo:s.motivo,nuevas:tramas().length-tras,recibidas:recibidas.length});
 // El servidor, al reconectar, manda el estado del turno con lo que recibió (como Gartic): base para conciliar.
 estado({screen:5,turnNum:round(),draw:recibidas,configs:{speed:3},elapsedTime:70000});await sleep(800);
 await boton('^Comprobar y reanudar$');await until(async()=>(await sync())?.estado==='verificacion',25000);
 let L=lista(f0),E=await esperado(),cm=await compararModelo(L);evid.G.final=L.length;
 check('G2 «Comprobar y reanudar» concilia con la lista del servidor y completa: 40 en el álbum, en orden, 0 duplicados, imagen = modelo local',L.length===40&&igual(L,E)&&sinDup(L)&&cm.px===0,{ops:L.length,cm});
 // ═══ H. Cambio de turno a mitad ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(40,{y0:120,dx:30});tiempo(70000);await escritas(8);
 const rH=round();estado({screen:5,turnNum:rH+1,draw:[],configs:{speed:3},elapsedTime:0});await sleep(1500);const nH=tramas().length;await sleep(1500);
 const pH=await I('window.GLTCapas.proyecto');
 check('H1 cambio de turno: el envío se detiene, no sale nada más y el turno nuevo empieza con un proyecto vacío',tramas().length===nH&&nH-f0<40&&(!pH||pH.documento.capas.every(c=>!c.historial.length)),{enviadas:nH-f0,despues:tramas().length-nH});
 // ═══ I. Fin de partida (salir de /draw) a mitad ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(40,{y0:120,dx:30});tiempo(70000);await escritas(8);
 await page.main("window.__screen('/es/book');true");await sleep(1500);const nI=tramas().length;await sleep(1500);
 check('I1 fin de partida (fuera de /draw): el envío se detiene y no sale nada más',tramas().length===nI&&nI-f0<40,{enviadas:nI-f0,despues:tramas().length-nI});
 // ═══ J. Desactivar Lienzo a mitad y volver a activarlo en el mismo turno ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(80,{y0:120,dx:15});tiempo(62000);await escritas(5);
 await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open")||await lc()!=='ACTIVE',2000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");
 await until(async()=>await lc()==='LOADED',8000);await sleep(800);const nJ=tramas().length;await sleep(1200);const quietoJ=tramas().length===nJ;
 await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE',8000);await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"),8000);await sleep(800);
 await until(async()=>(await sync())?.estado==='verificacion',25000).catch(()=>{});s=await sync();L=lista(f0);E=await esperado();
 check('J1 desactivar Lienzo: se detiene sin salir nada más; al reactivar (mismo turno) se reanuda solo lo no escrito: 80, en orden, 0 duplicados',quietoJ&&nJ-f0<80&&L.length===80&&igual(L,E)&&sinDup(L),{alDesactivar:nJ-f0,final:L.length,estado:s?.estado,motivo:s?.motivo});
 // ═══ K. Recarga y proyecto recuperado ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(10,{y0:300,dx:60});tiempo(73000);await until(async()=>(await sync())?.estado==='verificacion',15000);
 const enviadasK=lista(f0);const rK=round();
 // El borrador se guarda con un retardo: se espera a que el almacenamiento tenga las 10 operaciones escritas antes de recargar.
 await until(()=>I("new Promise(r=>chrome.storage.local.get('gltCapas:borrador',d=>{const l=(x=>typeof x==='string'?JSON.parse(x):x)(d['gltCapas:borrador'])?.libro;r(!!l&&l.ops.filter(o=>o.estado==='escrita').length===10);}))"),8000);
 await page.cdp.send('Page.reload',{});await sleep(2000);
 await page.main(`window.__draw('/es/draw?${rK}')`).catch(()=>{});await sleep(400);estado({screen:5,turnNum:rK,draw:enviadasK,configs:{speed:3},elapsedTime:74000});
 await until(()=>I("window.GLTNativeCanvas?.state==='ACTIVE'"),10000);const nK=tramas().length;
 // Espera a que se ofrezca el borrador (antes: 1,5 s fijos; K1 fallaba de forma intermitente al pulsar antes de que apareciera).
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),10000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await sleep(1500);s=await sync();
 check('K1 recarga con todo enviado: el proyecto se recupera (solo a petición), nada vuelve a salir y lo enviado sigue bloqueado',tramas().length===nK&&s?.escritas===10&&s?.pendientes===0,{estado:s?.estado,motivo:s?.motivo,escritas:s?.escritas,nuevas:tramas().length-nK});
 check('K2 en toda la batería: ningún «listo» (código 15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,500)});}
evid.errores=page.errors.slice(0,8);check('sin excepciones de página de capas',!page.errors.some(e=>/capas|GLTCapas|envio/i.test(e)),page.errors.slice(0,3));
await h.fin();
