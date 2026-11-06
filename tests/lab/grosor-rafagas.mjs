// Ráfagas de grosor (SIMULADO): como en Gartic real, la selección nativa (.sel) de un botón de grosor pulsado por GLT llega en un
// renderizado posterior (aquí, con un retardo configurable); antes, el Gartic falso la cambiaba dentro del propio clic. Cada ráfaga
// de [ / ] (teclado o TourBox) y de la rueda debe acabar exactamente en el grosor esperado, pase o no por grosores nativos
// (4, 12, 20, 28, 36); la selección manual en Gartic (clic real) sigue mandando; con el trazo en marcha, el trazo conserva su grosor.
// Registra por evento: tiempo, entrada, grosor anterior, solicitado y final, y los cambios de .sel con su origen (GLT o usuario).
// node tests/lab/grosor-rafagas.mjs [--glt CARPETA] [--out ARCHIVO]
// node tests/lab/render-tramos.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/grosor-rafagas.json'));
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
 // Retardo de la selección nativa para los clics no confiables (los que hace GLT). Los clics reales del usuario se dejan tal cual.
 await page.main(`window.__selDelay=0;window.__th=[];const idx=h=>[...document.querySelectorAll('.thickness')].indexOf(h);
  window.addEventListener('click',e=>{const h=e.target.closest?.('.thickness');if(!h)return;window.__th.push({t:performance.now(),ev:'clic',i:idx(h),origen:e.isTrusted?'usuario':'GLT'});
   // Como un renderizado de Gartic: muestra el ÚLTIMO estado pedido; un clic real (síncrono en el falso) anula lo pendiente.
   if(e.isTrusted){clearTimeout(window.__selT);window.__selT=0;window.__selP=null;return;}
   if(window.__selDelay>0){e.stopImmediatePropagation();window.__selP=h;if(!window.__selT)window.__selT=setTimeout(()=>{const x=window.__selP;window.__selT=0;window.__selP=null;if(!x)return;document.querySelectorAll('.thickness.sel').forEach(y=>y.classList.remove('sel'));x.classList.add('sel');},window.__selDelay);}},true);
  new MutationObserver(r=>{for(const m of r)if(m.target.classList?.contains('thickness')&&m.target.classList.contains('sel'))window.__th.push({t:performance.now(),ev:'sel',i:idx(m.target)});}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});true`);
 const KEY={']':['BracketRight',221],'[':['BracketLeft',219]};
 const press=async k=>{const [code,vk]=KEY[k];await K({type:'rawKeyDown',code,key:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});await K({type:'keyUp',code,key:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});};
 const S=await I('window.__a.sizes'),size=()=>I('window.__a.activePainter.size');
 const expect=(v,steps)=>{let i=S.indexOf(v);for(const d of steps)i=Math.max(0,Math.min(S.length-1,i+d));return S[i];};
 const log=[];const settle=async d=>{await sleep(Math.max(250,d*3)+150);};
 const setStart=async(v,d)=>{await I(`window.__a.setBrushSize(${v});true`);await settle(d);};
 // Una ráfaga: pulsaciones seguidas sin esperas (como la perilla de TourBox) y el grosor final tras asentarse la selección nativa.
 const burst=async(name,d,start,keys,gap=0)=>{await page.main(`window.__selDelay=${d};window.__th=[];true`);await setStart(start,d);const t0=Date.now();const ev=[];
  for(const k of keys){const a=await size();await press(k);ev.push({t:Date.now()-t0,entrada:k,antes:a,despues:await size()});if(gap)await sleep(gap);}
  await settle(d);const fin=await size(),want=expect(start,keys.map(k=>k===']'?1:-1)),dom=await page.main('window.__th.slice()');
  const row={name,retardo:d,inicio:start,pulsaciones:keys.length,esperado:want,final:fin,ok:fin===want,eventos:ev,dom};log.push(row);return row;};
 const U=n=>Array(n).fill(']'),D=n=>Array(n).fill('[');
 const cases=[['5 ] desde 3 (cruza 4)',3,U(5)],['5 ] desde 10 (cruza 12)',10,U(5)],['3 ] desde 18 (cruza 20)',18,U(3)],['3 ] desde 24 (cruza 28)',24,U(3)],['3 ] desde 32 (cruza 36)',32,U(3)],
  ['5 [ desde 14 (cruza 12)',14,D(5)],['5 [ desde 24 (cruza 20)',24,D(5)],['3 [ desde 32 (cruza 28)',32,D(3)],['10 ] desde 1',1,U(10)],['10 [ desde 42',42,D(10)],['20 ] desde 1',1,U(20)],['20 [ desde 200',200,D(20)],
  ['alterna ][ x20 desde 12',12,Array.from({length:20},(_,i)=>i%2?'[':']')],['alterna ]][ x21 desde 3',3,Array.from({length:21},(_,i)=>i%3===2?'[':']')],['máximo: 5 ] desde 160',160,U(5)],['mínimo: 5 [ desde 3',3,D(5)]];
 const res={};for(const d of [0,40,120]){res[d]=[];for(const [n,s,k] of cases)res[d].push(await burst(n,d,s,k));}
 // Con una pausa corta entre pulsaciones (giro lento) y retardo grande.
 res.lento=[];for(const [n,s,k] of cases.slice(0,8))res.lento.push(await burst(n+' (pausa 30 ms)',120,s,k,30));
 const sum=rs=>({ok:rs.filter(r=>r.ok).length,total:rs.length,fallos:rs.filter(r=>!r.ok).map(r=>`${r.name}: ${r.final}≠${r.esperado}`)});
 check('control sin retardo: todas las ráfagas exactas',sum(res[0]).ok===cases.length,sum(res[0]));
 check('selección nativa con 40 ms de retardo: todas las ráfagas exactas',sum(res[40]).ok===cases.length,sum(res[40]));
 check('selección nativa con 120 ms de retardo: todas las ráfagas exactas',sum(res[120]).ok===cases.length,sum(res[120]));
 check('giro lento (30 ms entre pasos) con 120 ms de retardo: exactas',sum(res.lento).ok===res.lento.length,sum(res.lento));
 // Cada pulsación da exactamente un paso al instante (ni se pierde ni se duplica).
 const steps=Object.values(res).flat().flatMap(r=>r.eventos).filter(e=>S.indexOf(e.despues)-S.indexOf(e.antes)!==(e.entrada===']'?(e.antes===200?0:1):(e.antes===1?0:-1)));
 check('cada pulsación avanza exactamente un paso al instante',steps.length===0,steps.slice(0,5));
 // Rueda del ratón sobre el control de grosor (otra entrada de la misma función).
 await page.main('window.__selDelay=120;true');await setStart(10,120);const wb=await I(`(()=>{const r=document.querySelector('.glt-size').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
 for(let i=0;i<5;i++)await M({type:'mouseWheel',x:wb[0],y:wb[1],deltaX:0,deltaY:-100});await settle(120);const wheel=await size();
 check('rueda: 5 pasos arriba desde 10 con retardo 120 ms → 20',wheel===expect(10,[1,1,1,1,1]),{wheel});
 // Selección manual en Gartic (clic real en un botón nativo): manda, también con un eco de GLT pendiente.
 const nativeXY=i=>page.main(`(()=>{const b=[...document.querySelectorAll('.thickness')][${i}];b.style.setProperty('display','inline-block','important');b.style.setProperty('visibility','visible','important');b.style.setProperty('width','24px','important');b.style.setProperty('height','24px','important');const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
 const click=async([x,y])=>{await M({type:'mouseMoved',x,y});await M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});await M({type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});};
 await page.main('window.__selDelay=120;true');await setStart(7,120);await click(await nativeXY(2));await settle(120);const man1=await size(),c1=await I('document.documentElement.dataset.gltCustomSize??null');
 await press(']');await settle(120);const man1b=await size();
 await setStart(10,120);await press(']');await press(']');await click(await nativeXY(3));await settle(120);const man2=await size();
 await page.main(`[...document.querySelectorAll('.thickness')].forEach(b=>b.removeAttribute('style'));true`);
 check('selección manual en Gartic: 20 manda (sin grosor fino) y ] sigue desde 20',man1===20&&c1===null&&man1b===24,{man1,c1,man1b});
 check('selección manual justo después de una ráfaga que pulsó 12: gana la manual (28)',man2===28,{man2});
 // Con el trazo en marcha: la ráfaga no cambia el trazo activo y el siguiente usa el grosor final exacto.
 await page.main('window.__selDelay=120;true');await setStart(10,120);let f0=frames().length;const a=P(200,500),b=P(1300,500);
 await M({type:'mouseMoved',x:a[0],y:a[1]});await M({type:'mousePressed',x:a[0],y:a[1],button:'left',buttons:1,clickCount:1});
 for(let k=1;k<=30;k++){await M({type:'mouseMoved',x:a[0]+(b[0]-a[0])*k/30,y:a[1],button:'left',buttons:1});if(k===10)for(let j=0;j<5;j++)await press(']');}
 await M({type:'mouseReleased',x:b[0],y:b[1],button:'left',buttons:0,clickCount:1});await settle(120);const after=await size();await line([[200,650],[1300,650]]);await queueEmpty();
 const fr=frames().slice(f0).filter(f=>f.d===1||f.d===3),ids=[...new Set(fr.map(f=>f.v[1]))],cfg=ids.map(id=>[...new Set(fr.filter(f=>f.v[1]===id).map(f=>f.v[2][1]))]);
 check('trazo activo: conserva 10; el siguiente usa 20 (5 pasos, cruzando 12), igual en local y en la trama',after===20&&ids.length===2&&JSON.stringify(cfg)==='[[10],[20]]',{after,cfg});
 const bad=frames().filter(f=>Array.isArray(f.v)&&f.v[0]===1&&!Number.isInteger(f.v[2][1]));
 check('ninguna trama con grosor no entero',bad.length===0,bad.slice(0,3));
 check('sin excepciones de ejecución',page.errors.length===0,page.errors);
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output.replace(/\.json$/,'-eventos.json'),JSON.stringify(log,null,1));
}catch(e){check('arnés completado',false,String(e.stack||e));}
finally{page?.close();await chrome?.close();game.close();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,elapsedMs:Date.now()-started,rows},null,2));fs.rmSync(T,{recursive:true,force:true});console.log(`${rows.filter(x=>x.ok).length}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=rows.some(x=>!x.ok)?1:0;}
