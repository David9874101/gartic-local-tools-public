// Arnés común de las pruebas de envío de capas (extensión real + Gartic simulado, solo loopback). El servidor simulado registra lo que
// recibe; el «álbum» se reconstruye con la semántica de LISTA del cliente (d:1 añade, d:3 sustituye el último, d:2 quita el último) y
// se pinta con GLTTurnRender de la extensión para compararlo con la composición local (capas visibles), por operaciones y por píxeles.
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath,pathToFileURL} from 'node:url';
export async function arnes(nombre,{presupuestoMs=280000}={}){
 const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
 const lab=path.resolve(opt('--lab',path.join(repo,'../research-tools'))),glt=path.resolve(opt('--glt',repo)),output=opt('--out',path.join(repo,`tests/results/${nombre}.json`));
 const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-envio-')),sleep=ms=>new Promise(r=>setTimeout(r,ms));
 let helper=fs.readFileSync(path.join(lab,'lib/ext-lab.mjs'),'utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
 // Toques por CDP (lápiz y táctil, no eventos DOM fabricados) para las pruebas de entrada (revisión EXP17).
 helper=helper.replace("'Input.dispatchMouseEvent',", "'Input.dispatchMouseEvent', 'Input.dispatchTouchEvent',");
 // Variantes de navegador (solo laboratorio, perfil temporal): GLT_LAB_BROWSER elige el ejecutable (lo lee ext-lab), GLT_LAB_FLAGS añade
 // opciones de arranque (p. ej. --disable-gpu o --enable-features=SkiaGraphite) y GLT_LAB_PREFS siembra las preferencias del perfil.
 // Solo perfilado local (GLT_LAB_PERFIL=1): añade a la lista de métodos CDP de la página el perfilador de CPU y las métricas de rendimiento.
 if(process.env.GLT_LAB_PERFIL==='1')helper=helper.replace("'Network.enable',","'Network.enable', 'Profiler.enable', 'Profiler.setSamplingInterval', 'Profiler.start', 'Profiler.stop', 'Performance.enable', 'Performance.getMetrics',");
 if(process.env.GLT_LAB_FLAGS)helper=helper.replace("'--window-size=1280,900',","'--window-size=1280,900',"+process.env.GLT_LAB_FLAGS.split(' ').filter(Boolean).map(x=>JSON.stringify(x)).join(',')+",");
 let perfil=null;if(process.env.GLT_LAB_PREFS){perfil=fs.mkdtempSync(path.join(os.tmpdir(),'glt-lab-chrome-'));fs.mkdirSync(path.join(perfil,'Default'),{recursive:true});fs.copyFileSync(process.env.GLT_LAB_PREFS,path.join(perfil,'Default','Preferences'));}
 for(const n of ['recorder','chrome'])helper=helper.replace(`'./${n}.mjs'`,JSON.stringify(pathToFileURL(path.join(lab,`lib/${n}.mjs`)).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
 let fake=fs.readFileSync(path.join(lab,'lib/fake-game.mjs'),'utf8').replace('if (len === 126) { len =','if (len === 126) { if(buf.length-i<4)break; len =').replace('i += h + 4 + len; } };','i += h + 4 + len; } return buf.subarray(i); };').replace("sock.on('data', parse);","let pending=Buffer.alloc(0);sock.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);pending=parse(pending);});");fs.writeFileSync(path.join(T,'fake-game.mjs'),fake);
 const {prepareExtension,launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs'))),{startFakeGame}=await import(pathToFileURL(path.join(T,'fake-game.mjs')));
 const rows=[],started=Date.now(),evid={};const game=await startFakeGame(),ext=path.join(T,'ext');
 const check=(n,ok,ev)=>{rows.push({name:n,ok:!!ok,evidence:ev});console.log((ok?'ok ':'FALLO ')+n+' '+JSON.stringify(ev??{}).slice(0,360));};
 const frameTxt=t=>{const b=Buffer.from(t);return Buffer.concat([b.length<126?Buffer.from([0x81,b.length]):b.length<65536?Buffer.from([0x81,126,b.length>>8,b.length&255]):Buffer.from([0x81,127,0,0,0,0,(b.length>>>24)&255,(b.length>>16)&255,(b.length>>8)&255,b.length&255]),b]);};
 // GLT_LAB_SIN_SONDA=1: sin la sonda externa de recursos (añade sus propias escuchas «once»; para contar escuchas del producto).
 prepareExtension(glt,ext,game.origin,{probe:process.env.GLT_LAB_SIN_SONDA==='1'?null:path.join(lab,'lib/lab-probe.js')});const chrome=await launchExtChrome(ext,perfil?{profileDir:perfil}:{});
 const page=await chrome.openPage(game.origin+'/es/lobby');const I=e=>page.isolated(e),M=p=>page.cdp.send('Input.dispatchMouseEvent',p);
 const SW="[...document.querySelectorAll('details')].find(x=>/LIENZO/.test(x.querySelector('summary')?.textContent)&&x.querySelector('summary input[type=checkbox]')).querySelector('summary input[type=checkbox]')";
 const until=async(f,ms=7000)=>{const t=Date.now();while(Date.now()-t<ms){if(Date.now()-started>presupuestoMs)throw Error('presupuesto agotado');if(await f())return true;await sleep(40);}throw Error('espera agotada');};
 const lc=()=>I("window.GLTLifecycle.status('Lienzo').state");
 // Tramas del cliente al servidor: eventos 7 (dibujo) y 15 («listo»), con el índice de recepción.
 const salientes=()=>game.inbound.map((f,i)=>{try{const a=JSON.parse(f.t.slice(2));return {i,code:a[1],p:a[2]}}catch{return null}}).filter(Boolean);
 const tramas=()=>salientes().filter(x=>x.code===7&&Number.isInteger(x.p?.d));const listos=()=>salientes().filter(x=>x.code===15);
 const lista=(desde=0)=>{const out=[];for(const x of tramas().slice(desde)){const p=x.p;if(p.d===1)out.push(p.v);else if(p.d===3){if(out.length&&out.at(-1)[1]===p.v[1])out[out.length-1]=p.v;else out.push(p.v);}else if(p.d===2)out.pop();}return out;};
 const estado=st=>{for(const c of game.conns)c.write(frameTxt('42[2,11,'+JSON.stringify(st)+']'));};
 const feat=()=>I("if(!window.__envT){window.__envT=true;window.GLTNativeCanvas.registerFeature({id:'envio-test',mount(a){window.__a=a;return null;}});}true");
 const setCapas=(v,envio=true)=>I(`new Promise(res=>chrome.storage.local.set({gltCapas:{activo:${v},envio:${envio}}},()=>{window.GLTNativeCanvas.remountFeatures();res(true)}))`);
 let round=0;const T75=75000;
 // Turno nuevo: vestíbulo con UN participante (para que el reloj valga como estimación) y estado con velocidad RÁPIDO y tiempo transcurrido.
 const turno=async({transcurrido=0,participantes=1,extra={},numero=null}={})=>{await page.main("window.__screen('/es/lobby')");await sleep(250);
  await page.main(`(()=>{document.getElementById('app').innerHTML='<div class="lobby"><div class="user-container">${'<div class="user">J</div>'.repeat(participantes)}</div></div>';return true})()`);
  if(await lc()!=='ACTIVE'){await I(SW+'.click()');await until(async()=>await lc()==='ACTIVE');}await sleep(1300);
  round=numero??round+1;await page.main(`window.__draw('/es/draw?${round}')`);await sleep(200);estado({screen:5,turnNum:round,draw:[],configs:{speed:3},elapsedTime:transcurrido,...extra});
  await until(()=>I("window.GLTNativeCanvas.state==='ACTIVE'"));await sleep(500);await feat();await until(()=>I("document.querySelectorAll('canvas.glt-capas-lienzo').length>=1&&!!window.GLTCapas?.envio"),8000);return round;};
 // «Pasa el tiempo»: otro estado del mismo turno con más tiempo transcurrido (el emisor anota el inicio con elapsedTime).
 const tiempo=transcurrido=>estado({screen:5,turnNum:round,draw:[],configs:{speed:3},elapsedTime:transcurrido});
 const sync=()=>I('window.GLTCapas.envio');
 // Trazos sintéticos en la capa activa (PointerEvent sobre su lienzo, como el pintor los recibe). tool brush|eraser.
 const trazos=(n,{x0=150,y0=150,dx=40,dy=0,col='#E02020',size=12,op=1,tool='brush',pts=4,paso=26}={})=>I(`(async()=>{const p=window.__a.activePainter;p.setTool(${JSON.stringify(tool)});p.setColor(${JSON.stringify(col)});p.setSize(${size});p.setOpacity(${op});
  const c=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto'),r=c.getBoundingClientRect(),k=r.width/c.width;
  const ev=(t,x,y,b)=>c.dispatchEvent(new PointerEvent(t,{clientX:r.left+x*k,clientY:r.top+y*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));
  for(let i=0;i<${n};i++){const x=${x0}+(i*${dx})%1200,y=${y0}+Math.floor(i*${dx}/1200)*45+i*${dy};ev('pointerdown',x,y,1);for(let j=1;j<${pts};j++)ev('pointermove',x+j*${paso},y+(j%2)*14,1);ev('pointerup',x+(${pts}-1)*${paso},y+((${pts}-1)%2)*14,0);await new Promise(r=>setTimeout(r,4));}return true})()`);
 const boton=re=>I(`(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent)||new RegExp(${JSON.stringify(re)}).test(b.title));if(!b||b.disabled)return false;b.click();return true})()`);
 const filaClic=(i,title)=>I(`(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')][${i}];if(!f)return false;const t=${JSON.stringify(title)};const b=[...f.querySelectorAll('button')].find(b=>b.title===t);if(b){b.click();return true;}if(!f.classList.contains('activa'))f.click();if(t==='Activar')return true;const g=[...document.querySelectorAll('#glt-capas .glt-capas-barra button')].find(b=>b.title===t);if(!g||g.disabled)return false;g.click();return true})()`);
 const proyecto=()=>I('window.GLTCapas.proyecto');
 // Lo que debería estar en el álbum según el documento: lo enviado de cada capa, de abajo arriba (id a 0).
 const esperado=async()=>{const p=await proyecto();const out=[];for(const c of p.documento.capas){const h=c.historial,k=h.map(e=>!!e.vaciar).lastIndexOf(true);for(const e of h.slice(k+1))if(e.v&&e.publicada){const v=JSON.parse(JSON.stringify(e.v));v[1]=0;out.push(v);}}return out;};
 const sinId=l=>l.map(v=>{const w=JSON.parse(JSON.stringify(v));w[1]=0;return JSON.stringify(w);});
 // Píxeles: composición local (capas visibles, con su opacidad) frente al álbum reconstruido con GLTTurnRender, ambos sobre blanco.
 const comparar=async items=>I(`(()=>{const W=1516,H=848,blanco=()=>{const o=document.createElement('canvas');o.width=W;o.height=H;const x=o.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,W,H);return [o,x];};
  const [a,ax]=blanco();for(const c of [...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')&&c.style.display!=='none').sort((p,q)=>p.style.zIndex-q.style.zIndex)){ax.globalAlpha=Number(c.style.opacity||1);ax.drawImage(c,0,0);}ax.globalAlpha=1;
  const t=document.createElement('canvas');t.width=W;t.height=H;window.GLTTurnRender.draw(t.getContext('2d'),${JSON.stringify(items)},true);const [b,bx]=blanco();bx.drawImage(t,0,0);
  const A=ax.getImageData(0,0,W,H).data,B=bx.getImageData(0,0,W,H).data;let n=0,f=0,tinta=0;for(let i=0;i<A.length;i+=4){const d=Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]));if(A[i]<250||B[i]<250||A[i+1]<250||B[i+1]<250)tinta++;if(d>3)n++;if(d>64)f++;}
  return {px:n,fuertes:f,tinta};})()`);
 // Modelo local: cada capa visible reconstruida desde SUS operaciones en su propio lienzo transparente (el borrador solo quita alfa de
 // esa capa) y compuesta de abajo arriba con su opacidad. Es la composición por capas «exacta», sin el redondeo de putImageData del
 // lienzo mostrado. Frente al álbum (lista plana) mide si la sincronización conserva la imagen.
 const compararModelo=async items=>I(`(()=>{const W=1516,H=848,p=window.GLTCapas.proyecto,blanco=()=>{const o=document.createElement('canvas');o.width=W;o.height=H;const x=o.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,W,H);return [o,x];};
  const [a,ax]=blanco();for(const c of p.documento.capas){if(!c.visible)continue;const h=c.historial,k=h.map(e=>!!e.vaciar).lastIndexOf(true),ops=h.slice(k+1).filter(e=>e.v).map(e=>e.v);const t=document.createElement('canvas');t.width=W;t.height=H;window.GLTTurnRender.draw(t.getContext('2d'),ops,true);ax.globalAlpha=c.opacidad;ax.drawImage(t,0,0);}ax.globalAlpha=1;
  const t=document.createElement('canvas');t.width=W;t.height=H;window.GLTTurnRender.draw(t.getContext('2d'),${JSON.stringify(items)},true);const [b,bx]=blanco();bx.drawImage(t,0,0);
  const A=ax.getImageData(0,0,W,H).data,B=bx.getImageData(0,0,W,H).data;let n=0,f=0,tinta=0;for(let i=0;i<A.length;i+=4){const d=Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]));if(A[i]<250||B[i]<250||A[i+1]<250||B[i+1]<250)tinta++;if(d>3)n++;if(d>64)f++;}
  return {px:n,fuertes:f,tinta};})()`);
 const fin=async()=>{try{page.close();}catch{}try{await chrome.close();}catch{}try{game.close();}catch{}const ok=rows.filter(r=>r.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,JSON.stringify({glt,ok,total:rows.length,rows,evid,ms:Date.now()-started},null,1));console.log(`${ok}/${rows.length} correctas (${Math.round((Date.now()-started)/1000)} s)`);process.exitCode=ok===rows.length?0:1;};
 await sleep(1200);
 return {chrome,lab,page,I,M,game,check,evid,sleep,until,lc,SW,tramas,listos,lista,estado,turno,tiempo,sync,trazos,boton,filaClic,proyecto,esperado,sinId,comparar,compararModelo,setCapas,fin,T75,round:()=>round,frameTxt};}
