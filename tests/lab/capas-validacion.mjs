// Capas locales (EXPERIMENTAL) · Validación: seguridad de los modos (local / pausa / normal explícito), fidelidad de lo visto frente a lo
// reconstruido, persistencia (integridad, proyectos incompletos o dañados, datos sensibles) y panel (temas de Core, tamaños de ventana,
// arrastre, controles nativos). Extensión real + Gartic falso, solo loopback, presupuesto de 280 s. Guarda láminas PNG de evidencia.
// node tests/lab/capas-validacion.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/capas-validacion.json')),evDir=path.join(path.dirname(output),'capas-validacion-evidencias');
fs.mkdirSync(evDir,{recursive:true});
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-capasv-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.').replace("'Network.enable',","'Network.enable', 'Emulation.setDeviceMetricsOverride', 'Emulation.clearDeviceMetricsOverride',");
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now(),evid={};let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence??{}).slice(0,320));};
const frameTxt=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p),K=p=>page.cdp.send('Input.dispatchKeyEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>280000)throw Error('presupuesto de 280 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const feat=()=>I("if(!window.__capT){window.__capT=true;window.GLTNativeCanvas.registerFeature({id:'capas-test',mount(a){window.__a=a;return null;}});}true");
 const mounted=async()=>{await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(600);await feat();await sleep(200);};
 const estado=st=>{for(const c of game.conns)c.write(frameTxt('42[2,11,'+JSON.stringify(st)+']'));};
 const ruta=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);};
 const fresh=async(extra={})=>{await ruta();estado({screen:5,turnNum:round,draw:[],...extra});await mounted();};
 const off=async()=>{await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open")||await lc()!=='ACTIVE',2000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");await until(async()=>await lc()==='LOADED',8000);await sleep(200);};
 const on=async()=>{await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();await sleep(500);};
 let G;const geo=async()=>{G=await I("(()=>{const r=window.__a.surface.getBoundingClientRect();return [r.left,r.top,r.width/window.__a.surface.width]})()");};const P=(x,y)=>[G[0]+x*G[2],G[1]+y*G[2]];
 const line=async pts=>{const q=pts.map(p=>P(...p));await M({type:'mouseMoved',x:q[0][0],y:q[0][1]});await M({type:'mousePressed',x:q[0][0],y:q[0][1],button:'left',buttons:1,clickCount:1});
  for(let i=1;i<q.length;i++)await M({type:'mouseMoved',x:q[i][0],y:q[i][1],button:'left',buttons:1});await M({type:'mouseReleased',x:q.at(-1)[0],y:q.at(-1)[1],button:'left',buttons:0,clickCount:1});await sleep(120);};
 const setCapas=v=>I(`new Promise(res=>chrome.storage.local.set({gltCapas:{activo:${v}}},()=>{window.GLTNativeCanvas.remountFeatures();res(true)}))`);
 const proyecto=()=>I('window.GLTCapas.proyecto');
 const dom=()=>I("({ventanas:document.querySelectorAll('#glt-capas').length,lienzos:document.querySelectorAll('canvas.glt-capas-lienzo').length,pausa:document.querySelectorAll('.glt-capas-pausa').length,modo:document.querySelector('#glt-capas .glt-capas-estado')?.dataset.modo||null,estado:document.querySelector('#glt-capas .glt-capas-estado')?.textContent||null})");
 const boton=re=>I(`(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent)||new RegExp(${JSON.stringify(re)}).test(b.title));if(!b||b.disabled)return false;b.click();return true})()`);
 const ctrlZ=async()=>{for(const type of ['rawKeyDown','keyUp'])await K({type,key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});await sleep(250);};
 // Fidelidad: diferencia entre el lienzo de cada capa y su reconstrucción desde el historial (GLTTurnRender sobre las operaciones efectivas).
 const fidelidad=etq=>I(`(()=>{const p=window.GLTCapas.proyecto,cs=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')).sort((a,b)=>a.style.zIndex-b.style.zIndex);const out=[];
   p.documento.capas.forEach((c,i)=>{const h=c.historial,k=h.map(e=>!!e.vaciar).lastIndexOf(true),ops=h.slice(k+1).filter(e=>e.v).map(e=>e.v),cv=cs[i],o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;
    window.GLTTurnRender.draw(o.getContext('2d',{willReadFrequently:true}),ops,true);const a=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,b=o.getContext('2d').getImageData(0,0,o.width,o.height).data;let n=0,mx=0;
    for(let j=0;j<a.length;j+=4){const d=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]),Math.abs(a[j+3]-b[j+3]));if(d>3)n++;if(d>mx)mx=d;}out.push({capa:c.nombre,ops:ops.length,pxDistintos:n,max:mx});});return {etq:${JSON.stringify(etq)},capas:out}})()`);
 const png=async(nombre,expr)=>{const u=await I(expr);if(u)fs.writeFileSync(path.join(evDir,nombre),Buffer.from(u.split(',')[1],'base64'));};
 const listeners=async()=>{let n=0;for(const e of ['document','window']){const {result}=await page.cdp.send('Runtime.evaluate',{expression:e});const r=await page.cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId});n+=r.listeners.length;}return n;};
 await sleep(1400);

 // ═══ 1. Seguridad: local / pausa / normal explícito ═══
 await fresh();await geo();const lBase=await listeners();await setCapas(true);await until(async()=>(await dom()).lienzos>=2,6000);
 let f0=frames().length;await line([[150,200],[400,260]]);check('S1 local: dibujar en capas no envía nada',frames().length===f0&&(await dom()).modo==='local',{tramas:frames().length-f0});
 // Turno con fondo: pausa. El trazo, Ctrl+Z y los márgenes no llegan al pintor normal.
 await fresh({background:[[1,1,['#E0E0E0',30,10],10,10,20,20]]});await until(async()=>(await dom()).pausa===1,6000);await geo();f0=frames().length;
 await line([[150,300],[500,320]]);await ctrlZ();const mg=P(-6,400);await M({type:'mousePressed',x:mg[0],y:mg[1],button:'left',buttons:1,clickCount:1});await M({type:'mouseMoved',x:mg[0]+80,y:mg[1],button:'left',buttons:1});await M({type:'mouseReleased',x:mg[0]+80,y:mg[1],button:'left',buttons:0,clickCount:1});await sleep(600);
 let d=await dom();check('S2 turno incompatible con capas activadas: EN PAUSA, aviso sobre el lienzo y 0 tramas (trazo, Ctrl+Z, margen)',d.pausa===1&&d.lienzos===0&&d.modo==='pausa'&&/PAUSA/.test(d.estado)&&frames().length===f0,{d,tramas:frames().length-f0});
 // Paso explícito a dibujo normal: una sola pulsación no basta; dos sí. Solo para este turno.
 await boton('Dibujar normal');await sleep(150);const tras1=await dom();await boton('Seguro');await sleep(300);d=await dom();f0=frames().length;await line([[150,400],[500,420]]);await sleep(900);
 check('S3 dibujar normal exige confirmación (dos pulsaciones) y entonces sí se envía',tras1.pausa===1&&d.pausa===0&&d.modo==='normal'&&/SE ENVÍAN/.test(d.estado)&&frames().length>f0,{trasUna:tras1.modo,despues:d.modo,tramas:frames().length-f0});
 // Turno siguiente (compatible): vuelve a capas locales sin arrastrar la decisión «normal».
 await fresh();await until(async()=>(await dom()).lienzos>=2,6000);await geo();f0=frames().length;await line([[150,200],[400,200]]);
 check('S4 la decisión «normal» no se arrastra al turno siguiente: vuelve a local, 0 tramas',(await dom()).modo==='local'&&frames().length===f0);
 // Turno sin estado aún: pausa hasta verificar; al llegar el estado, local.
 await ruta();await mounted();await sleep(700);d=await dom();await geo();f0=frames().length;await line([[150,500],[400,500]]);const fEsp=frames().length-f0;
 estado({screen:5,turnNum:round,draw:[]});await until(async()=>(await dom()).modo==='local',6000).catch(()=>{});const d2=await dom();
 check('S5 sin estado del turno: pausa hasta verificar (0 tramas) y después local',d.pausa===1&&fEsp===0&&d2.modo==='local',{antes:d.estado,tramas:fEsp,despues:d2.modo});
 // Reconexión: el servidor corta; la página reconecta en el mismo turno: sigue local y nada se envía.
 f0=frames().length;for(const c of game.conns)c.destroy();await sleep(1200);estado({screen:5,turnNum:round,draw:[]});await sleep(800);await line([[600,200],[800,240]]);await sleep(500);
 check('S6 reconexión en el mismo turno: sigue local y 0 tramas',(await dom()).modo==='local'&&frames().length===f0,{modo:(await dom()).modo,tramas:frames().length-f0});
 // Desactivar desde el panel: vuelve el envío normal (acción explícita).
 await fresh({background:[[1,1,['#E0E0E0',30,10],10,10,20,20]]});await until(async()=>(await dom()).pausa===1,6000);await boton('^Desactivar capas$');await sleep(700);await geo();f0=frames().length;await line([[150,300],[400,300]]);await sleep(900);
 d=await dom();check('S7 «Desactivar capas» (explícito): sin pausa, sin ventana, y el dibujo se envía',d.pausa===0&&d.ventanas===0&&frames().length>f0,{d,tramas:frames().length-f0});
 // Turno nuevo por el protocolo SIN cambiar de ruta: el proyecto no sigue montado en el turno nuevo (se guarda y solo se ofrece).
 await setCapas(true);await fresh();await until(async()=>(await dom()).modo==='local',6000);await geo();await line([[150,200],[400,260]]);const k9=(await proyecto()).clave;
 estado({screen:5,turnNum:round+50,draw:[]});await until(async()=>{const q=await proyecto();return q&&q.clave!==k9;},6000).catch(()=>{});await sleep(400);const p9=await proyecto(),d9=await dom();
 const ofrece=await I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))");
 check('S9 turno nuevo sin cambio de ruta: proyecto nuevo y vacío, el anterior solo se ofrece; 0 tramas',p9.clave!==k9&&p9.documento.capas.length===1&&p9.documento.capas[0].historial.length===0&&ofrece&&d9.modo==='local',{antes:k9,ahora:p9.clave,ofrece,modo:d9.modo});
 // «Dibujo normal» caduca con el turno aunque Lienzo no se vuelva a montar.
 await fresh({background:[[1,1,['#E0E0E0',30,10],10,10,20,20]]});await until(async()=>(await dom()).pausa===1,6000);await boton('Dibujar normal');await sleep(150);await boton('Seguro');await sleep(300);const dn=await dom();
 estado({screen:5,turnNum:round+60,draw:[]});await until(async()=>(await dom()).modo!=='normal',6000).catch(()=>{});await sleep(300);const dn2=await dom();
 check('S10 la decisión «normal» caduca con el turno (vuelve a pausa o a local) sin remontar Lienzo',dn.modo==='normal'&&dn2.modo!=='normal',{antes:dn.modo,despues:dn2.modo});
 await setCapas(false);await sleep(500);
 const lFin=await listeners();check('S8 listeners: tras pausa, normal y desactivar, se vuelve a la línea base',lFin===lBase,{base:lBase,ahora:lFin});

 // ═══ 2. Fidelidad: lo visto = lo reconstruido ═══
 await setCapas(true);await fresh();await until(async()=>(await dom()).lienzos>=2,6000);await geo();
 const curva=Array.from({length:14},(_,i)=>[160+i*40,300+Math.round(80*Math.sin(i/2))]);
 await I("window.__a.activePainter.setColor('#E02020');window.__a.activePainter.setSize(24);window.__a.activePainter.setOpacity(.7);true");await line(curva);
 await I("window.__a.activePainter.setColor('#2040E0');window.__a.activePainter.setSize(8);window.__a.activePainter.setOpacity(1);true");await line([[200,150],[260,170],[300,240],[330,260],[700,260]]);
 await boton('^Nueva capa$');await sleep(200);await I("window.__a.activePainter.setColor('#20A040');window.__a.activePainter.setSize(30);true");await line([[400,120],[420,500]]);
 await I("window.__a.activePainter.setTool('eraser');window.__a.activePainter.setSize(20);true");await line([[380,300],[460,300]]);await I("window.__a.activePainter.setTool('brush');true");
 const pts=(await proyecto()).documento.capas[0].historial[0].v;const pp=[[pts[3],pts[4]]];for(let i=5;i<pts.length;i+=2)pp.push([pp.at(-1)[0]+pts[i],pp.at(-1)[1]+pts[i+1]]);
 check('F0 la geometría transmitible no cambia: el trazo capturado son los puntos de entrada (enteros) y el grosor entero',JSON.stringify(pp)===JSON.stringify(curva)&&Number.isInteger((await proyecto()).documento.capas[0].historial[0].v[2][1]),{puntos:pp.length,grosor:pts[2]});
 const fid=[];const reg=async etq=>{const r=await fidelidad(etq);fid.push(r);return r.capas.every(c=>c.pxDistintos===0);};
 // Subir y Bajar actúan sobre la capa activa desde la barra del panel: primero se activa la fila (clic en ella).
 const enFila=(i,t)=>I(`(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')][${i}];if(!f.classList.contains('activa'))f.click();[...document.querySelectorAll('#glt-capas .glt-capas-barra button')].find(b=>b.title===${JSON.stringify(t)}).click();return true})()`);
 const okNuevo=await reg('recién dibujado');
 await boton('^Deshacer$');await boton('^Rehacer$');await sleep(200);const okUR=await reg('tras deshacer y rehacer');
 await enFila(1,'Bajar');await sleep(200);const okMov=await reg('tras mover la capa');
 await enFila(0,'Subir');await sleep(150);
 await I("(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')][1];const b=[...f.querySelectorAll('button')].find(b=>b.title==='Mostrar u ocultar');b.click();b.click();return true})()");await sleep(200);const okVis=await reg('tras ocultar y mostrar');
 // Píxeles de cada capa guardados en la página y comparados después: distintos (exactos), visibles (> 3) y máximo.
 const huellas=(guardar)=>I(`(()=>{const cs=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')).sort((a,b)=>a.style.zIndex-b.style.zIndex).map(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data);
   if(${guardar}){window.__px=cs;return null;}return cs.map((d,i)=>{const a=window.__px[i];let n=0,v=0,mx=0;for(let j=0;j<d.length;j++){const x=Math.abs(d[j]-a[j]);if(x){n++;if(x>mx)mx=x;if(x>3)v++;}}return {distintos:n,visibles:v,max:mx};})})()`);
 await huellas(true);await off();await on();await until(async()=>(await dom()).lienzos>=3,6000);await sleep(300);const okRec=await reg('reconstruido tras reactivar Lienzo');const hRec=await huellas(false);
 await page.reload();await sleep(1500);await fresh();await until(async()=>(await dom()).lienzos>=2,6000);await sleep(400);await boton('Restaurar borrador');await sleep(100);await boton('Sustituir');await sleep(700);const okBor=await reg('tras recargar y restaurar el borrador');evid.pixelesCapa={hRec};
 check('F1b píxeles de cada capa antes de desactivar frente a después de reactivar: 0 visibles (> 3); las diferencias exactas, si las hay, son de ráster de borde',hRec.every(x=>x.visibles===0),{hRec});
 check('F1 fidelidad: lo visto = la reconstrucción del historial en todos los casos (0 px > 3)',okNuevo&&okUR&&okMov&&okVis&&okRec&&okBor,fid.map(r=>r.etq+': '+r.capas.map(c=>c.pxDistintos).join('/')));evid.fidelidad=fid;
 // Origen de la diferencia anterior (control): el mismo trazo pintado con segmentos (como el pintor) frente a curvas (como Gartic).
 const origen=await I(`(()=>{const v=window.GLTCapas.proyecto.documento.capas[0].historial[0].v,W=1516,H=848,p=[[v[3],v[4]]];for(let i=5;i<v.length;i+=2)p.push([p.at(-1)[0]+v[i],p.at(-1)[1]+v[i+1]]);
   const seg=document.createElement('canvas');seg.width=W;seg.height=H;const a=seg.getContext('2d'),tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;const t=tmp.getContext('2d');t.strokeStyle=v[2][0];t.fillStyle=v[2][0];t.lineWidth=v[2][1];t.lineCap=t.lineJoin='round';
   for(let i=1;i<p.length;i++){t.beginPath();t.moveTo(...p[i-1]);t.lineTo(...p[i]);t.stroke();}a.globalAlpha=v[2][2]/10;a.drawImage(tmp,0,0);
   const cur=document.createElement('canvas');cur.width=W;cur.height=H;window.GLTTurnRender.draw(cur.getContext('2d'),[v],true);
   const A=a.getImageData(0,0,W,H).data,B=cur.getContext('2d').getImageData(0,0,W,H).data,dif=document.createElement('canvas');dif.width=W;dif.height=H;const dd=dif.getContext('2d'),img=dd.createImageData(W,H);let n=0,tinta=0;
   for(let j=0;j<A.length;j+=4){const d=Math.max(...[0,1,2,3].map(k=>Math.abs(A[j+k]-B[j+k])));if(B[j+3])tinta++;if(d>3){n++;img.data[j]=230;img.data[j+3]=255;}}dd.putImageData(img,0,0);
   const lam=document.createElement('canvas');lam.width=W;lam.height=H*3;const L=lam.getContext('2d');L.fillStyle='#fff';L.fillRect(0,0,W,H*3);L.drawImage(seg,0,0);L.drawImage(cur,0,H);L.drawImage(dif,0,2*H);
   window.__lamina=lam.toDataURL('image/png');return {pxDistintos:n,pxTinta:tinta,pct:+(n/tinta*100).toFixed(1)}})()`);
 await png('origen-segmentos-curvas.png','window.__lamina');check('F2 origen identificado: segmentos (pintor) frente a curvas por puntos medios (Gartic) difieren en el borde del trazo; desde ahora la capa muestra siempre las curvas',origen.pxDistintos>0,origen);evid.origen=origen;
 await png('capas-compuesto.png',"(()=>{const cs=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')&&c.style.display!=='none').sort((a,b)=>a.style.zIndex-b.style.zIndex),o=document.createElement('canvas');o.width=cs[0].width;o.height=cs[0].height;const x=o.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,o.width,o.height);for(const c of cs)x.drawImage(c,0,0);return o.toDataURL('image/png')})()");

 // ═══ 3. Persistencia ═══
 const guardado=await I("new Promise(r=>chrome.storage.local.get(null,d=>r(d)))");// EXP18: el borrador se guarda como texto JSON; se analiza como objeto (si no, las comillas escapadas ocultarían "sid" al patrón).
 if(typeof guardado['gltCapas:borrador']==='string')guardado['gltCapas:borrador']=JSON.parse(guardado['gltCapas:borrador']);const txt=JSON.stringify({b:guardado['gltCapas:borrador'],r:guardado['gltCapas:refs'],a:guardado.gltCapas});
 check('P1 borrador guardado sin datos sensibles (sin token, cookie, password, oauth, sid, url de socket ni código de sala)',!!guardado['gltCapas:borrador']&&!/token|cookie|password|oauth|"sid"|wss?:|socket\.io|sessionid/i.test(txt),{bytes:txt.length,claves:Object.keys(guardado['gltCapas:borrador']||{})});
 const imp=async obj=>I(`(async()=>{const inp=document.querySelector('#glt-capas input[type=file]');const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(JSON.stringify(obj))}],'p.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,500));return [...document.querySelectorAll('#glt-capas button')].some(b=>/Usar importado/.test(b.textContent))})()`);
 const bor=guardado['gltCapas:borrador'];
 const okBueno=await imp(bor);const mal1=JSON.parse(JSON.stringify(bor));mal1.documento.capas[0].historial[0].v[3]+=1;const okManip=await imp(mal1);
 const mal2=JSON.parse(JSON.stringify(bor));delete mal2.documento;const okIncomp=await imp(mal2);const mal3={...bor,formato:99};const okForm=await imp(mal3);
 check('P2 importación: válido aceptado; manipulado (1 coordenada), incompleto o de otro formato rechazados',okBueno&&!okManip&&!okIncomp&&!okForm,{okBueno,okManip,okIncomp,okForm});
 await I("new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':{schema:'glt-capas-proyecto-v1',formato:1,turno:9,integridad:'0000'}},()=>r(true)))");await page.reload();await sleep(1500);await fresh();await until(async()=>(await dom()).lienzos>=2,6000);await sleep(400);
 const danado=await I("[...document.querySelectorAll('#glt-capas small')].some(s=>/Borrador guardado ignorado/.test(s.textContent))");const p3=await proyecto();
 check('P3 borrador incompleto o dañado en el almacenamiento: se ignora con aviso, no se carga y no rompe',danado&&p3.documento.capas.length===1&&p3.documento.capas[0].historial.length===0,{danado});

 // ═══ 4. Panel y temas ═══
 const colores=()=>I("(()=>{const w=document.getElementById('glt-capas'),c=s=>getComputedStyle(w.querySelector(s)||w);return {bg:getComputedStyle(w).backgroundColor,texto:getComputedStyle(w).color,cab:c('.glt-v-cab').backgroundColor,fila:c('.glt-capas-fila:not(.activa)').backgroundColor,boton:c('.glt-capas-ico').backgroundColor}})()");
 const tema=async t=>{await I(`(()=>{const r=document.getElementById('glt-root');r.dataset.gltTheme=${JSON.stringify(t)};for(const k of ['bg','surface','bar','accent','accent-text','edge','text','muted','canvas','tile'])r.style.removeProperty('--glt-'+k);window.GLTCore.ui.syncTheme();return true})()`);await sleep(100);return colores();};
 await boton('^Nueva capa$');await sleep(200);
 const tLight=await tema('light'),tNight=await tema('night'),tGartic=await tema('gartic');
 await I("(()=>{const r=document.getElementById('glt-root');r.dataset.gltTheme='custom';r.style.setProperty('--glt-bg','rgb(10, 20, 30)');r.style.setProperty('--glt-text','rgb(250, 240, 230)');r.style.setProperty('--glt-tile','rgb(40, 50, 60)');r.style.setProperty('--glt-bar','rgb(70, 80, 90)');r.style.setProperty('--glt-surface','rgb(100, 110, 120)');window.GLTCore.ui.syncTheme();return true})()");await sleep(100);const tCustom=await colores();await tema('gartic');
 check('T1 temas: claro (#f7eddf), noche, clásico y personalizado se aplican a ventana, cabecera, filas y botones',tLight.bg==='rgb(247, 237, 223)'&&tNight.bg!==tLight.bg&&tGartic.bg!==tNight.bg&&tCustom.bg==='rgb(10, 20, 30)'&&tCustom.texto==='rgb(250, 240, 230)'&&tCustom.fila==='rgb(40, 50, 60)'&&tCustom.cab==='rgb(70, 80, 90)'&&tCustom.boton==='rgb(100, 110, 120)',{tLight,tNight,tCustom});
 const solapes=()=>I("(()=>{const w=document.getElementById('glt-capas').getBoundingClientRect(),cruza=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;const nat=[...document.querySelectorAll('.tools,.colors,.options,.content-button')].filter(e=>!e.closest('#glt-root')&&e.getClientRects().length);const host=window.__a.host.getBoundingClientRect();return {panel:[Math.round(w.left),Math.round(w.top),Math.round(w.width)],vista:[innerWidth,innerHeight],nativos:nat.filter(e=>cruza(w,e.getBoundingClientRect())).map(e=>e.className),lienzo:cruza(w,host),modo:document.getElementById('glt-capas').dataset.modo||null,tapado:Math.round(100*Math.max(0,Math.min(w.right,host.right)-Math.max(w.left,host.left))*Math.max(0,Math.min(w.bottom,host.bottom)-Math.max(w.top,host.top))/(host.width*host.height)*10)/10,dentro:w.left>=0&&w.right<=innerWidth+1}})()");
 const tam=[];for(const [w,h] of [[1920,1080],[1280,800],[1024,700],[800,600]]){await page.cdp.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await sleep(500);tam.push({w,h,...await solapes()});}
 await page.cdp.send('Emulation.clearDeviceMetricsOverride');await sleep(400);evid.tamanos=tam;
 check('T2 tamaños de ventana: el panel queda dentro de la vista y no tapa controles nativos; el panel nunca tapa el lienzo por sí solo: compacta o minimiza (la pastilla, < 2 % si no hay hueco)',tam.every(t=>t.dentro&&t.nativos.length===0&&(!t.lienzo||t.modo==='min'&&t.tapado<2)),tam.map(t=>`${t.w}×${t.h} ${t.modo}: nativos ${t.nativos.length}, lienzo ${t.lienzo?'tapado '+t.tapado+' %':'libre'}`));
 // Maqueta como la de Gartic real (medida en la partida real): columna de herramientas a la derecha del lienzo y colores a la izquierda.
 await page.cdp.send('Emulation.setDeviceMetricsOverride',{width:1920,height:900,deviceScaleFactor:1,mobile:false});await sleep(300);
 await page.main("(()=>{const h=document.querySelector('.drawingContainer').getBoundingClientRect();const t=document.querySelector('.tools');Object.assign(t.style,{position:'fixed',left:(h.right+150)+'px',top:'100px',width:'140px',height:'650px'});const c=document.querySelector('.colors');Object.assign(c.style,{position:'fixed',left:Math.max(0,h.left-150)+'px',top:'230px',width:'140px',height:'420px'});return true})()");
 await I("window.dispatchEvent(new Event('resize'));true");await sleep(1300);const real=await solapes();evid.maquetaReal=real;
 check('T2b maqueta como la real (herramientas a la derecha, colores a la izquierda): el panel no tapa controles nativos ni el lienzo',real.dentro&&real.nativos.length===0&&!real.lienzo,real);
 await page.main("(()=>{for(const s of ['.tools','.colors'])document.querySelector(s).removeAttribute('style');return true})()");await page.cdp.send('Emulation.clearDeviceMetricsOverride');await sleep(400);
 const cab=await I("(()=>{const r=document.querySelector('#glt-capas .glt-v-titulo').getBoundingClientRect();return [r.left+5,r.top+5]})()");
 await M({type:'mouseMoved',x:cab[0],y:cab[1]});await M({type:'mousePressed',x:cab[0],y:cab[1],button:'left',buttons:1,clickCount:1});await M({type:'mouseMoved',x:cab[0]+60,y:cab[1]+40,button:'left',buttons:1});await M({type:'mouseReleased',x:cab[0]+60,y:cab[1]+40,button:'left',buttons:0,clickCount:1});await sleep(300);
 const pos1=await I("[parseInt(document.getElementById('glt-capas').style.left),parseInt(document.getElementById('glt-capas').style.top)]");await setCapas(false);await sleep(300);await setCapas(true);await until(async()=>(await dom()).lienzos>=2,6000);
 const pos2=await I("[parseInt(document.getElementById('glt-capas').style.left),parseInt(document.getElementById('glt-capas').style.top)]");
 check('T3 panel arrastrable y la posición se recuerda al volver a montarlo; una sola ventana',Math.abs(pos1[0]-(cab[0]-5)-60)<200&&JSON.stringify(pos1)===JSON.stringify(pos2)&&(await dom()).ventanas===1,{pos1,pos2});
 evid.erroresPagina=page.errors.slice(0,10);check('sin excepciones de página',!page.errors.some(e=>/capas|GLTCapas|nucleo/i.test(e)),page.errors.slice(0,3));
}catch(e){check('ejecución',false,{error:String(e.message||e).slice(0,400)});}
finally{try{page?.close();}catch{}try{await chrome?.close();}catch{}try{game.close();}catch{}}
const ok=rows.filter(r=>r.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,ok,total:rows.length,rows,evid,ms:Date.now()-started},null,1));
console.log(`${ok}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s) · evidencias en ${evDir}`);process.exitCode=ok===rows.length?0:1;
