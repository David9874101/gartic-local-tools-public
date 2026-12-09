// Capas · EXP17, cancelación del cálculo de la composición al empezar a dibujar (2026-11-14). Extensión real + Gartic simulado (solo
// loopback, sin red ni partidas). Entrada de ratón real por CDP. Un caso por invocación.
//  C1 trazo en el CENTRO del dibujo con el cálculo en curso: el cálculo se invalida en el mismo toque, el trazo llega entero (una entrada
//     nueva con todos sus puntos), ningún resultado de la huella anterior se aplica y se calcula el plan nuevo.
//  Resultado EXP17: la escucha de EXP10 en el lienzo de la capa activa ya cumple C1–C5 (EXP16 da lo mismo). El «hallazgo colateral» de EXP16
//  (§6) venía de que la capa activa del proyecto de referencia (c1) está oculta y bloqueada: ahí el toque cae en la superficie, pero tampoco
//  dibuja. Por eso aquí se activa antes una capa visible y desbloqueada.
//  C2 trazo que empieza en un MARGEN (vista girada 45°; native-canvas lo reenvía al lienzo de la capa) y entra en el dibujo: igual que C1.
//  C3 toque sobre el panel de Capas (no es un trazo): el cálculo NO se cancela y no se dibuja nada.
//  C4 borrador en el centro durante el cálculo: se cancela y la entrada es un borrador (tipo 2) completo.
//  C5 3000 acciones: trazo durante la OPTIMIZACIÓN (el documento oculto ya optimiza): se cancela y no se aplica el resultado viejo.
// node tests/lab/capas-cancelacion.mjs --caso C1|C2|C3|C4|C5 [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import crypto from 'node:crypto';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),caso=args.includes('--caso')?args[args.indexOf('--caso')+1]:'C1';
// Ampliación adversaria: --entrada pen|touch (CDP) o --edicion deshacer|visibilidad|orden|capa.
const entrada=args.includes('--entrada')?args[args.indexOf('--entrada')+1]:'mouse';
const edicion=args.includes('--edicion')?args[args.indexOf('--edicion')+1]:null;
const RUTA='C:/GarticPhoneMod/1283trasosconborrador.json',sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha(),REAL=JSON.parse(fs.readFileSync(RUTA,'utf8'));
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
function sintetico(n){const p=JSON.parse(JSON.stringify(REAL)),todas=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>({c:c.id,e})));let sec=0;
 for(const c of p.documento.capas){c.historial=[];c.rehacer=[];}const porId=Object.fromEntries(p.documento.capas.map(c=>[c.id,c]));
 for(let i=0;i<n;i++){const x=todas[i%todas.length],e=JSON.parse(JSON.stringify(x.e));e.local='o'+(++sec);delete e.publicada;porId[x.c].historial.push(e);}
 if(p.documento.sec!==undefined)p.documento.sec=sec;const {schema,integridad,...c}=p;return {schema,...c,integridad:fnv(canon(c))};}
const h=await arnes('capas-cancelacion-'+caso,{presupuestoMs:240000});const {page,I,check,evid,until,tramas,listos,turno,boton,sleep,filaClic}=h;
const M=p=>entrada==='touch'?page.cdp.send('Input.dispatchTouchEvent',{type:p.type==='mousePressed'?'touchStart':p.type==='mouseReleased'?'touchEnd':'touchMove',touchPoints:p.type==='mouseReleased'?[]:[{x:p.x,y:p.y,id:1,radiusX:2,radiusY:2,force:.5}]}):h.M({...p,...(entrada==='pen'?{pointerType:'pen',force:p.buttons?.5:0}:{})});
const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const comp=()=>I('window.GLTCapas.composicion'),entradas=()=>I("(()=>{const p=window.GLTCapas.proyecto;return p?p.documento.capas.reduce((k,c)=>k+c.historial.length,0):null})()");
// La entrada NUEVA se identifica por diferencia de identificadores locales (no por el mayor número).
const ids=()=>I("window.GLTCapas.proyecto.documento.capas.flatMap(c=>c.historial.map(e=>c.id+'/'+e.local))");
const nueva=async antes=>{const a=new Set(antes);return I(`(()=>{const a=new Set(${JSON.stringify([...a])});const out=[];for(const c of window.GLTCapas.proyecto.documento.capas)for(const e of c.historial)if(!a.has(c.id+'/'+e.local))out.push({capa:c.id,local:e.local,v:e.v});return out})()`);};
// Punto libre: dentro del escenario y fuera de cualquier ventana (centro), o en el margen (el elemento bajo el puntero es el host, no el escenario).
const punto=tipo=>I(`(()=>{const st=document.querySelector('.glt-native-stage'),host=st.parentElement,r=st.getBoundingClientRect(),hr=host.getBoundingClientRect();
 if(${JSON.stringify(tipo)}==='centro'){for(const fy of [0.5,0.4,0.6,0.3,0.7])for(const fx of [0.35,0.45,0.25,0.55,0.15]){const x=r.left+r.width*fx,y=r.top+r.height*fy,e=document.elementFromPoint(x,y);if(e&&st.contains(e))return [x,y];}return null;}
 if(${JSON.stringify(tipo)}==='margen'){const H=document.getElementById('glt-native-canvas'),R=H.getBoundingClientRect();for(let fy=0.02;fy<1;fy+=0.04)for(let fx=0.02;fx<1;fx+=0.04){const x=R.left+R.width*fx,y=R.top+R.height*fy;const e=document.elementFromPoint(x,y);if(e===H||e===st)return [x,y];}return null;}
 const b=[...document.querySelectorAll('#glt-capas .glt-capas-barra button')][0]||document.querySelector('#glt-capas');const q=b.getBoundingClientRect();return [q.left+q.width/2,q.top+q.height/2];})()`);
// Trazo de ratón por CDP: pulsar, 12 movimientos, soltar. Se mide cuánto tarda el cálculo en desaparecer tras pulsar.
const trazo=async([x,y],{dx=60,dy=8}={})=>{if(entrada!=='touch')await M({type:'mouseMoved',x,y});
 await I(`(()=>{const m=window.__auditPen={frames:[],tareas:[],stop:false};let last=performance.now();const f=t=>{m.frames.push(t-last);last=t;if(!m.stop)requestAnimationFrame(f);};requestAnimationFrame(f);m.o=new PerformanceObserver(l=>m.tareas.push(...l.getEntries().map(e=>e.duration)));m.o.observe({type:'longtask'});return true})()`);
 const t0=Date.now();await M({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
 const tras=await comp();const cancelado=!tras?.calculando;for(let k=1;k<=12;k++)await M({type:'mouseMoved',x:x+dx*k/12,y:y+dy*k/12,button:'left',buttons:1});
 await M({type:'mouseReleased',x:x+dx,y:y+dy,button:'left',buttons:0,clickCount:1});await sleep(50);
 const rendimiento=await I(`(()=>{const m=window.__auditPen;m.stop=true;m.o.disconnect();return {maxRAF:Math.max(...m.frames),tareas:m.tareas};})()`);
 return {canceladoAlPulsar:cancelado,ms:Date.now()-t0,rendimiento};};
try{
 const P=caso==='C5'?sintetico(3000):REAL;
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(P)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:true}},()=>r(true)))`);
 await w();await turno({extra:{configs:{speed:7}}});await w();await turno({extra:{configs:{speed:7}}});
 await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(()=>hay('Restaurar borrador'),10000);if(!(await boton('Restaurar borrador')))throw Error('sin Restaurar');await until(()=>hay('Sustituir el actual'),3000);if(!(await boton('Sustituir')))throw Error('sin confirmar');
 await until(async()=>(await entradas())===P.documento.capas.reduce((k,c)=>k+c.historial.length,0),15000);
 // La capa activa del proyecto de referencia (c1) está oculta y bloqueada: se activa una visible y desbloqueada (no cambia la huella).
 const util=()=>I("(()=>{const d=window.GLTCapas.proyecto.documento,c=d.capas.find(x=>x.id===d.activa);return !!c&&c.visible&&!c.bloqueada})()");
 for(let i=0;i<8&&!(await util());i++){await filaClic(i,'Activar');await sleep(120);}if(!(await util()))throw Error('no hay capa visible y desbloqueada activable');
 // Esperar a que el cálculo esté EN CURSO (y en C5, en la optimización: el plan base ya está y se optimiza ≈20–30 s).
 // C5 (revisión EXP17: antes esperaba 6 s a ciegas). Se MIDE la fase: primero un cálculo completo de esta huella da la duración del plan base
 // (ms − optimizacion.ms); después se reordena la capa activa (huella nueva, mismas operaciones) y se traza cuando ya ha pasado esa duración
 // más 3 s, es decir, durante la optimización medida.
 if(caso==='C5'){await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea&&!c.calculando;},150000);
  const k=(await comp()).calculo;evid.faseC5={msTotal:k.ms??k.duracionMs,msOptimizacion:k.optimizacion?.ms,estado:k.estado};
  if(!Number.isFinite(evid.faseC5.msTotal)||!Number.isFinite(evid.faseC5.msOptimizacion))throw Error('C5: el cálculo no informa de sus duraciones: '+JSON.stringify(evid.faseC5));
  evid.faseC5.msBase=evid.faseC5.msTotal-evid.faseC5.msOptimizacion;
  const h0=(await comp()).instantanea;if(!(await boton('^Subir$')))await boton('^Bajar$');await until(async()=>(await comp()).instantanea!==h0,3000);}
 await until(async()=>!!(await comp())?.calculando,30000);const viejo=(await comp()).calculando.snapshot;const tCalc=Date.now();
 if(caso==='C5'){await sleep(evid.faseC5.msBase+3000);evid.faseC5.trazoTrasMs=Date.now()-tCalc;if(evid.faseC5.trazoTrasMs>=evid.faseC5.msTotal-2000)throw Error('C5: la optimización medida es demasiado corta para trazar dentro de ella: '+JSON.stringify(evid.faseC5));}
 const n0=await entradas(),f0=tramas().length,ids0=await ids();evid.huellaVieja=viejo;
 if(caso==='C4')await page.cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',code:'KeyE',key:'e',windowsVirtualKeyCode:69}).then(()=>page.cdp.send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyE',key:'e',windowsVirtualKeyCode:69}));
 // El atajo E sincroniza la herramienta nativa en diferido (≈30 ms): se espera a que el pintor la tenga antes de trazar; cambiar de
 // herramienta A MITAD de un trazo lo termina (comportamiento previo, igual en EXP16), y eso no es lo que se mide aquí.
 if(caso==='C4'){await until(()=>I("window.__a.activePainter.tool==='eraser'"),3000);await sleep(250);}
 // C2: girar la vista 45° (atajo Q ×3; la vista no se puede alejar por debajo del ajuste) para que las esquinas del escenario queden
 // fuera del dibujo: un toque ahí lo recibe el escenario y native-canvas lo reenvía al lienzo (el pintor recorta al borde).
 if(caso==='C2')for(let k=0;k<3;k++){await page.cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',code:'KeyQ',key:'q',windowsVirtualKeyCode:81});await page.cdp.send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyQ',key:'q',windowsVirtualKeyCode:81});await sleep(80);}
 const pt=await punto(caso==='C2'?'margen':caso==='C3'?'panel':'centro');if(!pt)throw Error('no se encontró un punto '+caso);
 if(!(await I('!!window.GLTCapas.composicion.calculando')))throw Error('el cálculo terminó antes del toque (no se puede medir la cancelación)');
 // C2: el trazo empieza en el margen y entra en el dibujo hacia el centro del escenario (si no entra, el pintor no dibuja nada).
 const destino=caso==='C2'?await I("(()=>{const r=document.querySelector('.glt-native-stage').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"):null;
 evid.punto={pt,el:await I(`String(document.elementFromPoint(${pt[0]},${pt[1]})?.className)`)};
 // Muestreo continuo (cada 10 ms, mundo aislado) del cálculo vigente: ningún resultado de la huella vieja puede aplicarse, ni un instante.
 const muestrear=()=>I("(()=>{const m=window.__muestras={vistas:0,viejos:[]};m.t=setInterval(()=>{const c=window.GLTCapas.composicion?.calculo;m.vistas++;if(c&&c.snapshot==="+JSON.stringify(viejo)+")m.viejos.push(c.estado);},10);return true})()");
 const muestras=()=>I('(()=>{const m=window.__muestras;clearInterval(m.t);return {vistas:m.vistas,viejos:m.viejos.length,estados:[...new Set(m.viejos)]}})()');
 await muestrear();
 if(edicion){
  const antes=await comp();const activa0=await I('window.GLTCapas.proyecto.documento.activa');
  if(edicion==='deshacer'){await page.cdp.send('Input.dispatchKeyEvent',{type:'rawKeyDown',code:'KeyZ',key:'z',modifiers:2,windowsVirtualKeyCode:90});await page.cdp.send('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyZ',key:'z',modifiers:2,windowsVirtualKeyCode:90});}
  else if(edicion==='visibilidad')await I("document.querySelector('#glt-capas .glt-capas-fila.activa button[title=\"Mostrar u ocultar\"]').click();true");
  // Subir cruza otra capa visible; Bajar cruzaría solo la capa oculta c1 y conservaría la huella.
  else if(edicion==='orden'){evid.botonesOrden=await I("[...document.querySelectorAll('#glt-capas button')].filter(b=>/Subir|Bajar/.test(b.title+b.textContent)).map(b=>({t:b.title,txt:b.textContent,dis:b.disabled,vis:!!b.offsetParent}))");if(!await boton('^Subir$'))await boton('^Bajar$');}
  else if(edicion==='capa')await I("[...document.querySelectorAll('#glt-capas .glt-capas-fila')].find(f=>!f.classList.contains('activa')).click();true");
  const inmediato=await comp();evid.edicion={tipo:edicion,antes:antes.instantanea,despues:inmediato.instantanea,calculando:inmediato.calculando,activa0,activa1:await I('window.GLTCapas.proyecto.documento.activa')};
  check('E1 la edición sí ocurrió',edicion==='capa'?evid.edicion.activa0!==evid.edicion.activa1:antes.instantanea!==inmediato.instantanea,evid.edicion);
  await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},120000);
  const final=await comp(),mu=await muestras();check('E2 resultado final de la huella vigente y cero envíos',final.calculo.snapshot===final.instantanea&&tramas().length===f0,{estado:final.calculo.estado,snapshot:final.calculo.snapshot});
  // Cambiar de capa activa no cambia la huella: el cálculo en curso ES el vigente y su resultado debe aplicarse (no es «viejo»).
  if(edicion==='capa')check('E3 cambiar de capa no cambia la huella: el resultado de ese cálculo se aplica (es el vigente)',evid.edicion.antes===evid.edicion.despues&&mu.viejos>0,mu);
  else check('E3 el resultado de la huella vieja no se aplicó en ningún instante (muestreo cada 10 ms)',mu.vistas>20&&mu.viejos===0,mu);
 }else{
 const t=await trazo(pt,destino?{dx:destino[0]-pt[0],dy:destino[1]-pt[1]}:{});evid.toque=t;
 if(caso==='C3'){await sleep(300);const c=await comp();check('C3 toque sobre el panel (no es un trazo): el cálculo NO se cancela y no se dibuja nada',!t.canceladoAlPulsar&&!!c.calculando&&(await entradas())===n0,{t,calculando:!!c.calculando});
  // Control de sensibilidad del muestreo: sin cancelación, el resultado de esa huella SÍ se aplica y el muestreo lo ve.
  await until(async()=>{const k=await comp();return k?.calculo?.estado&&k.calculo.snapshot===k.instantanea;},60000);evid.botonC3=await I("(()=>{const b=[...document.querySelectorAll('#glt-capas .glt-capas-barra button')][0];return b?{t:b.title,txt:b.textContent,accion:b.dataset.accion||null}:null})()");evid.calculoC3=await I('(()=>{const c=window.GLTCapas.composicion.calculo;return {estado:c.estado,motivo:c.motivo,operaciones:c.operaciones}})()');const mu=await muestras();
  check('C3b control: sin trazo, el resultado de la huella sí se aplica y el muestreo lo detecta',mu.viejos>0,mu);}
 else{await until(async()=>(await entradas())===n0+1,5000).catch(()=>{});const nv=await nueva(ids0),u=nv[0],nPts=u?.v?Math.max(0,(u.v.length-5)/2):0;evid.ultima={v:JSON.stringify(u?.v).slice(0,200),nuevas:nv.length,tipo:u?.v?.[0],puntos:nPts,herramienta:await I('window.__a.activePainter.tool')};
  check(`${caso}a el cálculo se invalida en el MISMO toque (${caso==='C2'?'desde el margen':'en el centro del dibujo'}${caso==='C5'?', durante la optimización':''})`,t.canceladoAlPulsar===true,t);
  check(`${caso}b el trazo llega entero: una entrada nueva${caso==='C4'?' de BORRADOR (tipo 2)':''} con sus puntos (no se pierden pointerdown/move/up)`,nv.length===1&&(await entradas())===n0+1&&(caso==='C2'?nPts>=1:nPts===12)&&(caso!=='C4'||u.v[0]===2)&&(caso==='C4'||u.v[0]===1),evid.ultima);
  // La observación final se completa con el muestreo continuo (check d).
  await until(async()=>{const c=await comp();return c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},caso==='C5'?120000:60000);const c=await comp();
  check(`${caso}c al terminar, el plan vigente es el de la huella NUEVA y no hubo envíos`,c.calculo.snapshot!==viejo&&c.calculo.snapshot===c.instantanea&&tramas().length===f0,{viejo,nuevo:c.calculo.snapshot,estado:c.calculo.estado});
  const mu=await muestras();check(`${caso}d el resultado de la huella vieja no se aplicó en ningún instante (muestreo cada 10 ms)`,mu.vistas>20&&mu.viejos===0,mu);}
 }
 check('Z ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
check('Z2 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0);
await h.fin();
