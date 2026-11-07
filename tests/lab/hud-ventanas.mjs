// HUD y gestor de ventanas de Core (GLTCore.windows) con el panel de capas: colocación sin tapar el lienzo en las resoluciones
// obligatorias (maqueta calibrada con los rectángulos medidos en Gartic real), controles nativos accesibles, apilamiento, zoom del
// navegador, posición manual respetada, recuperación fuera de pantalla, críticos, diálogos, minimizar y restaurar, limpieza y 0 tramas.
// Extensión real + Gartic falso, solo loopback, presupuesto de 240 s. Funciona también con el panel anterior (--glt de otra rama)
// para medir el «antes». node tests/lab/hud-ventanas.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/hud-ventanas.json')),evDir=path.join(path.dirname(output),'hud-ventanas-evidencias');
fs.mkdirSync(evDir,{recursive:true});
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-hud-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.').replace("'Network.enable',","'Network.enable', 'Emulation.setDeviceMetricsOverride', 'Emulation.clearDeviceMetricsOverride',");
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now(),evid={glt};let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence??{}).slice(0,400));};
const frameTxt=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
// Maqueta de Gartic real ajustada a las medidas reales (1920×889, 1366×768, 1280×800, 1024×700): escala s, lienzo de 879·s × 492·s,
// colores a la izquierda, opciones debajo, cronómetro y columna de herramientas a la derecha, «Listo» bajo las herramientas.
const MAQUETA=`((w,h)=>{const s=Math.min(h/889,(w-180)/1333),cw=879*s,ch=cw*400/715,L=w/2-345*s,Tp=(h-ch)/2+8,R=L+cw,cl=(a,b)=>Math.max(2,Math.min(a,b));
 const fija=(e,x0,y0,x1,y1)=>{if(!e)return;x1=Math.min(x1,w-2);Object.assign(e.style,{position:'fixed',left:cl(x0,w)+'px',top:cl(y0,h)+'px',width:Math.max(10,x1-cl(x0,w))+'px',height:Math.max(10,y1-cl(y0,h))+'px',margin:'0',boxSizing:'border-box'});};
 const dc=document.querySelector('.drawingContainer');fija(dc,L,Tp,R,Tp+ch);for(const c of dc.querySelectorAll('canvas'))Object.assign(c.style,{width:'100%',height:'100%'});
 fija(document.querySelector('.colors'),L-156*s,Tp+31*s,L-10*s,Tp+444*s);fija(document.querySelector('.options'),L-10*s,Tp+542*s,L+645*s,Tp+616*s);
 let t=document.querySelector('.draw .time');if(!t){t=document.createElement('div');t.className='time';t.textContent='0:59';document.querySelector('.draw').append(t);}fija(t,R+128*s,Tp-144*s,R+198*s,Tp-75*s);
 fija(document.querySelector('.tools'),R+218*s,Tp-102*s,R+363*s,Tp+500*s);fija(document.querySelector('.draw>.content-button:not(.glt-ready)'),R+218*s,Tp+530*s,R+363*s,Tp+600*s);
 for(const e of document.querySelectorAll('.tools,.colors,.options,.time,.content-button'))e.style.background='rgba(120,90,200,.35)';return true;})`;
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>240000)throw Error('presupuesto de 240 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const feat=()=>I("if(!window.__hudT){window.__hudT=true;window.GLTNativeCanvas.registerFeature({id:'hud-test',mount(a){window.__a=a;return null;}});}true");
 const estado=st=>{for(const c of game.conns)c.write(frameTxt('42[2,11,'+JSON.stringify(st)+']'));};
 const fresh=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}
  await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);estado({screen:5,turnNum:round,draw:[]});await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(600);await feat();await sleep(200);};
 const setCapas=v=>I(`new Promise(res=>chrome.storage.local.set({gltCapas:{activo:${v}}},()=>{window.GLTNativeCanvas.remountFeatures();res(true)}))`);
 const vista=async(w,h,dsf=1)=>{await page.cdp.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:dsf,mobile:false});await sleep(150);await page.main(MAQUETA+`(${w},${h})`);
  await I("window.dispatchEvent(new Event('resize'));true");await sleep(1400);};
 // Medida con rectángulos reales: panel, lienzo (host de GLT), controles nativos, tapado del lienzo y qué elemento recibe el clic.
 const medir=()=>I(`(()=>{const p=document.getElementById('glt-capas');if(!p)return null;const w=p.getBoundingClientRect(),cruza=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
  const inter=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  const lz=document.querySelector('.drawingContainer').getBoundingClientRect(),glt='#glt-capa-ventanas,#glt-root,#glt-native-canvas,#glt-capas';
  const nat=[...document.querySelectorAll('.tools,.colors,.options,.content-button,.time')].filter(e=>!e.closest('#glt-root')&&!e.classList.contains('glt-ready')&&e.getClientRects().length);
  const accesibles=nat.map(e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,t=document.elementFromPoint(x,y);return {c:e.className,ok:!!t&&!t.closest(glt)};});
  const cx=w.left+Math.min(w.width/2,60),cy=w.top+Math.min(w.height/2,14),arriba=document.elementFromPoint(cx,cy);
  return {panel:[Math.round(w.left),Math.round(w.top),Math.round(w.width),Math.round(w.height)],modo:p.dataset.modo||'antiguo',vista:[innerWidth,innerHeight],lienzo:[Math.round(lz.left),Math.round(lz.top),Math.round(lz.width),Math.round(lz.height)],
   tapadoPct:Math.round(1000*inter(w,lz)/(lz.width*lz.height))/10,criticos:nat.filter(e=>cruza(w,e.getBoundingClientRect())).map(e=>e.className),
   nativosAccesibles:accesibles.filter(a=>!a.ok).map(a=>a.c),panelArriba:!!arriba&&!!arriba.closest('#glt-capas'),regiones:window.GLTCore?.windows?.regions?.().filter(g=>g.critical).map(g=>g.rect),ids:[...new Set((window.GLTCore?.windows?.regions?.()||[]).filter(g=>!g.id.startsWith('heredada:')&&!g.id.startsWith('ventana:')).map(g=>g.id+(g.critical?'*':'')+(g.transitoria?'~':'')))],grosorOpacidad:(window.GLTCore?.windows?.regions?.()||[]).filter(g=>/^lienzo:(grosor|opacidad)$/.test(g.id)).filter(g=>cruza(w,{left:g.rect[0],top:g.rect[1],right:g.rect[0]+g.rect[2],bottom:g.rect[1]+g.rect[3]})).map(g=>g.id),dentro:w.left>=0&&w.top>=0&&w.right<=innerWidth+1&&w.bottom<=innerHeight+1}})()`);
 const foto=async n=>{try{const {data}=await page.cdp.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(evDir,n),Buffer.from(data,'base64'));}catch{}};
 const listeners=async()=>{let n=0;for(const e of ['document','window']){const {result}=await page.cdp.send('Runtime.evaluate',{expression:e});const r=await page.cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId});n+=r.listeners.length;}return n;};
 const nuevo=await I("!!window.GLTCore?.windows");evid.gestor=nuevo;
 const coords=()=>I("(()=>{const a=window.__a,s=a.surface,r=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(x=>Math.round(x*100)/100)};return JSON.stringify({W:a.W,H:a.H,sw:s.width,sh:s.height,st:[s.style.transform,s.style.left,s.style.top,s.style.width,s.style.height],host:r(a.host),stage:r(a.stage),surf:r(s)})})()");
 // Movimientos del panel durante ms (cambios de style o de modo): debe ser 0 si nada cambia.
 const quieto=ms=>I(`new Promise(res=>{const p=document.getElementById('glt-capas');let n=0;const o=new MutationObserver(m=>{n+=m.length;});o.observe(p,{attributes:true,attributeFilter:['style','data-modo','data-compacto','data-min']});setTimeout(()=>{o.disconnect();res(n)},${ms});})`);
 await sleep(1200);await fresh();await vista(1920,1080);const lBase=await listeners();const f0=frames().length;const c0=await coords();
 await setCapas(true);await until(()=>I("document.querySelectorAll('canvas.glt-capas-lienzo').length>=2"),6000);await sleep(800);const c1=await coords();

 // ═══ 1. Resoluciones obligatorias y zoom del navegador (CSS px = pantalla / zoom) ═══
 const RES=[[1920,1080],[1600,900],[1366,768],[1280,720],[1024,768],[1536,864,1.25,'1920×1080 al 125 %'],[1280,720,1.5,'1920×1080 al 150 %'],[1093,615,1.25,'1366×768 al 125 %']];const res=[];
 for(const [w,h,dsf=1,etq=`${w}×${h}`] of RES){await vista(w,h,dsf);const m=await medir();res.push({etq,...m});await foto(`${nuevo?'despues':'antes'}-${etq.replace(/[^0-9a-z]+/gi,'_')}.png`);}
 evid.resoluciones=res;
 for(const r of res)console.log(`   ${r.etq.padEnd(20)} ${String(r.modo).padEnd(9)} panel ${JSON.stringify(r.panel)} lienzo tapado ${r.tapadoPct} % · críticos ${r.criticos.length} · nativos no accesibles ${r.nativosAccesibles.length}`);
 check('R1 resoluciones: el panel completo o compacto nunca tapa el lienzo por sí solo; la pastilla minimizada, solo si no hay hueco y < 2 %',res.every(r=>r.tapadoPct===0||r.modo==='min'&&r.tapadoPct<2),res.map(r=>`${r.etq}: ${r.modo} ${r.tapadoPct} %`));
 check('R2 resoluciones: no tapa controles críticos, queda dentro de la vista y todos los nativos reciben el clic',res.every(r=>r.criticos.length===0&&r.dentro&&r.nativosAccesibles.length===0),res.filter(r=>r.criticos.length||!r.dentro||r.nativosAccesibles.length));
 check('R3 apilamiento: el panel queda por encima del lienzo de GLT y de la página en todas las resoluciones',res.every(r=>r.panelArriba),res.filter(r=>!r.panelArriba).map(r=>r.etq));
 if(nuevo&&res[0].ids)check('R5 regiones de grosor y opacidad registradas como críticas y nunca tapadas por el panel',res.every(r=>r.ids.includes('lienzo:grosor*')&&r.ids.includes('lienzo:opacidad*')&&r.grosorOpacidad.length===0),res.map(r=>`${r.etq}: ${r.ids.join(' ')} · tapa ${r.grosorOpacidad.join(',')||'nada'}`));
 check('R4 0 tramas mientras se monta y se recoloca el panel de capas',frames().length===f0,{tramas:frames().length-f0});
 if(!nuevo){evid.nota='Panel anterior (sin GLTCore.windows): solo se miden las resoluciones';throw Object.assign(Error('fin-antes'),{fin:true});}

 // ═══ 2. Gestor de ventanas: manual, fuera de pantalla, críticos, diálogos, minimizar, foco, limpieza ═══
 await vista(1920,1080);const cab=()=>I("(()=>{const r=document.querySelector('#glt-capas .glt-v-titulo').getBoundingClientRect();return [r.left+8,r.top+r.height/2]})()");
 const arrastrar=async(dx,dy,abs)=>{const [x,y]=await cab();const [tx,ty]=abs?[abs[0],abs[1]]:[x+dx,y+dy];await M({type:'mouseMoved',x,y});await M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
  for(let k=1;k<=6;k++)await M({type:'mouseMoved',x:x+(tx-x)*k/6,y:y+(ty-y)*k/6,button:'left',buttons:1});await M({type:'mouseReleased',x:tx,y:ty,button:'left',buttons:0,clickCount:1});await sleep(300);};
 const lz=(await medir()).lienzo;let f1=frames().length;
 await arrastrar(0,0,[lz[0]+lz[2]/2,lz[1]+lz[3]/2]);const sobre=await medir();await sleep(2300);const sigue=await medir();
 check('W1 el usuario puede arrastrarlo encima del lienzo: se respeta (no se recoloca), queda por encima y arrastrar no dibuja',sobre.tapadoPct>0&&JSON.stringify(sobre.panel)===JSON.stringify(sigue.panel)&&sigue.panelArriba&&frames().length===f1&&(await I("window.GLTCapas.proyecto.documento.capas.every(c=>c.historial.length===0)")),{sobre:sobre.panel,sigue:sigue.panel,tramas:frames().length-f1});
 await vista(1600,900);const trasRes=await medir();
 // Se mantiene; o, si en la vista nueva la posición manual taparía un control crítico, se aparta lo mínimo (misma x) y deja de taparlo.
 const tapariaCritico=await I(`(()=>{const p=${JSON.stringify(sigue.panel)},r={left:p[0],top:p[1],right:p[0]+p[2],bottom:p[1]+${trasRes.panel[3]}};return window.GLTCore.windows.regions().filter(g=>g.critical).some(g=>r.left<g.rect[0]+g.rect[2]&&g.rect[0]<r.right&&r.top<g.rect[1]+g.rect[3]&&g.rect[1]<r.bottom)})()`);
 const igualPos=JSON.stringify(trasRes.panel.slice(0,2))===JSON.stringify(sigue.panel.slice(0,2));
 check('W2 cambio de resolución con posición manual: se mantiene, salvo que tapara un control crítico (entonces se aparta lo mínimo)',igualPos||(tapariaCritico&&trasRes.panel[0]===sigue.panel[0]&&trasRes.criticos.length===0&&Math.abs(trasRes.panel[1]-sigue.panel[1])<=trasRes.panel[3]),{antes:sigue.panel,despues:trasRes.panel,tapariaCritico});
 await arrastrar(0,0,[1590,450]);await vista(1024,768);const fuera=await medir();
 check('W3 posición manual que queda fuera de la vista al encoger: se recupera dentro y sin tapar críticos',fuera.dentro&&fuera.criticos.length===0,fuera);
 await vista(1920,1080);const tools=await I("(()=>{const r=document.querySelector('.tools').getBoundingClientRect();return [r.left+r.width/2,r.top+40]})()");await arrastrar(0,0,tools);await sleep(1300);const crit=await medir();
 check('W4 soltarlo encima de un control crítico (herramientas): se aparta lo mínimo y el control sigue accesible',crit.criticos.length===0&&crit.nativosAccesibles.length===0,crit);
 // Diálogo de la página (fuera de GLT): las ventanas ceden (translúcidas y sin eventos) y se recuperan al cerrarlo.
 await page.main("(()=>{const d=document.createElement('div');d.id='dlg-prueba';d.setAttribute('role','dialog');d.textContent='¿Seguro?';Object.assign(d.style,{position:'fixed',left:'40%',top:'40%',padding:'20px',background:'#fff',zIndex:10});document.body.append(d);return true})()");await sleep(200);
 const conDlg=await I("({capa:document.getElementById('glt-capa-ventanas')?.hasAttribute('data-dialogo'),pe:getComputedStyle(document.getElementById('glt-capas')).pointerEvents})");
 await page.main("document.getElementById('dlg-prueba').remove();true");await sleep(200);const sinDlg=await I("({capa:document.getElementById('glt-capa-ventanas')?.hasAttribute('data-dialogo'),pe:getComputedStyle(document.getElementById('glt-capas')).pointerEvents})");
 check('W5 diálogo de Gartic abierto: las ventanas de GLT ceden (sin eventos) y vuelven al cerrarlo',conDlg.capa===true&&conDlg.pe==='none'&&sinDlg.capa===false&&sinDlg.pe==='auto',{conDlg,sinDlg});
 {const p=(await medir()).panel,cx=p[0]+p[2]/2,cy=p[1]+p[3]/2;
  await page.main(`(()=>{const d=document.createElement('div');d.id='dlg-b';d.setAttribute('role','dialog');d.textContent='Diálogo';Object.assign(d.style,{position:'fixed',left:'${cx-60}px',top:'${cy-30}px',width:'120px',height:'60px',background:'#fff',zIndex:10});document.body.append(d);return true})()`);await sleep(250);
  const sobre=await page.main(`document.elementFromPoint(${cx},${cy})?.id||null`);await page.main("document.getElementById('dlg-b').remove();true");await sleep(250);
  check('W5b con una ventana de GLT encima de un diálogo de la página, el clic llega al diálogo',sobre==='dlg-b',{sobre,panel:p});}
 await I("[...document.querySelectorAll('#glt-capas .glt-v-cab button')].find(b=>b.title==='Minimizar').click();true");await sleep(300);const min=await medir();
 await I("[...document.querySelectorAll('#glt-capas .glt-v-cab button')].find(b=>b.title==='Restaurar').click();true");await sleep(300);const rest=await medir();
 check('W6 minimizar (pastilla) y restaurar desde la propia ventana',min.modo==='min'&&min.panel[3]<=40&&rest.modo!=='min'&&rest.panel[3]>100,{min:min.panel,rest:[rest.modo,rest.panel]});
 const [hx,hy]=await cab();await M({type:'mouseMoved',x:hx,y:hy});for(const n of [1,2]){await M({type:'mousePressed',x:hx,y:hy,button:'left',buttons:1,clickCount:n});await M({type:'mouseReleased',x:hx,y:hy,button:'left',buttons:0,clickCount:n});}await sleep(400);const auto=await medir();
 check('W7 doble clic en la cabecera: vuelve a la colocación automática (fuera del lienzo)',auto.tapadoPct===0&&auto.criticos.length===0,auto);
 await vista(1366,768);const q1=await quieto(5000);await vista(1920,1080);
 const tr=await I("(()=>{const r=document.querySelector('.tools').getBoundingClientRect();return [r.left,r.top]})()"),pw=(await medir()).panel;
 await arrastrar(0,0,[tr[0]-pw[2]-12+8,tr[1]+40+((await cab())[1]-pw[1])]);await sleep(1200);const junto=await medir();const q2=await quieto(5000);const junto2=await medir();
 check('W16 las regiones no provocan movimiento continuo: 0 cambios en 5 s (automática a 1366×768; manual junto a las herramientas)',q1===0&&q2===0&&junto.criticos.length===0&&JSON.stringify(junto.panel)===JSON.stringify(junto2.panel),{q1,q2,junto:junto.panel});
 {const [hx2,hy2]=await cab();await M({type:'mouseMoved',x:hx2,y:hy2});for(const n of [1,2]){await M({type:'mousePressed',x:hx2,y:hy2,button:'left',buttons:1,clickCount:n});await M({type:'mouseReleased',x:hx2,y:hy2,button:'left',buttons:0,clickCount:n});}await sleep(400);}
 {const p0=(await medir()).panel;await I("window.GLTCore.ui.notice('prueba-hud','Aviso de prueba sin acción');true");await sleep(300);const q=await quieto(3000);const reg=await I("window.GLTCore.windows.regions().filter(g=>g.id==='core:avisos')");const p1=(await medir()).panel;
  await I("window.GLTCore.ui.notice('prueba-hud',null);true");await sleep(300);const fuera=await I("window.GLTCore.windows.regions().filter(g=>g.id==='core:avisos').length");
  check('W17 aviso sin acción: región core:avisos transitoria y no crítica; el panel automático no se mueve (0 cambios en 3 s) y la región se va con el aviso',reg.length===1&&reg[0].transitoria&&!reg[0].critical&&q===0&&JSON.stringify(p0)===JSON.stringify(p1)&&fuera===0,{reg,q,p0,p1,fuera});}
 {await I("window.GLTCore.ui.notice('prueba-hud2','Aviso con acción',{action:{label:'Aceptar',run:()=>{window.__avisoPulsado=true;}}});true");await sleep(300);
  const n=await I("(()=>{const r=document.getElementById('glt-notices').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");await arrastrar(0,0,[n[0],n[1]+((await cab())[1]-(await medir()).panel[1])]);await sleep(2200);
  const tras=await medir(),reg=await I("window.GLTCore.windows.regions().filter(g=>g.id==='core:avisos')"),boton=await I("(()=>{const b=document.querySelector('#glt-notices .glt-notice-action');const r=b.getBoundingClientRect();const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return t===b||b.contains(t)})()");
  await I("document.querySelector('#glt-notices .glt-notice-action').click();true");const pulsado=await I('!!window.__avisoPulsado');await I("window.GLTCore.ui.notice('prueba-hud2',null);true");
  check('W18 aviso con acción: la región pasa a crítica, el panel colocado encima se aparta y el botón recibe el clic',reg.length===1&&reg[0].critical&&boton&&pulsado,{reg,boton,pulsado,panel:tras.panel});
  {const [hx3,hy3]=await cab();await M({type:'mouseMoved',x:hx3,y:hy3});for(const k of [1,2]){await M({type:'mousePressed',x:hx3,y:hy3,button:'left',buttons:1,clickCount:k});await M({type:'mouseReleased',x:hx3,y:hy3,button:'left',buttons:0,clickCount:k});}await sleep(400);}}
 const lista=await I("window.GLTCore.windows.list()");check('W8 una sola ventana registrada, con dueño',lista.length===1&&lista[0].id==='capas'&&/Capas/.test(lista[0].owner),lista);
 // Tema: cambiar el de Core actualiza la ventana sin recargar.
 const bg=await I("(()=>{const r=document.getElementById('glt-root');r.dataset.gltTheme='light';window.GLTCore.ui.syncTheme();const a=getComputedStyle(document.getElementById('glt-capas')).backgroundColor;r.dataset.gltTheme='gartic';window.GLTCore.ui.syncTheme();return [a,getComputedStyle(document.getElementById('glt-capas')).backgroundColor]})()");
 check('W9 cambiar el tema de Core actualiza la ventana sin recargar',bg[0]!==bg[1],bg);
 // Reordenar arrastrando una fila: cambia el orden y no envía nada.
 await I("[...document.querySelectorAll('#glt-capas .glt-capas-barra button')].find(b=>b.title==='Nueva capa').click();true");await sleep(300);f1=frames().length;
 const orden0=await I("window.GLTCapas.proyecto.documento.capas.map(c=>c.nombre)");const filas=await I("[...document.querySelectorAll('#glt-capas .glt-capas-fila')].map(f=>{const r=f.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.height]})");
 {const [a,b]=[filas[0],filas[1]];await M({type:'mouseMoved',x:a[0],y:a[1]});await M({type:'mousePressed',x:a[0],y:a[1],button:'left',buttons:1,clickCount:1});for(let k=1;k<=6;k++)await M({type:'mouseMoved',x:a[0],y:a[1]+(b[1]-b[2]/3-a[1])*k/6,button:'left',buttons:1});
  await M({type:'mouseReleased',x:a[0],y:b[1]-b[2]/3,button:'left',buttons:0,clickCount:1});await sleep(400);}
 const orden1=await I("window.GLTCapas.proyecto.documento.capas.map(c=>c.nombre)");
 check('W10 reordenar arrastrando la fila: cambia el orden, 0 tramas y no dibuja',JSON.stringify(orden1)===JSON.stringify([...orden0].reverse())&&frames().length===f1,{orden0,orden1,tramas:frames().length-f1});
 {const c=await I("(()=>{const r=document.querySelector('canvas.glt-capas-lienzo[style*=\"pointer-events: auto\"]').getBoundingClientRect();return [r.left+r.width*.3,r.top+r.height/2,r.width*.4]})()");f1=frames().length;
  await M({type:'mouseMoved',x:c[0],y:c[1]});await M({type:'mousePressed',x:c[0],y:c[1],button:'left',buttons:1,clickCount:1});for(let k=1;k<=8;k++)await M({type:'mouseMoved',x:c[0]+c[2]*k/8,y:c[1],button:'left',buttons:1});
  await M({type:'mouseReleased',x:c[0]+c[2],y:c[1],button:'left',buttons:0,clickCount:1});await sleep(400);}
 const minis=await I("[...document.querySelectorAll('#glt-capas .glt-capas-mini canvas')].map(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n})");
 check('W11 miniaturas reales: una por capa y la de la capa dibujada con tinta; el trazo en capas no envía nada',minis.length===orden1.length&&minis.some(n=>n>0)&&frames().length===f1,{minis,tramas:frames().length-f1});
 await vista(1920,1080);const c2=await coords();
 check('W15 el gestor no altera las coordenadas del lienzo (tamaño interno, estilo de la superficie, anfitrión y escenario)',c0===c1&&c1===c2,{c0:JSON.parse(c0),iguales:[c0===c1,c1===c2],c2:c0===c2?null:JSON.parse(c2)});
 await foto('despues-panel-1920.png');
 // Limpieza: al apagar las capas no queda capa de ventanas, ventana ni listeners de más; al apagar Lienzo, tampoco.
 await setCapas(false);await sleep(500);const limpio=await I("({capa:!!document.getElementById('glt-capa-ventanas'),ventanas:document.querySelectorAll('.glt-v').length,lista:window.GLTCore.windows.list().length,regiones:window.GLTCore.windows.regions().filter(g=>g.id==='lienzo:superficie'||g.id==='gartic:controles').length})");const lFin=await listeners();
 check('W12 limpieza: sin capa de ventanas, ventanas, regiones del panel de capas ni listeners de más al apagar las capas',!limpio.capa&&limpio.ventanas===0&&limpio.lista===0&&limpio.regiones===0&&lFin===lBase,{limpio,lBase,lFin});
 for(let i=0;i<3;i++){await setCapas(true);await sleep(500);await setCapas(false);await sleep(300);}const lCic=await listeners(),dup=await I("document.querySelectorAll('#glt-capa-ventanas,.glt-v').length");
 check('W13 tres ciclos de montar y desmontar: sin ventanas duplicadas ni listeners acumulados',dup===0&&lCic===lBase,{dup,lBase,lCic});
 check('W14 0 tramas en toda la prueba del gestor',frames().length===f0,{tramas:frames().length-f0});
 // W19: al apagar Lienzo no queda ninguna región lienzo:* (grosor y opacidad se liberan con api.signal).
 {const antes=await I("window.GLTCore.windows.regions().filter(g=>g.id.startsWith('lienzo:')).map(g=>g.id)");await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open")||await lc()!=='ACTIVE',2000).catch(()=>{});
  await I("document.getElementById('glt-guard-confirm')?.click();true");await until(async()=>await lc()==='LOADED',8000).catch(()=>{});await sleep(400);const despues=await I("window.GLTCore.windows.regions().filter(g=>g.id.startsWith('lienzo:')).map(g=>g.id)");
  check('W19 al apagar Lienzo se liberan sus regiones (grosor y opacidad incluidas)',antes.includes('lienzo:grosor')&&antes.includes('lienzo:opacidad')&&despues.length===0,{antes,despues});}
 evid.erroresPagina=page.errors.slice(0,10);check('sin excepciones de página',!page.errors.some(e=>/capas|GLTCore|ventan|windows/i.test(e)),page.errors.slice(0,3));
}catch(e){if(!e.fin)check('ejecución',false,{error:String(e.message||e).slice(0,400)});}
finally{try{page?.close();}catch{}try{await chrome?.close();}catch{}try{game.close();}catch{}}
const ok=rows.filter(r=>r.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,ok,total:rows.length,rows,evid,ms:Date.now()-started},null,1));
console.log(`${ok}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s) · evidencias en ${evDir}`);process.exitCode=ok===rows.length?0:1;
