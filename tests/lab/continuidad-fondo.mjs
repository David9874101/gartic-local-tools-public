// Continuidad con fondos heredados (SIMULADO): reconstrucción P1 con fondo (DIBUJOS CON FONDO), dibujo heredado (KEEP DRAWING),
// trazos nativos, borrador y transparencias, ciclos repetidos, cambio de formato y limpieza. El Gartic falso imita las capas del
// bundle; no es validación real.
// Extensión real + Gartic falso, solo loopback, presupuesto de 240 s. node tests/lab/continuidad-fondo.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/continuidad-fondo.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-cont-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fake=fake.replace('pending=parse(pending);});','pending=parse(pending);if(chunk[0]===0x88){sock.end(Buffer.from([0x88,0]));conns.delete(sock);}});').replace('turn: n => {','send: t => { for (const c of conns) c.write(frame(t)); }, turn: n => {').replace("window.__screen=r=>{","window.__drawFmt=(r,w,h)=>{const cw=Math.round(400*w/h);document.getElementById('app').innerHTML='';history.pushState({},'',r);document.getElementById('app').innerHTML=${JSON.stringify(DRAW)}.split('width=\"1516\" height=\"848\"').join('width=\"'+w+'\" height=\"'+h+'\"').split('width:715px;height:400px').join('width:'+cw+'px;height:400px');};window.__screen=r=>{");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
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
 const INH=[[1,301,['#cc0000',24,10],80,360,300,0,300,20],[1,302,['#0050cd',16,4],150,330,0,120]];
 // 1) Fondo vacío: estado del turno sin listas. La base es conocida y vacía; la reconstrucción coincide con el lienzo local.
 await roundBg({});await set("p.setTool('brush');p.setColor('#d00000');p.setSize(18);p.setOpacity(1)");await line([[100,500],[700,520]]);await queueEmpty();
 const e0=await img();await off();await on();const e1=await img(),ei=await imports(),ed=await diff(e0.k,e1.k);
 check('1 fondo vacío: base vacía y reconstrucción igual al lienzo local',ei?.rebuilt?.base&&ei.rebuilt.base.background===0&&ei.rebuilt.base.inherited===0&&ed.pct<=3,{base:ei?.rebuilt?.base??null,...ed});
 // 2-3) Fondo preexistente con varias herramientas (rect. relleno, pincel, rectángulo, línea, relleno, borrador).
 await roundBg({background:BG});const h0=await img();const bgPts=[[50,50],[1100,130],[200,150],[300,440],[1300,575]],bgRef=[];for(const q of bgPts)bgRef.push(await px(h0.k,...q));
 await set("p.setTool('brush');p.setColor('#d00000');p.setSize(20);p.setOpacity(1)");await line([[500,500],[900,500]]);await queueEmpty();const b0=await img();
 const f0=frames().length;await off();const nb=await notices();await on();const b1=await img(),bi=await imports(),bd=await diff(b0.k,b1.k),bgR=[];for(const q of bgPts)bgR.push(await px(b1.k,...q));
 check('2 fondo preexistente: el aviso P2 sale con trazos GLT',nb.includes('lienzo-oculto'),{avisos:nb});
 check('2 fondo preexistente: reconstrucción con la base del servidor',bi?.rebuilt?.base?.background===BG.length,{rebuilt:bi?.rebuilt});
 check('3 fondo con varias herramientas: píxeles del fondo iguales a la capa nativa',bgR.every((c,i)=>near(c,bgRef[i])),{puntos:bgPts,nativo:bgRef,reconstruido:bgR});
 check('2 fondo preexistente: reconstrucción ≈ lienzo local (≤3 %)',bd.pct<=3,bd);
 check('reactivar no transmite nada',frames().length===f0,{tramas:frames().length-f0});
 // 4-5) Fondo + GLT intercalado con trazos nativos nuevos (registro con nativos: antes no se copiaba ninguna capa).
 await set("p.setColor('#d00000');p.setSize(20)");await line([[600,600],[800,600]]);await queueEmpty();
 await nat([1,1,['#000000',20,5],700,560,0,40,0,40,0,40]);await sleep(300);
 await set("p.setColor('#009000');p.setSize(20)");await line([[600,650],[800,650]]);await queueEmpty();const i0=await img();
 await off();await on();const i1=await img(),ii=await imports();
 const at=async q=>await px(i1.k,...q),cross1=await at([700,600]),cross2=await at([700,650]),only=await at([700,575]),bgK=await at([50,50]);
 check('4 orden GLT/nativo/GLT: nativo translúcido sobre el rojo y verde encima',near(cross1,[104,0,0],16)&&near(cross2,[0,144,0],16),{nativoSobreRojo:cross1,verdeSobreNativo:cross2,nativos:ii?.rebuilt?.native});
 check('5 fondo + nativos nuevos: el fondo sigue en la reconstrucción',near(bgK,bgRef[0])&&ii?.rebuilt?.native>0,{fondo:bgK,esperado:bgRef[0],rebuilt:ii?.rebuilt});
 check('9 sin duplicación: el nativo translúcido sobre blanco no se oscurece',near(only,[128,128,128],14),{nativoSolo:only});
 // 6) Desactivar y reactivar tres veces: imagen idéntica y sin tramas.
 const f6=frames().length,hs=[];for(let k=0;k<3;k++){await off();await on();hs.push((await img()).hash);}
 check('6 tres ciclos: sin duplicar píxeles ni transmitir',hs.every(h=>h===i1.hash)&&frames().length===f6,{hashes:hs,ref:i1.hash,tramas:frames().length-f6});
 // 8) Borrador y transparencia GLT sobre el fondo. En Gartic el borrador de la capa de dibujo deja ver el fondo; el pintor GLT en
 // vivo pinta blanco (divergencia conocida, se registra). Translúcido: la mezcla sobre el fondo debe coincidir.
 await set("p.setTool('eraser');p.setSize(30)");await line([[350,200],[600,200]]);await set("p.setTool('brush');p.setColor('#0050cd');p.setSize(24);p.setOpacity(.4)");await line([[350,100],[600,100]]);await queueEmpty();
 const t0=await img();await off();await on();const t1=await img(),er0=await px(t0.k,450,200),er1=await px(t1.k,450,200),tr0=await px(t0.k,450,100),tr1=await px(t1.k,450,100);
 check('8 borrador GLT sobre el fondo: la reconstrucción deja ver el fondo (como la capa nativa)',near(er1,bgRef[0]),{reconstruido:er1,fondo:bgRef[0],vivoGLT:er0,nota:'el pintor GLT en vivo muestra '+(near(er0,[255,255,255])?'blanco':'otro color')});
 check('8 transparencia GLT sobre el fondo: misma mezcla en vivo y reconstruida',near(tr0,tr1,10),{vivo:tr0,reconstruido:tr1});
 // KEEP DRAWING simulado: dibujo heredado en la capa de dibujo (draw + [11,id]) y trazo nativo nuevo.
 await roundBg({inherited:INH});const k0=await img(),kRef=await px(k0.k,230,362);await set("p.setTool('brush');p.setColor('#009000');p.setSize(14);p.setOpacity(1)");await line([[600,300],[900,300]]);await queueEmpty();
 await nat([1,1,['#000000',12,10],600,700,300,0]);await sleep(300);await off();await on();const k1=await img(),ki=await imports(),kOut=await px(k1.k,230,362);
 check('KEEP simulado: el dibujo heredado sigue tras reactivar con nativos',near(kOut,kRef)&&ki?.rebuilt?.base?.inherited===INH.length&&ki.rebuilt.base.marks===1,{heredado:kOut,esperado:kRef,base:ki?.rebuilt?.base});
 // 7) Cambio de formato entre rondas (848×848) con fondo y nativos.
 const BG2=[[6,401,['#c8f0c8',1,10],0,0,848,200],[1,402,['#3366ff',20,10],100,600,500,0]];
 await roundBg({background:BG2,fmt:[848,848]});const q0=await img(),qRef=await px(q0.k,400,100);await set("p.setTool('brush');p.setColor('#d00000');p.setSize(16);p.setOpacity(1)");await line([[100,400],[700,400]]);await queueEmpty();
 await nat([1,1,['#000000',12,10],100,450,600,0]);await sleep(300);await off();await on();const q1=await img(),qi=await imports(),qOut=await px(q1.k,400,100);
 check('7 cambio de formato: 848×848 con fondo tras reactivar',q1.w===848&&q1.h===848&&near(qOut,qRef)&&qi?.rebuilt?.base?.background===BG2.length,{w:q1.w,h:q1.h,fondo:qOut,esperado:qRef,base:qi?.rebuilt?.base});
 // 10) Limpieza al terminar la ronda: en el vestíbulo no queda base ni registro; la ronda siguiente sin fondo no hereda el anterior.
 await page.main("window.__screen('/es/lobby')");await sleep(600);const lg=await I('(()=>{const l=window.GLTStrokeProtocol.turnLog();return l?{items:l.items.length,base:l.base}:null})()');
 await roundBg({lists:false});await set("p.setTool('brush');p.setColor('#d00000');p.setSize(18);p.setOpacity(1)");await line([[100,500],[700,520]]);await queueEmpty();await off();await on();const z1=await img(),zi=await imports(),zOut=await px(z1.k,50,50);
 check('10 limpieza: sin base en el vestíbulo y la ronda siguiente no arrastra el fondo',(!lg||(lg.items===0&&!lg.base))&&near(zOut,[255,255,255]),{vestibulo:lg,pixelFondoAnterior:zOut,base:zi?.rebuilt?.base??null});
 // 11) Estado tras recarga: la lista del turno trae lo ya dibujado (sin marca). Entra en la reconstrucción; el deshacer
 // nativo retira lo posterior a la marca y nunca lo heredado.
 const PRE=[[1,51,['#ff8800',22,10],100,250,400,0],[1,52,['#8800ff',22,10],100,300,400,0]];
 // Como una página recién cargada: el primer estado del turno ya trae lo dibujado antes (tras la marca).
 await roundBg({inherited:INH,extra:PRE});
 await set("p.setTool('brush');p.setColor('#009000');p.setSize(14);p.setOpacity(1)");await line([[600,600],[900,600]]);await queueEmpty();
 await page.main(`ws.send('42'+JSON.stringify([2,7,{t:${turnNo},d:2,v:52}]));ws.send('42'+JSON.stringify([2,7,{t:${turnNo},d:2,v:301}]));true`);await sleep(300);
 await off();await on();const p1=await img(),pi=await imports(),pre1=await px(p1.k,300,250),pre2=await px(p1.k,300,300),inh=await px(p1.k,230,362),lg11=await I('(()=>{const l=window.GLTStrokeProtocol.turnLog();return {s:l.server,g:l.glt,n:l.native,floor:l.base?.floor}})()');
 check('11 recarga: lo dibujado antes entra; el deshacer nativo retira lo posterior a la marca y no lo heredado',near(pre1,[255,136,0])&&near(pre2,[255,255,255])&&near(inh,kRef),{naranja:pre1,moradoDeshecho:pre2,heredado:inh,registro:lg11,rebuilt:pi?.rebuilt});
 // 12) Un estado posterior por el mismo socket no sustituye la lista (escrituras en vuelo).
 game.send('42'+JSON.stringify([2,11,{screen:5,turnNum:turnNo,draw:[[1,61,['#000000',40,10],100,100,1300,0]]}]));await sleep(300);const lg12=await I('(()=>{const l=window.GLTStrokeProtocol.turnLog();return {s:l.server,g:l.glt,floor:l.base?.floor}})()');
 check('12 estado repetido por el mismo socket: lista sin cambios',lg12.s===lg11.s&&lg12.g===lg11.g&&lg12.floor===lg11.floor,{antes:lg11,despues:lg12});
 // 13) Reconexión del socket (como la de Socket.IO): el servidor envía el estado al socket nuevo; después desactivar y reactivar
 // vuelve a montar Lienzo y la reconstrucción incluye lo dibujado antes de reconectar, sin tramas nuevas al reactivar.
 await roundBg({background:BG});await set("p.setTool('brush');p.setColor('#d00000');p.setSize(20);p.setOpacity(1)");await line([[500,500],[900,500]]);await queueEmpty();const r0=await img();
 await page.main('ws.close();true');await until(()=>page.main('ws.readyState===1'),5000);await sleep(300);
 game.send('42'+JSON.stringify([2,11,{screen:5,turnNum:turnNo,background:BG}]));await sleep(800);const sock=await I('window.GLTStrokeProtocol.status().socketOpen');
 const f13=frames().length;await off();await on();const r1=await img(),ri=await imports(),d13=await diff(r0.k,r1.k);
 check('13 reconexión + desactivar/reactivar: Lienzo se vuelve a montar con fondo y trazos',sock&&d13.pct<=3&&ri?.rebuilt?.glt>0&&frames().length===f13,{socketAbierto:sock,...d13,rebuilt:ri?.rebuilt,tramas:frames().length-f13});
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
