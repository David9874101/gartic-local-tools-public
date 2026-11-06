// Grosores con atajos y TourBox simulado (SIMULADO): [ y ] en ráfagas recorren la escala fina solo por enteros; cada trazo envía
// en d:1/d:3 exactamente el grosor que pinta el pintor (entero); cambiar el grosor con el trazo en marcha o justo antes de soltar
// no altera el trazo activo; borrador al doble y entero; deshacer y rehacer sin tramas extra. Extensión real + Gartic falso, 240 s.
// node tests/lab/grosor-atajos.mjs [--glt CARPETA] [--out ARCHIVO]
// node tests/lab/render-tramos.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/grosor-atajos.json'));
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
 await fresh();G=await center();
 const KEY={']':['BracketRight',221],'[':['BracketLeft',219],e:['KeyE',69],b:['KeyB',66]};
 const press=async k=>{const [code,vk]=KEY[k];await K({type:'rawKeyDown',code,key:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});await K({type:'keyUp',code,key:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});};
 const size=()=>I('window.__a.activePainter.size');
 const sizes=await I('window.__a.sizes');
 check('escala fina: solo enteros 1–200',Array.isArray(sizes)&&sizes.every(Number.isInteger)&&sizes[0]===1&&sizes.at(-1)===200,sizes);
 // Ráfaga TourBox: ] sin esperas hasta el máximo y [ hasta el mínimo; se anotan los grosores intermedios del pintor.
 await I('window.__a.setBrushSize(1);true');await sleep(100);const up=[],down=[];
 for(let i=0;i<sizes.length+3;i++){await press(']');up.push(await size());}
 for(let i=0;i<sizes.length+3;i++){await press('[');down.push(await size());}
 check('ráfaga ]: recorre la escala entera y se detiene en 200',JSON.stringify([...new Set(up)])===JSON.stringify(sizes.slice(1))&&up.at(-1)===200,up);
 check('ráfaga [: baja por enteros hasta 1',down.every(Number.isInteger)&&down.at(-1)===1&&JSON.stringify([...new Set(down)])===JSON.stringify(sizes.slice(0,-1).reverse()),down);
 // API: valores intermedios e inválidos (solo laboratorio).
 const api={};for(const v of [1.5,2.5,1.1,3.7,7.5,199.9,0,-3,0.2,250,'NaN','Infinity']){api[v]=await I(`(()=>{const a=window.__a;a.setBrushSize(1);a.setBrushSize(${v});return a.activePainter.size})()`);}
 check('API: intermedios al entero más próximo; cero, negativos y fuera de rango a los límites; NaN/Infinity no cambian',JSON.stringify(api)===JSON.stringify({'0':1,'250':200,'1.5':2,'2.5':3,'1.1':1,'3.7':4,'7.5':8,'199.9':200,'-3':1,'0.2':1,'NaN':1,'Infinity':1}),api);
 // Trazos con ráfagas entre ellos: el grosor enviado = el del pintor al empezar.
 let f0=frames().length;const want=[];await I('window.__a.setBrushSize(1);true');
 for(let i=0;i<10;i++){for(let k=0;k<(i%3)+1;k++)await press(i%2?'[':']');want.push(await size());await line([[80+i*130,100],[160+i*130,160]]);}
 await queueEmpty();let fr=frames().slice(f0).filter(f=>f.d===1);
 check('trazos tras ráfagas: cada d:1 lleva el grosor del pintor (entero)',fr.length===10&&fr.every((f,i)=>f.v[2][1]===want[i]&&Number.isInteger(f.v[2][1])),{want,sent:fr.map(f=>f.v[2][1])});
 // Cambio con el trazo en marcha (a mitad y justo antes de soltar).
 const mid=async(y,at)=>{const a=P(100,y),b=P(1400,y);await M({type:'mouseMoved',x:a[0],y:a[1]});await M({type:'mousePressed',x:a[0],y:a[1],button:'left',buttons:1,clickCount:1});for(let k=1;k<=30;k++){await M({type:'mouseMoved',x:a[0]+(b[0]-a[0])*k/30,y:a[1],button:'left',buttons:1});if(k===at)for(let j=0;j<5;j++)await press(']');}await M({type:'mouseReleased',x:b[0],y:b[1],button:'left',buttons:0,clickCount:1});};
 await I('window.__a.setBrushSize(3);true');f0=frames().length;await mid(300,15);const after1=await size();await mid(400,30);await queueEmpty();fr=frames().slice(f0).filter(f=>f.d===1||f.d===3);
 const ids=[...new Set(fr.map(f=>f.v[1]))];const cfg=ids.map(id=>[...new Set(fr.filter(f=>f.v[1]===id).map(f=>f.v[2][1]))]);
 check('cambio durante el trazo: el activo conserva 3 en todas sus tramas; el siguiente usa el nuevo',ids.length===2&&cfg[0].length===1&&cfg[0][0]===3&&cfg[1].length===1&&cfg[1][0]===after1,{after1,cfg});
 // Borrador: el doble del grosor, entero.
 await press('e');await sleep(150);f0=frames().length;const ers=[];for(const v of [1,2,3,36,100,200]){await I(`window.__a.setBrushSize(${v});true`);await sleep(120);ers.push(await size());await line([[100+ers.length*150,600],[150+ers.length*150,700]]);}
 await queueEmpty();fr=frames().slice(f0).filter(f=>f.d===1);await press('b');await sleep(150);
 check('borrador: el doble, entero y como mucho 200, igual en local y en la trama',JSON.stringify(ers)==='[2,4,6,72,200,200]'&&JSON.stringify(fr.map(f=>f.v[2]))===JSON.stringify(ers),{ers,sent:fr.map(f=>f.v[2])});
 // Deshacer y rehacer con grosores distintos.
 await I('window.__a.setBrushSize(5);true');await line([[200,780],[600,780]]);await I('window.__a.setBrushSize(12);true');await line([[700,780],[1100,780]]);await queueEmpty();
 f0=frames().length;await K({type:'rawKeyDown',code:'KeyZ',key:'z',windowsVirtualKeyCode:90,modifiers:2});await K({type:'keyUp',code:'KeyZ',key:'z',windowsVirtualKeyCode:90,modifiers:2});await queueEmpty();
 await K({type:'rawKeyDown',code:'KeyY',key:'y',windowsVirtualKeyCode:89,modifiers:2});await K({type:'keyUp',code:'KeyY',key:'y',windowsVirtualKeyCode:89,modifiers:2});await queueEmpty();
 fr=frames().slice(f0);
 check('deshacer y rehacer: d:2 y d:1 del mismo trazo con grosor 12, sin tramas extra',fr.length===2&&fr[0].d===2&&fr[1].d===1&&fr[1].v[1]===fr[0].v&&fr[1].v[2][1]===12,fr.map(f=>[f.d,Array.isArray(f.v)?f.v.slice(0,3):f.v]));
 // Ningún grosor no entero en toda la sesión.
 const bad=frames().filter(f=>Array.isArray(f.v)&&(f.v[0]===1?!Number.isInteger(f.v[2][1]):f.v[0]===2?!Number.isInteger(f.v[2]):false));
 check('ninguna trama con grosor no entero',bad.length===0,bad.slice(0,3));
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
