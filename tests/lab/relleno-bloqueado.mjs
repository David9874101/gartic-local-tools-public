// Rellenos en modo «fillBlock» (SIMULADO): en Gartic real con animación la barra no tiene rectángulo/elipse rellenos ni cubeta y el
// servidor descarta las operaciones 6, 7 y 8 (medido). Aquí el Gartic falso cambia su barra a la de ese modo: GLT oculta su lazo, no
// elige lazo ni cubeta por atajo, devuelve al pincel una herramienta de relleno ya elegida y no envía ninguna operación 6, 7 u 8.
// Con la barra normal todo vuelve. Extensión real + Gartic falso, solo loopback, presupuesto de 240 s.
// node tests/lab/relleno-bloqueado.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/relleno-bloqueado.json'));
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
 const tools=()=>frames().filter(f=>f.d===1&&Array.isArray(f.v)).map(f=>f.v[0]);
 const lassoBtn="[...document.querySelectorAll('.tools .tool.glt-extra')].find(b=>/Lazo/.test(b.title||b.getAttribute('aria-label')||''))";
 const btnState=()=>I(`(()=>{const b=${lassoBtn};return b?{existe:true,oculto:getComputedStyle(b).display==='none'||!b.getClientRects().length}:{existe:false}})()`);
 const clickEl=async sel=>{const xy=await I(`(()=>{const b=${sel};if(!b||!b.getClientRects().length)return null;const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);if(!xy)return false;await M({type:'mouseMoved',x:xy[0],y:xy[1]});await M({type:'mousePressed',x:xy[0],y:xy[1],button:'left',buttons:1,clickCount:1});await M({type:'mouseReleased',x:xy[0],y:xy[1],button:'left',buttons:0,clickCount:1});await sleep(150);return true;};
 const key=async(code,k)=>{await K({type:'rawKeyDown',key:k,code,windowsVirtualKeyCode:k.toUpperCase().charCodeAt(0)});await K({type:'keyUp',key:k,code,windowsVirtualKeyCode:k.toUpperCase().charCodeAt(0)});await sleep(250);};
 const tool=()=>I('(()=>{const p=window.__a.activePainter;return p.tool+(p.tool==="shape"?p.shapeKind:"")})()');
 const notice=()=>I("[...document.querySelectorAll('#glt-native-canvas *')].map(e=>e.childElementCount===0?e.textContent:'').find(t=>/no guarda los rellenos/.test(t))||null");
 // Barra del modo animación en el Gartic falso: sin cubeta (ni rellenos), con cuentagotas; y vuelta a la normal.
 const animBar=on=>page.main(`(()=>{if(!document.getElementById('__toolcss')){const st=document.createElement('style');st.id='__toolcss';st.textContent='.tools .tool{display:inline-block}';document.head.append(st);}const f=document.querySelector('.tools .tool.fil');if(${on}){if(f){window.__fil=f;f.remove();}if(!document.querySelector('.tools .tool.dropper')){const d=document.createElement('div');d.className='tool dropper';document.querySelector('.tools .tool.ers').after(d);}}else{document.querySelector('.tools .tool.dropper')?.remove();if(window.__fil&&!document.querySelector('.tools .tool.fil'))document.querySelector('.tools .tool.ers').after(window.__fil);}return true})()`);
 const lassoStroke=async y=>{await line([[300,y],[700,y],[700,y+150],[300,y+150]]);await queueEmpty();};
 await noState();
 // 1) Modo normal: el lazo existe y se envía como 8.
 const b1=await btnState();await clickEl(lassoBtn);const t1=await tool();let n0=tools().length;await lassoStroke(150);const sent1=tools().slice(n0);
 check('modo normal: botón del lazo visible y el lazo se envía (herramienta 8)',b1.existe&&!b1.oculto&&t1==='lasso'&&sent1.includes(8),{boton:b1,herramienta:t1,enviadas:sent1});
 // 2) Barra de animación con el lazo elegido: botón oculto, vuelta al pincel y aviso.
 await clickEl(lassoBtn);await animBar(true);await sleep(600);
 const b2=await btnState(),t2=await tool(),av2=await notice();
 check('animación: el botón del lazo se oculta y el lazo elegido vuelve al pincel con aviso',b2.existe&&b2.oculto&&t2==='brush'&&!!av2,{boton:b2,herramienta:t2,aviso:av2});
 // 3) Atajos: Relleno (G) y Lazo (L) no eligen herramientas de relleno.
 await key('KeyG','g');const tg=await tool();await key('KeyL','l');const tl=await tool();
 check('animación: los atajos de relleno y lazo no eligen herramientas de relleno',!['fill','lasso'].includes(tg)&&!['fill','lasso'].includes(tl),{G:tg,L:tl});
 // 4) Forma rellena elegida por la API: vuelve al pincel; y nada de lo dibujado sale como 6, 7 u 8.
 await set("p.setShape(6)");await sleep(500);const t4=await tool();n0=tools().length;await lassoStroke(450);await set("p.setTool('brush')");await line([[200,700],[900,720]]);await queueEmpty();const sent4=tools().slice(n0);
 check('animación: una forma rellena vuelve al pincel y no se envía ninguna operación 6, 7 u 8',t4==='brush'&&sent4.length>0&&!sent4.some(t=>t===6||t===7||t===8),{herramienta:t4,enviadas:sent4});
 // 5) Barra normal otra vez: el lazo vuelve y funciona.
 await animBar(false);await sleep(600);const b5=await btnState();await clickEl(lassoBtn);const t5=await tool();n0=tools().length;await lassoStroke(300);const sent5=tools().slice(n0);
 check('barra normal otra vez: el lazo vuelve y se envía',b5.existe&&!b5.oculto&&t5==='lasso'&&sent5.includes(8),{boton:b5,herramienta:t5,enviadas:sent5});
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
