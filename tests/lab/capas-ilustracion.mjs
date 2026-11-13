// Capas · ILUSTRACIÓN DE PRUEBA construida por capas en la extensión real (Gartic simulado, solo loopback; sin red ni partidas).
// Ejecuta el guion de capas-ilustracion-guion.mjs como lo haría un usuario: crea y renombra capas en el panel, dibuja y borra con eventos
// de puntero sobre la capa activa, deshace y rehace, reordena, bloquea y oculta. Después comprueba que el proyecto queda coherente y
// editable (historial, visibilidad, bloqueo, exportar e importar), pide el plan de publicación al servicio (documento oculto) y, SOLO si
// el sistema lo da por publicable, lo publica en el Gartic SIMULADO y compara lo recibido con el plan y con la composición por capas.
// Si no es publicable, deja constancia del motivo exacto y comprueba que no sale nada. Nunca «listo».
//   --variante naturales   borrados donde caerían al afinar (cruzan línea, sombras y varios colores)
//   --variante contenidos  los mismos borrados, pero sobre manchas lisas de color
//   --variante mini        proyecto pequeño de tres capas con otros colores (control independiente de la referencia)
// node tests/lab/capas-ilustracion.mjs --variante naturales [--ref IMAGEN] [--dir CARPETA_DE_RESULTADOS] [--glt CARPETA]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
import {arnes} from './capas-envio-comun.mjs';import {generar,aDocumento} from './capas-ilustracion-guion.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const VAR=opt('--variante','naturales'),REF=opt('--ref','C:/GarticPhoneMod/Gs2qdZCbEAA-V5H.jpg'),DIR=path.resolve(opt('--dir',path.join(repo,'../research-tools/results/fidelity/capas-ilustracion',VAR)));
fs.mkdirSync(DIR,{recursive:true});if(!args.includes('--out'))process.argv.push('--out',path.join(DIR,'resultado.json'));
// ── Guion ──
let guion,resumen;
if(VAR==='mini'){const L=(x0,y0,x1,y1,n=6)=>Array.from({length:n+1},(_,i)=>[Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n)]);guion=[{a:'capa',nombre:'Fondo'}];
 for(let i=0;i<6;i++)guion.push({a:'trazo',tool:'brush',color:['#2E8B57','#3CB371','#20B2AA'][i%3],size:26,op:10,pts:L(300,300+i*22,900,300+i*22)});
 guion.push({a:'capa',nombre:'Figura'});for(let i=0;i<5;i++)guion.push({a:'trazo',tool:'brush',color:['#FF8C00','#FFD700'][i%2],size:18,op:i===4?6:10,pts:L(420+i*70,250,470+i*70,470)});
 guion.push({a:'trazo',tool:'eraser',size:16,pts:L(400,330,760,345)},{a:'capa',nombre:'Tinta'});
 for(let i=0;i<4;i++)guion.push({a:'trazo',tool:'brush',color:'#4B0082',size:4,op:10,pts:L(380,270+i*60,820,290+i*60,10)});
 guion.push({a:'trazo',tool:'eraser',size:10,pts:L(560,255,575,470)},{a:'trazo',tool:'brush',color:'#4B0082',size:4,op:10,pts:[[30,30],[80,60]]},{a:'deshacer'});
 resumen={capas:{Fondo:6,Figura:6,Tinta:5},borrados:[{capa:'Figura',tipo:'franja borrada sobre el fondo',entreCapas:true},{capa:'Tinta',tipo:'corte vertical sobre figura y fondo',entreCapas:true}],orden:['Fondo','Figura','Tinta'],borradores:2};}
else{const require=createRequire(path.join(repo,'tests/x.js')),{chromium}=require('playwright');
 // La referencia se lee en un Chrome sin ventana desde el archivo local (sin red) y se reduce a la altura útil del lienzo (800 px).
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true}),p=await b.newPage();await p.goto(pathToFileURL(REF).href);
 const r=await p.evaluate(async alto=>{const im=document.images[0];await im.decode();const w=Math.round(im.naturalWidth*alto/im.naturalHeight),c=document.createElement('canvas');c.width=w;c.height=alto;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';
  const m=document.createElement('canvas');m.width=w*2;m.height=alto*2;const mx=m.getContext('2d');mx.imageSmoothingQuality='high';mx.drawImage(im,0,0,w*2,alto*2);x.drawImage(m,0,0,w,alto);
  const d=x.getImageData(0,0,w,alto).data;let s='';for(let i=0;i<d.length;i+=4)s+=String.fromCharCode(d[i],d[i+1],d[i+2]);return {w,h:alto,rgb:btoa(s),original:[im.naturalWidth,im.naturalHeight]};},800);await b.close();
 ({guion,resumen}=generar({w:r.w,h:r.h,rgb:Buffer.from(r.rgb,'base64')},{ox:Math.round((1516-r.w)/2),oy:24,borrados:VAR}));resumen.referencia={archivo:REF,original:r.original,escala:[r.w,r.h]};}
const ESPERADO=aDocumento(guion);fs.writeFileSync(path.join(DIR,'guion.json'),JSON.stringify({variante:VAR,resumen,guion}));
console.log('guion',JSON.stringify({variante:VAR,acciones:guion.length,capas:ESPERADO.map(c=>`${c.nombre}:${c.ops.length}`)}));
// ── Extensión real ──
const h=await arnes('capas-ilustracion',{presupuestoMs:285000});const {page,I,check,evid,sleep,until,tramas,listos,lista,estado,turno,sync,proyecto,sinId,round}=h;
const comp=()=>I('window.GLTCapas.composicion'),J=JSON.stringify;
const FILA=n=>`[...document.querySelectorAll('#glt-capas .glt-capas-fila')].find(f=>f.querySelector('.glt-capas-nombre')?.textContent===${J(n)})`;
const barra=t=>I(`(()=>{const b=[...document.querySelectorAll('#glt-capas .glt-capas-barra button')].find(b=>b.title===${J(t)});if(!b||b.disabled)return false;b.click();return true})()`);
const activar=n=>I(`(()=>{const f=${FILA(n)};if(!f)return false;if(!f.classList.contains('activa'))f.click();return true})()`);
const alternar=(n,t)=>I(`(()=>{const f=${FILA(n)};const b=f&&[...f.querySelectorAll('button')].find(b=>b.title===${J(t)});if(!b)return false;b.click();return true})()`);
const renombrar=async n=>{await I("(()=>{document.querySelector('#glt-capas .glt-capas-fila.activa .glt-capas-nombre').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return true})()");
 return I(`(()=>{const i=document.querySelector('#glt-capas .glt-capas-nombre input');if(!i)return false;i.value=${J(n)};i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true})()`);};
// Un trazo = puntero abajo, movimientos y puntero arriba sobre el lienzo de la capa activa (herramienta, color, grosor y opacidad del pintor activo).
const trazo=g=>I(`(()=>{const p=window.__a.activePainter;p.setTool(${J(g.tool)});${g.tool==='brush'?`p.setColor(${J(g.color)});p.setOpacity(${(g.op??10)/10});`:''}p.setSize(${g.size});
 const c=[...document.querySelectorAll('canvas.glt-capas-lienzo')].find(c=>c.style.pointerEvents==='auto');if(!c)return false;const r=c.getBoundingClientRect(),k=r.width/c.width,P=${J(g.pts)};
 const ev=(t,q,b)=>c.dispatchEvent(new PointerEvent(t,{clientX:r.left+q[0]*k,clientY:r.top+q[1]*k,pointerId:7,pointerType:'pen',button:0,buttons:b,pressure:b?.5:0,bubbles:true,cancelable:true,isPrimary:true}));
 ev('pointerdown',P[0],1);for(let j=1;j<P.length;j++)ev('pointermove',P[j],1);ev('pointerup',P.at(-1),0);return true})()`);
const docAhora=async()=>(await proyecto())?.documento;
const opsDe=c=>{const k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true);return c.historial.slice(k+1).filter(e=>e.v).map(e=>e.v);};
const png=async(nombre,expr)=>{const d=await I(expr);if(d)fs.writeFileSync(path.join(DIR,nombre),Buffer.from(d.split(',')[1],'base64'));};
// Composición local por capas (cada capa visible reconstruida desde sus operaciones y compuesta de abajo arriba) como PNG y como píxeles.
const LOCAL=`(()=>{const W=1516,H=848,p=window.GLTCapas.proyecto,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);for(const l of p.documento.capas){if(!l.visible)continue;const h=l.historial,k=h.map(e=>!!e.vaciar).lastIndexOf(true),ops=h.slice(k+1).filter(e=>e.v).map(e=>e.v);const t=document.createElement('canvas');t.width=W;t.height=H;window.GLTTurnRender.draw(t.getContext('2d'),ops,true);x.globalAlpha=l.opacidad;x.drawImage(t,0,0);}return c})()`;
try{
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:false,repintado:true}},()=>{window.GLTNativeCanvas.remountFeatures();r(true)}))");
 await turno({transcurrido:0,extra:{configs:{speed:1}},numero:0});
 // ═══ 1. Construcción por capas, con el panel y el puntero ═══
 const t0=Date.now();let nCapas=0,fallos=[];
 for(const [i,g] of guion.entries()){let ok=true;
  if(g.a==='capa'){if(nCapas===0)ok=await renombrar(g.nombre);else{ok=await barra('Nueva capa');await sleep(30);ok=ok&&await renombrar(g.nombre);}nCapas++;await sleep(40);}
  else if(g.a==='activar')ok=await activar(g.nombre);
  else if(g.a==='trazo')ok=await trazo(g);
  else if(g.a==='deshacer')ok=await barra('Deshacer');else if(g.a==='rehacer')ok=await barra('Rehacer');
  else if(g.a==='mover'){ok=await activar(g.nombre);for(let k=0;k<Math.abs(g.d);k++)ok=ok&&await barra(g.d>0?'Subir':'Bajar');}
  else if(g.a==='bloquear')ok=await alternar(g.nombre,'Bloquear o desbloquear');
  else if(g.a==='ocultar'||g.a==='mostrar')ok=await alternar(g.nombre,'Mostrar u ocultar');
  if(!ok)fallos.push({i,a:g.a,nombre:g.nombre});}
 await sleep(500);const msDibujo=Date.now()-t0;let d=await docAhora();
 const real=d.capas.map(c=>({nombre:c.nombre,visible:c.visible,bloqueada:c.bloqueada,ops:opsDe(c),acciones:c.historial.length,rehacer:c.rehacer.length}));
 evid.construccion={ms:msDibujo,acciones:guion.length,fallos,capas:real.map(c=>({nombre:c.nombre,visible:c.visible,bloqueada:c.bloqueada,operaciones:c.ops.length,pinceles:c.ops.filter(v=>v[0]===1).length,borradores:c.ops.filter(v=>v[0]===2).length,colores:[...new Set(c.ops.filter(v=>v[0]===1).map(v=>v[2][0]))].length}))};
 console.log('construcción',J(evid.construccion));
 check('I1 todas las acciones del guion se ejecutaron en el panel y en el lienzo (crear, renombrar, dibujar, borrar, deshacer, rehacer, mover, bloquear, ocultar)',!fallos.length,{fallos:fallos.slice(0,5),ms:msDibujo});
 check('I2 capas en el orden final esperado, de abajo arriba, con su visibilidad',J(real.map(c=>[c.nombre,c.visible]))===J(ESPERADO.map(c=>[c.nombre,c.visible])),real.map(c=>[c.nombre,c.visible]));
 const igual=real.every((c,i)=>J(sinId(c.ops))===J(sinId(ESPERADO[i].ops)));
 check('I3 cada capa contiene exactamente los trazos dibujados en ella (operación a operación: herramienta, color, grosor, opacidad y puntos)',igual,real.map((c,i)=>[c.nombre,c.ops.length,ESPERADO[i]?.ops.length]));
 const borr=real.reduce((n,c)=>n+c.ops.filter(v=>v[0]===2).length,0);
 check(`I4 hay múltiples borrados reales repartidos por las capas (${borr})`,borr===resumen.borradores&&borr>=2,real.map(c=>[c.nombre,c.ops.filter(v=>v[0]===2).length]));
 if(VAR!=='mini'){const de=n=>real.find(c=>c.nombre===n),soloLinea=de('Línea').ops.filter(v=>v[0]===1).every(v=>v[2][0]==='#1A1820'),sinLinea=de('Color base').ops.filter(v=>v[0]===1).every(v=>v[2][0]!=='#1A1820');
  check('I5 línea y color separados: la capa de línea solo tiene tinta de línea y la de color base no tiene ninguna',soloLinea&&sinLinea,{});
  check('I6 el boceto queda bloqueado y oculto (guía), sin borrarse',de('Boceto').bloqueada&&!de('Boceto').visible&&de('Boceto').ops.length>0,{ops:de('Boceto').ops.length});}
 await png('local.png',`${LOCAL}.toDataURL('image/png')`);await page.shot(path.join(DIR,'pantalla.png'));
 // ═══ 2. El proyecto sigue coherente y editable ═══
 const tope=real.at(-1).nombre;await activar(tope);const hA=(await comp()).instantanea;
 await trazo({tool:'brush',color:'#00AA55',size:5,op:10,pts:[[60,60],[120,80],[180,60]]});await sleep(120);const hB=(await comp()).instantanea;
 await barra('Deshacer');await sleep(120);const hC=(await comp()).instantanea;await barra('Rehacer');await sleep(120);const hD=(await comp()).instantanea;await barra('Deshacer');await sleep(120);
 check('E1 sigue editable: dibujar cambia la instantánea, deshacer la devuelve, rehacer la repite',hB!==hA&&hC===hA&&hD===hB&&(await comp()).instantanea===hA,{hA,hB,hC,hD});
 const medio=real[Math.min(1,real.length-1)].nombre;await alternar(medio,'Mostrar u ocultar');await sleep(120);const hO=(await comp()).instantanea;await alternar(medio,'Mostrar u ocultar');await sleep(120);
 check('E2 ocultar una capa cambia la composición y mostrarla la recupera intacta',hO!==hA&&(await comp()).instantanea===hA,{});
 await activar(medio);await barra('Subir');await sleep(120);const hM=(await comp()).instantanea;await barra('Bajar');await sleep(120);
 check('E3 reordenar una capa cambia la composición y devolverla a su sitio la recupera',hM!==hA&&(await comp()).instantanea===hA,{});
 await alternar(medio,'Bloquear o desbloquear');await activar(medio);const nAntes=(await docAhora()).capas.find(c=>c.nombre===medio).historial.length;
 await trazo({tool:'brush',color:'#00AA55',size:5,op:10,pts:[[60,90],[120,110]]});await sleep(120);const nDesp=(await docAhora()).capas.find(c=>c.nombre===medio).historial.length;await alternar(medio,'Bloquear o desbloquear');
 check('E4 una capa bloqueada no admite trazos',nAntes===nDesp,{nAntes,nDesp});
 // Borrar en una capa no destruye las inferiores: cada capa inferior sigue teniendo exactamente sus operaciones.
 d=await docAhora();check('E5 los borradores solo están en la historia de SU capa; las capas inferiores conservan todas sus operaciones',d.capas.every((c,i)=>J(sinId(opsDe(c)))===J(sinId(ESPERADO[i].ops))),{});
 // Exportar (botón del panel; se intercepta el archivo) e importar de nuevo por el selector de archivos.
 const exportado=await I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(r);return o.call(URL,b);};[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar JSON').click();setTimeout(()=>r(null),4000);})`);
 if(exportado)fs.writeFileSync(path.join(DIR,'proyecto.json'),exportado);const pj=exportado?JSON.parse(exportado):null;
 check('E6 exportar: proyecto JSON con esquema, integridad y todas las capas con su historial',pj?.schema==='glt-capas-proyecto-v1'&&typeof pj.integridad==='string'&&pj.documento.capas.length===real.length&&pj.documento.capas.every((c,i)=>c.historial.length===real[i].acciones),{bytes:exportado?.length});
 await activar(tope);await trazo({tool:'brush',color:'#00AA55',size:5,op:10,pts:[[60,60],[120,80]]});await sleep(120);
 await I(`(()=>{const inp=document.querySelector('#glt-capas input[type=file]'),dt=new DataTransfer();dt.items.add(new File([${J(exportado||'')}],'proyecto.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await until(()=>I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Usar importado')"),6000);
 for(let k=0;k<2;k++){await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>/Usar importado|Sustituir el actual/.test(b.textContent));b?.click();return !!b})()");await sleep(200);}
 await until(async()=>(await comp())?.instantanea===hA,8000).catch(()=>{});d=await docAhora();
 check('E7 importar el exportado restaura el mismo proyecto (misma instantánea, mismas capas, nombres, orden, visibilidad y bloqueo)',(await comp()).instantanea===hA&&J(d.capas.map(c=>[c.nombre,c.visible,c.bloqueada,c.historial.length]))===J(real.map(c=>[c.nombre,c.visible,c.bloqueada,c.acciones])),{});
 await activar(tope);await trazo({tool:'brush',color:'#00AA55',size:5,op:10,pts:[[60,60],[120,80]]});await sleep(120);const hE=(await comp()).instantanea;await barra('Deshacer');await sleep(150);
 check('E8 el proyecto importado sigue editable (dibujar y deshacer)',hE!==hA&&(await comp()).instantanea===hA,{});
 check('E9 hasta aquí no se ha enviado nada a Gartic (0 tramas de dibujo, 0 «listo»)',tramas().length===0&&listos().length===0,{tramas:tramas().length});
 // ═══ 3. Plan de publicación (servicio de la extensión, documento oculto) ═══
 await until(async()=>{const c=await comp();return !!c?.calculo?.estado&&c.calculo.snapshot===c.instantanea;},70000);
 let c=await comp(),s=await sync();
 const diag=await I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(r);return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),4000);})`);
 if(diag)fs.writeFileSync(path.join(DIR,'diagnostico-composicion.json'),diag);const dg=diag?JSON.parse(diag):null,PLAN=dg?.calculo?.plan||null;
 evid.plan={instantanea:c.instantanea,calculo:c.calculo,raster:c.raster,politica:s.motivo,estadoPolitica:s.estado,avisos:s.avisos,elegidos:dg?.calculo?.elegidos??null,planCalculado:PLAN?{operaciones:PLAN.length,pinceles:PLAN.filter(v=>v[0]===1).length,rectangulos:PLAN.filter(v=>v[0]===6).length}:null};
 console.log('plan',J(evid.plan).slice(0,1200));
 check('P1 el planificador recibe la composición y responde desde el documento oculto con el ráster validado y lecturas exactas',/oculto/.test(c.calculo.origen||'')&&c.raster?.huella==='0745481a'&&c.raster.lecturasExactas&&c.raster.determinista,{raster:c.raster,origen:c.calculo.origen});
 check('P2 la predicción del plan es exacta en la zona que cambian los borradores (0 px) y, fuera, igual que publicar sin borradores',c.calculo.fidelidad?.dentroDeZona?.px===0&&c.calculo.fidelidad.fueraIgualAPublicacionNormal===true,c.calculo.fidelidad);
 const publicable=c.calculo.estado==='lista';evid.publicable=publicable;evid.motivoBloqueo=publicable?null:c.calculo.motivo;
 if(!publicable){
  check('P3 NO publicable: bloqueada con su motivo exacto, envío en pausa y sin botón de envío',c.calculo.estado==='bloqueada'&&!!c.calculo.motivo&&s.estado==='pausado'&&!(await I("[...document.querySelectorAll('#glt-capas button')].some(b=>b.textContent==='Enviar ahora')")),{motivo:c.calculo.motivo,sync:s.motivo});
  await sleep(1500);check('P4 bloqueada: no sale nada (0 tramas, 0 «listo»)',tramas().length===0&&listos().length===0,{tramas:tramas().length});}
 else{
  check('P3 publicable: dentro de los límites validados (≤ 400 operaciones, solo pinceles y rectángulos, sin borradores)',c.calculo.operaciones<=400&&PLAN&&PLAN.every(v=>v[0]===1||v[0]===6),{operaciones:c.calculo.operaciones});
  // ═══ 4. Publicación en el Gartic SIMULADO con el emisor existente ═══
  estado({screen:5,turnNum:round(),draw:[],configs:{speed:1},elapsedTime:0});await sleep(900);const f0=tramas().length;
  await I("(()=>{const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Enviar ahora');b?.click();b?.click();return !!b})()");
  await until(async()=>(await sync())?.estado==='enviando',8000);const tE=Date.now();await until(async()=>['verificacion','verificado'].includes((await sync())?.estado),120000);const msE=Date.now()-tE;
  const L=lista(f0),T=tramas().slice(f0);c=await comp();s=await sync();evid.envio={ms:msE,tramas:T.length,libro:c.libro,primero:L[0]?.[1],ultimo:L.at(-1)?.[1]};
  check(`T1 transporte simulado: ${PLAN.length}/${PLAN.length} operaciones d:1, idénticas al plan y en su orden; doble clic = un solo envío`,T.length===PLAN.length&&T.every(x=>x.p.d===1)&&J(sinId(L))===J(sinId(PLAN)),{tramas:T.length,plan:PLAN.length,ms:msE});
  check('T2 sin borradores ni deshacer en lo enviado, ids nativos consecutivos y sin duplicados',!L.some(v=>v[0]===2)&&L.every((v,i)=>i===0||v[1]===L[i-1][1]+1)&&new Set(L.map(v=>v[1])).size===L.length,{primero:L[0]?.[1],ultimo:L.at(-1)?.[1]});
  check('T3 libro: composición escrita a nivel de transporte, todas con id; el panel no la da por verificada en el álbum',c.libro?.estado==='escrita'&&c.libro.estados.escrita===PLAN.length&&/no verificado/.test(await I("document.querySelector('#glt-capas .glt-capas-composicion')?.textContent||''")),c.libro&&{estado:c.libro.estado,estados:c.libro.estados});
  // «Álbum» simulado: la lista recibida pintada plana, frente a la composición por capas (lecturas exactas en esta página de Chrome).
  const cmp=await I(`(()=>{const W=1516,H=848,a=${LOCAL},t=document.createElement('canvas');t.width=W;t.height=H;const x=t.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,${J(L)},false);
   const rd=c=>{const o=document.createElement('canvas');o.width=W;o.height=H;const y=o.getContext('2d',{willReadFrequently:true});y.drawImage(c,0,0);return y.getImageData(0,0,W,H).data;},A=rd(a),B=rd(t);let px=0,max=0,mas1=0;for(let i=0;i<A.length;i+=4){const m=Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]));if(m){px++;if(m>max)max=m;if(m>1)mas1++;}}
   window.__album=t;return {px,max,mayoresDe1:mas1};})()`);
  evid.envio.albumFrenteACapas=cmp;await png('album-simulado.png',"window.__album.toDataURL('image/png')");
  check('T4 lo recibido, pintado como un álbum, reproduce la composición por capas (como mucho 1 nivel de redondeo, ningún píxel con más)',cmp.mayoresDe1===0&&cmp.max<=1,cmp);
  d=await docAhora();check('T5 tras publicar, el historial local sigue completo (nada aplanado ni eliminado) y las entradas visibles quedan marcadas como publicadas',d.capas.every((c2,i)=>c2.historial.length===real[i].acciones)&&d.capas.filter(c2=>c2.visible).every(c2=>c2.historial.filter(e=>e.v).every(e=>e.publicada)),{});
  check('T6 ningún «listo» (código 15) en toda la prueba',listos().length===0,{listos:listos().length});}
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,700)});}
evid.resumenGuion=resumen;evid.errores=page.errors.slice(0,8);check('sin excepciones de página de capas',!page.errors.some(e=>/capas|GLTCapas|envio|composici|planific/i.test(e)),page.errors.slice(0,3));
await h.fin();
