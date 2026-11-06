// Atajos de dibujo (F8, SIMULADO con teclas por CDP, también como las enviaría TourBox): duplicados exactos y equivalentes, reasignación
// explícita, modificadores, teclas reservadas por GLT/Gartic (incluida la distribución española, por keyCode), Core, Visor y navegador,
// teclas especiales, configuraciones antiguas, exportar/restaurar, persistencia tras recargar, cambio de partida, acciones nuevas y
// herramientas no disponibles en el modo «fillBlock». Extensión real + Gartic falso, solo loopback, presupuesto de 240 s.
// node tests/lab/atajos.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/atajos.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-cont-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fake=fake.replace('pending=parse(pending);});','pending=parse(pending);if(chunk[0]===0x88){sock.end(Buffer.from([0x88,0]));conns.delete(sock);}});').replace('turn: n => {','send: t => { for (const c of conns) c.write(frame(t)); }, turn: n => {').replace("window.__screen=r=>{","window.__drawFmt=(r,w,h)=>{const cw=Math.round(400*w/h);document.getElementById('app').innerHTML='';history.pushState({},'',r);document.getElementById('app').innerHTML=${JSON.stringify(DRAW)}.split('width=\"1516\" height=\"848\"').join('width=\"'+w+'\" height=\"'+h+'\"').split('width:715px;height:400px').join('width:'+cw+'px;height:400px');};window.__screen=r=>{");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
fake=fake.replace('b.length < 126 ? Buffer.from([0x81, b.length]) : Buffer.from([0x81, 126, b.length >> 8, b.length & 255])','b.length < 126 ? Buffer.from([0x81, b.length]) : b.length < 65536 ? Buffer.from([0x81, 126, b.length >> 8, b.length & 255]) : (()=>{const x=Buffer.alloc(10);x[0]=0x81;x[1]=127;x.writeBigUInt64BE(BigInt(b.length),2);return x;})()');fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now();let chrome,page,round=0;const perf={};const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence));};
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p),K=p=>page.cdp.send('Input.dispatchKeyEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>240000)throw Error('presupuesto de 240 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 const mounted=async()=>{await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(700);await I("if(!window.__contFeature){window.__contFeature=true;window.GLTNativeCanvas.registerFeature({id:'cont-test',mount(a){window.__a=a;return null;}});}true");await sleep(200);};
 const fresh=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}
  await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);game.turn(round);await mounted();};
 const off=async()=>{await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open")||await lc()!=='ACTIVE',2000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");await until(async()=>await lc()==='LOADED',8000);await sleep(200);};
 const on=async()=>{await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();await sleep(700);};
 const notices=()=>I("[...document.querySelectorAll('#glt-notices .glt-notice')].map(r=>r.dataset.key)");
 const center=()=>I("(()=>{const r=window.__a.surface.getBoundingClientRect();return [r.left,r.top,r.width/window.__a.surface.width]})()");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const queueEmpty=async()=>{await sleep(200);await until(()=>I('window.GLTStrokeProtocol.status().queued===0&&window.GLTCanvasProxy.delivery().pendiente===0'),16000);await sleep(150);};
 // Imagen de la superficie GLT (sin vista previa) y diferencia por bloques de 4×4 como en el laboratorio real.
 const img=()=>I("(()=>{const c=window.__a.activePainter.canvas,d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619);window.__imgs=window.__imgs||{};const k='i'+Object.keys(window.__imgs).length;window.__imgs[k]=d;return {k,hash:h>>>0,w:c.width,h:c.height}})()");
 const diff=(a,b)=>I(`(()=>{const x=window.__imgs['${a}'],y=window.__imgs['${b}'],W=window.__a.activePainter.canvas.width,H=window.__a.activePainter.canvas.height,n=4;let blocks=0,ink=0,px=0;for(let j=0;j+n<=H;j+=n)for(let i=0;i+n<=W;i+=n){const s=[0,0,0],t=[0,0,0];let lit=false;for(let q=j;q<j+n;q++)for(let p=i;p<i+n;p++){const k=(q*W+p)*4;for(let ch=0;ch<3;ch++){s[ch]+=x[k+ch];t[ch]+=y[k+ch];}if(x[k]<245||x[k+1]<245||x[k+2]<245||y[k]<245||y[k+1]<245||y[k+2]<245)lit=true;if(Math.max(Math.abs(x[k]-y[k]),Math.abs(x[k+1]-y[k+1]),Math.abs(x[k+2]-y[k+2]))>40)px++;}if(lit)ink++;if(Math.max(...s.map((v,ch)=>Math.abs(v-t[ch])/(n*n)))>40)blocks++;}return {blocks,ink,pct:ink?+(100*blocks/ink).toFixed(2):0,px}})()`);
 // Trazos en coordenadas del lienzo (1516×848) convertidas a pantalla.
 let G;const P=(x,y)=>[G[0]+x*G[2],G[1]+y*G[2]];
 const line=async(pts,{pen=false}={})=>{const q=pts.map(p=>P(...p)),ex=pen?{pointerType:'pen',force:.5}:{};await M({type:'mouseMoved',x:q[0][0],y:q[0][1],...ex});await M({type:'mousePressed',x:q[0][0],y:q[0][1],button:'left',buttons:1,clickCount:1,...ex});
  for(let i=1;i<q.length;i++){const[a,b]=[q[i-1],q[i]];for(let k=1;k<=6;k++)await M({type:'mouseMoved',x:a[0]+(b[0]-a[0])*k/6,y:a[1]+(b[1]-a[1])*k/6,button:'left',buttons:1,...ex});}await M({type:'mouseReleased',x:q.at(-1)[0],y:q.at(-1)[1],button:'left',buttons:0,clickCount:1,...ex});};
 const set=e=>I(`(()=>{const p=window.__a.activePainter;${e};return true})()`);
 await sleep(1400);
 // SIMULADO: el Gartic falso imita las capas nativas que describe el bundle (fondo opaco en la primera capa, dibujo con
 // borrador que quita alfa en la segunda) y envía el estado del turno con draw (heredado + marca [11,id]) y background.
 // Su renderizador es mínimo (pincel, borrador, línea, rectángulos, relleno): no es el de Gartic. Nada de esto es validación real.
 const PAINT=`window.__paint=(i,ops,{white=false,cut=false}={})=>{const c=document.querySelectorAll('.drawingContainer canvas')[i],x=c.getContext('2d');if(white){x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);}
  for(const v of ops){const t=v[0];x.save();x.lineCap=x.lineJoin='round';
   if(t===1||t===2){x.globalCompositeOperation=t===2&&cut?'destination-out':'source-over';x.globalAlpha=t===1?(v[2][2]??10)/10:1;x.strokeStyle=t===1?v[2][0]:'#ffffff';x.lineWidth=t===1?v[2][1]:v[2];
    const p=[[v[3],v[4]]];for(let k=5;k+1<v.length;k+=2){const q=p[p.length-1];p.push([q[0]+v[k],q[1]+v[k+1]]);}
    x.beginPath();x.moveTo(p[0][0],p[0][1]);for(let k=1;k<p.length;k++){const a=p[k-1],b=p[k];x.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);}const z=p[p.length-1];x.lineTo(z[0],z[1]);x.stroke();}
   else if(t===4||t===6){x.strokeStyle=x.fillStyle=v[2][0];x.lineWidth=v[2][1];x.globalAlpha=(v[2][2]??10)/10;const [a,b,e,d]=v.slice(3,7);x.beginPath();x.rect(Math.min(a,e),Math.min(b,d),Math.abs(e-a),Math.abs(d-b));t===6?x.fill():x.stroke();}
   else if(t===3){x.strokeStyle=v[2][0];x.lineWidth=v[2][1];x.globalAlpha=(v[2][2]??10)/10;x.beginPath();x.moveTo(v[3],v[4]);x.lineTo(v[5],v[6]);x.stroke();}
   else if(t===8){x.fillStyle=v[2][0];x.globalAlpha=(v[2][1]??10)/10;x.beginPath();for(let k=3;k+3<v.length;k+=5)x.rect(v[k],v[k+1],v[k+2],v[k+3]);x.fill();}
   x.restore();}};true`;
 // Como en Gartic real, la ruta /draw?N lleva turnNum+1.
 let turnNo=0;
 const roundBg=async({background=[],inherited=null,extra=[],lists=true,fmt=null}={})=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}
  const n=++round;await page.main(fmt?`window.__drawFmt('/es/draw?${n+1}',${fmt[0]},${fmt[1]})`:`window.__draw('/es/draw?${n+1}')`);await sleep(250);await page.main(PAINT);
  const st={screen:5,turnNum:n};if(lists&&inherited)st.draw=[...inherited,[11,900+n],...extra];if(lists&&background.length)st.background=background;game.send('42'+JSON.stringify([2,11,st]));
  if(background.length)await page.main(`window.__paint(0,${JSON.stringify(background)},{white:true})`);if(inherited)await page.main(`window.__paint(1,${JSON.stringify([...inherited,...extra])},{cut:true})`);
  turnNo=n;await mounted();await sleep(700);G=await center();};
 // Trazo nativo: el cliente falso lo envía por su socket (GLT lo registra como nativo) y lo pinta en su capa de dibujo.
 const nat=v=>page.main(`ws.send('42'+JSON.stringify([2,7,{t:${turnNo},d:1,v:${JSON.stringify(v)}}]));window.__paint(1,[${JSON.stringify(v)}],{cut:true})`);
 const px=(k,x,y)=>I(`(()=>{const d=window.__imgs['${k}'],W=window.__a.activePainter.canvas.width,i=(${Math.round(y)}*W+${Math.round(x)})*4;return [d[i],d[i+1],d[i+2]]})()`);
 const near=(a,b,t=12)=>a.every((v,i)=>Math.abs(v-b[i])<=t);
 const imports=()=>I('window.GLTNativeCanvas.diagnostics().imports');
 const BG=[[6,201,['#ffe08a',1,10],0,0,1516,300],[1,202,['#3366ff',30,10],100,420,200,0,200,40],[4,203,['#aa0000',10,10],900,450,1300,700],[3,204,['#006600',8,10],50,800,1400,780],[8,205,['#88ddff',10],1000,80,200,100,0],[2,206,40,100,150,300,0]];
 // Caché de la reconstrucción (medición + comprobaciones). Registro grande con trazos nativos enviados por el cliente falso con Lienzo
 // desactivado; reposo con Lienzo activo y sin historial: cuántas veces se repinta y cuánto bloquea el hilo (tareas largas >50 ms).
 await I("window.__lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push(Math.round(e.duration));}).observe({type:'longtask'});true");
 const idle=async ms=>{const a=await imports();await I('window.__lt.length=0;true');await sleep(ms);const b=await imports();const lt=await I('window.__lt.slice()');return {importaciones:b.count-a.count,tareasLargas:lt.length,msBloqueado:lt.reduce((s,x)=>s+x,0)};};
 const heavy=n=>page.main(`(()=>{for(let i=0;i<${n};i++){const v=[1,1000+i,['#'+((i*7919)%0xffffff).toString(16).padStart(6,'0'),8+(i%4)*6,10],100+(i*37)%1300,100+(i*53)%650];for(let k=0;k<40;k++)v.push(((k*13+i)%9)-4,((k*7+i)%9)-4);ws.send('42'+JSON.stringify([2,7,{t:${turnNo},d:1,v}]));}return true})()`);
 const noState=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}
  const n=++round;await page.main(`window.__draw('/es/draw?${n+1}')`);await sleep(250);await page.main(PAINT);turnNo=n;await mounted();await sleep(700);G=await center();};
 const gltLine=async(y,a=1)=>{await set(`p.setTool('brush');p.setColor('#0050cd');p.setSize(24);p.setOpacity(${a})`);await line([[200,y],[1200,y+40]]);await queueEmpty();};
 const MOD={Alt:1,Ctrl:2,Meta:4,Shift:8};
 const keyEv=async(code,key,keyCode,mods=[])=>{const modifiers=mods.reduce((a,m)=>a|MOD[m],0);await K({type:'rawKeyDown',code,key,windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode,modifiers});await K({type:'keyUp',code,key,windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode,modifiers});await sleep(150);};
 const status=()=>I("document.querySelector('.glt-canvas-shortcuts-status')?.textContent||''");
 const binds=()=>I('({...window.GLTCanvasShortcutBindings})');
 const field=a=>`document.querySelector('.glt-canvas-shortcuts-addon [data-action="${a}"]')`;
 // Los campos viven en Ajustes de Core → Lienzo (como al pulsar ⚙): se abre esa sección y se espera a que el campo sea visible.
 const openSettings=()=>I("window.GLTCore?.events.dispatchEvent(new CustomEvent('glt:open-canvas-settings'));true");
 const ready=async()=>{await until(()=>I(`!!${field('brush')}`),8000);await openSettings();await until(()=>I(`!!${field('brush')}?.getClientRects().length`),8000);};
 const cap=async(action,code,key,keyCode,mods=[])=>{await openSettings();// En versiones sin la acción (control) el campo no existe: cuenta como fallo, sin abortar.
  if(!await I(`!!${field(action)}`))return {st:'(sin campo «'+action+'» en esta versión)',b:await binds(),shown:''};
  await I(`${field(action)}.scrollIntoView({block:'center'});${field(action)}.focus();true`);await sleep(80);await keyEv(code,key,keyCode,mods);const st=await status(),b=await binds(),shown=await I(`${field(action)}.value`);await I(`${field(action)}.blur();true`);await sleep(60);return {st,b,shown};};
 const capSynthetic=async(action,code,key,mods=[])=>{await openSettings();if(!await I(`!!${field(action)}`))return {st:'(sin campo)',b:await binds()};await I(`(()=>{const f=${field(action)};f.focus();f.dispatchEvent(new KeyboardEvent('keydown',{code:'${code}',key:'${key}',ctrlKey:${mods.includes('Ctrl')},shiftKey:${mods.includes('Shift')},altKey:${mods.includes('Alt')},bubbles:true,cancelable:true}));return true})()`);await sleep(120);const st=await status(),b=await binds();await I(`${field(action)}.blur();true`);return {st,b};};
 const conflictRow=a=>I(`(()=>{const r=${field(a)}?.closest('.glt-shortcut-row');return {conflicto:!!r?.classList.contains('glt-shortcut-conflict'),nota:r?.querySelector('.glt-shortcut-note')?.textContent||''}})()`);
 const resetAll=async()=>{await I("[...document.querySelectorAll('.glt-canvas-shortcuts-addon button')].find(b=>b.textContent==='Restablecer').click();true");await sleep(150);};
 const ST=()=>I('(()=>{const p=window.__a.activePainter;return {tool:p.tool,shape:p.shapeKind,size:p.size,undo:p.undoStack.length,zoom:window.__a.viewport.zoom,rot:window.__a.viewport.rotation}})()');
 const reloadAndDraw=async()=>{await page.reload();await sleep(1500);await noState();await ready();};
 await noState();await ready();
 // Pulsar sobre el lienzo (fuera de los campos de ajustes): el foco en el documento.
 const onCanvas=async(code,key,keyCode,mods=[])=>{await I('document.activeElement?.blur?.();true');await keyEv(code,key,keyCode,mods);};
 // 1) Duplicado exacto y reasignación explícita.
 // Q (girar a la izquierda) no es letra nativa de Gartic: solo hay duplicado.
 let r=await cap('colorPopup','KeyQ','q',81);
 check('duplicado exacto: no se guarda y nombra las dos acciones',r.b.colorPopup==='KeyV'&&r.b.rotateLeft==='KeyQ'&&/Girar 15° a la izquierda/.test(r.st)&&/Selector de color/.test(r.st),{estado:r.st,colorPopup:r.b.colorPopup});
 r=await cap('colorPopup','KeyQ','q',81);
 check('reasignación explícita: segunda pulsación idéntica mueve el atajo y deja la otra acción sin atajo',r.b.colorPopup==='KeyQ'&&r.b.rotateLeft===''&&/Sin atajo ahora: Girar 15° a la izquierda/.test(r.st),{estado:r.st,colorPopup:r.b.colorPopup,rotateLeft:r.b.rotateLeft});
 r=await cap('eraser','KeyB','b',66);
 check('duplicado con una letra que también es de Gartic: solo cuenta el duplicado (las teclas nativas están desactivadas)',r.b.eraser==='KeyE'&&/«Lápiz»/.test(r.st)&&!/Gartic/.test(r.st),{estado:r.st});
 const dflt=await conflictRow('lasso');check('predeterminado L del lazo: sin conflicto (Gartic ya no usa L con los atajos activos)',!dflt.conflicto,dflt);
 await resetAll();
 // 2) Modificadores: Ctrl+Alt+K distinto de K; se ejecuta solo con la combinación completa.
 r=await cap('zoomIn','KeyK','k',75,['Ctrl','Alt']);let p0=await ST();await onCanvas('KeyK','k',75);let p1=await ST();await onCanvas('KeyK','k',75,['Ctrl','Alt']);let p2=await ST();
 check('modificadores: Ctrl+Alt+K se guarda y solo la combinación completa acerca',r.b.zoomIn==='Ctrl+Alt+KeyK'&&p1.zoom===p0.zoom&&p2.zoom>p1.zoom,{guardado:r.b.zoomIn,zoom:[p0.zoom,p1.zoom,p2.zoom]});
 // 3) Z X + − 0 son atajos configurables (predeterminados) y las letras de Gartic ya no compiten.
 r=await cap('eraser','KeyZ','z',90);check('Z es el predeterminado de «Deshacer (alternativo)»: para otra acción es un duplicado que pide confirmación',r.b.eraser==='KeyE'&&r.b.undoAlt==='KeyZ'&&/Deshacer \(alternativo\)/.test(r.st),{estado:r.st});
 r=await cap('larger','BracketRight','+',187);check('teclado español: «]» (que imprime «+») ya no choca con el zoom de Gartic y se admite para «Aumentar grosor»',r.b.larger==='BracketRight'&&/Aumentar grosor →/.test(r.st),{estado:r.st});
 r=await cap('larger','BracketRight',']',221);check('distribución estadounidense: «]» se admite para «Aumentar grosor»',r.b.larger==='BracketRight'&&/Aumentar grosor →/.test(r.st),{estado:r.st});
 r=await cap('rotateLeft','KeyL','l',76);check('L para otra acción: solo es duplicado del lazo (no reservada por Gartic)',r.b.rotateLeft==='KeyQ'&&/Lazo/.test(r.st)&&!/Gartic/.test(r.st),{estado:r.st});
 r=await cap('shapeLine','KeyL','l',76);const r3=await cap('shapeLine','KeyL','l',76);check('L para «Línea»: como ya es el lazo, pide confirmación y la segunda pulsación la mueve',/Lazo/.test(r.st)&&r.b.shapeLine===''&&r3.b.shapeLine==='KeyL'&&r3.b.lasso==='',{primera:r.st,segunda:r3.st});
 await resetAll();await cap('zoomIn','KeyK','k',75,['Ctrl','Alt']);
 // 3b) Teclas nativas desactivadas: un registrador en el mundo de la página (como Gartic, en document) no las recibe.
 await I("(()=>{const p=document.querySelector('#glt-root #glt-panel');if(p)p.hidden=true;return true})()");
 await page.main("window.__gk=[];document.addEventListener('keydown',e=>window.__gk.push(e.code));true");
 const gk=()=>page.main('window.__gk.splice(0)');
 await onCanvas('Digit7','7',55);await onCanvas('KeyH','h',72);await onCanvas('Comma',',',188);await onCanvas('KeyG','g',71);const recibidas=await gk();
 check('atajos activos: Gartic no recibe sus teclas (7, H, coma, G)',recibidas.length===0,{recibidas});
 G=await center();const l0=await ST();await onCanvas('KeyL','l',76);const l1=await ST();await onCanvas('KeyR','r',82);const l2=await ST();await gk();
 check('L elige el lazo y R gira 15° con el lienzo nativo (antes cedían a Gartic)',l1.tool==='lasso'&&l2.rot===(l0.rot+15)%360,{herramienta:l1.tool,giro:[l0.rot,l2.rot]});
 await onCanvas('Digit0','0',48);await onCanvas('KeyB','b',66);G=await center();await gltLine(250);const u5=(await ST()).undo;await onCanvas('KeyZ','z',90);const u6=(await ST()).undo,zk=await gk();
 check('Z (deshacer alternativo, configurable) deshace en GLT y no llega a Gartic',u6===u5-1&&!zk.includes('KeyZ'),{deshacer:[u5,u6],recibidas:zk});
 const box="[...document.querySelectorAll('.glt-canvas-shortcuts-addon input[type=checkbox]')][0]";
 await I(`${box}.click();true`);await sleep(200);await onCanvas('Digit7','7',55);const natK=await gk();await gltLine(400);const y0=(await ST()).undo;await onCanvas('KeyZ','z',90);const y1=(await ST()).undo,nz=await gk();await I(`${box}.click();true`);await sleep(200);
 check('atajos desactivados: vuelven las teclas de Gartic (7 llega) y Z sigue deshaciendo en GLT sin llegar a Gartic',natK.includes('Digit7')&&y1===y0-1&&!nz.includes('KeyZ'),{recibidas:natK,deshacer:[y0,y1],z:nz});
 // 4) Core, Visor y navegador.
 r=await cap('grid','KeyG','G',71,['Alt','Shift']);check('Alt+Shift+G (Core) se rechaza',r.b.grid===''&&/Core/.test(r.st),{estado:r.st});
 r=await cap('grid','KeyP','p',80);check('P (abrir el Visor en cualquier momento) se rechaza',r.b.grid===''&&/Visor/.test(r.st),{estado:r.st});
 r=await capSynthetic('grid','KeyW','w',['Ctrl']);check('Ctrl+W (navegador) se rechaza',r.b.grid===''&&/navegador/.test(r.st),{estado:r.st});
 r=await capSynthetic('grid','F5','F5');check('F5 (navegador) se rechaza',r.b.grid===''&&/navegador/.test(r.st),{estado:r.st});
 const brushRow=await conflictRow('brush');check('B en Lienzo y en el Visor (tablero, solo con el Visor enfocado): reutilización legítima, sin conflicto',!brushRow.conflicto,brushRow);
 // 5) Teclas especiales: flechas distinguibles y F2.
 r=await cap('rotateLeft','ArrowLeft','ArrowLeft',37);const r2=await cap('rotateRight','ArrowRight','ArrowRight',39);
 check('flechas: izquierda y derecha se muestran distintas (←, →) y no se confunden',r.b.rotateLeft==='ArrowLeft'&&r2.b.rotateRight==='ArrowRight'&&r.shown==='←'&&r2.shown==='→',{izq:r.shown,der:r2.shown});
 r=await cap('grid','F2','F2',113);check('F2 se admite para la cuadrícula',r.b.grid==='F2',{grid:r.b.grid});
 // 6) Acciones nuevas y TourBox simulado (teclas con modificadores, como un dispositivo que emite combinaciones).
 await cap('shapeRect','KeyR','R',82,['Shift']);await onCanvas('KeyR','R',82,['Shift']);let pp=await ST();check('acción nueva «Rectángulo» (Shift+R) elige la forma 4',pp.tool==='shape'&&pp.shape===4,pp);
 // El panel de ajustes de Core abierto taparía el lienzo: se cierra (como hace Core) antes de dibujar.
 await I("(()=>{const p=document.querySelector('#glt-root #glt-panel');if(p)p.hidden=true;return true})()");await onCanvas('Digit0','0',48);G=await center();await onCanvas('KeyB','b',66);await gltLine(300);const u0=(await ST()).undo;await onCanvas('KeyZ','z',90,['Ctrl']);const u1=(await ST()).undo;
 check('TourBox simulado: Ctrl+Z deshace como desde el teclado',u1===u0-1,{antes:u0,despues:u1});
 await onCanvas('BracketRight',']',221);const s0=(await ST()).size;await onCanvas('BracketRight',']',221);const s1=(await ST()).size;await onCanvas('BracketLeft','[',219);const s2=(await ST()).size;
 check('TourBox simulado: ] sube y [ baja el grosor fino',s1>s0&&s2<s1,{grosor:[s0,s1,s2]});
 await onCanvas('ArrowRight','ArrowRight',39);const rr=(await ST()).rot;check('TourBox simulado: flecha derecha gira 15°',rr===15,{rotacion:rr});await onCanvas('Digit0','0',48);
 // 7) Persistencia tras recargar y cambio de partida.
 const saved=await binds();await reloadAndDraw();const after=await binds();
 check('persistencia: tras recargar se conservan las asignaciones (F2, flechas, Ctrl+Alt+K, Shift+R)',after.grid==='F2'&&after.rotateRight==='ArrowRight'&&after.zoomIn==='Ctrl+Alt+KeyK'&&after.shapeRect==='Shift+KeyR',{grid:after.grid,rotateRight:after.rotateRight,zoomIn:after.zoomIn,shapeRect:after.shapeRect});
 await noState();await ready();const z0=(await ST()).zoom;await onCanvas('KeyK','k',75,['Ctrl','Alt']);const z1=(await ST()).zoom;check('cambio de partida/ronda: el atajo sigue funcionando',z1>z0,{zoom:[z0,z1]});
 // 8) Exportar y restaurar (almacenamiento), y configuraciones antiguas con duplicados equivalentes.
 const exported=await I("new Promise(r=>chrome.storage.local.get('gltCanvasHotkeys',d=>r(d.gltCanvasHotkeys)))");
 await I("[...document.querySelectorAll('.glt-canvas-shortcuts-addon button')].find(b=>/Quitar todas/.test(b.textContent)).click();true");await sleep(200);
 await I(`new Promise(r=>chrome.storage.local.set({gltCanvasHotkeys:${JSON.stringify(exported)}},r))`);await reloadAndDraw();const restored=await binds();
 const difR=Object.keys(exported).filter(k=>k in restored&&restored[k]!==exported[k]);check('exportar/restaurar: la configuración guardada vuelve tal cual',Object.keys(exported).length>10&&difR.length===0,{claves:Object.keys(exported).length,diferencias:difR});
 await I("new Promise(r=>chrome.storage.local.set({gltCanvasHotkeys:{smaller:'Control+KeyK',larger:'Ctrl+KeyK',brush:'KeyB'}},r))");await reloadAndDraw();
 const old=await binds(),cs=await conflictRow('smaller'),cl=await conflictRow('larger');
 check('configuración antigua: «Control+K» y «Ctrl+K» se normalizan a lo mismo, se conservan y se marcan en conflicto',old.smaller==='Ctrl+KeyK'&&old.larger==='Ctrl+KeyK'&&cs.conflicto&&cl.conflicto&&/Aumentar grosor/.test(cs.nota),{smaller:old.smaller,larger:old.larger,nota:cs.nota});
 const g0=(await ST()).size;await onCanvas('KeyK','k',75,['Ctrl']);const g1=(await ST()).size,amb=await status();
 check('atajo ambiguo: no ejecuta ninguna de las dos acciones y lo explica',g1===g0&&/ambiguo/.test(amb),{grosor:[g0,g1],estado:amb});
 // Migración: una configuración de una versión anterior con Z en otra acción conserva su Z y la acción nueva no la duplica.
 await I("new Promise(r=>chrome.storage.local.set({gltCanvasHotkeys:{eraser:'KeyZ',brush:'KeyB'}},r))");await reloadAndDraw();const mig=await binds(),mr=await conflictRow('eraser');
 check('migración: Z guardada en «Borrador» se conserva y «Deshacer (alternativo)» queda sin asignar (sin duplicado)',mig.eraser==='KeyZ'&&mig.undoAlt===''&&mig.redoAlt==='KeyX'&&!mr.conflicto,{eraser:mig.eraser,undoAlt:mig.undoAlt,redoAlt:mig.redoAlt});
 await resetAll();
 // 9) Herramienta no disponible en el modo «fillBlock»: el atajo no la elige.
 await cap('shapeRectFill','KeyU','U',85,['Shift']);
 await page.main("(()=>{const f=document.querySelector('.tools .tool.fil');if(f)f.remove();if(!document.querySelector('.tools .tool.dropper')){const d=document.createElement('div');d.className='tool dropper';document.querySelector('.tools .tool.ers').after(d);}return true})()");await sleep(600);
 await onCanvas('KeyB','b',66);await onCanvas('KeyU','U',85,['Shift']);await sleep(300);const pf=await ST(),av=await I("[...document.querySelectorAll('#glt-native-canvas *')].map(e=>e.childElementCount===0?e.textContent:'').find(t=>/no guarda los rellenos/.test(t))||null");
 check('modo «fillBlock»: el atajo de «Rectángulo relleno» no lo elige y avisa',!(pf.tool==='shape'&&pf.shape===6)&&!!av,{herramienta:pf.tool+(pf.shape??''),aviso:av});
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
