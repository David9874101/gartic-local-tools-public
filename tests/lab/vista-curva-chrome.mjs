// Vista previa en CHROME contra el Gartic simulado: segmentos, curva completa, incremental e híbrida (laboratorio/vista-curva) con las
// mismas muestras, frente a la reconstrucción final de la extensión cargada (GLTTurnRender del mundo aislado de GLT). No toca
// painter.js ni el emisor. Mide: coste JS por movimiento (media y p95 por bloques de 8), coste con rasterizado forzado, latencia
// visible (evento real de CDP → siguiente fotograma, en un lienzo en pantalla con zoom y desplazamiento CSS), memoria (lienzos y
// montón) y exactitud de píxeles; trazos de 2 a 3.000 puntos, grosores, opacidades, borrador y transparencia, cancelación y
// reconstrucción. Chrome --headless=new (rasterizado por software). Presupuesto: < 5 min.
// node tests/lab/vista-curva-chrome.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/vista-curva-chrome.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-vcc-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.').replace("'Network.enable',","'Network.enable', 'Emulation.setDeviceMetricsOverride', 'Emulation.clearDeviceMetricsOverride',");
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(lab,'lib/fake-game.mjs')));
// El prototipo, como script clásico para el mundo aislado (sin export).
const VC=fs.readFileSync(path.join(repo,'laboratorio/vista-curva/vista-curva.mjs'),'utf8').replace(/^export /gm,'');
const rows=[],checks=[],started=Date.now();let chrome,page;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(n,ok,ev)=>{checks.push({n,ok:!!ok,ev});console.log((ok?'ok ':'FALLO ')+n+' '+JSON.stringify(ev??{}).slice(0,330));};
// Código de página: casos fuera de pantalla con la reconstrucción final de GLT (mismo esquema que la prueba de Node).
const RUNNER=`(()=>{${VC};const W=1516,H=848,TR=window.GLTTurnRender,C2=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;},nuevo=()=>C2(W,H);
 const op=(pts,s)=>{const v=s.borrador?[2,0,s.ancho,pts[0][0],pts[0][1]]:[1,0,[s.color,s.ancho,Math.round(s.alfa*10)],pts[0][0],pts[0][1]];for(let i=1;i<pts.length;i++)v.push(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return v;};
 const blanco=k=>{const o=nuevo(),c=o.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,W,H);c.drawImage(k,0,0);return o;};
 const rec=ops=>{const k=nuevo();TR.draw(k.getContext('2d'),ops,true);return k;};
 const dif=(a,b)=>{const A=a.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,B=b.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data;let n=0,f=0,t=0;
  for(let i=0;i<A.length;i+=4){const d=Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]));if(A[i]<252||A[i+1]<252||A[i+2]<252||B[i]<252||B[i+1]<252||B[i+2]<252)t++;if(d>3)n++;if(d>64)f++;}return {pct:Math.round(1000*n/Math.max(1,t))/10,px:n,fuertes:f};};
 const p95=x=>{const s=[...x].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.floor(s.length*.95))]:0;};
 // jsMov: tiempo JS (las órdenes de dibujo se encolan); flush: además fuerza el rasterizado leyendo 1 píxel tras cada movimiento.
 window.__vcCaso=(etq,previas,pts,s,e,flush=false)=>{const v=new Vista(C2,W,H,e),capa=rec(previas);v.inicio({color:s.borrador?'#ffffff':s.color,ancho:s.ancho});
  const P=pts.map(p=>Object.freeze({x:p[0],y:p[1]})),bloques=[],flushT=[];let t0=performance.now();const tIni=t0;
  for(let i=0;i<P.length;i++){if(flush){const a=performance.now();v.mover(P[i]);v.prev.getContext('2d').getImageData(P[i].x,P[i].y,1,1);flushT.push((performance.now()-a)*1000);}else v.mover(P[i]);if(!flush&&i%8===7){const t=performance.now();bloques.push((t-t0)*1000/8);t0=t;}}
  const total=(performance.now()-tIni)*1000;const visto=nuevo(),c=visto.getContext('2d');c.drawImage(capa,0,0);v.componer(c,s.borrador?1:s.alfa);const bytes=v.bytes();v.fin();
  const d=dif(blanco(visto),blanco(rec([...previas,op(pts,s)])));return {etq,estrategia:e,puntos:pts.length,ancho:s.ancho,alfa:s.alfa??1,borrador:!!s.borrador,...d,
   usMov:flush?null:+(total/Math.max(1,P.length)).toFixed(1),usMovP95:flush?null:+p95(bloques).toFixed(1),usFlush:flush?+(flushT.reduce((a,b)=>a+b,0)/flushT.length).toFixed(1):null,usFlushP95:flush?+p95(flushT).toFixed(1):null,mb:+(bytes/1048576).toFixed(2)};};
 window.__vcOp=op;window.__vcRec=rec;window.__vcBlanco=blanco;window.__vcDif=dif;window.__VC={Vista,ESTRATEGIAS,HIBRIDA};return ESTRATEGIAS;})()`;
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p);
 await sleep(1500);for(let i=0;i<40&&!(await I('!!window.GLTTurnRender'));i++)await sleep(100);
 const EST=await I(RUNNER);const gc=async()=>{await page.cdp.send('HeapProfiler.collectGarbage');await sleep(300);return I('performance.memory.usedJSHeapSize');};const heap0=await gc();
 const lin=(n,f)=>Array.from({length:n},(_,i)=>f(n===1?0:i/(n-1)).map(Math.round));
 const TRAZOS={2:[[300,400],[1200,420]],3:[[300,300],[700,650],[1100,300]],4:[[200,600],[520,260],[900,520],[1250,240]],10:lin(10,t=>[200+1000*t,420+220*Math.sin(t*Math.PI*2)]),
  60:lin(60,t=>[200+1000*t,420+220*Math.sin(t*Math.PI*3)]),300:lin(300,t=>[200+1100*t,420+160*Math.sin(t*Math.PI*2)+30*Math.sin(t*40)]),
  1000:lin(1000,t=>[100+1300*t,420+300*Math.sin(t*Math.PI*8)]),3000:lin(3000,t=>[100+1300*t,420+300*Math.sin(t*Math.PI*8)])};
 const caso=async(etq,previas,pts,s,e,flush=false)=>{const r=await I(`window.__vcCaso(${JSON.stringify(etq)},${JSON.stringify(previas)},${JSON.stringify(pts)},${JSON.stringify(s)},${JSON.stringify(e)},${flush})`);rows.push(r);return r;};
 const PIN={color:'#E02020',alfa:1};
 // ═══ A. Puntos y grosores (exactitud + coste JS); con grosor 12 también el coste con rasterizado forzado ═══
 for(const n of [2,3,4,10,60,300,1000,3000])for(const ancho of (n>=1000?[12]:[2,12,40]))for(const e of EST){await caso(`${n} pts`,[],TRAZOS[n],{...PIN,ancho},e);if(ancho===12)await caso(`${n} pts (rasterizado)`,[],TRAZOS[n],{...PIN,ancho},e,true);}
 // ═══ B. Opacidad, borrador y transparencia (la capa es transparente; el borrador quita alfa en la reconstrucción) ═══
 for(const n of [4,60,300])for(const alfa of [.6,.2])for(const e of EST)await caso(`${n} pts opacidad ${alfa}`,[],TRAZOS[n],{...PIN,ancho:12,alfa},e);
 const base=[await I(`window.__vcOp(${JSON.stringify(lin(40,t=>[150+1200*t,300+200*t]))},{color:'#2040E0',ancho:80,alfa:1})`),await I(`window.__vcOp(${JSON.stringify(lin(40,t=>[150+1200*t,650-250*t]))},{color:'#20A040',ancho:60,alfa:.5})`)];
 for(const n of [4,60,300])for(const e of EST)await caso(`${n} pts borrador`,base,TRAZOS[n],{borrador:true,ancho:20},e);
 // ═══ C. En pantalla: zoom y desplazamiento CSS, eventos reales de CDP y latencia visible (evento → fotograma siguiente) ═══
 await page.cdp.send('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});await sleep(300);
 const vivo=async(n,z,dx,dy,e)=>{await I(`(()=>{document.getElementById('vc-host')?.remove();const h=document.createElement('div');h.id='vc-host';Object.assign(h.style,{position:'fixed',left:'0',top:'0',width:'1516px',height:'848px',transformOrigin:'0 0',transform:'translate(${dx}px,${dy}px) scale(${z})',zIndex:2147483646,background:'#fff'});
   const v=new window.__VC.Vista((w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;},1516,848,${JSON.stringify(e)});v.prev.style.cssText='position:absolute;left:0;top:0';h.append(v.prev);
   const cola=document.createElement('canvas');cola.width=1516;cola.height=848;cola.style.cssText='position:absolute;left:0;top:0';h.append(cola);document.documentElement.append(h);
   window.__vv={v,pts:[],lat:[],cola};const capt=ev=>{const r=h.getBoundingClientRect(),k=r.width/1516;return [Math.round((ev.clientX-r.left)/k),Math.round((ev.clientY-r.top)/k)];};
   const pinta=()=>{const c=cola.getContext('2d');c.clearRect(0,0,1516,848);if(v.cola&&v.pts.length>1)c.drawImage(v.colaK,0,0,v.cola.w,v.cola.h,v.cola.x,v.cola.y,v.cola.w,v.cola.h);};
   const mueve=ev=>{const q=capt(ev),u=window.__vv.pts.at(-1);if(u&&u[0]===q[0]&&u[1]===q[1])return;window.__vv.pts.push(q);v.mover({x:q[0],y:q[1]});pinta();const t=ev.timeStamp;requestAnimationFrame(()=>{const mc=new MessageChannel();mc.port1.onmessage=()=>window.__vv.lat.push(performance.now()-t);mc.port2.postMessage(0);});};
   h.addEventListener('pointerdown',ev=>{v.inicio({color:'#E02020',ancho:12});window.__vv.pts=[];mueve(ev);});h.addEventListener('pointermove',ev=>{if(ev.buttons)mueve(ev);});return true;})()`);
  const base=z>1?TRAZOS[n].map(([x,y])=>[Math.round(600+(x-600)*.5),Math.round(420+(y-420)*.5)]):TRAZOS[n],pant=base.map(([x,y])=>[x*z+dx+.37,y*z+dy-.21]);
  if(pant.some(([x,y])=>x<0||y<0||x>1600||y>900))throw Error('trazo fuera de la pantalla en zoom '+z);await M({type:'mouseMoved',x:pant[0][0],y:pant[0][1]});await M({type:'mousePressed',x:pant[0][0],y:pant[0][1],button:'left',buttons:1,clickCount:1});
  for(const p of pant.slice(1))await M({type:'mouseMoved',x:p[0],y:p[1],button:'left',buttons:1});await sleep(150);
  const r=await I(`(()=>{const {v,pts,lat}=window.__vv,visto=document.createElement('canvas');visto.width=1516;visto.height=848;v.componer(visto.getContext('2d'),1);
   const d=window.__vcDif(window.__vcBlanco(visto),window.__vcBlanco(window.__vcRec([window.__vcOp(pts,{color:'#E02020',ancho:12,alfa:1})])));const s=[...lat].sort((a,b)=>a-b);
   return {...d,capturados:pts.length,latMs:+(lat.reduce((a,b)=>a+b,0)/Math.max(1,lat.length)).toFixed(2),latP95:+(s[Math.floor(s.length*.95)]||0).toFixed(2)}})()`);
  await M({type:'mouseReleased',x:pant.at(-1)[0],y:pant.at(-1)[1],button:'left',buttons:0,clickCount:1});await I("document.getElementById('vc-host').remove();true");
  const f={etq:`${n} pts en pantalla zoom ${z}`,estrategia:e,puntos:n,ancho:12,alfa:1,borrador:false,...r};rows.push(f);return f;};
 for(const [z,dx,dy] of [[0.7,40,30],[1,0,0],[1.6,-420,-250]])for(const n of [4,60,300])for(const e of EST)await vivo(n,z,dx,dy,e);
 await page.cdp.send('Emulation.clearDeviceMetricsOverride');
 // ═══ D. Cancelación, reconstrucción e inmutabilidad ═══
 const D=await I(`(()=>{const {Vista}=window.__VC,C2=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;},out={};
  const v=new Vista(C2,1516,848,'hibrida');v.inicio({color:'#000',ancho:20});for(let i=0;i<120;i++)v.mover({x:200+i*8,y:300+(i%7)*9});v.cancelar();const d=v.prev.getContext('2d',{willReadFrequently:true}).getImageData(0,0,1516,848).data;let t=0;for(let i=3;i<d.length;i+=4)if(d[i])t++;
  v.mover({x:5,y:5});out.cancelar={tinta:t,cola:v.cola,puntos:v.pts.length,activo:v.activo};
  const a=window.__vcOp([[100,100],[400,300],[800,200]],{color:'#E02020',ancho:12,alfa:1}),b=window.__vcOp([[300,600],[700,500]],{color:'#2040E0',ancho:30,alfa:.6});
  const r1=window.__vcRec([a]),r2=window.__vcRec([a,b]),r1b=window.__vcRec([a]),r2b=window.__vcRec([a,b]);out.reconstruir={deshacer:window.__vcDif(window.__vcBlanco(r1),window.__vcBlanco(r1b)).px,rehacer:window.__vcDif(window.__vcBlanco(r2),window.__vcBlanco(r2b)).px};
  const pts=[[10,10],[50,80],[90,20]],antes=JSON.stringify(window.__vcOp(pts,{color:'#E02020',ancho:12,alfa:1}));let err=null;try{for(const e of window.__VC.ESTRATEGIAS)window.__vcCaso('inmutable',[],pts,{color:'#E02020',ancho:12,alfa:1},e);}catch(x){err=String(x);}
  out.inmutable={err,igual:JSON.stringify(window.__vcOp(pts,{color:'#E02020',ancho:12,alfa:1}))===antes&&JSON.stringify(pts)==='[[10,10],[50,80],[90,20]]'};return out;})()`);
 const heap1=await gc();

 // ═══ Comprobaciones ═══
 const R=(e,f)=>rows.filter(r=>r.estrategia===e&&(!f||f(r))),de=(r,e)=>rows.find(x=>x.etq===r.etq&&x.ancho===r.ancho&&x.alfa===r.alfa&&x.borrador===r.borrador&&x.estrategia===e&&(x.usFlush===null)===(r.usFlush===null));
 const exactas=R('completa',r=>r.px!==undefined);check('C1 la curva completa coincide con la reconstrucción final de GLT en todos los casos (0 px)',exactas.every(r=>r.px===0),exactas.filter(r=>r.px).map(r=>r.etq+' g'+r.ancho+': '+r.px));
 const H=R('hibrida');
 check('C2 híbrida exacta (0 px) hasta 64 puntos: grosores, opacidades, borrador, zoom y desplazamiento',H.filter(r=>r.puntos<=64).every(r=>r.px===0),H.filter(r=>r.puntos<=64&&r.px).map(r=>r.etq+' g'+r.ancho+': '+r.px));
 // Por encima de 64 puntos la híbrida NO es exacta al píxel: queda la unión entre el tramo fijo y lo reciente. Tolerancia explícita
 // (fijada tras medir la v2, 2026-11-07): ≤ 2 % de píxeles distintos y píxeles fuertes ≤ 0,05 % de la tinta y ≤ 10. Se informa el recuento real.
 const tinta=r=>r.px/Math.max(1e-9,r.pct/100);check('C3 híbrida por encima de 64 puntos: ≤ 2 % distintos y fuertes ≤ 0,05 % de la tinta (máx. 10)',H.filter(r=>r.puntos>64).every(r=>r.pct<=2&&r.fuertes<=10&&r.fuertes<=.0005*tinta(r)),H.filter(r=>r.puntos>64&&r.fuertes).map(r=>`${r.etq} g${r.ancho}: ${r.pct}% ${r.fuertes}f`));
 check('C4 híbrida nunca peor que segmentos (píxeles fuertes)',H.every(r=>{const a=de(r,'segmentos');return !a||r.fuertes<=a.fuertes;}),H.filter(r=>{const a=de(r,'segmentos');return a&&r.fuertes>a.fuertes;}).map(r=>r.etq));
 const jsH=H.filter(r=>r.usMov!==null&&r.usMov!==undefined);check('C5 coste JS de la híbrida: media ≤ 100 µs y p95 (bloques de 8) ≤ 250 µs, también con 3.000 puntos',jsH.every(r=>r.usMov<=100&&r.usMovP95<=250),jsH.filter(r=>!(r.usMov<=100&&r.usMovP95<=250)).map(r=>`${r.etq} g${r.ancho}: ${r.usMov}/${r.usMovP95}`));
 const fl=R('hibrida',r=>r.usFlush!==null&&r.usFlush!==undefined);check('C6 con rasterizado forzado, la híbrida cuesta como mucho 1,5× los segmentos + 0,3 ms de media',fl.every(r=>r.usFlush<=1.5*de(r,'segmentos').usFlush+300),fl.map(r=>`${r.puntos}: ${r.usFlush}/${de(r,'segmentos').usFlush} µs`));
 const vis=R('hibrida',r=>r.latMs!==undefined);check('C7 latencia visible de la híbrida a lo sumo 2 ms peor que los segmentos (media)',vis.every(r=>r.latMs<=de(r,'segmentos').latMs+2),vis.map(r=>`${r.etq}: ${r.latMs}/${de(r,'segmentos').latMs} ms`));
 check('C8 memoria: la híbrida añade ≤ 0,5 MB de lienzos a la vista previa',H.filter(r=>r.mb).every(r=>r.mb-1516*848*4/1048576<=.5),{max:Math.max(...H.filter(r=>r.mb).map(r=>r.mb))});
 check('C9 cancelar deja la vista previa vacía y sin cola; deshacer y rehacer reconstruyen idéntico; los puntos y la operación no cambian',D.cancelar.tinta===0&&D.cancelar.cola===null&&D.cancelar.puntos===0&&!D.cancelar.activo&&D.reconstruir.deshacer===0&&D.reconstruir.rehacer===0&&!D.inmutable.err&&D.inmutable.igual,D);
 check('C10 montón de la página tras recolección forzada: crecimiento < 30 MB tras todos los casos',(heap1-heap0)/1048576<30,{mb:+((heap1-heap0)/1048576).toFixed(1)});
 // Tabla resumen.
 console.log('\ncaso'.padEnd(34),'g'.padStart(3),...EST.map(e=>('| '+e).padEnd(31)));const ya=new Set();
 for(const r of rows){const k=r.etq+r.ancho+r.alfa+r.borrador+(r.usFlush===null);if(ya.has(k))continue;ya.add(k);
  console.log(r.etq.padEnd(34),String(r.ancho).padStart(3),...EST.map(e=>{const x=de(r,e);if(!x)return '| —'.padEnd(31);const c=x.latMs!==undefined?`${x.latMs}ms`:x.usFlush!==null&&x.usFlush!==undefined?`${x.usFlush}µs rast`:`${x.usMov}µs`;return `| ${String(x.pct).padStart(5)}% ${String(x.fuertes).padStart(5)}f ${c}`.padEnd(31);}));}
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,500)});}
finally{try{page?.close();}catch{}try{await chrome?.close();}catch{}try{game.close();}catch{}}
const ok=checks.filter(c=>c.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,ok,total:checks.length,checks,rows,ms:Date.now()-started},null,1));
console.log(`\n${ok}/${checks.length} correctas (${Math.round((Date.now()-started)/1000)} s) · ${output}`);process.exitCode=ok===checks.length?0:1;
