// Capas · Recarga a mitad de una composición y restauración del borrador (2026-11-13). Extensión real + Gartic simulado (solo loopback,
// sin red ni partidas). Todo se sincroniza por ESTADOS y EVENTOS (botones presentes, estado del lienzo, lista del turno, cálculo listo,
// reloj de la PÁGINA para la barrera de 2 s), sin esperas fijas. Un caso por invocación.
// Ruta y turno como en Gartic real: la ruta /draw?N corresponde a turnNum N−1 (medido: research-tools/results/fidelity/real/
// e24-turnos-listo, «/memory?2» con turnNum 1; el emisor lo interpreta así en urlTurn). El arnés común usa /draw?N con turnNum N y, tras
// recargar, eso crea un cambio de turno N−1 → N que en Gartic real no existe (caso C lo documenta).
//  A  recargar a mitad: Capas se monta UNA vez, el lienzo no se remonta, el borrador se restaura con UNA restauración (dos pulsaciones),
//     sigue restaurado tras un segundo estado del servidor y tras calcular, y «Comprobar y reanudar» completa exactamente el plan de 321.
//  B  recargar dos veces sin restaurar: el borrador sigue ofrecido e idéntico; dibujar en el proyecto vacío nuevo NO borra el dibujo
//     guardado: tras otra recarga se ofrece como «borrador anterior» y, al restaurarlo, el proyecto nuevo pasa a ser el anterior.
//  C  control (ruta incoherente del arnés común): registra el remontaje del lienzo que provoca el cambio de turno fantasma.
//  F  cambio de turno legítimo con el borrador ofrecido sin restaurar: se sigue ofreciendo el guardado y no se borra.
//  E  desfase medido entre la lista del turno y el estado publicado (informativo).
//  D  ruta incoherente, 5 recargas: Capas se monta una vez por recarga y el borrador ofrecido sigue siendo el guardado.
// node tests/lab/capas-recarga.mjs --caso A|B|C|D [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),caso=args.includes('--caso')?args[args.indexOf('--caso')+1]:'A';
const PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8')),PLAN=JSON.parse(fs.readFileSync(new URL('../../laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json',import.meta.url),'utf8'));
const ENTRADAS=PROY.documento.capas.reduce((k,c)=>k+c.historial.length,0);
const h=await arnes('capas-recarga-'+caso,{presupuestoMs:240000});const {page,I,game,check,evid,until,tramas,lista,estado,turno,sync,round}=h;
const sinIdL=L=>L.map(v=>JSON.stringify([v[0],0,...v.slice(2)]));
const hayBoton=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const pulsar=re=>I(`(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent));if(!b||b.disabled)return false;b.click();return true})()`);
const entradas=()=>I("(()=>{const p=window.GLTCapas.proyecto;return p?p.documento.capas.reduce((k,c)=>k+c.historial.length,0):null})()");
const planes=()=>I("(()=>{const p=window.GLTCapas.proyecto;return p?p.libro.planes.length:null})()");
const guardado=()=>I("new Promise(r=>chrome.storage.local.get('gltCapas:borrador',d=>{const p=(x=>typeof x==='string'?JSON.parse(x):x)(d['gltCapas:borrador']);r(p?p.documento.capas.reduce((k,c)=>k+c.historial.length,0):null)}))");
// Registro de transiciones en la página (mundo aislado): montajes de Capas (pausa → montado), estados del lienzo nativo, turno.
const REC=`(()=>{if(window.__rec)return true;const R=window.__rec={montajes:0,remontajesLienzo:0,turnos:[],nc:[]};let pausa=null,nc=null,turn;
 setInterval(()=>{const p=!!document.querySelector('.glt-capas-pausa'),hayCapas=!!document.querySelector('canvas.glt-capas-preview'),s=window.GLTNativeCanvas?.state||null,t=window.GLTStrokeProtocol?.status?.()?.turn??null;
  const montado=hayCapas&&!p;if(montado&&pausa!==false)R.montajes++;pausa=montado?false:true;
  if(s!==nc){R.nc.push(s);if(nc==='ACTIVE'&&s!=='ACTIVE')R.remontajesLienzo++;nc=s;}if(t!==turn){R.turnos.push(t);turn=t;}},10);return true;})()`;
const feat="if(!window.__envT){window.__envT=true;window.GLTNativeCanvas.registerFeature({id:'envio-test',mount(a){window.__a=a;return null;}});}true";
// Restauración por eventos: «Restaurar borrador» → aparece «¿Sustituir el actual?» → se pulsa. Cuenta las pulsaciones efectivas.
let restauraciones=0;
const restaurar=async()=>{await until(()=>hayBoton('Restaurar borrador'),15000);if(!(await pulsar('Restaurar borrador')))throw Error('no se pudo pulsar «Restaurar borrador»');
 await until(()=>hayBoton('Sustituir el actual'),3000);if(!(await pulsar('Sustituir el actual')))throw Error('no se pudo pulsar «¿Sustituir el actual?»');restauraciones++;};
const calculoListo=()=>until(async()=>{const c=await I('window.GLTCapas.composicion');return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},90000);
// Recarga: ruta coherente con el turno (como en Gartic real) salvo en el control C. La lista del servidor se manda cuando el reloj de la
// página ha pasado la barrera de 2 s (condición de estado, no una espera fija).
const recargar=async({coherente=true,draw})=>{const rT=round();await page.cdp.send('Page.reload',{});
 await until(async()=>{try{return await page.main('!!window.__draw');}catch{return false;}},10000);await page.main(`window.__draw('/es/draw?${coherente?rT+1:rT}')`);
 await until(async()=>{try{return await I(REC);}catch{return false;}},10000);await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);
 await until(()=>I('performance.now()>2100'),10000);estado({screen:5,turnNum:rT,draw,configs:{speed:1},elapsedTime:30000});return rT;};
const rec=()=>I('window.__rec');
try{
 if(caso==='F'){// Cambio de turno LEGÍTIMO con un borrador ofrecido sin restaurar: el borrador ofrecido después debe seguir siendo el guardado
  // (no el proyecto vacío del turno anterior), y el dibujo guardado no puede borrarse.
  const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:false,repintado:true}},()=>r(true)))`);
  await w();await turno({extra:{configs:{speed:1}}});await until(()=>hayBoton('Restaurar borrador'),15000);const n0=await guardado();
  await turno({extra:{configs:{speed:1}}});await until(async()=>(await I('window.GLTStrokeProtocol.status().turn'))===round()&&(await hayBoton('Restaurar borrador')),15000);
  const titulo=await I("[...document.querySelectorAll('#glt-capas button')].find(b=>/Restaurar borrador/.test(b.textContent))?.title||null");
  await restaurar();await until(async()=>(await entradas())!==null,5000);const n=await entradas();
  await until(async()=>(await guardado())===n,5000).catch(()=>{});const g=await guardado();
  check('F1 tras un cambio de turno sin restaurar, «Restaurar borrador» sigue ofreciendo el borrador guardado (130 entradas), no un proyecto vacío',n===ENTRADAS,{entradas:n,titulo,guardadoAntes:n0});
  check('F2 el dibujo guardado no se borra (sigue con 130 entradas en el almacenamiento)',g===ENTRADAS,{guardado:g});
  check('Z ningún «listo» (15)',h.listos().length===0,{listos:h.listos().length});await h.fin();process.exit();}
 // Preparación (antes de recargar, con el arnés común): proyecto restaurado, plan calculado y envío cortado tras 40 operaciones.
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:false,repintado:true}},()=>r(true)))`);
 await w();await turno({extra:{configs:{speed:1}}});await w();await turno({extra:{configs:{speed:1}}});await restaurar();restauraciones=0;
 await until(async()=>(await entradas())===ENTRADAS,10000);
 let fCorte=0;if(caso==='A'||caso==='C'||caso==='D'){await calculoListo();const f0=tramas().length;if(!(await pulsar('^Enviar ahora$')))throw Error('sin «Enviar ahora»');
  await until(async()=>tramas().length-f0>=40,30000);for(const k of game.conns)k.destroy();await until(async()=>(await sync())?.estado==='pausado',10000);
  fCorte=f0;if(caso!=='D')await recargar({coherente:caso==='A',draw:lista(f0)});
  if(caso==='C'){// Varias recargas con la ruta incoherente; en cada una, «Restaurar borrador» en cuanto aparece y, por eventos, qué llega antes:
   // el remontaje del lienzo (cambio de turno fantasma) o la confirmación «¿Sustituir el actual?».
   const vueltas=[];for(let v=0;v<5;v++){if(v)await recargar({coherente:false,draw:lista(f0)});
    await until(()=>hayBoton('Restaurar borrador'),15000);const r0=(await rec()).remontajesLienzo;await pulsar('Restaurar borrador');
    await until(async()=>(await hayBoton('Sustituir el actual'))||(await rec()).remontajesLienzo>r0,4000).catch(()=>{});
    const rem=(await rec()).remontajesLienzo>r0,conf=await hayBoton('Sustituir el actual'),r=await rec();
    vueltas.push({turnos:r.turnos.join('>'),remontajeAntesDeConfirmar:rem,confirmacionDisponible:conf,montajesCapas:r.montajes});}
   evid.c=vueltas;
   check('C1 control (ruta del arnés común /draw?N con turnNum N): tras recargar el emisor ve un cambio de turno fantasma N−1 → N',vueltas.every(x=>/^1>2/.test(x.turnos)),vueltas);
   check('C2 cuando el remontaje del lienzo cae entre las dos pulsaciones, la confirmación se pierde (la restauración no ocurre) — informativo',true,{remontajes:vueltas.filter(x=>x.remontajeAntesDeConfirmar).length,perdidas:vueltas.filter(x=>!x.confirmacionDisponible).length,vueltas:vueltas.length});}
  else if(caso==='A'){await restaurar();await until(async()=>(await entradas())===ENTRADAS&&(await hayBoton('Comprobar y reanudar')),15000).catch(async e=>{throw Error('tras restaurar: '+JSON.stringify({entradas:await entradas(),planes:await planes(),botones:await I("[...document.querySelectorAll('#glt-capas button')].map(b=>b.textContent).slice(0,30)"),motivo:(await sync())?.motivo,avisos:await I("[...document.querySelectorAll('*')].filter(e=>/restaur|No se/i.test(e.textContent)&&e.children.length===0).map(e=>e.textContent).slice(0,4)")}).slice(0,900));});
   // Estabilidad: el registro de la página vigila montajes y remontajes desde la recarga hasta que la publicación termina (≈40 s de
   // actividad: un segundo estado del servidor, guardados, conciliación y envío). A1/A2 se comprueban sobre toda esa ventana.
   estado({screen:5,turnNum:round(),draw:lista(f0),configs:{speed:1},elapsedTime:31000});
   await until(async()=>(await guardado())===ENTRADAS&&(await hayBoton('Comprobar y reanudar')),8000);
   const t1=tramas().length;if(!(await pulsar('^Comprobar y reanudar$')))throw Error('sin «Comprobar y reanudar»');
   await until(async()=>(await sync())?.estado==='verificacion',90000);const L=lista(f0);
   const r=await rec(),n=await entradas(),np=await planes();evid.a={rec:r,entradas:n,planes:np,restauraciones};
   check('A1 desde la recarga hasta terminar: Capas se monta una sola vez y el lienzo no se remonta',r.montajes===1&&r.remontajesLienzo===0,r);
   check('A2 una sola restauración (dos pulsaciones) basta: el proyecto sigue restaurado y guardado hasta el final',restauraciones===1&&n===ENTRADAS&&np>=1,{restauraciones,entradas:n,planes:np});
   check('A3 «Comprobar y reanudar» completa exactamente el plan de 321, sin duplicados',JSON.stringify(sinIdL(L))===JSON.stringify(sinIdL(PLAN))&&new Set(L.map(v=>v[1])).size===L.length,{final:L.length,nuevas:tramas().length-t1});}}
 if(caso==='D'){// Ruta incoherente: entre la lista del turno (consulta síncrona) y el estado publicado del emisor puede haber un instante en que
  // no coinciden. Capas no debe montarse con un turno que aún no es el de la lista, ni sustituir el borrador ofrecido por un proyecto vacío.
  const vueltas=[];for(let v=0;v<8;v++){await recargar({coherente:false,draw:lista(fCorte)});await until(()=>hayBoton('Restaurar borrador'),15000);
   // Hasta que el turno publicado alcanza al de la lista y el vigía del turno (300 ms) ha tenido ocasión de actuar: condición de estado.
   await until(async()=>(await I('window.GLTStrokeProtocol.status().turn'))===round()&&(await I('performance.now()'))>(await I('window.__recT||(window.__recT=performance.now())'))+700,5000);
   const r=await rec(),ofrecido=await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>/Restaurar borrador/.test(b.textContent));return b?b.title:null})()");
   vueltas.push({montajes:r.montajes,turnos:r.turnos.join('>'),ofrecido});}
  evid.d=vueltas;
  check('D1 ruta incoherente, composición cortada, 8 recargas: Capas se monta UNA vez por recarga (nunca con un turno distinto del de la lista del servidor)',vueltas.every(x=>x.montajes===1),vueltas);
  // El borrador ofrecido sigue siendo el guardado (turno de la preparación, 130 entradas): se restaura y se comprueba.
  await restaurar();await until(async()=>(await entradas())!==null,5000);const n=await entradas();
  check('D2 el borrador ofrecido tras las recargas es el guardado (no un proyecto vacío): restaurarlo da las 130 entradas y su libro',n===ENTRADAS&&(await planes())>=1,{entradas:n,ofrecidos:vueltas.map(x=>x.ofrecido)});}
 if(caso==='E'){// Desfase medido entre la lista del turno (consulta síncrona) y el estado publicado del emisor tras un estado del servidor que cambia
  // el turno: en cada recarga (ruta incoherente), instante en que turnLog().turn y status().turn pasan al turno del servidor.
  const M="(()=>{const t0=performance.now(),R=window.__desfase={};const f=()=>{const tl=window.GLTStrokeProtocol?.turnLog?.()?.turn,st=window.GLTStrokeProtocol?.status?.()?.turn,T=performance.now()-t0;if(tl===window.__objetivo&&R.tl==null)R.tl=T;if(st===window.__objetivo&&R.st==null)R.st=T;if(R.tl==null||R.st==null)setTimeout(f,0);};window.__objetivo=null;f();return true;})()";
  const v=[];for(let k=0;k<6;k++){const rT=round();await page.cdp.send('Page.reload',{});await until(async()=>{try{return await page.main('!!window.__draw');}catch{return false;}},10000);await page.main(`window.__draw('/es/draw?${rT}')`);
   await until(async()=>{try{return await I(REC);}catch{return false;}},10000);await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);await until(()=>I('performance.now()>2100'),10000);
   await I(M);await I('window.__objetivo='+rT);estado({screen:5,turnNum:rT,draw:[],configs:{speed:1},elapsedTime:30000});
   await until(async()=>{const d=await I('window.__desfase');return d.tl!=null&&d.st!=null;},5000).catch(()=>{});const d=await I('window.__desfase');v.push({tl:d.tl&&+d.tl.toFixed(1),st:d.st&&+d.st.toFixed(1),desfaseMs:d.tl!=null&&d.st!=null?+(d.st-d.tl).toFixed(1):null});}
  evid.e=v;check('E1 desfase medido (informativo): la lista del turno cambia antes que el estado publicado del emisor',true,v);}
 if(caso==='B'){
  await recargar({draw:[]});await until(()=>hayBoton('Restaurar borrador'),15000);const g1=await guardado();
  await recargar({draw:[]});await until(()=>hayBoton('Restaurar borrador'),15000);const g2=await guardado(),r=await rec();
  check('B1 dos recargas sin restaurar: el borrador sigue guardado e idéntico y se ofrece; Capas montada una vez por recarga',g1===ENTRADAS&&g2===ENTRADAS&&r.montajes===1,{g1,g2,rec:r});
  // Dibujar en el proyecto vacío nuevo (sin restaurar) y esperar a que se guarde (evento: cambia lo guardado o se mantiene tras el guardado).
  await I(feat);await until(()=>I('!!window.__a?.activePainter'),5000);await h.trazos(1);
  await until(async()=>(await entradas())===1,5000);await until(async()=>{const n=await I("new Promise(r=>chrome.storage.local.get(null,d=>r(Object.keys(d).filter(k=>k.startsWith('gltCapas:borrador')).map(k=>k+':'+((x=>typeof x==='string'?JSON.parse(x):x)(d[k])?.documento?.capas?.reduce((a,c)=>a+c.historial.length,0))).join(','))))");evid.claves=n;return /:1(,|$)/.test(n);},8000).catch(()=>{});
  await recargar({draw:[]});await until(()=>hayBoton('Restaurar borrador anterior'),15000).catch(()=>{});
  const ofrecidos=await I("[...document.querySelectorAll('#glt-capas button')].map(b=>b.textContent).filter(t=>/Restaurar borrador/.test(t))");let n=null,ant=null;
  if(ofrecidos.includes('Restaurar borrador anterior')){await pulsar('Restaurar borrador anterior');await until(()=>hayBoton('Sustituir el actual'),3000);await pulsar('Sustituir el actual');
   await until(async()=>(await entradas())===ENTRADAS,5000).catch(()=>{});n=await entradas();
   // Intercambio: lo guardado pasa a ser el proyecto restaurado y el de 1 trazo queda como anterior (evento: el almacenamiento lo refleja).
   await until(async()=>{ant=await I("new Promise(r=>chrome.storage.local.get(['gltCapas:borrador','gltCapas:borrador-anterior'],d=>{const c=k=>(x=>typeof x==='string'?JSON.parse(x):x)(d[k])?.documento?.capas?.reduce((a,c)=>a+c.historial.length,0)??null;r([c('gltCapas:borrador'),c('gltCapas:borrador-anterior')])}))");return ant[0]===ENTRADAS&&ant[1]===1;},5000).catch(()=>{});}
  check('B2 dibujar en el proyecto nuevo sin restaurar NO borra el dibujo guardado: tras recargar se ofrece como «borrador anterior» y se restaura íntegro',n===ENTRADAS,{ofrecidos,entradas:n,claves:evid.claves});
  check('B3 al restaurar el anterior, el proyecto que lo sustituía tampoco se pierde (pasa a ser el anterior)',ant?.[0]===ENTRADAS&&ant?.[1]===1,{almacenado:ant});}
 check('Z ningún «listo» (15)',h.listos().length===0,{listos:h.listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500),rec:await rec().catch(()=>null)});}
await h.fin();
