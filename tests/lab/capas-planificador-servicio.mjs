// Capas · SERVICIO de planificación multicapa (service worker + documento oculto chrome.offscreen), con la extensión MV3 real y el
// Gartic simulado (solo loopback, sin red ni partidas). Comprueba el servicio por dentro y a través de Capas:
//  P  fixture de referencia por el servicio (turno 0: instantánea 294b3172a5476848, ráster 0745481a, 321 = 126 pinceles con 6 predictores
//     + 195 rectángulos, zona exacta, plan idéntico al validado en el álbum real), creación, reutilización y cierre del documento oculto;
//  M  mensajes malformados e instantánea modificada;  R  remitentes no autorizados;  C  doble solicitud, sustitución y colisión de ids;
//  X  cancelación y límite de tiempo;  W  suspensión del service worker (en reposo y a mitad de cálculo) y recreación del documento;
//  U  a través de Capas: turno 0, resultado antiguo descartado al editar, cambio de turno a mitad de cálculo, reintento tras perder el
//     worker y bloqueo con motivo cuando el cálculo no termina. En toda la batería: 0 tramas de dibujo y 0 «listo».
// node tests/lab/capas-planificador-servicio.mjs [--glt CARPETA] [--out ARCHIVO]     (variantes: GLT_LAB_BROWSER, GLT_LAB_FLAGS, GLT_LAB_PREFS)
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import {arnes} from './capas-envio-comun.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const PLAN=JSON.parse(fs.readFileSync(path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),'utf8')),PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-planificador-servicio',{presupuestoMs:285000});const {chrome,lab,page,I,check,evid,sleep,until,tramas,listos,estado,turno,sync,boton,proyecto,sinId}=h;
const {connectCdp}=await import(pathToFileURL(path.join(lab,'lib/recorder.mjs')).href);
const sw=e=>chrome.swEval(e),est=()=>sw('self.GLTCapasPlanificador.estado()'),uuid=()=>crypto.randomUUID();
// Mensaje crudo desde el mundo aislado de la extensión en la página (lo mismo que puede hacer Capas). expr: expresión JS del mensaje.
const enviar=(expr,ms=70000)=>I(`new Promise(r=>{let fin=false;const t=setTimeout(()=>{if(!fin){fin=true;r({sinRespuesta:true});}},${ms});try{chrome.runtime.sendMessage(${expr},x=>{const e=chrome.runtime.lastError?.message||null;if(!fin){fin=true;clearTimeout(t);const res=x?.res;if(res){window.__R=x;x={...x,res:{ops:res.ops,predictores:res.predictores,parches:res.parches,dentro:res.dentroDeZona,fuera:res.fueraIgualAPublicacionNormal,elegidos:res.elegidos},raster:{huella:x.raster?.antes?.huella,lecturas:x.raster?.antes?.lecturas?.exactas,det:x.raster?.antes?.determinista&&x.raster?.despues?.determinista}};}r({x:x??null,e});}});}catch(err){r({x:null,e:String(err)});}})`);
const plan=(id,snap='window.__S')=>`{type:'gltCapasPlan',op:'planificar',solicitud:${JSON.stringify(id)},snap:${snap}}`;
const bueno=r=>r?.x?.ok===true&&r.x.res?.ops===321&&r.x.res.predictores===6&&r.x.res.parches===195&&r.x.raster?.huella==='0745481a';
// Detener el service worker (como una suspensión por inactividad): se cierra su destino por CDP; el siguiente mensaje lo despierta.
async function detenerSW(){const lista=await (await fetch(chrome.endpoint+'/json/list')).json(),t=lista.find(x=>x.type==='service_worker'&&x.url.startsWith(`chrome-extension://${chrome.extId}/`));if(!t)return false;
 const v=await (await fetch(chrome.endpoint+'/json/version')).json(),b=connectCdp(v.webSocketDebuggerUrl,new Set(['Target.closeTarget']));await b.ready;try{await b.send('Target.closeTarget',{targetId:t.id});}finally{b.ws.close();}
 for(let i=0;i<50;i++){const l=await (await fetch(chrome.endpoint+'/json/list')).json();if(!l.some(x=>x.id===t.id))return true;await sleep(100);}return false;}
const comp=()=>I('window.GLTCapas.composicion');
const restaurar=async numero=>{await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:true,repintado:true}},()=>r(true)))`);
 await turno({transcurrido:0,extra:{configs:{speed:1}},numero});await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===130,8000);};
const lista_=async(ms=30000)=>until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},ms);
const trazo=(x,y)=>I(`(()=>{const p=window.__a.activePainter;p.setTool('brush');p.setColor('#123456');p.setSize(6);p.setOpacity(1);const cv=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto'),r=cv.getBoundingClientRect(),k=r.width/cv.width;const ev=(t,x,y,b)=>cv.dispatchEvent(new PointerEvent(t,{clientX:r.left+x*k,clientY:r.top+y*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));ev('pointerdown',${x},${y},1);ev('pointermove',${x+60},${y+10},1);ev('pointermove',${x+120},${y},1);ev('pointerup',${x+120},${y},0);return true})()`);
try{
 // Instantánea del fixture tal como la construye el núcleo (turno 0), en el mundo aislado.
 const hS=await I(`(()=>{const N=window.GLTCapasNucleo;window.__S=N.solicitudDe(N.instantanea(N.Documento.importar(${JSON.stringify(PROY.documento)})));return window.__S.huella})()`);
 // ═══ P. Fixture de referencia y ciclo de vida del documento oculto ═══
 let e0=await est();check('P1 al arrancar no hay documento oculto ni trabajo',e0.documento===false&&e0.enCurso===null&&e0.cola===0&&e0.cuenta.creados===0,e0);
 let r=await enviar(plan(uuid()));const v=await I(`(()=>{const N=window.GLTCapasNucleo,x=window.__R,s=N.instantanea(N.Documento.importar(${JSON.stringify(PROY.documento)})),v=N.validarComposicion(s,x.res,{raster:x.raster});return {ok:v.ok,motivos:v.motivos,pinceles:v.pinceles,rect:v.rectangulos,pred:v.predictores,zona:v.fidelidad?.zonaPx,frente:v.fidelidad?.frenteALaVistaPorCapas,plan:x.res.plan,oculto:x.oculto??null}})()`);
 evid.P={huella:hS,respuesta:r.x&&{...r.x},validacion:{...v,plan:undefined}};
 check('P2 fixture por el servicio: instantánea 294b3172a5476848, ráster 0745481a con lecturas exactas y determinista',hS==='294b3172a5476848'&&r.x?.huella===hS&&r.x.raster?.huella==='0745481a'&&r.x.raster.lecturas===true&&r.x.raster.det===true,{hS,raster:r.x?.raster,e:r.e});
 check('P3 plan: 321 operaciones = 126 pinceles (6 predictores) + 195 rectángulos; 0 px en la zona borrada; fuera, igual que publicar sin borradores',bueno(r)&&v.ok&&v.pinceles===126&&v.rect===195&&v.pred===6&&r.x.res.dentro?.px===0&&r.x.res.fuera===true&&v.zona===1151,{res:r.x?.res,val:{...v,plan:undefined}});
 check('P4 el plan del servicio es idéntico, operación a operación, al validado en el álbum real (predicción = álbum)',JSON.stringify(sinId(v.plan||[]))===JSON.stringify(sinId(PLAN)),{n:v.plan?.length});
 let e1=await est();check('P5 el documento oculto existe tras el primer cálculo (creado una vez)',e1.documento&&e1.conTestigo&&e1.cuenta.creados===1&&e1.cuenta.calculos===1&&e1.enCurso===null,e1.cuenta);
 r=await enviar(plan(uuid()));let e2=await est();check('P6 segunda solicitud: mismo resultado y el documento se REUTILIZA (no se crea otro)',bueno(r)&&e2.cuenta.creados===1&&e2.cuenta.calculos===2,e2.cuenta);
 await sw('self.GLTCapasPlanificador.ajustarTiempos({inactivoMs:400})');r=await enviar(plan(uuid()));await sleep(1500);let e3=await est();
 check('P7 sin trabajo, el documento oculto se cierra solo',bueno(r)&&e3.documento===false&&e3.cuenta.cerrados>=1,e3.cuenta);
 await sw('self.GLTCapasPlanificador.ajustarTiempos({inactivoMs:20000})');r=await enviar(plan(uuid()));let e4=await est();
 check('P8 y se recrea al siguiente uso con el mismo resultado',bueno(r)&&e4.documento&&e4.cuenta.creados===2,e4.cuenta);
 // ═══ M. Mensajes malformados e instantánea modificada ═══
 const malos=[['operación desconocida',`{type:'gltCapasPlan',op:'enviar',solicitud:'${uuid()}',snap:window.__S}`,/operación no admitida/],
  ['sin operación',`{type:'gltCapasPlan'}`,/operación no admitida/],
  ['identificador de solicitud inválido',`{type:'gltCapasPlan',op:'planificar',solicitud:'1',snap:window.__S}`,/identificador/],
  ['identificador que no es texto',`{type:'gltCapasPlan',op:'planificar',solicitud:{a:1},snap:window.__S}`,/identificador/],
  ['sin instantánea',plan(uuid(),'null'),/no es un objeto/],['instantánea que es una lista',plan(uuid(),'[1,2]'),/no es un objeto/],
  ['campo extra',plan(uuid(),'{...window.__S,url:"https://ejemplo.invalid/"}'),/campos no admitidos/],
  ['huella con forma inválida',plan(uuid(),'{...window.__S,huella:"x"}'),/huella/],
  ['capas que no son una lista',plan(uuid(),'{...window.__S,capas:{}}'),/capas/],
  // EXP10: ya no hay tope de operaciones; el servicio rechaza por PRESUPUESTO de números (memoria) antes de crear nada.
  ['demasiados números (presupuesto)',plan(uuid(),'{...window.__S,capas:[{id:"c1",opacidad:1,ops:Array.from({length:210},()=>[1,0,["#000000",2,10],1,1,...Array.from({length:19998},(_,k)=>[1,0,-1,0][k%4])])}],cubre:Array.from({length:210},(_,i)=>"o"+i)}'),/demasiado grande/],
  // EXP10: el límite de BYTES del mensaje (16 MB) con menos números que su presupuesto (199 × 20 000 ≈ 3,98 M números, ≈20 MB).
  ['demasiado grande (bytes)',plan(uuid(),'{...window.__S,capas:[{id:"c1",opacidad:1,ops:Array.from({length:199},()=>[1,0,["#000000",2,10],1,1,...Array(19995).fill(5000)])}],cubre:Array.from({length:199},(_,i)=>"o"+i)}'),/demasiado grande \(\d+ MB > 16 MB\)/],
  ['instantánea MODIFICADA (un punto cambiado, misma huella)',plan(uuid(),'(()=>{const s=JSON.parse(JSON.stringify(window.__S));s.capas[0].ops[0][3]+=1;return s})()'),/huella no corresponde/],
  ['forma geométrica colada',plan(uuid(),'(()=>{const s=JSON.parse(JSON.stringify(window.__S));s.capas[0].ops[0]=[6,0,["#000000",1,10],1,1,9,9];return s})()'),/tipo 6 no admitido|huella/],
  ['opacidad de capa inválida',plan(uuid(),'(()=>{const s=JSON.parse(JSON.stringify(window.__S));s.capas[0].opacidad=7;return s})()'),/opacidad/]];
 const resM=[];for(const [n,m,re] of malos){const x=await enviar(m,20000);resM.push({n,ok:x.x?.ok===false&&x.x.error==='entrada'&&re.test(x.x.detalle||''),x:x.x,e:x.e});}
 evid.M=resM;check(`M1 ${malos.length} mensajes malformados: todos rechazados como «entrada» con su motivo, ninguno calcula un plan`,resM.every(x=>x.ok),resM.filter(x=>!x.ok));
 const otroTipo=await enviar(`{type:'gltCapasPlanX',op:'planificar',solicitud:'${uuid()}',snap:window.__S}`,4000);
 check('M2 un tipo de mensaje ajeno no obtiene respuesta del servicio',!otroTipo.x,otroTipo);
 r=await enviar(plan(uuid()));const e5=await est();check('M3 tras los rechazos el servicio sigue sano (321) y sin nada en curso',bueno(r)&&e5.enCurso===null&&e5.cola===0,e5.cuenta);
 // ═══ R. Remitentes no autorizados ═══
 const pagina=await page.main("(()=>{try{return {chrome:typeof chrome,runtime:typeof chrome?.runtime,enviar:typeof chrome?.runtime?.sendMessage}}catch(e){return {error:String(e)}}})()");
 check('R1 la PÁGINA (mundo principal) no tiene ningún canal hacia la extensión',pagina.enviar==='undefined',pagina);
 const antesR=(await est()).cuenta;
 const directo=await enviar(`{type:'gltCapasOculto',testigo:'${uuid()}',op:'planificar',solicitud:'${uuid()}',snap:window.__S}`,4000);
 const hola=await enviar(`{type:'gltCapasOculto',testigo:'',op:'hola'}`,4000);
 check('R2 un content script no puede hablar directamente con el documento oculto (sin testigo y con pestaña: sin respuesta)',!directo.x&&!hola.x,{directo,hola});
 // Una página de la propia extensión abierta en una pestaña (remitente con pestaña pero fuera de garticphone.com).
 const ext=await chrome.openPage(`chrome-extension://${chrome.extId}/Modulos/Lienzo/capas/planificador-oculto.html`,{newTab:true});await sleep(600);
 const S=await I('JSON.stringify(window.__S)');
 const desdeExt=await ext.main(`new Promise(r=>{const t=setTimeout(()=>r({sinRespuesta:true}),4000);chrome.runtime.sendMessage({type:'gltCapasPlan',op:'planificar',solicitud:'${uuid()}',snap:${S}},x=>{clearTimeout(t);r({x:x??null,e:chrome.runtime.lastError?.message||null});});})`);
 const pestanaOculto=await enviar(`{type:'gltCapasOculto',testigo:'',op:'planificar',solicitud:'${uuid()}',snap:window.__S}`,4000);
 ext.close();await page.cdp.send('Page.bringToFront');const despuesR=(await est()).cuenta;
 check('R3 una pestaña que no es de Gartic (aunque sea de la extensión) no obtiene plan: remitente rechazado',!desdeExt.x&&despuesR.rechazados>antesR.rechazados&&despuesR.calculos===antesR.calculos,{desdeExt,antes:antesR,despues:despuesR});
 check('R4 el documento del planificador abierto en una pestaña es inerte (sin testigo no atiende a nadie)',!pestanaOculto.x,pestanaOculto);
 // ═══ C. Concurrencia: doble solicitud, sustitución, colisión de identificadores ═══
 let a=uuid(),b=uuid();let [ra,rb]=await Promise.all([enviar(plan(a)),(async()=>{await sleep(250);return enviar(plan(b));})()]);
 check('C1 dos solicitudes seguidas de la misma pestaña: la primera se responde «sustituida» y solo la última da plan',ra.x?.ok===false&&ra.x.error==='sustituida'&&ra.x.solicitud===a&&bueno(rb)&&rb.x.solicitud===b,{ra:ra.x,rb:rb.x&&{ok:rb.x.ok,sol:rb.x.solicitud}});
 a=uuid();[ra,rb]=await Promise.all([enviar(plan(a)),(async()=>{await sleep(250);return enviar(plan(a));})()]);
 check('C2 colisión de identificador (la misma solicitud dos veces): la repetida se rechaza «duplicada» y la original termina bien',bueno(ra)&&rb.x?.ok===false&&rb.x.error==='duplicada',{ra:ra.x&&{ok:ra.x.ok},rb:rb.x});
 const e6=await est();check('C3 después: nada en curso, cola vacía',e6.enCurso===null&&e6.cola===0,e6.cuenta);
 // ═══ X. Cancelación y límite de tiempo ═══
 a=uuid();let pa=enviar(plan(a));await sleep(350);const can=await enviar(`{type:'gltCapasPlan',op:'cancelar',solicitud:'${a}'}`,5000);ra=await pa;await sleep(300);const e7=await est();
 check('X1 cancelar a mitad de cálculo: la solicitud termina «cancelada», el documento se cierra y no queda nada en curso',ra.x?.ok===false&&ra.x.error==='cancelada'&&can.x?.ok===true&&can.x.canceladas===1&&e7.enCurso===null&&e7.documento===false,{ra:ra.x,can:can.x,e7:{doc:e7.documento,c:e7.cuenta}});
 const canNada=await enviar(`{type:'gltCapasPlan',op:'cancelar',solicitud:'${uuid()}'}`,5000);check('X2 cancelar algo que no existe no hace nada',canNada.x?.ok===true&&canNada.x.canceladas===0,canNada.x);
 r=await enviar(plan(uuid()));check('X3 tras cancelar, la siguiente solicitud recrea el documento y da el plan',bueno(r),r.x&&{ok:r.x.ok});
 await sw('self.GLTCapasPlanificador.ajustarTiempos({tiempoMs:300})');r=await enviar(plan(uuid()));await sleep(300);const e8=await est();
 check('X4 límite de tiempo: la solicitud termina «tiempo», sin plan, y el documento se cierra',r.x?.ok===false&&r.x.error==='tiempo'&&!r.x.res&&e8.enCurso===null&&e8.documento===false,{x:r.x,doc:e8.documento});
 await sw('self.GLTCapasPlanificador.ajustarTiempos({tiempoMs:60000})');r=await enviar(plan(uuid()));check('X5 con el límite normal vuelve a calcular',bueno(r),r.x&&{ok:r.x.ok});
 // ═══ W. Suspensión del service worker ═══
 const antesW=await est();const det1=await detenerSW();r=await enviar(plan(uuid()));const e9=await est();
 evid.W={antes:antesW.cuenta,despues:e9.cuenta,detenido:det1};
 check('W1 worker detenido con un documento oculto vivo: el worker nuevo cierra el documento huérfano, crea otro y calcula (321)',det1&&antesW.documento===true&&bueno(r)&&e9.documento&&e9.conTestigo&&e9.cuenta.creados===1&&e9.cuenta.calculos===1,{det1,antes:antesW.documento,despues:e9.cuenta,r:r.x&&{ok:r.x.ok,error:r.x.error,detalle:r.x.detalle},e:r.e});
 pa=enviar(plan(uuid()),20000);await sleep(400);const det2=await detenerSW();ra=await pa;
 check('W2 worker detenido A MITAD de cálculo: la solicitud no recibe plan (canal cortado), nunca uno a medias',det2&&!ra.x?.res&&ra.x?.ok!==true,{det2,ra});
 r=await enviar(plan(uuid()));const e10=await est();check('W3 y la solicitud siguiente se recupera sola (321, documento nuevo)',bueno(r)&&e10.cuenta.creados===1&&e10.enCurso===null,{c:e10.cuenta,r:r.x&&{ok:r.x.ok,error:r.x.error,detalle:r.x.detalle}});
 // ═══ U. A través de Capas ═══
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:true,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 await restaurar(0);await lista_();let c=await comp(),s=await sync();evid.U={calculo:c.calculo,raster:c.raster,motivo:s.motivo};
 check('U1 TURNO 0, desde Capas: instantánea 294b3172a5476848 → 321 operaciones (126 pinceles, 6 predictores, 195 rectángulos), ráster 0745481a, calculado en el documento oculto',c.instantanea==='294b3172a5476848'&&c.calculo.operaciones===321&&c.calculo.pinceles===126&&c.calculo.predictores===6&&c.calculo.rectangulos===195&&c.raster?.huella==='0745481a'&&c.raster.lecturasExactas===true&&c.calculo.fidelidad?.dentroDeZona?.px===0&&/oculto/.test(c.calculo.origen||'')&&s.composicion?.estado==='lista',{c:c.calculo,raster:c.raster});
 // Resultado antiguo: se edita, arranca el cálculo, y se vuelve a editar ANTES de que llegue la respuesta.
 const h0=c.instantanea;await trazo(100,780);await until(async()=>!!(await comp())?.calculando,6000);const hA=(await comp()).calculando.snapshot;await trazo(100,810);const hB=(await comp()).instantanea;
 let visto=false;for(let i=0;i<60;i++){const k=await comp();if(k.calculo?.snapshot===hA&&k.calculo.estado==='lista'&&k.instantanea!==hA)visto=true;const y=await sync();if(y?.composicion?.estado==='lista'&&y.composicion.snapshot!==k.instantanea)visto=true;if(k.calculo?.snapshot===hB&&k.calculo.estado)break;await sleep(120);}
 c=await comp();check('U2 edición durante el cálculo: el resultado de la instantánea anterior NO se aplica; solo vale el de la instantánea actual',hA!==h0&&hB!==hA&&!visto&&c.calculo?.snapshot===hB&&c.instantanea===hB,{h0,hA,hB,final:c.calculo?.snapshot,estado:c.calculo?.estado});
 // Worker detenido a mitad de un cálculo pedido por Capas: reintento automático acotado. (Se deshacen los dos trazos: vuelve el fixture.)
 await I("window.__a.activePainter.undo()");await sleep(150);await I("window.__a.activePainter.undo()");await until(async()=>!!(await comp())?.calculando,8000);await sleep(300);const det3=await detenerSW();await lista_(40000);c=await comp();
 check('U3 worker detenido durante el cálculo de Capas: se reintenta solo y termina con el plan correcto (321, misma instantánea)',det3&&c.instantanea===h0&&c.calculo.operaciones===321&&c.calculo.estado==='lista',{det3,c:c.calculo});
 // Cálculo que no termina: bloqueo con motivo y nada enviado; al volver a editar con el límite normal, se recalcula.
 await sw('self.GLTCapasPlanificador.ajustarTiempos({tiempoMs:250})');await trazo(100,780);
 await until(async()=>(await comp())?.calculo?.estado==='bloqueada',20000);c=await comp();s=await sync();
 check('U4 cálculo que supera el límite de tiempo: composición BLOQUEADA con ese motivo, envío en pausa, sin botón de envío',c.calculo.snapshot===c.instantanea&&/límite de tiempo/.test(c.calculo.motivo||'')&&s.estado==='pausado'&&/Composición no publicable/.test(s.motivo)&&!(await I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Enviar ahora')")),{motivo:c.calculo.motivo,sync:s.motivo});
 await sw('self.GLTCapasPlanificador.ajustarTiempos({tiempoMs:60000})');await I("window.__a.activePainter.undo()");await lista_(30000);c=await comp();
 check('U5 el bloqueo es de esa instantánea: al editar de nuevo (con el límite normal) vuelve a calcular 321',c.instantanea===h0&&c.calculo.operaciones===321,{c:c.calculo});
 // Cambio de turno a mitad de cálculo.
 await trazo(100,750);await until(async()=>!!(await comp())?.calculando,6000);const eT0=(await est()).cuenta;await turno({transcurrido:0,extra:{configs:{speed:1}}});await sleep(3500);c=await comp();const eT=await est();
 check('U6 cambio de turno a mitad de cálculo: el turno nuevo empieza sin plan heredado y el cálculo anterior se cancela',c&&c.calculo===null&&c.calculando===null&&eT.enCurso===null&&eT.cuenta.abortados>eT0.abortados,{c,cuenta:eT.cuenta});
 check('U7 en toda la batería: 0 tramas de dibujo y 0 «listo» (el servicio nunca envía)',tramas().length===0&&listos().length===0,{tramas:tramas().length,listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,700)});}
evid.errores=page.errors.slice(0,8);check('sin excepciones de página de capas',!page.errors.some(e=>/capas|GLTCapas|envio|composici|planific/i.test(e)),page.errors.slice(0,3));
await h.fin();
