// Reconstrucción por tramos (SIMULADO): mientras dura no se admiten trazos ni se transmite nada; un cambio de revisión la reinicia y
// el resultado incluye lo nuevo; otro turno o desactivar Lienzo la descartan sin errores; al terminar, la superficie es idéntica a la
// lista dibujada de una vez y el hilo principal no se bloquea más de 150 ms. Extensión real + Gartic falso, solo loopback, 240 s.
// node tests/lab/render-tramos.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/render-tramos.json'));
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
 const gen=(n,p,id0)=>{let s=n*7919+p;const r=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};const out=[];
  for(let i=0;i<n;i++){let x=50+r()*1400,y=50+r()*740;const v=r()<.1?[2,id0+i,6+Math.floor(r()*40),Math.round(x),Math.round(y)]:[1,id0+i,['#'+Math.floor(r()*0xffffff).toString(16).padStart(6,'0'),2+Math.floor(r()*30),r()<.2?4:10],Math.round(x),Math.round(y)];
   for(let j=1;j<p;j++){const dx=Math.round(r()*12-6),dy=Math.round(r()*12-6);if(x+dx<0||x+dx>1515||y+dy<0||y+dy>847)continue;x+=dx;y+=dy;v.push(dx,dy);}out.push(v);}return out;};
 const hb0="(()=>{const h=window.__hb={gaps:[],on:true,last:performance.now()},mc=new MessageChannel();mc.port1.onmessage=()=>{const n=performance.now();h.gaps.push(n-h.last);h.last=n;if(h.on)setTimeout(()=>mc.port2.postMessage(0),4);};mc.port2.postMessage(0);return true})()";
 const hb1="(()=>{const h=window.__hb;h.on=false;return Math.round(Math.max(0,...h.gaps))})()";
 const pending=async()=>!!(await imports()).pending,waitDone=()=>until(async()=>!(await pending()),30000);
 const listHash=()=>I(`(()=>{const log=window.GLTStrokeProtocol.turnLog(),p=window.__a.activePainter,c=document.createElement('canvas');c.width=p.canvas.width;c.height=p.canvas.height;const x=c.getContext('2d',{alpha:p.ctx.getContextAttributes().alpha,willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);window.GLTTurnRender.draw(x,log.items);const d=x.getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let j=0;j<d.length;j++)h=Math.imul(h^d[j],16777619);return {hash:h>>>0,items:log.items.length}})()`);
 const sendNat=(t,L)=>page.main(`(()=>{const L=${JSON.stringify(L)};for(const v of L)ws.send('42'+JSON.stringify([2,7,{t:${t},d:1,v}]));return true})()`);
 // Turno sin estado del servidor con 3 900 trazos nativos de 200 puntos y un trazo GLT: la reconstrucción no cabe en un tramo.
 const prepare=async()=>{await noState();await gltLine(500,.4);await off();await sendNat(turnNo,gen(3900,200,5000));await sleep(1500);};
 const frameCount=()=>frames().length;
 // 1) Entrada bloqueada mientras se reconstruye; nada transmitido; aviso visible; al terminar, imagen idéntica y el trazo vuelve a funcionar.
 await prepare();await page.main(hb0);let f0=frameCount();await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();
 const pend1=await pending();G=await center();
 if(pend1){await line([[300,300],[900,320]]);}
 const notice=await I("[...document.querySelectorAll('#glt-native-canvas *')].map(e=>e.childElementCount===0?e.textContent:'').find(t=>/Reconstruyendo/.test(t))||null");
 const undoDuring=await I('window.__a.activePainter.undoStack.length');await waitDone();const gap1=await page.main(hb1);await sleep(300);
 const s1=await img(),l1=await listHash(),f1=frameCount();
 check('pendiente al montar: la lista grande no cabe en un tramo',pend1,{pend1});
 check('durante la reconstrucción no se admiten trazos ni se transmite nada',undoDuring===0&&f1===f0,{undoDuring,tramas:f1-f0,aviso:notice});
 check('aviso «Reconstruyendo…» visible',!!notice,notice);
 check('al terminar: superficie idéntica a la lista dibujada de una vez',s1.hash===l1.hash,{superficie:s1.hash,lista:l1.hash,items:l1.items});
 check('hilo principal: ningún bloqueo mayor de 150 ms',gap1<=150,{maxMs:gap1});
 await gltLine(650);const okStroke=(await I('window.__a.activePainter.undoStack.length'))>0&&frameCount()>f1;check('después, el trazo GLT funciona y se transmite',okStroke,{tramas:frameCount()-f1});
 // 2) Cambio de revisión a mitad: un trazo nativo nuevo llega durante la reconstrucción; se reinicia y el resultado lo incluye.
 await prepare();await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();const pend2=await pending();
 await page.main(`ws.send('42'+JSON.stringify([2,7,{t:${turnNo},d:1,v:[1,99990,['#ff0000',40,10],100,800,1300,0]}]));true`);await waitDone();await sleep(1500);
 const i2=await imports(),s2=await img(),l2=await listHash(),red=await px(s2.k,700,800);
 check('revisión nueva a mitad: reinicia y la imagen final es la lista completa (con el trazo nuevo)',pend2&&s2.hash===l2.hash&&near(red,[255,0,0],20)&&i2.rebuilt?.items===l2.items,{pend2,superficie:s2.hash,lista:l2.hash,rojo:red,items:[i2.rebuilt?.items,l2.items]});
 // 3) Cambio de turno a mitad: la sesión del turno anterior se desmonta; sin errores y el turno nuevo no hereda la reconstrucción.
 await prepare();await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();const pend3=await pending();const f3=frameCount();
 await page.main("window.__screen('/es/lobby')");await sleep(350);const n3=++round;await page.main(`window.__draw('/es/draw?${n3+1}')`);await sleep(250);game.turn(n3);turnNo=n3;await mounted();await sleep(1500);
 const i3=await imports();check('turno nuevo a mitad: trabajo descartado, sin reconstrucción heredada ni tramas',pend3&&!i3.pending&&!i3.rebuilt&&frameCount()===f3,{pend3,pendiente:i3.pending,rebuilt:i3.rebuilt,tramas:frameCount()-f3});
 // 4) Desactivar a mitad: Lienzo se apaga limpio y sin tramas; al reactivar, la reconstrucción termina idéntica.
 await prepare();await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');await mounted();const pend4=await pending();const f4=frameCount();
 await off();const lc4=await lc();await on();await waitDone();await sleep(300);const s4=await img(),l4=await listHash();
 check('desactivar a mitad: apagado limpio, sin tramas; al reactivar, imagen idéntica',pend4&&lc4==='LOADED'&&frameCount()===f4&&s4.hash===l4.hash,{pend4,lc4,tramas:frameCount()-f4,superficie:s4.hash,lista:l4.hash});
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
