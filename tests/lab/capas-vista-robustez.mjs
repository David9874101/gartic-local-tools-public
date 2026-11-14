// Capas · EXP17, robustez de la vista «Como se publicará» y de su verificación (2026-11-14). Extensión real + Gartic simulado (solo loopback).
// Regresión de los defectos que encontró la revisión adversaria (docs/architecture/EXP17_REVISION.md, rama exp/glt-capas-exp17-codex): sus
// reproducciones, con la comprobación invertida (el defecto NO debe aparecer). Inyecciones solo en el mundo aislado de GLT, restauradas siempre.
//  S  F5 la vista queda ENCIMA de todas las capas: orden de impacto y píxel real de la pantalla (captura de 1 px; la vista se tiñe de magenta).
//  B  F4 cerrar la vista mientras su lienzo de verificación está en el DOM lo retira en el acto (no 600 ms después).
//  C  F2 deshacer con la vista abierta la cierra en la misma tarea: nunca queda «verificada» una huella que ya no es la del dibujo.
//  G  girar y acercar durante la verificación: la vista final sigue la superficie y queda «verificada».
//  E  F1 una excepción al leer durante la verificación: termina en «no verificada» (no se queda «pendiente») y sin lienzos temporales.
//  D  remontar las funciones del lienzo y desactivar Lienzo con la vista abierta: cero lienzos de la vista o de verificación.
// node tests/lab/capas-vista-robustez.mjs [--glt CARPETA] [--out ARCHIVO]
import {inflateSync} from 'node:zlib';import {arnes} from './capas-envio-comun.mjs';
const h=await arnes('capas-vista-robustez',{presupuestoMs:150000});const {I,check,evid,turno,trazos,boton,until,sleep}=h;
const v=()=>I('window.GLTCapas.composicion?.vista');
const temporales=()=>I("document.querySelectorAll('.glt-capas-publicacion-verificacion').length");
const abrir=async()=>{if(!await boton('^Ver como se publicará$'))throw Error('sin botón');};
const cerrar=async()=>{await boton('^Volver a las capas$');await until(async()=>!(await v()),3000);};
const esperar=()=>until(async()=>{const s=await v();return s&&s.verificacion!=='pendiente';},6000);
try{
 await I("new Promise(r=>chrome.storage.local.set({gltCapas:{activo:true,envio:false,repintado:true}},()=>r(true)))");
 await turno();await trazos(2);await sleep(500);
 // ── S ──
 await abrir();await esperar();
 const apilado=await I(`(()=>{const v=document.querySelector('.glt-capas-publicacion'),cs=[...document.querySelectorAll('canvas.glt-capas-lienzo')],c=cs.find(x=>!x.classList.contains('glt-capas-preview')&&x.style.display!=='none'),r=c.getBoundingClientRect();const old=v.style.pointerEvents;v.style.pointerEvents='auto';const orden=document.elementsFromPoint(r.left+r.width*.5,r.top+r.height*.5).filter(x=>x===v||cs.includes(x)).map(x=>x.className);v.style.pointerEvents=old;return {orden,zVista:getComputedStyle(v).zIndex,zMax:Math.max(...cs.map(x=>Number(getComputedStyle(x).zIndex)||0))};})()`);
 const puntoS=await I(`(()=>{const v=document.querySelector('.glt-capas-publicacion'),r=v.getBoundingClientRect(),c=v.getContext('2d');c.fillStyle='#ff00ff';c.fillRect(0,0,1516,848);return {x:r.left+150*r.width/1516,y:r.top+150*r.height/848};})()`);
 await sleep(150);const shot=await h.page.cdp.send('Page.captureScreenshot',{format:'png',clip:{x:puntoS.x,y:puntoS.y,width:1,height:1,scale:1}});
 const png=Buffer.from(shot.data,'base64'),idat=[];for(let p=8;p<png.length;){const n=png.readUInt32BE(p);if(png.toString('ascii',p+4,p+8)==='IDAT')idat.push(png.subarray(p+8,p+8+n));p+=n+12;}
 const rgb=png.readUInt32BE(16)===1&&png.readUInt32BE(20)===1&&[2,6].includes(png[25])?[...inflateSync(Buffer.concat(idat)).subarray(1,4)]:null;
 check('S la vista está ENCIMA de todas las capas: primera en el orden de impacto, z-index mayor y, en la pantalla, se ve su color (no la tinta del editor)',apilado.orden[0]==='glt-capas-publicacion'&&Number(apilado.zVista)>apilado.zMax&&!!rgb&&rgb[0]>235&&rgb[1]<20&&rgb[2]>235,{apilado,rgb});
 await cerrar();
 // ── B ── cerrar en la misma tarea en que aparece el lienzo de verificación, antes del siguiente fotograma.
 const b=await I(`new Promise(resolve=>{setTimeout(()=>resolve({espera:'agotada'}),4000);const st=document.querySelector('.glt-native-stage');const o=new MutationObserver(()=>{if(!st.querySelector('.glt-capas-publicacion-verificacion'))return;o.disconnect();st.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'pen'}));resolve({vista:window.GLTCapas.composicion.vista,temporales:st.querySelectorAll('.glt-capas-publicacion-verificacion').length,vistas:st.querySelectorAll('.glt-capas-publicacion').length});});o.observe(st,{childList:true});document.querySelector('[data-accion="vista-publicacion"]').click();})`);
 await sleep(400);const b2=await temporales();
 check('B cerrar con la verificación en curso retira su lienzo temporal EN EL ACTO (y no reaparece)',b.vista===null&&b.temporales===0&&b.vistas===0&&b2===0,{b,despues:b2});
 // ── C ── deshacer y observar en la misma tarea (sin esperar al pulso de 400 ms).
 await abrir();await esperar();
 const c=await I(`(()=>{const antes=window.GLTCapas.composicion;document.querySelector('#glt-capas button[title="Deshacer"]').click();const despues=window.GLTCapas.composicion;return {antes:antes.instantanea,actual:despues.instantanea,vista:despues.vista,lienzo:!!document.querySelector('.glt-capas-publicacion')};})()`);
 check('C deshacer con la vista abierta la cierra en la misma tarea: ninguna huella vieja queda «verificada»',c.antes!==c.actual&&c.vista===null&&!c.lienzo,c);
 // ── G ── girar 15° y acercar en cuanto aparece el lienzo de verificación.
 await I(`new Promise(resolve=>{setTimeout(()=>resolve({espera:'agotada'}),4000);const st=document.querySelector('.glt-native-stage');const o=new MutationObserver(()=>{if(!st.querySelector('.glt-capas-publicacion-verificacion'))return;o.disconnect();window.__a.viewport.rotate(15);const r=st.getBoundingClientRect();window.__a.viewport.zoomAt(1.25,r.left+r.width/2,r.top+r.height/2);resolve(true);});o.observe(st,{childList:true});document.querySelector('[data-accion="vista-publicacion"]').click();})`);
 await esperar();await sleep(100);const giro=await I(`(()=>{const c=document.querySelector('.glt-capas-publicacion'),s=window.__a.surface;return {vista:c.style.transform,superficie:s.style.transform,estado:window.GLTCapas.composicion.vista.verificacion};})()`);
 check('G girar y acercar durante la verificación: la vista sigue la superficie y queda «verificada»',giro.vista===giro.superficie&&giro.estado==='verificada',giro);
 await I('(()=>{window.__a.viewport.reset();return true})()');await cerrar();
 // ── E ── una excepción de lectura inyectada (una sola vez, el sustituto restaura el original).
 await I(`(()=>{const P=CanvasRenderingContext2D.prototype,o=P.getImageData;window.__rRead=o;window.__rThrows=0;P.getImageData=function(...a){if(document.querySelector('.glt-capas-publicacion-verificacion')&&!window.__rThrows++){P.getImageData=o;throw new Error('lectura fallida inyectada (prueba)');}return o.apply(this,a);};return true})()`);
 try{await abrir();await until(async()=>{const s=await v();return s&&s.verificacion!=='pendiente';},5000).catch(()=>{});
  const e={vista:await v(),temporales:await temporales(),fallos:await I('window.__rThrows'),panel:await I("document.querySelector('#glt-capas .glt-capas-vista-publicacion')?.textContent||''")};
  check('E excepción al leer: la verificación termina en «no verificada» (no queda pendiente), el panel lo dice y no queda ningún lienzo temporal',e.fallos===1&&e.vista?.verificacion==='no-verificada'&&e.temporales===0&&/no verificada/i.test(e.panel),{...e,panel:e.panel.slice(0,160)});}
 finally{await I('(()=>{if(window.__rRead)CanvasRenderingContext2D.prototype.getImageData=window.__rRead;return true})()');}
 await cerrar();
 // ── D ── remontar y desactivar Lienzo con la vista abierta.
 await abrir();await I('window.GLTNativeCanvas.remountFeatures();true');await sleep(700);
 const dRem=await I("document.querySelectorAll('.glt-capas-publicacion,.glt-capas-publicacion-verificacion').length");
 await until(()=>I("!!window.GLTCapas?.composicion"),8000).catch(()=>{});await sleep(300);
 await abrir();await I("window.GLTLifecycle.set('Lienzo',false)");await sleep(500);
 const off={estado:await h.lc(),lienzos:await I("document.querySelectorAll('.glt-capas-publicacion,.glt-capas-publicacion-verificacion').length")};
 check('D remontar y desactivar Lienzo con la vista abierta: cero lienzos de la vista y de verificación',dRem===0&&off.estado!=='ACTIVE'&&off.lienzos===0,{remontar:dRem,off});
 check('Z nada sale a Gartic y ningún «listo» (15)',h.tramas().length===0&&h.listos().length===0);
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
