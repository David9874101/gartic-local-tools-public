// Correcciones de Claude sobre D6.1: contexto invalidado, barrera durante el vaciado y teclado. Extensión real + Gartic falso,
// solo loopback, presupuesto de 240 s por ejecución.
// node tests/lab/d61-fixes.mjs [--glt CARPETA] [--out ARCHIVO] [--only ctx,drain,keys]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/d61-fixes.json')),only=opt('--only','ctx,drain,keys').split(',');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-d61fix-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Copias del arnés: sin limpieza de otros Chrome y con el receptor del Gartic falso reensamblando fragmentos TCP.
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo administrar el navegador de esta ejecución.');
for(const name of ['recorder','chrome'])helper=helper.replace(`'./${name}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${name}.mjs`)).href));
fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8');
fake=fake.replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");
fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now();let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence));};
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p),K=p=>page.cdp.send('Input.dispatchKeyEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>240000)throw Error('presupuesto de 240 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const fresh=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await I("window.GLTLifecycle.status('Lienzo').state!=='ACTIVE'")){await I(SW+'.click()');await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='ACTIVE'"));}
  await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);game.turn(round);await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(650);
  await I("if(!window.__fixFeature){window.__fixFeature=true;window.GLTNativeCanvas.registerFeature({id:'d61-fix-test',mount(a){window.__a=a;return null;}});}window.__oldHost=window.__a.host;window.GLTCore.ui.notice('module:Lienzo',null);true");};
 const center=()=>I("(()=>{const r=window.__a.surface.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const move=(x,y,buttons=0)=>M({type:'mouseMoved',x,y,buttons,...(buttons?{button:'left'}:{}),pointerType:'pen',force:buttons?.5:0});
 const down=(x,y)=>M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1,pointerType:'pen',force:.5});
 const up=(x,y)=>M({type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1,pointerType:'pen'});
 const click=async(x,y)=>{await M({type:'mouseMoved',x,y});await M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});await M({type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});};
 const stroke=async(x,y)=>{await move(x,y);await down(x,y);await move(x+35,y,1);await up(x+35,y);};
 const queueEmpty=async()=>{await sleep(200);await until(()=>I('window.GLTStrokeProtocol.status().queued===0&&window.GLTCanvasProxy.delivery().pendiente===0'),16000);await sleep(150);};
 const snapshot=()=>I(`(()=>{const a=window.__a,p=a?.activePainter,l=window.GLTLifecycle.status('Lienzo');return {invalidated:!!window.GLTLifecycle.invalidated,lc:l.state,desired:l.desired,transition:l.transition,canvas:window.GLTNativeCanvas.state,mounted:window.GLTNativeCanvas.mounted,hosts:document.querySelectorAll('#glt-native-canvas').length,same:!!a&&a.host===window.__oldHost&&a.host.isConnected,ready:document.querySelector('.glt-ready button')?.disabled??null,blocked:window.GLTNativeCanvas.inputBlocked,active:p?.active??null,total:window.GLTCanvasProxy.delivery().total,delivery:window.GLTCanvasProxy.delivery(),queued:window.GLTStrokeProtocol.status().queued,resources:window.__gltLabProbe?.report?.()||null,notices:[...document.querySelectorAll('#glt-notices .glt-notice')].map(r=>r.dataset.key)}})()`);
 const normalized=r=>r?Object.fromEntries(Object.entries(r.byFile).filter(([k])=>/Lienzo|canvas-shortcuts/.test(k)).map(([k,v])=>[k,{listener:v.listener||0,observer:v.observer||0,interval:v.interval||0}])):null;
 // Escritura retenida de la desactivación; se libera a mano. Tras invalidar el contexto, la escritura tardía falla por sí sola.
 const hold=()=>I("window.__savedSet=chrome.storage.local.set.bind(chrome.storage.local);window.__holds=0;chrome.storage.local.set=async data=>{if(data['glt:module:Lienzo:config']?.enabled===false){window.__holds++;await new Promise(ok=>window.__releaseWrite=ok);return window.__savedSet(data);}return window.__savedSet(data);};true");
 const confirm=async()=>{await I(SW+'.click()');await until(()=>I("!!document.getElementById('glt-guard')?.open"));await I("document.getElementById('glt-guard-confirm').click();true");await until(()=>I('window.__holds===1'));};
 const restoreSet=()=>I('if(window.__savedSet)chrome.storage.local.set=window.__savedSet;true');
 // Sondas del mundo principal (como las vería Gartic): pulsaciones en controles nativos y teclas que llegan al documento.
 const probes=()=>page.main("window.__nat={tool:0,color:0,listo:0,canvas:0,keys:{}};for(const [k,s] of [['tool','.tools .tool.ers'],['color','.colors .colorslist:not([data-glt-recent]) .color'],['listo','.content-button'],['canvas','.drawingContainer']])document.querySelector(s)?.addEventListener('pointerdown',()=>window.__nat[k]++);if(!window.__natKeys){window.__natKeys=true;document.addEventListener('keydown',e=>{window.__nat.keys[e.code]=(window.__nat.keys[e.code]||0)+1;});}true");
 const poke=()=>page.main("for(const s of ['.colors .colorslist:not([data-glt-recent]) .color','.content-button button'])document.querySelector(s)?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));true");
 const nat=()=>page.main('JSON.parse(JSON.stringify(window.__nat))');
 const rect=s=>page.main(`(()=>{const r=document.querySelector(${JSON.stringify(s)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
 const longQueue=async(x,y)=>{for(let n=0;n<75;n++)await stroke(x-190+(n%4)*55,y-130+Math.floor(n/4)*10);};
 await sleep(1400);
 if(only.includes('drain')){
  // 4 y 5: con la escritura pendiente la barrera es estricta; en el vaciado confirmado los controles nativos responden y el lienzo no.
  await fresh();const[x,y]=await center();await probes();const r0=(await snapshot()).resources;await longQueue(x,y);await hold();await confirm();
  const[tx,ty]=await rect('.tools .tool.ers');
  await click(tx,ty);await poke();const wait=await nat(),waitSel=await page.main("document.querySelector('.tools .tool.ers').classList.contains('sel')");
  check('espera de guardado: controles nativos bloqueados',wait.tool===0&&wait.color===0&&wait.listo===0&&!waitSel,{wait,waitSel});
  await I('window.__releaseWrite();true');await until(()=>I("!!document.querySelector('[data-key=lienzo-drain] .glt-notice-action')"));const s0=await snapshot(),d1=frames().filter(f=>f.d===1).length;
  await click(tx,ty);await poke();await move(x-60,y+60);await down(x-60,y+60);for(let k=1;k<=5;k++)await move(x-60+k*20,y+60,1);await up(x+40,y+60);
  const during=await nat(),sel=await page.main("document.querySelector('.tools .tool.ers').classList.contains('sel')"),s1=await snapshot();
  check('vaciado: herramienta, color y Listo nativos reciben la pulsación',during.tool>0&&during.color>0&&during.listo>0&&sel,{during,sel});
  check('vaciado: Listo (GLT) sigue bloqueado',s0.ready===true&&s1.ready===true&&s1.blocked,{ready:[s0.ready,s1.ready]});
  check('vaciado: el lienzo no recibe trazos de GLT ni nativos',during.canvas===0&&s1.total===s0.total,{canvas:during.canvas,total:[s0.total,s1.total]});
  await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='LOADED'"),8000);await sleep(400);const d2=frames().filter(f=>f.d===1).length,end=await snapshot();
  check('vaciado: ninguna operación nueva tras confirmar',d2-d1<=s0.total-0&&end.delivery.total===s0.total&&end.hosts===0,{starts:[d1,d2],total:[s0.total,end.delivery.total],hosts:end.hosts});
  await restoreSet();
  // 3 (parte): con Lienzo desactivado y guardado, recargar devuelve el juego nativo sin capa de GLT.
  await page.reload();await until(()=>I("window.GLTLifecycle?.status('Lienzo')?.state==='LOADED'||window.GLTLifecycle?.status('Lienzo')?.state==='UNLOADED'"),10000);
  await page.main(`window.__draw('/es/draw?${++round}')`);game.turn(round);await sleep(1200);const nat0=await I("({canvas:window.GLTNativeCanvas.state,hosts:document.querySelectorAll('#glt-native-canvas').length,lc:window.GLTLifecycle.status('Lienzo').state})");
  check('recarga tras desactivar: Gartic nativo sin capa de GLT',nat0.hosts===0&&nat0.canvas==='INACTIVE',nat0);
  await page.main("window.__screen('/es/lobby')");await sleep(300);await I(SW+'.click()');await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='ACTIVE'"));
  await fresh();const r1=(await snapshot()).resources;
  await page.main("window.__screen('/es/lobby')");await sleep(300);await I(SW+'.click()');await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='LOADED'"));await I(SW+'.click()');await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='ACTIVE'"));
  await fresh();const r2=(await snapshot()).resources;check('8: un ciclo más desactivar/reactivar no acumula recursos',JSON.stringify(normalized(r2))===JSON.stringify(normalized(r1)),{primerArranque:normalized(r0),trasRecarga:normalized(r1),trasCiclo:normalized(r2)});
 }
 if(only.includes('keys'))for(const how of ['Enter','Space']){
  // 6: Tab, F5 y Escape conservan su efecto; Z sigue bloqueada; «Desactivar ya» se activa con Enter o Espacio.
  await fresh();const[x,y]=await center();await probes();await longQueue(x,y);await hold();await confirm();
  const synth=await I("(()=>{const out={};document.body.focus();for(const k of [['Tab','Tab'],['F5','F5'],['Escape','Escape'],['z','KeyZ'],['Enter','Enter']]){const e=new KeyboardEvent('keydown',{key:k[0],code:k[1],bubbles:true,cancelable:true});document.body.dispatchEvent(e);out[k[1]]=e.defaultPrevented;}return out;})()");
  const reached=(await nat()).keys;
  check(how+': espera de guardado, teclas permitidas y bloqueadas',!synth.Tab&&!synth.F5&&!synth.Escape&&synth.KeyZ&&synth.Enter&&!reached.Tab&&!reached.F5&&!reached.KeyZ,{defaultPrevented:synth,reachedGartic:reached});
  await I('window.__releaseWrite();true');await until(()=>I("!!document.querySelector('[data-key=lienzo-drain] .glt-notice-action')"));
  const undos0=frames().filter(f=>f.d===2).length;await K({type:'rawKeyDown',key:'z',code:'KeyZ',windowsVirtualKeyCode:90});await K({type:'keyUp',key:'z',code:'KeyZ',windowsVirtualKeyCode:90});
  await I("document.querySelector('[data-key=lienzo-drain] .glt-notice-action').focus();true");
  await K({type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await K({type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  const tabbed=await I("document.activeElement?.className||document.activeElement?.tagName");
  await K({type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});await K({type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
  const back=await I("document.activeElement?.className||''");const t=Date.now();
  if(how==='Enter'){await K({type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await K({type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});}
  else{await K({type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,text:' '});await K({type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});}
  await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='LOADED'"),7500);const ms=Date.now()-t,keys=(await nat()).keys;
  check(how+': Tab y Mayús+Tab recorren el aviso',tabbed!=='glt-notice-action'&&back==='glt-notice-action',{tabbed,back});
  check(how+': «Desactivar ya» por teclado corta el vaciado',ms<2000,{ms});
  check(how+': Z no deshace durante el vaciado',!keys.KeyZ&&frames().filter(f=>f.d===2).length===undos0,{keys,undos:frames().filter(f=>f.d===2).length-undos0});
  await restoreSet();
 }
 if(only.includes('ctx')){
  // 1, 2, 3 y 8: contexto invalidado durante WAITING_STORAGE, respuesta tardía, fin de ronda y recarga de la página.
  await fresh();const[x,y]=await center();await stroke(x-150,y-110);await queueEmpty();const r0=(await snapshot()).resources;
  await move(x-140,y+80);await down(x-140,y+80);for(let k=1;k<=4;k++){await move(x-140+k*15,y+80,1);await sleep(18);}
  const before=await snapshot();await hold();await confirm();const held=await snapshot();
  await chrome.install(ext);await sleep(400);await click(8,8);await until(()=>I('!!window.GLTLifecycle.invalidated'),5000);await up(x-80,y+80);await queueEmpty();const after=await snapshot();
  check('1: contexto invalidado en WAITING_STORAGE libera la entrada',held.blocked&&held.transition?.phase==='WAITING_STORAGE'&&after.invalidated&&!after.blocked&&after.ready===false&&after.transition===null&&after.same&&after.hosts===1&&!after.notices.includes('lienzo-persist'),{held:{blocked:held.blocked,transition:held.transition},after:{invalidated:after.invalidated,blocked:after.blocked,ready:after.ready,transition:after.transition,same:after.same,hosts:after.hosts,notices:after.notices}});
  check('1: el tramo admitido se cierra una sola vez',before.active!==null&&after.active===null&&after.total===before.total+1,{total:[before.total,after.total]});
  const n0=after.total;await stroke(x+20,y+120);await queueEmpty();const drawn=await snapshot();check('1: se puede seguir dibujando en la ronda',drawn.total===n0+1&&!drawn.blocked,{total:[n0,drawn.total]});
  const f0=frames().length;await I('window.__releaseWrite();true');await sleep(600);const late=await snapshot();
  check('2: respuesta tardía sin efectos',frames().length===f0&&late.same&&late.hosts===1&&!late.blocked&&late.total===drawn.total&&late.lc===drawn.lc,{frames:frames().length-f0,lc:[drawn.lc,late.lc],hosts:late.hosts});
  check('8: recursos sin duplicar',JSON.stringify(normalized(late.resources))===JSON.stringify(normalized(r0))||r0===null,{before:normalized(r0),after:normalized(late.resources)});
  await page.main("window.__screen('/es/lobby')");await until(()=>I('!window.GLTNativeCanvas.mounted'));await page.main(`window.__draw('/es/draw?${++round}')`);game.turn(round);await sleep(1500);const f1=frames().length,next=await snapshot();
  check('2: ninguna sesión nueva ni reconstruida tras la ronda',!next.mounted&&next.hosts===0&&frames().length===f1,{mounted:next.mounted,hosts:next.hosts});
  await page.reload();await until(()=>I("window.GLTLifecycle?.status('Lienzo')?.state==='ACTIVE'"),10000);await fresh();const fx=await snapshot(),f2=frames().filter(f=>f.d===1).length;await stroke(x+20,y-20);await queueEmpty();const fy=await snapshot();
  check('3: recarga restaura GLT con un solo montaje y dibujo normal',!fx.invalidated&&fx.hosts===1&&fy.total===fx.total+1&&frames().filter(f=>f.d===1).length===f2+1,{invalidated:fx.invalidated,hosts:fx.hosts,total:[fx.total,fy.total]});
 }
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
