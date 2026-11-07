// Capas locales (EXPERIMENTAL): extensión real + Gartic falso, solo loopback, presupuesto de 280 s.
// Comprueba: 0 tramas al dibujar en capas, modo normal intacto (capas apagadas o turno no estándar), composición determinista,
// historial por capa, borrador aislado, visibilidad y bloqueo, persistencia tras recarga (restauración explícita), referencias únicas,
// cambio de turno, activación y desactivación repetidas sin superficies ni listeners duplicados, rendimiento del pintor, temas
// personalizados y reconstrucción sin emisiones. node tests/lab/capas-locales.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/capas-locales.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-capas-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now(),evid={};let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence??{}).slice(0,300));};
const frameTxt=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>280000)throw Error('presupuesto de 280 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const feat=()=>I("if(!window.__capT){window.__capT=true;window.GLTNativeCanvas.registerFeature({id:'capas-test',mount(a){window.__a=a;return null;}});}true");
 const mounted=async()=>{await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(600);await feat();await sleep(200);};
 const estado=st=>{for(const c of game.conns)c.write(frameTxt('42[2,11,'+JSON.stringify(st)+']'));};
 const fresh=async(extra={})=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}
  await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);estado({screen:5,turnNum:round,draw:[],...extra});await mounted();};
 const off=async()=>{await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open")||await lc()!=='ACTIVE',2000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");await until(async()=>await lc()==='LOADED',8000);await sleep(200);};
 const on=async()=>{await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();await sleep(500);};
 let G;const geo=async()=>{G=await I("(()=>{const r=window.__a.surface.getBoundingClientRect();return [r.left,r.top,r.width/window.__a.surface.width]})()");};const P=(x,y)=>[G[0]+x*G[2],G[1]+y*G[2]];
 const line=async pts=>{const q=pts.map(p=>P(...p));await M({type:'mouseMoved',x:q[0][0],y:q[0][1]});await M({type:'mousePressed',x:q[0][0],y:q[0][1],button:'left',buttons:1,clickCount:1});
  for(let i=1;i<q.length;i++){const[a,b]=[q[i-1],q[i]];for(let k=1;k<=4;k++)await M({type:'mouseMoved',x:a[0]+(b[0]-a[0])*k/4,y:a[1]+(b[1]-a[1])*k/4,button:'left',buttons:1});}await M({type:'mouseReleased',x:q.at(-1)[0],y:q.at(-1)[1],button:'left',buttons:0,clickCount:1});await sleep(80);};
 const capasOn=async v=>{const r=await I(`(()=>{const cb=document.querySelector('.glt-capas-addon input[name=capas]');if(cb){if(cb.checked!==${v})cb.click();return 'ui';}return null})()`);
  if(!r)await I(`new Promise(res=>chrome.storage.local.set({gltCapas:{activo:${v}}},()=>{window.GLTNativeCanvas.remountFeatures();res(true)}))`);return r;};
 const proyecto=()=>I('window.GLTCapas.proyecto');
 const capasDom=()=>I("({ventanas:document.querySelectorAll('#glt-capas').length,lienzos:document.querySelectorAll('canvas.glt-capas-lienzo').length,preview:document.querySelectorAll('.glt-capas-preview').length,estado:document.querySelector('#glt-capas .glt-capas-estado')?.textContent||null})");
 const boton=txt=>I(`(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent.trim()===${JSON.stringify(txt)}||b.title===${JSON.stringify(txt)});if(!b||b.disabled)return false;b.click();return true})()`);
 const botonFila=(i,title)=>I(`(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')];const fila=f[${i}];/* filas en el DOM en el orden del documento (abajo → arriba); se muestran invertidas con CSS */if(!fila)return false;const t=${JSON.stringify(title)};
  const b=[...fila.querySelectorAll('button')].find(b=>b.title===t);if(b){if(b.disabled)return false;b.click();return true;}
  if(!fila.classList.contains('activa'))fila.click();if(t==='Activar')return true;const g=[...document.querySelectorAll('#glt-capas .glt-capas-barra button')].find(b=>b.title===t);if(!g||g.disabled)return false;g.click();return true})()`);
 const alfa=(i,x,y)=>I(`(()=>{const c=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview'))[${i}];return c.getContext('2d').getImageData(${x},${y},1,1).data[3]})()`);
 const compuesto=()=>I(`(()=>{const cs=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')&&c.style.display!=='none').sort((a,b)=>a.style.zIndex-b.style.zIndex),o=document.createElement('canvas');o.width=cs[0].width;o.height=cs[0].height;const x=o.getContext('2d');for(const c of cs){x.globalAlpha=Number(c.style.opacity||1);x.drawImage(c,0,0);}const d=x.getImageData(0,0,o.width,o.height).data;let h=2166136261;for(let i=0;i<d.length;i+=7)h=Math.imul(h^d[i],16777619);return {h:h>>>0,pix:[...x.getImageData(400,300,1,1).data]}})()`);
 const listeners=async()=>{let n=0;for(const e of ['document','window']){const {result}=await page.cdp.send('Runtime.evaluate',{expression:e});const r=await page.cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId});n+=r.listeners.length;}return n;};
 await sleep(1400);

 // ── 2. Modo normal: con las capas apagadas, GLT dibuja y envía como siempre; no hay nada de capas montado ──
 await fresh();await geo();let f0=frames().length;await line([[100,100],[300,150]]);await sleep(900);
 check('2 capas apagadas (por defecto): el trazo normal se envía y no hay ventana ni lienzos de capas',frames().length>f0&&(await capasDom()).ventanas===0&&(await capasDom()).lienzos===0,{tramas:frames().length-f0,dom:await capasDom()});
 const perf=src=>I(`(()=>{const c=${src},r=c.getBoundingClientRect(),k=r.width/c.width,ev=(t,x,y,b)=>c.dispatchEvent(new PointerEvent(t,{clientX:r.left+x*k,clientY:r.top+y*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));
   const t0=performance.now();ev('pointerdown',100,600,1);for(let i=1;i<=600;i++)ev('pointermove',100+i,600+(i%40),1);const t1=performance.now();ev('pointerup',700,620,0);return {movimientos:600,msMov:+(t1-t0).toFixed(1),usPorMov:+((t1-t0)/600*1000).toFixed(1),msFin:+(performance.now()-t1).toFixed(1)}})()`);
 const pn=await perf('window.__a.surface');evid.perfNormal=pn;await sleep(900);
 const lBase=await listeners();evid.listenersBase=lBase;

 // ── Activar capas ──
 const via=await capasOn(true);await until(async()=>(await capasDom()).lienzos>=2,6000);await sleep(400);await geo();
 const d0=await capasDom();check('activación: ventana única, una capa y su vista previa',d0.ventanas===1&&d0.lienzos===2&&d0.preview===1,{...d0,via});
 // ── 1. Cero tramas al dibujar en capas ──
 f0=frames().length;await line([[200,300],[700,300]]);await line([[450,150],[450,500]]);
 await boton('Nueva capa');await sleep(200);await I("window.__a.activePainter.setColor('#2040E0');window.__a.activePainter.setSize(40);true");await line([[300,300],[600,300]]);
 let p=await proyecto();evid.tras1=p.documento.capas.map(c=>[c.nombre,c.historial.length]);
 // ── 5. Borrador aislado: borrar en la capa 2 sobre el cruce no toca la capa 1 ──
 const a1antes=await alfa(0,400,300),a2antes=await alfa(1,400,300);
 await I("window.__a.activePainter.setTool('eraser');window.__a.activePainter.setSize(30);true");await line([[380,300],[420,300]]);await I("window.__a.activePainter.setTool('brush');true");
 const a1=await alfa(0,400,300),a2=await alfa(1,400,300);
 check('5 borrador aislado: borra la capa activa y no la de debajo',a2antes>0&&a2===0&&a1antes>0&&a1===a1antes,{a1antes,a1,a2antes,a2});
 // ── 4. Historial por capa ──
 p=await proyecto();const h1=p.documento.capas[0].historial.length,h2=p.documento.capas[1].historial.length;
 await boton('Deshacer');await sleep(150);p=await proyecto();const tras=[p.documento.capas[0].historial.length,p.documento.capas[1].historial.length];
 const a2des=await alfa(1,400,300);await boton('Rehacer');await sleep(150);p=await proyecto();const a2reh=await alfa(1,400,300);
 check('4 deshacer y rehacer en la capa activa no cambian la otra',tras[0]===h1&&tras[1]===h2-1&&p.documento.capas[1].historial.length===h2&&a2des>0&&a2reh===0,{h1,h2,tras,a2des,a2reh});
 await I("window.__a.activePainter.undo();true");await sleep(150);p=await proyecto();check('4b Ctrl+Z (deshacer del pintor activo) actúa solo en la capa activa',p.documento.capas[1].historial.length===h2-1&&p.documento.capas[0].historial.length===h1);
 await I("window.__a.activePainter.redo();true");
 // ── Cambios de herramienta ──
 const tl=await I("(()=>{const p=window.__a.activePainter;return [p.setTool('fill'),p.setTool('lasso'),p.tool,p.setShape(7),p.setTool('brush'),p.tool]})()");
 await I("window.__a.activePainter.setShape(4);true");await line([[800,100],[1000,250]]);await I("window.__a.activePainter.setTool('brush');true");p=await proyecto();
 const ult=p.documento.capas[1].historial.at(-1).v;check('cambiar de herramienta no corrompe: lazo y relleno rechazados, forma capturada como forma',tl[0]===false&&tl[1]===false&&tl[2]==='brush'&&ult[0]===4,{tl,ult:ult.slice(0,3)});
 check('1 cero tramas al dibujar, borrar, deshacer y cambiar herramientas en capas',frames().length===f0,{tramas:frames().length-f0});
 // ── 3. Composición determinista y orden ──
 const c0=await compuesto();await botonFila(1,'Bajar');await sleep(200);const c1=await compuesto();await botonFila(0,'Subir');await sleep(200);const c2=await compuesto();
 p=await proyecto();check('3 reordenar cambia la composición y volver al orden la restaura exactamente',c0.h!==c1.h&&c2.h===c0.h&&p.documento.capas[1].nombre==='Capa 2',{c0:c0.pix,c1:c1.pix,c2:c2.pix});
 // ── 6. Visibilidad y bloqueo ──
 const n2=(await proyecto()).documento.capas[1].historial.length;await botonFila(1,'Mostrar u ocultar');await sleep(150);const cOculta=await compuesto();
 p=await proyecto();const ocultaOk=!p.documento.capas[1].visible&&p.documento.capas[1].historial.length===n2&&cOculta.h!==c0.h;await botonFila(1,'Mostrar u ocultar');await sleep(150);
 await botonFila(0,'Activar');await botonFila(0,'Bloquear o desbloquear');await sleep(150);const nb=(await proyecto()).documento.capas[0].historial.length;await line([[100,700],[300,700]]);
 const bloqOk=(await proyecto()).documento.capas[0].historial.length===nb;await botonFila(0,'Bloquear o desbloquear');await botonFila(1,'Activar');await sleep(150);
 check('6 ocultar no borra operaciones; una capa bloqueada no admite trazos',ocultaOk&&bloqOk&&(await compuesto()).h===c0.h,{ocultaOk,bloqOk});
 // ── 12. Rendimiento: 600 movimientos en la capa activa frente al pintor normal ──
 const fp=frames().length;const pc=await perf("[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto')");
 check('12 rendimiento: pintor de capa frente al normal (600 movimientos)',pc.usPorMov<=2*evid.perfNormal.usPorMov+20&&frames().length===fp,{capa:pc,normal:evid.perfNormal});evid.perfCapa=pc;
 // ── 13. Temas personalizados (tokens de Core) ──
 const tema=await I("(()=>{const r=document.getElementById('glt-root');if(!r)return null;r.style.setProperty('--glt-bg','rgb(11, 22, 33)');r.style.setProperty('--glt-accent','rgb(201, 102, 3)');window.GLTCore.ui.syncTheme();const w=document.getElementById('glt-capas');const s=getComputedStyle(w),h=getComputedStyle(w.querySelector('.glt-v-titulo'));const out={bg:s.backgroundColor,acento:h.color};r.style.removeProperty('--glt-bg');r.style.removeProperty('--glt-accent');window.GLTCore.ui.syncTheme();return out})()");
 check('13 la ventana de capas hereda los tokens de tema de Core (también personalizados)',tema&&tema.bg==='rgb(11, 22, 33)'&&tema.acento==='rgb(201, 102, 3)',tema);
 // ── 14. Desactivar y reactivar Lienzo en el mismo turno: el borrador sigue y se reconstruye sin tramas ──
 const antesOff=await proyecto(),cAntes=await compuesto();f0=frames().length;await off();const domOff=await capasDom();await on();await until(async()=>(await capasDom()).lienzos>=3,6000);await sleep(400);
 const tras14=await proyecto(),cTras=await compuesto();
 check('14 Lienzo apagado: nada de capas montado; al reactivar, mismo proyecto reconstruido y 0 tramas',domOff.lienzos===0&&domOff.ventanas===0&&JSON.stringify(tras14.documento.capas.map(c=>c.historial.length))===JSON.stringify(antesOff.documento.capas.map(c=>c.historial.length))&&frames().length===f0&&cTras.h!==0,{domOff,capas:tras14.documento.capas.length,tramas:frames().length-f0});
 evid.reconstruccion={antes:cAntes.pix,despues:cTras.pix,nota:'tras reconstruir, las capas se pintan como la lista del servidor (curvas de Gartic), no con el pintor'};
 // ── 10 y 11. Activación y desactivación repetidas: sin superficies ni listeners duplicados ──
 await geo();for(let i=0;i<4;i++){await capasOn(false);await sleep(250);await capasOn(true);await sleep(350);}
 await until(async()=>(await capasDom()).lienzos>=3,6000);const dRep=await capasDom(),lOn=await listeners();await capasOn(false);await sleep(400);const dOff=await capasDom(),lOff=await listeners();
 check('10 cuatro ciclos de capas: una ventana y 2 capas + vista previa; al apagar, nada',dRep.ventanas===1&&dRep.lienzos===3&&dOff.ventanas===0&&dOff.lienzos===0,{dRep,dOff});
 check('11 listeners: al apagar las capas se vuelve exactamente a la línea base',lOff===lBase,{base:lBase,conCapas:lOn,trasApagar:lOff});
 for(let i=0;i<2;i++){await off();await on();}const lLienzo=await listeners();check('11b dos ciclos de Lienzo con capas apagadas: sin listeners de más',lLienzo===lBase,{base:lBase,ahora:lLienzo});
 // ── 7 y 8. Recarga: el borrador NO se carga solo; se restaura a petición; las referencias no retroceden ──
 await capasOn(true);await until(async()=>(await capasDom()).lienzos>=3,6000);const guardado=await proyecto();
 await I("new Promise(r=>chrome.storage.local.set({'gltCapas:refs':7000500},()=>r(true)))");await sleep(500);
 await page.reload();await sleep(1500);await fresh();await until(async()=>(await capasDom()).lienzos>=2,6000);await sleep(500);
 const trasRec=await proyecto(),hayBoton=await I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Restaurar borrador guardado')");
 check('7a tras recargar en un turno, el borrador no se carga solo: se ofrece restaurarlo',trasRec.documento.capas.length===1&&trasRec.documento.capas[0].historial.length===0&&hayBoton,{capas:trasRec.documento.capas.length,hayBoton});
 f0=frames().length;await boton('Restaurar borrador guardado');await sleep(100);await I("[...document.querySelectorAll('#glt-capas button')].find(b=>/Sustituir/.test(b.textContent))?.click();true");await sleep(600);
 const rest=await proyecto();
 check('7b restauración explícita: mismas capas, nombres, visibilidad e historiales; 0 tramas',JSON.stringify(rest.documento.capas.map(c=>[c.nombre,c.visible,c.historial.length]))===JSON.stringify(guardado.documento.capas.map(c=>[c.nombre,c.visible,c.historial.length]))&&frames().length===f0,{restaurado:rest.documento.capas.map(c=>[c.nombre,c.historial.length])});
 const refs=await I("new Promise(r=>chrome.storage.local.get('gltCapas:refs',d=>r(d['gltCapas:refs'])))");
 check('8 referencias: el contador persistente no retrocede tras recargar (libro ≥ 7000500)',rest.libro.sigRef>=7000500&&refs>=7000500,{libro:rest.libro.sigRef,guardado:refs});
 // ── 9. Cambio de turno: proyecto nuevo y vacío; el anterior solo se ofrece ──
 const clavePrev=(await proyecto())?.clave;f0=frames().length;await page.main(`window.__draw('/es/draw?${++round}')`);estado({screen:5,turnNum:round,draw:[]});await sleep(1500);await mounted();
 await until(async()=>{const q=await proyecto();return q&&q.clave!==clavePrev&&(await capasDom()).lienzos>=2;},10000).catch(async()=>{evid.paso9={clavePrev,ahora:(await proyecto())?.clave,dom:await capasDom(),turno:await I('window.GLTStrokeProtocol.status().turn'),base:await I('JSON.stringify(window.GLTStrokeProtocol.turnLog()?.base??null)')};console.log('paso 9',JSON.stringify(evid.paso9));});await sleep(300);
 const t9=await proyecto();check('9 cambio de turno: proyecto vacío, el anterior se ofrece y no se publica nada',t9.documento.capas.length===1&&t9.documento.capas[0].historial.length===0&&frames().length===f0,{clave:t9.clave,capas:t9.documento.capas.map(c=>[c.nombre,c.historial.length]),tramas:frames().length-f0});
 // ── Modo: con fondo o dibujo heredado, las capas no se montan y GLT sigue normal ──
 await fresh({background:[[1,1,['#E0E0E0',30,10],10,10,20,20]]});await sleep(1500);const dFondo=await capasDom();await geo();f0=frames().length;await line([[100,400],[300,450]]);await sleep(900);
 const pausaF=await I("!!document.querySelector('.glt-capas-pausa')");check('2b turno con fondo y capas activadas: capas no montadas, dibujo EN PAUSA (0 tramas) y motivo visible',dFondo.lienzos===0&&pausaF&&/fondo/i.test(dFondo.estado||'')&&/PAUSA/.test(dFondo.estado||'')&&frames().length===f0,{dFondo,pausaF,tramas:frames().length-f0});
 await fresh({draw:[[1,1,['#000000',5,10],10,10,30,30],[11,2]]});await sleep(1500);const dKeep=await capasDom();check('2c turno con dibujo heredado ([11]): capas no montadas y en pausa',dKeep.lienzos===0&&/heredado/i.test(dKeep.estado||'')&&/PAUSA/.test(dKeep.estado||''),dKeep);
 evid.erroresPagina=page.errors.slice(0,10);check('sin excepciones de página',!page.errors.some(e=>/capas|GLTCapas|nucleo/i.test(e)),page.errors.slice(0,3));
}catch(e){check('ejecución',false,{error:String(e.message||e).slice(0,400)});}
finally{try{page?.close();}catch{}try{await chrome?.close();}catch{}try{game.close();}catch{}}
const ok=rows.filter(r=>r.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,ok,total:rows.length,rows,evid,ms:Date.now()-started},null,1));
console.log(`${ok}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=ok===rows.length?0:1;
