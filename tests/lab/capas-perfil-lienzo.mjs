// Capas · Perfil del lienzo con proyectos grandes (2026-11-13). Extensión real + Gartic simulado (solo loopback, sin red ni partidas).
// Para cada proyecto (el real del usuario y sintéticos de 100/400/1000 acciones) y con el repintado multicapa activado: restaura el proyecto,
// espera al plan y dibuja con ENTRADA REAL (CDP Input) la misma secuencia fija de trazos sobre la capa activa. Mide:
//  · latencia de cada evento (envío del evento → siguiente fotograma de la página): pointerdown y pointermove por separado;
//  · intervalos entre fotogramas y tareas largas (PerformanceObserver) durante el dibujo y en reposo (sin tocar);
//  · perfil de CPU muestreado (tiempo propio por función), memoria del montón y cálculos del service worker.
// Además devuelve la huella de la instantánea, el número de operaciones e imagen de cada capa al final (para comparar antes/después).
// node tests/lab/capas-perfil-lienzo.mjs [--glt CARPETA] [--out ARCHIVO] [--solo real|100|400|1000]
import fs from 'node:fs';import crypto from 'node:crypto';
process.env.GLT_LAB_PERFIL='1';
import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),solo=args.includes('--solo')?args[args.indexOf('--solo')+1]:null;
const REAL=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/1283trasosconborrador.json','utf8'));
// Integridad del proyecto (misma regla que capas-lienzo.js: FNV-1a 64 sobre la forma canónica), solo para preparar los sintéticos.
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let h=0xcbf29ce484222325n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
const firmar=p=>{const {schema,integridad,...c}=p;return {schema,...c,integridad:fnv(canon(c))};};
// Sintético de n acciones: las entradas del proyecto real repartidas en sus mismas capas (proporción), en orden, sin rehacer.
function sintetico(n){const p=JSON.parse(JSON.stringify(REAL)),todas=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>({c:c.id,e})));let sec=0;
 for(const c of p.documento.capas){c.historial=[];c.rehacer=[];}const porId=Object.fromEntries(p.documento.capas.map(c=>[c.id,c]));
 for(let i=0;i<n;i++){const x=todas[i%todas.length],e=JSON.parse(JSON.stringify(x.e));e.local='o'+(++sec);delete e.publicada;porId[x.c].historial.push(e);}
 if(p.documento.sec!==undefined)p.documento.sec=sec;return firmar(p);}
const h=await arnes('capas-perfil-lienzo',{presupuestoMs:295000});const {page,I,check,evid,sleep,until,turno,sync,boton,proyecto,chrome,filaClic}=h;
const cdp=page.cdp,comp=()=>I('window.GLTCapas.composicion');
const OBRA={configs:{speed:7}};
// Secuencia fija: 3 trazos de 25 puntos (zigzag) en una franja que cruza el dibujo.
const SEQ=Array.from({length:3},(_,k)=>Array.from({length:25},(_,j)=>[300+j*28,220+k*90+(j%2)*22]));
const raf=()=>cdp.send('Runtime.evaluate',{expression:'new Promise(r=>requestAnimationFrame(()=>r(performance.now())))',awaitPromise:true,returnByValue:true});
async function dibujar(){const g=await I("(()=>{const c=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto');const r=c.getBoundingClientRect();return [r.left,r.top,r.width/c.width]})()");
 const P=([x,y])=>[g[0]+x*g[2],g[1]+y*g[2]],lat={down:[],move:[],up:[]};
 for(const tr of SEQ){for(let j=0;j<tr.length;j++){const [x,y]=P(tr[j]),type=j===0?'mousePressed':'mouseMoved',t0=performance.now();
   await cdp.send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:1,clickCount:1});await raf();(j===0?lat.down:lat.move).push(performance.now()-t0);}
  const [x,y]=P(tr.at(-1)),t0=performance.now();await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});await raf();lat.up.push(performance.now()-t0);await sleep(60);}
 return lat;}
const est=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];return {n:a.length,media:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1),p50:+q(.5).toFixed(1),p95:+q(.95).toFixed(1),max:+s.at(-1).toFixed(1)};};
const vigilar=()=>page.main("(()=>{window.__pf={frames:[],largas:[]};let last=performance.now();const f=t=>{window.__pf.frames.push(t-last);last=t;if(window.__pf.on)requestAnimationFrame(f);};window.__pf.on=true;requestAnimationFrame(f);try{window.__pf.obs=new PerformanceObserver(l=>{for(const e of l.getEntries())window.__pf.largas.push(Math.round(e.duration));});window.__pf.obs.observe({type:'longtask'});}catch{}return true})()");
const recoger=()=>page.main("(()=>{window.__pf.on=false;window.__pf.obs?.disconnect();return {frames:window.__pf.frames.slice(1),largas:window.__pf.largas}})()");
const heap=async()=>{const {metrics}=await cdp.send('Performance.getMetrics');const m=Object.fromEntries(metrics.map(x=>[x.name,x.value]));return {heapMB:+(m.JSHeapUsedSize/1048576).toFixed(1),script:m.ScriptDuration,tarea:m.TaskDuration,layout:m.LayoutDuration,recalc:m.RecalcStyleDuration};};
const sw=async()=>{try{return (await chrome.swEval('self.GLTCapasPlanificador.estado()')).cuenta;}catch{return null;}};
// Perfil de CPU: tiempo propio por función (ms), agregado por nombre + archivo.
const perfil=p=>{const id=new Map(p.nodes.map(n=>[n.id,n])),self=new Map();const dt=p.timeDeltas;for(let i=0;i<p.samples.length;i++){const n=id.get(p.samples[i]),k=(n.callFrame.functionName||'(anónima)')+' @'+(n.callFrame.url.split('/').pop()||n.callFrame.url)+':'+n.callFrame.lineNumber;self.set(k,(self.get(k)||0)+(dt[i+1]||0)/1000);}
 return [...self].sort((a,b)=>b[1]-a[1]).slice(0,18).map(([k,v])=>[k,+v.toFixed(1)]);};
const imagenCapas=()=>I("(()=>{const out=[];for(const c of [...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')).sort((a,b)=>a.style.zIndex-b.style.zIndex)){const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=2166136261;for(let i=0;i<d.length;i+=1){h^=d[i];h=Math.imul(h,16777619)>>>0;}out.push(h.toString(16));}return out})()");
async function medir(nombre,proy){
 await I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(proy)},gltCapas:{activo:true,envio:false,repintado:${process.env.GLT_PERFIL_SIN_REPINTADO==='1'?'false':'true'}}},()=>r(true)))`);
 await turno({transcurrido:0,extra:OBRA});await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>/Restaurar borrador/.test(b.textContent))"),8000);
 const n0=proy.documento.capas.reduce((n,c)=>n+c.historial.length,0);const tR=performance.now();
 await boton('Restaurar borrador');await sleep(150);await boton('Sustituir');await until(async()=>((await proyecto())?.documento.capas.reduce((n,c)=>n+c.historial.length,0)||0)===n0,15000);const msRestaurar=Math.round(performance.now()-tR);
 await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},40000).catch(()=>{});const c0=await comp();
 // Capa activa: la superior visible y desbloqueada (la guardada puede estar oculta o bloqueada: el pincel estaría suspendido).
 const nf=await I("document.querySelectorAll('#glt-capas .glt-capas-fila').length");await filaClic(nf-1,'Activar');await sleep(400);
 const act=await I("(()=>{const p=window.GLTCapas.proyecto,c=p.documento.capas.find(c=>c.id===p.documento.activa);return c&&c.visible&&!c.bloqueada?c.id:null})()");if(!act)throw Error('la capa activa no admite trazos');
 // Reposo (sin tocar, 4 s): lo que cuesta solo tener el proyecto montado.
 await cdp.send('Performance.enable');await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:250});
 let m0=await heap();await vigilar();await cdp.send('Profiler.start');await sleep(4000);let pr=(await cdp.send('Profiler.stop')).profile;let r=await recoger();let m1=await heap();
 const reposo={frames:est(r.frames),largas:r.largas.length,largasMs:r.largas.reduce((a,b)=>a+b,0),scriptMs:Math.round((m1.script-m0.script)*1000),top:perfil(pr).slice(0,8)};
 // Dibujo: la secuencia fija.
 const sw0=await sw();m0=await heap();await vigilar();await cdp.send('Profiler.start');const tD=performance.now();const lat=await dibujar();const msDibujo=Math.round(performance.now()-tD);
 await sleep(1500);pr=(await cdp.send('Profiler.stop')).profile;r=await recoger();m1=await heap();const sw1=await sw();
 await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},40000).catch(()=>{});
 const c1=await comp(),p1=await proyecto();
 const res={nombre,acciones:n0,msRestaurar,plan0:{estado:c0?.calculo?.estado,ops:c0?.calculo?.operaciones,msPlan:c0?.calculo?.ms},reposo,
  dibujo:{ms:msDibujo,movesBrutos:lat.move.map(x=>Math.round(x)),down:est(lat.down),move:est(lat.move),up:est(lat.up),frames:est(r.frames),fotogramasLentos:r.frames.filter(x=>x>50).length,largas:r.largas.length,largasMs:r.largas.reduce((a,b)=>a+b,0),largasMax:Math.max(0,...r.largas),
   scriptMs:Math.round((m1.script-m0.script)*1000),heapAntes:m0.heapMB,heapDespues:m1.heapMB,calculosServicio:sw0&&sw1?sw1.calculos-sw0.calculos:null,top:perfil(pr)},
  trazosRegistrados:p1.documento.capas.reduce((n,c)=>n+c.historial.length,0)-n0,
  final:{instantanea:c1?.instantanea,ops:c1?.calculo?.operaciones,estado:c1?.calculo?.estado,entradas:p1.documento.capas.map(c=>c.historial.length),imagen:await imagenCapas(),
   historial:crypto.createHash('sha256').update(JSON.stringify(p1.documento.capas.map(c=>c.historial.map(e=>e.v)))).digest('hex').slice(0,16)}};
 check(`${nombre}: los ${SEQ.length} trazos de la secuencia se registran en la capa activa`,res.trazosRegistrados===SEQ.length,{registrados:res.trazosRegistrados});
 console.log(JSON.stringify({nombre,acciones:n0,restaurar:msRestaurar,reposo:{frames:reposo.frames,largas:reposo.largas,largasMs:reposo.largasMs},down:res.dibujo.down,move:res.dibujo.move,up:res.dibujo.up,frames:res.dibujo.frames,lentos:res.dibujo.fotogramasLentos,largas:res.dibujo.largas,largasMax:res.dibujo.largasMax,servicio:res.dibujo.calculosServicio}));
 console.log('  CPU reposo:',JSON.stringify(reposo.top.slice(0,6)));console.log('  CPU dibujo:',JSON.stringify(res.dibujo.top.slice(0,12)));
 return res;}
try{
 await I(`new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:false,repintado:${process.env.GLT_PERFIL_SIN_REPINTADO==='1'?'false':'true'}}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))`);
 evid.casos=[];
 for(const [n,f] of [['real',()=>REAL],['100',()=>sintetico(100)],['400',()=>sintetico(400)],['1000',()=>sintetico(1000)],['3000',()=>sintetico(3000)]]){if(solo&&solo!==n)continue;const p=f();evid.casos.push(await medir(n,p));}
 check('perfil completado',evid.casos.length>0,{casos:evid.casos.length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
