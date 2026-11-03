// Extensión real + Gartic falso, solo loopback. Cada ejecución tiene presupuesto de 240 s.
// node tests/lab/d61-transaction.mjs [--glt CARPETA] [--out ARCHIVO] [--only rollback,commit,race,api,close]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/d61.json')),only=opt('--only','rollback,commit,race,api,close').split(',');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-d61-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Copia del arnés: no ejecutar su limpieza de otros Chrome del laboratorio.
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo administrar el navegador de esta ejecución.');
for(const name of ['recorder','chrome'])helper=helper.replace(`'./${name}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${name}.mjs`)).href));
fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
// El receptor de la copia temporal conserva fragmentos TCP entre eventos data.
// El helper compartido no se modifica.
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8');
fake=fake.replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");
fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now();let chrome,page,round=0;const game=await startFakeGame();
const check=(name,ok,evidence)=>{rows.push({name,ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence));};
try{
 const ext=path.join(T,'ext');prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p);
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>240000)throw Error('presupuesto de 240 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const fresh=async()=>{await page.main("window.__screen('/es/lobby')");await sleep(350);if(await I("window.GLTLifecycle.status('Lienzo').state!=='ACTIVE'")){await I(SW+'.click()');await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='ACTIVE'"));}
  await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);game.turn(round);await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(650);
  await I("if(!window.__d61Feature){window.__d61Feature=true;window.GLTNativeCanvas.registerFeature({id:'d61-test',mount(a){window.__a=a;return null;}});}window.__oldHost=window.__a.host;window.GLTCore.ui.notice('module:Lienzo',null);window.__states=[];if(!window.__d61Events){window.__d61Events=true;window.GLTCore.events.addEventListener('glt:module-lifecycle',e=>{if(e.detail.id==='Lienzo')window.__states.push(e.detail.state)});}true");};
 const center=()=>I("(()=>{const r=window.__a.surface.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 const move=(x,y,buttons=0,pen=false)=>M({type:'mouseMoved',x,y,buttons,...(buttons?{button:'left'}:{}),pointerType:pen?'pen':'mouse',force:buttons?.5:0});
 const down=(x,y,pen=false)=>M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1,pointerType:pen?'pen':'mouse',force:.5});
 const up=(x,y,pen=false)=>M({type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1,pointerType:pen?'pen':'mouse'});
 const stroke=async(x,y)=>{await move(x,y);await down(x,y);await move(x+35,y,1);await up(x+35,y);};
 const queueEmpty=async()=>{await sleep(200);await until(()=>I('window.GLTStrokeProtocol.status().queued===0&&window.GLTCanvasProxy.delivery().pendiente===0'),16000);await sleep(150);};
 const snapshot=()=>I(`(()=>{const a=window.__a,p=a.activePainter,c=${SW},l=window.GLTLifecycle.status('Lienzo');return {lc:l.state,desired:l.desired,generation:l.generation,transition:l.transition,canvas:window.GLTNativeCanvas.state,hosts:document.querySelectorAll('#glt-native-canvas').length,same:a.host===window.__oldHost&&a.host.isConnected,checked:c.checked,disabled:c.disabled,ready:document.querySelector('.glt-ready button')?.disabled,blocked:window.GLTNativeCanvas.inputBlocked,active:p.active,tool:p.tool,total:window.GLTCanvasProxy.delivery().total,delivery:window.GLTCanvasProxy.delivery(),queued:window.GLTStrokeProtocol.status().queued,states:window.__states.slice(),resources:window.__gltLabProbe.report(),notices:[...document.querySelectorAll('#glt-notices .glt-notice')].map(r=>({key:r.dataset.key,text:r.firstChild.textContent})),fault:window.__fault||null}})()`);
 // Imagen compuesta real del pintor (incluye alfa de la previsualización); no contar solo el canvas confirmado.
 const image=()=>I("(()=>{const p=window.__a.activePainter,c=document.createElement('canvas');c.width=p.canvas.width;c.height=p.canvas.height;const x=c.getContext('2d');x.drawImage(p.canvas,0,0);if(p.preview){x.globalAlpha=Number(p.preview.style.opacity||1);x.drawImage(p.preview,0,0);}const b=x.getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let i=0;i<b.length;i++)h=Math.imul(h^b[i],16777619);return h>>>0})()");
 const fault=async(mode)=>I(`window.__fault={mode:${JSON.stringify(mode)},calls:0};window.__savedSet=chrome.storage.local.set.bind(chrome.storage.local);chrome.storage.local.set=async data=>{if(data['glt:module:Lienzo:config']?.enabled===false){window.__fault.calls++;await new Promise(ok=>window.__releaseWrite=ok);try{return await window.__savedSet(${mode==='fail'?"{...data,__d61Quota:'x'.repeat(chrome.storage.local.QUOTA_BYTES+1024)}":'data'});}catch(e){window.__fault.error=e.message;throw e;}}return window.__savedSet(data);};true`);
 const confirm=async()=>{await I(SW+'.click()');await until(()=>I("!!document.getElementById('glt-guard')?.open"));await I("document.getElementById('glt-guard-confirm').click();true");await until(()=>I('window.__fault.calls===1'));};
 const release=async()=>{await I('window.__releaseWrite();true');await until(()=>I('!'+SW+'.disabled'),10000);await I('chrome.storage.local.set=window.__savedSet;true');};
 const normalized=r=>Object.fromEntries(Object.entries(r.byFile).filter(([k])=>/Lienzo|canvas-shortcuts/.test(k)).map(([k,v])=>[k,{listener:v.listener||0,observer:v.observer||0,interval:v.interval||0}]));
 await sleep(1400);
 if(only.includes('rollback'))for(const tool of ['brush-queue','brush-sent','eraser','shape3','shape4','shape5','shape6','shape7','lasso']){
  await fresh();const[x,y]=await center();await stroke(x-150,y-110);await stroke(x-100,y-80);await queueEmpty();const protectedIds=frames().filter(f=>f.d===1).slice(-2).map(f=>f.v[1]);
  if(tool==='brush-queue')for(let n=0;n<16;n++)await stroke(x-180+(n%3)*55,y-55+Math.floor(n/3)*12);
  await I(`(()=>{const p=window.__a.activePainter;${tool.startsWith('shape')?'p.setShape('+Number(tool.slice(5))+')':tool==='lasso'?"p.setTool('lasso')":tool==='eraser'?"p.setTool('eraser')":"p.setTool('brush')"};})()`);
  const b0=await snapshot(),baseImage=await image(),mark=frames().length;
  // El borrador cruza los trazos anteriores; el lazo usa un área pequeña con puntos reales.
  const yy=tool==='eraser'?y-110:y+75;await move(x-150,yy,0,true);await down(x-150,yy,true);for(let n=1;n<=4;n++){await move(x-150+n*15,yy+(tool==='lasso'?(n<3?0:30):tool.startsWith('shape')?n*5:0),1,true);await sleep(18);}
  if(tool==='brush-sent')await until(async()=>frames().slice(mark).some(f=>f.d===1));
  const drawn=await image(),before=await snapshot();await fault('fail');await confirm();const held=await snapshot(),frozen=await image();
  // Entrada real durante la espera: no debe cerrar, dibujar ni llegar al historial nativo.
  await move(x+150,y+130,1,true);await up(x+150,y+130,true);
  await I("window.__a.surface.dispatchEvent(new PointerEvent('pointercancel',{pointerId:2,bubbles:true}));window.dispatchEvent(new Event('blur'));window.__a.surface.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:2,bubbles:true}));true");
  await I("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;true");
  await page.main("window.__d61Keys=0;if(!window.__d61KeyProbe){window.__d61KeyProbe=true;document.addEventListener('keydown',e=>{if(e.code==='KeyZ')window.__d61Keys++;});}true");
  await I(SW+'.focus();true');
  await page.cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'z',code:'KeyZ',windowsVirtualKeyCode:90});
  await page.cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:'z',code:'KeyZ',windowsVirtualKeyCode:90});
  const keysReached=await page.main('window.__d61Keys');check(tool+': atajo bloqueado también con foco en la casilla',keysReached===0,{keysReached});
  await I("document.querySelector('.glt-ready button')?.click();document.querySelector('.tools .undo')?.click();true");
  const afterInputs=await image(),during=await snapshot();await release();await queueEmpty();await sleep(300);const end=await snapshot(),finalImage=await image();
  const undos=frames().slice(mark).filter(f=>f.d===2).map(f=>f.v),wire=frames().slice(mark),ids=wire.filter(f=>f.d===1).map(f=>f.v[1]);
  check(tool+': preparación conserva estado y píxeles',held.blocked&&held.ready===true&&held.active!==null&&drawn===frozen&&frozen===afterInputs&&during.total===before.total,{before:{active:before.active,queued:before.queued,total:before.total},held:{active:held.active,blocked:held.blocked,ready:held.ready},images:{baseImage,drawn,frozen,afterInputs}});
  check(tool+': rollback conserva el tramo y la sesión',end.lc==='ACTIVE'&&end.desired&&end.checked&&!end.disabled&&!end.blocked&&end.ready===false&&end.same&&end.hosts===1&&end.active===null&&end.states.length===0&&end.total===before.total+1&&(tool==='lasso'||finalImage===drawn),{end:{lc:end.lc,states:end.states,generation:end.generation,checked:end.checked,ready:end.ready,same:end.same,hosts:end.hosts,total:end.total},finalImage,drawn,error:end.fault?.error,notices:end.notices});
  check(tool+': cola anterior intacta, FIFO sin d:2 ni duplicados',end.queued===0&&end.delivery.noEnviado===b0.delivery.noEnviado&&undos.length===0&&ids.length===new Set(ids).size&&ids.every((id,i)=>!i||id>ids[i-1]),{delivery:end.delivery,undos,ids,protectedIds});
  check(tool+': recursos estables',JSON.stringify(normalized(b0.resources))===JSON.stringify(normalized(end.resources)),{before:normalized(b0.resources),after:normalized(end.resources)});
  const n=end.total;await I("window.__a.activePainter.setTool('brush');true");await stroke(x+15,y+130);await queueEmpty();const probe=await snapshot();check(tool+': contacto nuevo produce una sola operación',probe.total===n+1,{before:n,after:probe.total});
  if(tool==='lasso'){await fresh();await stroke(x-150,y-110);await stroke(x-100,y-80);await queueEmpty();await I("window.__a.activePainter.setTool('lasso');true");await move(x-150,yy,0,true);await down(x-150,yy,true);for(let k=1;k<=4;k++){await move(x-150+k*15,yy+(k<3?0:30),1,true);await sleep(18);}await up(x-90,yy+30,true);await queueEmpty();const normal=await image();check('lazo: geometría idéntica a soltar normalmente en el último punto real',normal===finalImage,{normal,rollback:finalImage});}
 }
 if(only.includes('commit'))for(const cut of [false,true]){
  await fresh();const[x,y]=await center();await stroke(x-160,y-110);await stroke(x-110,y-90);await queueEmpty();const protectedIds=frames().filter(f=>f.d===1).slice(-2).map(f=>f.v[1]);
  const mark=frames().length;await move(x-140,y+80,0,true);await down(x-140,y+80,true);await move(x-80,y+80,1,true);await until(async()=>frames().slice(mark).some(f=>f.d===1));const activeId=frames().slice(mark).find(f=>f.d===1).v[1];
  await fault('ok');await confirm();const held=await snapshot();const beforeRelease=frames().slice(mark).filter(f=>f.d===2).length;await release();await up(x-80,y+80,true);await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='LOADED'"));await sleep(300);
  const end=await snapshot(),undos=frames().slice(mark).filter(f=>f.d===2).map(f=>f.v);check('éxito: cancelación única del id correcto '+cut,beforeRelease===0&&undos.length===1&&undos[0]===activeId&&!protectedIds.includes(undos[0])&&end.hosts===0&&end.lc==='LOADED',{held:{blocked:held.blocked,active:held.active},beforeRelease,activeId,undos,protectedIds,end:{lc:end.lc,hosts:end.hosts}});
  // Cola larga independiente: comprobar ambos cierres D6 con operaciones reales previas.
  await fresh();for(let n=0;n<75;n++)await stroke(x-190+(n%4)*55,y-130+Math.floor(n/4)*10);
  await fault('ok');await confirm();const t=Date.now();await I('window.__releaseWrite();true');await until(()=>I("!!document.querySelector('[data-key=lienzo-drain] .glt-notice-action')"));if(cut)await I("document.querySelector('[data-key=lienzo-drain] .glt-notice-action').click();true");
  await until(()=>I("window.GLTLifecycle.status('Lienzo').state==='LOADED'"),7500);const ms=Date.now()-t,frameCount=frames().length;await queueEmpty();await sleep(500);const d=await snapshot();await I('chrome.storage.local.set=window.__savedSet;true');
  check('D6: '+(cut?'Desactivar ya':'tope 5 s'),(cut?ms<2000:ms>=4800&&ms<5700)&&d.hosts===0&&d.queued===0&&d.delivery.noEnviado>0&&frames().length===frameCount&&d.notices.some(n=>n.key==='lienzo-delivery'),{ms,delivery:d.delivery,notices:d.notices,framesAfterClose:frames().length-frameCount});
 }
 if(only.includes('race'))for(const mode of ['fail','ok']){
  await fresh();const[x,y]=await center();await move(x-150,y+80,0,true);await down(x-150,y+80,true);await move(x-90,y+80,1,true);await fault(mode);const before=await snapshot();
  await I(SW+'.click()');await until(()=>I("!!document.getElementById('glt-guard')?.open"));const[bX,bY]=await I("(()=>{const r=document.getElementById('glt-guard-confirm').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()");
  await Promise.all([move(bX,bY),down(bX,bY),up(bX,bY),up(x+100,y+80,true)]);await until(()=>I('window.__fault.calls===1'));await sleep(500);
  const held=await snapshot();check('carrera 843d075 y almacenamiento lento '+mode,held.blocked&&held.ready&&held.active!==null&&held.total===before.total&&held.transition?.persistence==='pending',{before:{total:before.total,active:before.active},held:{total:held.total,active:held.active,blocked:held.blocked,transition:held.transition}});
  await release();await queueEmpty();const end=await snapshot();check('resultado tras ráfaga '+mode,mode==='fail'?end.same&&end.lc==='ACTIVE'&&end.total===before.total+1:end.lc==='LOADED'&&end.total===before.total,{lc:end.lc,total:end.total,same:end.same});
 }
 if(only.includes('api')){
  await fresh();const[x,y]=await center();await move(x-140,y+80,0,true);await down(x-140,y+80,true);await move(x-70,y+80,1,true);await fault('fail');await confirm();
  await I("window.__apiRequest=window.GLTLifecycle.set('Lienzo',true);true");await release();await I('window.__apiRequest.then(()=>true)');await queueEmpty();const s=await snapshot();check('reactivación por API mientras se guarda',s.same&&s.lc==='ACTIVE'&&!s.blocked&&s.active===null&&s.states.length===0,{same:s.same,lc:s.lc,states:s.states,blocked:s.blocked});
 }
 if(only.includes('close'))for(const mode of ['fail','ok']){
  await fresh();const[x,y]=await center();await move(x-120,y+70,0,true);await down(x-120,y+70,true);await move(x-60,y+70,1,true);await fault(mode);await confirm();await page.main("window.__screen('/es/lobby')");await until(()=>I("!window.GLTNativeCanvas.mounted"));
  const n=frames().length;await release();await sleep(350);const end=await snapshot();check('fin de sesión y respuesta tardía '+mode,end.hosts===0&&!end.same&&frames().length===n&&end.lc===(mode==='fail'?'ACTIVE':'LOADED'),{lc:end.lc,hosts:end.hosts,same:end.same,framesAfterEnd:frames().length-n});
 }
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
