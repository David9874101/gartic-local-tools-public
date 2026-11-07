// Capas · ENVÍO a Gartic (simulado): una y varias capas, 20/50/100 operaciones, cuenta atrás y envío automático por el reloj, capa en
// vivo, reordenar antes y después, ocultar, bloquear, deshacer y rehacer, borrador, opacidad por trazo y de capa, sin reloj fiable
// (multijugador), «Enviar ahora», «Listo» con pendientes y sin ellos, y comparación local/álbum por operaciones y píxeles.
// Extensión real + Gartic simulado (loopback). node tests/lab/capas-envio.mjs [--glt CARPETA] [--out ARCHIVO]
import {arnes} from './capas-envio-comun.mjs';
const h=await arnes('capas-envio');const {I,check,evid,sleep,until,tramas,listos,lista,turno,tiempo,sync,trazos,boton,filaClic,proyecto,esperado,sinId,comparar,compararModelo,setCapas}=h;
// Imagen: el modelo local (capas desde sus operaciones) debe coincidir con el álbum (0 px); el lienzo mostrado, salvo el redondeo de
// putImageData en bordes semitransparentes (sin píxeles fuertes salvo una fracción mínima con borrador).
const img=async L=>({modelo:await compararModelo(L),mostrado:await comparar(L)}),imgOk=c=>c.modelo.fuertes===0&&c.modelo.px<=Math.ceil(c.modelo.tinta*.0001)&&c.mostrado.fuertes<=Math.max(8,c.mostrado.tinta*.001);
const igual=(L,E)=>JSON.stringify(sinId(L))===JSON.stringify(E.map(v=>JSON.stringify(v)));
const unicos=L=>new Set(L.map(v=>v[1])).size===L.length;
const hasta=async(est,ms=20000)=>until(async()=>(await sync())?.estado===est,ms);
try{
 await setCapas(true);
 // ═══ A. Una capa, 20 operaciones ═══
 let f0=tramas().length;await turno({transcurrido:0});await trazos(21);await sleep(500);await boton('^Deshacer$');await sleep(700);
 let s=await sync();check('A1 con tiempo de sobra: LOCAL con cuenta atrás, 20 pendientes (deshacer antes de enviar funciona) y 0 tramas',s.estado==='local'&&/Envío automático en \d+ s/.test(s.motivo)&&s.pendientes===20&&tramas().length===f0,{estado:s.estado,motivo:s.motivo,pendientes:s.pendientes,tramas:tramas().length-f0});
 const tA=Date.now();tiempo(73000);await hasta('verificacion',20000);const msA=Date.now()-tA;
 let L=lista(f0),E=await esperado(),cmp=await img(L);evid.A={ops:L.length,ms:msA,cmp};
 check('A2 al acercarse el final, envío automático: álbum = local (20 operaciones idénticas y en orden, 0 px), sin duplicados',L.length===20&&igual(L,E)&&unicos(L)&&imgOk(cmp),{ops:L.length,ms:msA,cmp});
 s=await sync();check('A3 estado tras enviar: VERIFICACIÓN PENDIENTE (escrito en el socket ≠ aceptado) y la capa queda «en vivo»',s.estado==='verificacion'&&s.escritas===20&&s.filas[0].tipo==='en-vivo',{estado:s.estado,motivo:s.motivo,fila:s.filas[0]});
 tiempo(0);await sleep(300);let f1=tramas().length;await trazos(3,{y0:600});await until(async()=>lista(f0).length===23&&(await sync()).escritas===23,8000);L=lista(f0);E=await esperado();
 check('A4 capa en vivo: lo nuevo se envía al momento aunque sobre tiempo (23 en el álbum, en orden)',L.length===23&&igual(L,E),{ops:L.length});
 f1=tramas().length;await boton('^Deshacer$');await sleep(600);const pA=await proyecto();
 check('A5 deshacer lo ya enviado: rechazado; nada sale y la capa no cambia',tramas().length===f1&&pA.documento.capas[0].historial.length===23,{tramas:tramas().length-f1});
 // «Listo» sin nada pendiente: se envía (clic explícito en «Listo (GLT)», como el usuario).
 let l0=listos().length;await I("document.querySelector('.glt-ready button')?.click();true");await sleep(700);evid.listoA=await I("({ready:window.GLTStrokeProtocol.status().ready,boton:!!document.querySelector('.glt-ready button'),texto:document.querySelector('.glt-ready button')?.textContent||null,aviso:document.querySelector('#glt-notices [data-key=capas-listo]')?.textContent||null})");
 // En el simulado el emisor rechaza «listo» («sin ronda de dibujo activa»): se comprueba que el clic llega al emisor sin aviso de capas.
 check('A6 «Listo» sin pendientes: el aviso de capas no lo detiene y la orden llega al emisor solo por el clic',!evid.listoA.aviso&&evid.listoA.ready.requested>=1&&listos().length<=l0+1,{listos:listos().length-l0,diag:evid.listoA});
 await I("document.querySelector('.glt-ready button')?.click();true");await sleep(500);

 // ═══ B. Varias capas (45 enviadas de 50): reordenar antes, oculta, bloqueada, opacidad por trazo ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(15,{y0:120});
 await boton('^Nueva capa$');await sleep(150);await trazos(15,{y0:300,col:'#2040E0',op:.6,size:20});
 await boton('^Nueva capa$');await sleep(150);await trazos(5,{y0:500,col:'#20A040'});await filaClic(2,'Mostrar u ocultar');
 await boton('^Nueva capa$');await sleep(150);await trazos(15,{y0:650,col:'#A020A0',size:30});
 await filaClic(3,'Bajar');await filaClic(2,'Bajar');await sleep(150);await filaClic(1,'Bloquear o desbloquear');await sleep(300);
 const ordenAntes=(await proyecto()).documento.capas.map(c=>c.nombre+(c.visible?'':'(oculta)'));evid.B={orden:ordenAntes};
 s=await sync();check('B1 cuatro capas reordenadas, una oculta y una bloqueada: todo local y 0 tramas',s.estado==='local'&&tramas().length===f0&&s.pendientes===45,{orden:ordenAntes,pendientes:s.pendientes});
 const tB=Date.now();tiempo(70000);await hasta('verificacion',30000);const msB=Date.now()-tB;L=lista(f0);E=await esperado();cmp=await img(L);evid.B.cmp=cmp;evid.B.ms=msB;
 check('B2 envío de abajo arriba en el orden de las capas: 45 operaciones idénticas, sin la capa oculta, 0 duplicados',L.length===45&&igual(L,E)&&unicos(L),{ops:L.length,ms:msB});
 check('B3 imagen: composición local por capas = álbum reconstruido (modelo 0 px; lienzo mostrado sin píxeles fuertes)',imgOk(cmp),cmp);
 s=await sync();check('B4 la capa oculta queda local y marcada; las enviadas como enviadas o en vivo',s.filas.find(f=>!f.visible)?.tipo==='oculta'&&s.filas.filter(f=>f.visible).every(f=>['enviada','en-vivo'].includes(f.tipo)),s.filas);
 f1=tramas().length;const movido=await filaClic(3,'Bajar');await sleep(300);const ordenDesp=(await proyecto()).documento.capas.map(c=>c.nombre);
 await filaClic(0,'Activar');await trazos(2,{y0:780});await sleep(700);
 check('B5 después de enviar: no se puede reordenar lo enviado ni dibujar por debajo de lo enviado (0 tramas)',tramas().length===f1&&JSON.stringify(ordenDesp)===JSON.stringify(ordenAntes.map(n=>n.replace('(oculta)',''))),{movido,orden:ordenDesp,tramas:tramas().length-f1});

 // ═══ C. 100 operaciones en dos capas ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(60,{y0:100,dx:20});await boton('^Nueva capa$');await sleep(150);await trazos(40,{y0:450,dx:30,col:'#204080'});
 const tC=Date.now();tiempo(55000);await hasta('verificacion',40000);const msC=Date.now()-tC;L=lista(f0);E=await esperado();cmp=await img(L);evid.C={ms:msC,cmp};
 check('C1 100 operaciones: álbum = local (operaciones y 0 px), sin duplicados',L.length===100&&igual(L,E)&&unicos(L)&&imgOk(cmp),{ops:L.length,ms:msC,cmp});

 // ═══ D. Borrador ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(6,{y0:200,size:30});await trazos(2,{y0:200,tool:'eraser',size:20,dx:120});
 tiempo(73000);await hasta('verificacion',15000);L=lista(f0);E=await esperado();cmp=await img(L);
 check('D1 borrador dentro de la capa (nada enviado debajo): se envía y el álbum coincide (0 px)',L.length===8&&igual(L,E)&&imgOk(cmp)&&L.filter(v=>v[0]===2).length===2,{ops:L.length,cmp});
 await boton('^Nueva capa$');await sleep(150);f1=tramas().length;await trazos(1,{y0:200,tool:'eraser',size:20,dx:0});await sleep(900);s=await sync();
 check('D2 borrador en una capa nueva que tocaría lo enviado de abajo: PAUSADO con motivo y 0 tramas',s.estado==='pausado'&&/borrador/i.test(s.motivo)&&tramas().length===f1,{estado:s.estado,motivo:s.motivo});
 // ═══ E. Opacidad de capa (vía proyecto importado: la opacidad de capa no tiene control en el panel) ═══
 f0=tramas().length;await turno({transcurrido:0});await trazos(5,{y0:300});await sleep(300);
 await I(`(async()=>{const p=window.GLTCapas.proyecto,doc=JSON.parse(JSON.stringify(p.documento));doc.capas[0].opacidad=.5;const contenido={formato:1,turno:doc.turno,guardado:Date.now(),documento:doc,libro:p.libro,sigRef:p.libro.sigRef};
  const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
  const huella=s=>{let h=0xcbf29ce484222325n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
  const j={schema:'glt-capas-proyecto-v1',...contenido,integridad:huella(canon(contenido))};const inp=document.querySelector('#glt-capas input[type=file]');const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(j)],'p.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change'));return true})()`);
 await sleep(600);await boton('^Usar importado$');await sleep(150);await boton('Sustituir');await sleep(700);
 tiempo(73000);await sleep(1500);s=await sync();
 check('E1 proyecto importado con opacidad de capa 0,5: PAUSADO con el motivo (no se envía degradado) y 0 tramas',s.estado==='pausado'&&/opacidad/.test(s.motivo)&&tramas().length===f0&&(await proyecto()).documento.capas[0].opacidad===.5,{estado:s.estado,motivo:s.motivo});
 await filaClic(0,'Mostrar u ocultar');await sleep(1000);s=await sync();
 check('E2 el usuario la oculta: deja de bloquear, no se envía nada de ella (0 tramas) y se avisa',s.estado!=='pausado'&&tramas().length===f0&&s.filas[0].tipo==='oculta',{estado:s.estado,motivo:s.motivo,fila:s.filas[0]});
 // ═══ F. Sin reloj fiable (dos participantes): no hay envío automático; «Enviar ahora» (opcional) sí envía; «Listo» con pendientes ═══
 f0=tramas().length;await turno({transcurrido:74000,participantes:2});await trazos(6,{y0:250});await sleep(1500);s=await sync();
 check('F1 dos participantes en el vestíbulo: tiempo del turno desconocido → PAUSADO sin envío automático (0 tramas) aunque se acabe el turno',s.estado==='pausado'&&s.sinReloj&&tramas().length===f0,{estado:s.estado,motivo:s.motivo});
 let l1=listos().length;await I("document.querySelector('.glt-ready button')?.click();true");await sleep(600);const aviso=await I("document.querySelector('#glt-notices [data-key=capas-listo]')?.textContent||null");
 check('F2 «Listo» con dibujo sin enviar: no se envía «listo»; aviso con los motivos y la decisión explícita',listos().length===l1&&/Listo» en espera/.test(aviso||'')&&/sin enviar/.test(aviso||''),{aviso,listos:listos().length-l1});
 await I("document.querySelector('#glt-notices [data-key=capas-listo]')?.querySelector('button[title=\"Cerrar aviso\"]')?.click();true");
 await boton('^Enviar ahora$');await hasta('verificacion',15000);L=lista(f0);E=await esperado();
 check('F3 «Enviar ahora» (opcional): envía lo pendiente; álbum = local',L.length===6&&igual(L,E),{ops:L.length});
 await I("document.querySelector('.glt-ready button')?.click();true");await sleep(600);
 const dF=await I("({req:window.GLTStrokeProtocol.status().ready.requested,aviso:document.querySelector('#glt-notices [data-key=capas-listo]')?.textContent||null})");
 check('F4 «Listo» después de enviarlo todo: sin aviso y la orden llega al emisor por el clic; en toda la prueba ningún «listo» automático (0 tramas 15)',!dF.aviso&&dF.req>=2&&listos().length===0,{listos:listos().length,dF});
 evid.listosTotales=listos().length;
}catch(e){check('ejecución',false,{error:String(e.stack||e).slice(0,500)});}
evid.errores=h.page.errors.slice(0,8);check('sin excepciones de página de capas',!h.page.errors.some(e=>/capas|GLTCapas|envio/i.test(e)),h.page.errors.slice(0,3));
await h.fin();
