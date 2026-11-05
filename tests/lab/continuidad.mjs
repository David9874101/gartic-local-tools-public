// Continuidad visual (P1/P2): reconstrucción del lienzo al reactivar Lienzo en la misma ronda y aviso al desactivar.
// Extensión real + Gartic falso, solo loopback, presupuesto de 240 s. node tests/lab/continuidad.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/continuidad.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-cont-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
const rows=[],started=Date.now();let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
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
 // A) Todas las herramientas, opacidades superpuestas, y dos ciclos de desactivar/reactivar.
 await fresh();G=await center();
 await set("p.setTool('brush');p.setColor('#d00000');p.setSize(18);p.setOpacity(1)");await line([[100,100],[500,160],[300,260]]);
 await set("p.setColor('#0050cd');p.setSize(40);p.setOpacity(.4)");await line([[150,80],[450,280]]);await line([[150,280],[450,80]]);
 await set("p.setColor('#009000');p.setSize(6);p.setOpacity(1)");await line([[600,100],[620,102],[640,110],[700,200],[760,120],[820,260]]);
 await set("p.setTool('eraser');p.setSize(24)");await line([[200,160],[400,170]]);
 for(const k of [3,4,5,6,7]){await set(`p.setShape(${k});p.setColor('#aa00aa');p.setSize(8);p.setOpacity(.8)`);const x=880+(k-3)*120;await line([[x,90],[x+90,220]]);}
 await set("p.setTool('lasso');p.setColor('#ff8800');p.setOpacity(1)");await line([[120,420],[320,400],[360,560],[140,600],[120,420]]);
 await set("p.setTool('brush');p.setColor('#000000');p.setSize(10);p.setOpacity(1)");await line([[500,400],[800,400],[800,620],[500,620],[500,400]]);
 await set("p.setTool('fill');p.setColor('#33cc99');p.setOpacity(1)");await line([[650,510]]);
 await queueEmpty();const L0=await img(),f0=frames().length,d1=frames().filter(f=>f.d===1).length;
 await off();const n1=await notices();
 check('P2: aviso al desactivar con trazos GLT',n1.includes('lienzo-oculto'),{avisos:n1});
 const png=async(k,n)=>{const u=await I(`(()=>{const d=window.__imgs['${k}'],c=document.createElement('canvas');c.width=window.__a.activePainter.canvas.width;c.height=window.__a.activePainter.canvas.height;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d),c.width,c.height),0,0);return c.toDataURL('image/png')})()`);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(path.join(path.dirname(output),n),Buffer.from(u.split(',')[1],'base64'));};
 const f1=frames().length;await on();const R1=await img(),info1=await I('window.GLTNativeCanvas.diagnostics().imports');const f2=frames().length,dd=await diff(L0.k,R1.k);
 check('P2: el aviso se retira al reactivar',!(await notices()).includes('lienzo-oculto'),{});
 check('P1: reconstrucción presente tras reactivar',!!info1?.rebuilt&&info1.rebuilt.glt>0,{rebuilt:info1?.rebuilt});
 await png(L0.k,'cont-local.png');await png(R1.k,'cont-reconstruida.png');// La reconstrucción sigue el render de la lista del servidor (curvas de Gartic, lazo y relleno por rectángulos), no el del pintor
 // GLT: aquí solo se controla que no falten ni sobren trazos; la fidelidad se mide contra el álbum en Gartic real.
 check('P1: reconstrucción frente al lienzo local (control grueso ≤10 %)',dd.pct<=10,{...dd,nota:'bloques 4×4 con diferencia media >40 sobre bloques con tinta; diferencias esperadas: esquinas (D8), lazo escalonado, bordes del relleno'});
 check('P1: reactivar no transmite nada',f2===f1,{tramasAlReactivar:f2-f1});
 const hist=await I('({undo:window.__a.activePainter.undoStack.length,redo:window.__a.activePainter.redoStack.length})');check('P1: la base no entra en el historial',hist.undo===0&&hist.redo===0,hist);
 await K({type:'rawKeyDown',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});await K({type:'keyUp',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});await sleep(400);const R1u=await img();
 check('P1: deshacer tras reactivar no borra la base ni envía',R1u.hash===R1.hash&&frames().length===f2,{mismo:R1u.hash===R1.hash,tramas:frames().length-f2});
 await off();await on();const R2=await img();check('P1: un segundo ciclo no duplica píxeles (imagen idéntica)',R2.hash===R1.hash,{R1:R1.hash,R2:R2.hash});
 // Trazo nuevo después de reactivar, y otro ciclo: entra en la reconstrucción una sola vez.
 G=await center();await set("p.setTool('brush');p.setColor('#d00000');p.setSize(30);p.setOpacity(.5)");await line([[300,700],[900,720]]);await queueEmpty();const L1=await img();
 await off();await on();const R3=await img(),dd3=await diff(L1.k,R3.k);check('P1: trazo posterior incluido una vez (opacidad 0,5 sin oscurecer)',dd3.pct<=3,dd3);
 // B) Sin trazos GLT: sin aviso ni reconstrucción.
 await fresh();await off();const n2=await notices();check('P2: sin trazos GLT no hay aviso',!n2.includes('lienzo-oculto'),{avisos:n2});
 await on();const info2=await I('window.GLTNativeCanvas.diagnostics().imports');check('P1: sin trazos GLT no se reconstruye',!info2?.rebuilt,{rebuilt:info2?.rebuilt});
 // C) Trazo a medias cancelado al desactivar (d:2) y operaciones descartadas con «Desactivar ya»: no aparecen.
 await fresh();G=await center();await set("p.setTool('brush');p.setColor('#0050cd');p.setSize(12);p.setOpacity(1)");await line([[100,100],[400,100]]);await queueEmpty();const L2=await img();
 const a=P(100,500),b=P(900,500);await M({type:'mouseMoved',x:a[0],y:a[1],pointerType:'pen',force:.5});await M({type:'mousePressed',x:a[0],y:a[1],button:'left',buttons:1,clickCount:1,pointerType:'pen',force:.5});for(let k=1;k<=10;k++){await M({type:'mouseMoved',x:a[0]+(b[0]-a[0])*k/10,y:a[1],button:'left',buttons:1,pointerType:'pen',force:.5});await sleep(25);}await sleep(500);
 await off();await M({type:'mouseReleased',x:b[0],y:b[1],button:'left',buttons:0,clickCount:1,pointerType:'pen'});await on();const R4=await img(),dd4=await diff(L2.k,R4.k);
 check('P1: el trazo cancelado (d:2) no reaparece',dd4.pct<=3,dd4);
 await fresh();G=await center();const m0=frames().length,del0=await I('window.GLTCanvasProxy.delivery()');await set("p.setTool('brush');p.setColor('#aa00aa');p.setSize(12);p.setOpacity(1)");for(let n=0;n<60;n++)await line([[40+(n%15)*90,80+Math.floor(n/15)*120],[100+(n%15)*90,140+Math.floor(n/15)*120]]);
 await I(SW+'.click()');await until(async()=>await I("!!document.getElementById('glt-guard')?.open"),2000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");
 await until(()=>I("!!document.querySelector('[data-key=lienzo-drain] .glt-notice-action')"),3000);await I("document.querySelector('[data-key=lienzo-drain] .glt-notice-action').click();true");await until(async()=>await lc()==='LOADED',4000);
 await sleep(400);const del=await I('window.GLTCanvasProxy.delivery()');await on();const info5=await I('window.GLTNativeCanvas.diagnostics().imports');
 // Lista del servidor según las tramas recibidas por el Gartic falso en esta ronda (d:1 añade, d:3 sustituye, d:2 retira por id).
 const list=[];for(const f of frames().slice(m0)){if(f.d===1)list.push(f.v);else if(f.d===3){const i=list.findLastIndex(v=>v[1]===f.v[1]);if(i>=0)list[i]=f.v;else list.push(f.v);}else if(f.d===2){const i=list.findLastIndex(v=>v[1]===f.v);if(i>=0)list.splice(i,1);}}
 check('P1: lo descartado por «Desactivar ya» no se reconstruye',info5?.rebuilt&&info5.rebuilt.glt===list.length&&del.noEnviado-del0.noEnviado>0,{reconstruidas:info5?.rebuilt?.glt,listaServidor:list.length,descartadas:del.noEnviado-del0.noEnviado});
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
