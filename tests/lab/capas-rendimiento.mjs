// Capas locales (EXPERIMENTAL) · Rendimiento con 1, 2, 4 y 8 capas y 20 o 100 operaciones por capa, frente al pintor normal de GLT.
// Mide en la página (performance.now): movimiento del lápiz (600 eventos), fin del trazo, reconstrucción (importar y montar todas las
// capas), deshacer, rehacer, reordenar, memoria (lienzos y montón de JS) y 20 ciclos de activación. Extensión real + Gartic falso.
// node tests/lab/capas-rendimiento.mjs [--glt CARPETA] [--out ARCHIVO]. Presupuesto: 280 s.
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import vm from 'node:vm';import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,'tests/results/capas-rendimiento.json'));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-capasr-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
// Proyectos sintéticos con el núcleo empaquetado (el mismo que carga la extensión) e integridad canónica (como capas-lienzo.js).
const ctxN={};ctxN.window=ctxN;vm.createContext(ctxN);vm.runInContext(fs.readFileSync(path.join(glt,'Modulos/Lienzo/capas/capas-nucleo.js'),'utf8'),ctxN);const N=ctxN.GLTCapasNucleo;
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const huella=s=>{let h=0xcbf29ce484222325n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
function proyecto(nCapas,nOps,turno){const d=new N.Documento({turno});let s=nCapas*7919+nOps;const r=()=>((s=Math.imul(s^s>>>15,2246822519)+0x9E3779B9|0)>>>0)/4294967296;
 for(let k=0;k<nCapas;k++){const id=d.crear('Capa '+(k+1));for(let i=0;i<nOps;i++){if(r()<.2){const x=20+Math.floor(r()*1300),y=20+Math.floor(r()*700);d.dibujar(id,[3+Math.floor(r()*5),0,['#'+Math.floor(r()*0xFFFFFF).toString(16).padStart(6,'0').toUpperCase(),2+Math.floor(r()*12),10],x,y,x+20+Math.floor(r()*150),y+20+Math.floor(r()*100)]);continue;}
  const v=[1,0,['#'+Math.floor(r()*0xFFFFFF).toString(16).padStart(6,'0').toUpperCase(),2+Math.floor(r()*40),1+Math.floor(r()*10)],20+Math.floor(r()*1400),20+Math.floor(r()*800)];for(let j=0;j<12;j++)v.push(Math.floor(r()*40)-20,Math.floor(r()*40)-20);
  const p=[[v[3],v[4]]];let ok=true;for(let j=5;j<v.length;j+=2){const q=[p.at(-1)[0]+v[j],p.at(-1)[1]+v[j+1]];if(q[0]<0||q[1]<0||q[0]>1516||q[1]>848)ok=false;p.push(q);}if(ok)d.dibujar(id,v);else i--;}}
 const libro=new N.Libro({turno,sigRef:7000000}),contenido={formato:1,turno,guardado:Date.now(),documento:JSON.parse(JSON.stringify(d.exportar())),libro:JSON.parse(JSON.stringify(libro.exportar())),sigRef:7000000};
 return {schema:'glt-capas-proyecto-v1',...contenido,integridad:huella(canon(contenido))};}
const rows=[],started=Date.now(),res={configs:[]};let chrome,page,round=0;const game=await startFakeGame(),ext=path.join(T,'ext');
const check=(name,ok,evidence)=>{rows.push({name,ok:!!ok,evidence});console.log((ok?'ok ':'FALLO ')+name+' '+JSON.stringify(evidence??{}).slice(0,300));};
const frameTxt=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):Buffer.from([0x81,126,b.length>>8,b.length&255]),b]);};
const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
try{
 prepareExtension(glt,ext,game.origin,{probe:path.join(lab,'lib/lab-probe.js')});chrome=await launchExtChrome(ext,{});
 page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e);
 const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>280000)throw Error('presupuesto de 280 s agotado');if(await f())return;await sleep(25);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 const frames=()=>game.inbound.map(f=>{try{return JSON.parse(f.t.slice(2))[2]}catch{return null}}).filter(f=>f&&Number.isInteger(f.d));
 await sleep(1400);await page.main("window.__screen('/es/lobby')");await sleep(300);if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}
 await page.main(`window.__draw('/es/draw?${++round}')`);await sleep(250);for(const c of game.conns)c.write(frameTxt('42[2,11,'+JSON.stringify({screen:5,turnNum:round,draw:[]})+']'));
 await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(700);
 await I("if(!window.__capT){window.__capT=true;window.GLTNativeCanvas.registerFeature({id:'capas-test',mount(a){window.__a=a;return null;}});}true");await sleep(300);
 const heap=async()=>{await page.cdp.send('HeapProfiler.collectGarbage');const h=await page.cdp.send('Runtime.getHeapUsage');return Math.round(h.usedSize/1048576*10)/10;};
 // Trazo sintético (600 movimientos) sobre un lienzo: tiempo por movimiento y del fin del trazo (incluye captura y repintado de la capa).
 const trazo=src=>I(`(()=>{const c=${src},r=c.getBoundingClientRect(),k=r.width/c.width,ev=(t,x,y,b)=>c.dispatchEvent(new PointerEvent(t,{clientX:r.left+x*k,clientY:r.top+y*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));
   const t0=performance.now();ev('pointerdown',100,600,1);for(let i=1;i<=600;i++)ev('pointermove',100+i,600+(i%40),1);const t1=performance.now();ev('pointerup',700,620,0);const t2=performance.now();return {usMov:+((t1-t0)/600*1000).toFixed(1),msFin:+(t2-t1).toFixed(1)}})()`);
 const clic=sel=>I(`(()=>{const b=${sel};if(!b||b.disabled)return null;const t=performance.now();b.click();return +(performance.now()-t).toFixed(1)})()`);
 const btn=re=>`[...document.querySelectorAll('#glt-capas button')].find(b=>${re}.test(b.textContent))`;
 // Referencia: pintor normal (capas apagadas).
 const h0=await heap(),norm=[];for(let i=0;i<3;i++)norm.push(await trazo('window.__a.surface'));await sleep(600);res.normal={usMov:Math.min(...norm.map(x=>x.usMov)),msFin:Math.min(...norm.map(x=>x.msFin)),heapMB:h0};
 console.log('normal',JSON.stringify(res.normal));
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true}},()=>r(true)))");await until(async()=>await I("document.querySelectorAll('canvas.glt-capas-lienzo').length>=2"));await sleep(400);
 const f0=frames().length;
 for(const nOps of [20,100])for(const nCapas of [1,2,4,8]){
  const p=proyecto(nCapas,nOps,round),hA=await heap();
  await I(`(async()=>{const inp=document.querySelector('#glt-capas input[type=file]');const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(JSON.stringify(p))}],'p.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,300));return true})()`);
  await clic(btn('/Usar importado/'));const msRec=await clic(btn('/Sustituir/'));await sleep(300);
  const n=await I("document.querySelectorAll('canvas.glt-capas-lienzo:not(.glt-capas-preview)').length"),hB=await heap();
  const tr=[];for(let i=0;i<2;i++)tr.push(await trazo("[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto')"));
  const msDes=await clic(btn('/^Deshacer$/')),msReh=await clic(btn('/^Rehacer$/'));
  const msOrd=nCapas>1?await clic("[...document.querySelectorAll('#glt-capas .glt-capas-fila')].at(-1).querySelector('button[title=Bajar]')"):null;
  const r={nCapas,nOps,lienzos:n,msReconstruccion:msRec,usMov:Math.min(...tr.map(x=>x.usMov)),msFinTrazo:Math.min(...tr.map(x=>x.msFin)),msDeshacer:msDes,msRehacer:msReh,msReordenar:msOrd,
   mbLienzos:+((n+1)*1516*848*4/1048576).toFixed(1),mbHeapDelta:+(hB-hA).toFixed(1)};res.configs.push(r);console.log(JSON.stringify(r));}
 check('R1 cero tramas durante todas las mediciones en capas',frames().length===f0,{tramas:frames().length-f0});
 const peor=res.configs.find(c=>c.nCapas===8&&c.nOps===100);
 check('R2 lápiz fluido con 8 capas y 800 operaciones: movimiento ≤ 2× el normal + 20 µs',peor.usMov<=2*res.normal.usMov+20,{capas:peor.usMov,normal:res.normal.usMov});
 check('R3 fin de trazo, deshacer, rehacer y reordenar por debajo de 250 ms con 8×100',[peor.msFinTrazo,peor.msDeshacer,peor.msRehacer,peor.msReordenar].every(x=>x<250),peor);
 // Ciclos de activación (20) con el proyecto de 8 capas vivo: memoria tras recoger basura y lienzos.
 const hC0=await heap(),t0=Date.now();for(let i=0;i<20;i++){await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:false}},()=>r(true)))");await sleep(120);await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true}},()=>r(true)))");await sleep(250);}
 await until(async()=>await I("document.querySelectorAll('canvas.glt-capas-lienzo').length>=9"));const hC1=await heap(),nC=await I("({lienzos:document.querySelectorAll('canvas.glt-capas-lienzo').length,ventanas:document.querySelectorAll('#glt-capas').length,pausas:document.querySelectorAll('.glt-capas-pausa').length})");
 res.ciclos={ciclos:20,ms:Date.now()-t0,heapAntesMB:hC0,heapDespuesMB:hC1,...nC};check('R4 20 ciclos de activación: sin lienzos ni ventanas de más y sin crecimiento de memoria > 5 MB',nC.lienzos===9&&nC.ventanas===1&&nC.pausas===0&&hC1-hC0<5,res.ciclos);
 // Reactivación de Lienzo con 8×100: tiempo hasta tener las capas montadas.
 const t1=Date.now();await I(SW+'.click()');await until(async()=>await lc()!=='ACTIVE',4000).catch(()=>{});await I("document.getElementById('glt-guard-confirm')?.click();true");await until(async()=>await lc()==='LOADED');
 await I(SW+'.click()');await until(async()=>await I("document.querySelectorAll('canvas.glt-capas-lienzo').length>=9"),10000);res.reactivarLienzoMs=Date.now()-t1;console.log('reactivar Lienzo (8×100):',res.reactivarLienzoMs,'ms');
}catch(e){check('ejecución',false,{error:String(e.message||e).slice(0,400)});}
finally{try{page?.close();}catch{}try{await chrome?.close();}catch{}try{game.close();}catch{}}
const ok=rows.filter(r=>r.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({glt,ok,total:rows.length,rows,res,ms:Date.now()-started},null,1));
console.log(`${ok}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=ok===rows.length?0:1;
