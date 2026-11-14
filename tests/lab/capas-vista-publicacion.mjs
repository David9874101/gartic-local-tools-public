// Capas · EXP16, vista «Como se publicará» (2026-11-14). Extensión real + Gartic simulado (solo loopback, sin red ni partidas).
//  V1 proyecto de referencia (1283 → plan de 1190, OBRA MAESTRA simulada): la vista pinta EXACTAMENTE el plan: sus píxeles (leídos solo por la
//     prueba, copiando a un lienzo de CPU) = el plan pintado aparte en un lienzo nuevo = la página del ÁLBUM REAL de la partida de 1190
//     (research-tools/results/fidelity/real/exp14-1190-20261114-112914/sesion.jsonl). 0 canales distintos.
//  V2 el plan no cambia al abrir y cerrar la vista (misma huella sin ids, 75877e21) y nada sale a Gartic.
//  V3 la capa oculta no participa (ninguna de sus 67 operaciones en la lista de la vista) y la vista por capas del editor sigue igual.
//  V4 empezar a dibujar cierra la vista (no recibe eventos y quedaría desfasada).
//  V5 proyecto SIN composición (sin borradores entre capas, con una capa oculta): la vista = las capas visibles en orden, exacta.
//  V1b (EXP17) PRIMERA apertura tras cargar la página: la vista se verifica sola (otra pintura independiente) y, una vez «verificada», es
//      exacta (0 canales) frente al plan y al álbum real. Antes (EXP16) 4/10 primeras aperturas tenían 1 px distinto.
//  V6 (EXP17, control negativo) si las pinturas de la lista no se repiten (se sustituye GLTTurnRender por uno que marca un píxel distinto en
//     cada llamada, solo en la prueba), la vista queda «no verificada» y el panel lo dice: nunca se declara exacta.
//  V7 (EXP17) si SOLO la primera pintura difiere, la vista se sustituye por la pintura confirmada por otra independiente: «verificada»,
//     «corregida» y exacta frente a las capas visibles.
// node tests/lab/capas-vista-publicacion.mjs [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import crypto from 'node:crypto';import {arnes} from './capas-envio-comun.mjs';
const RUTA='C:/GarticPhoneMod/1283trasosconborrador.json',sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha();
const REAL=JSON.parse(fs.readFileSync(RUTA,'utf8'));
const SES='C:/GarticPhoneMod/research-tools/results/fidelity/real/exp14-1190-20261114-112914/sesion.jsonl';
const ALBUM=fs.readFileSync(SES,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).find(o=>o&&o.dir==='in'&&o.code===9&&Array.isArray(o.listas)&&o.listas[0]?.length===1190)?.listas[0];
if(!ALBUM)throw Error('no se encontró la página real de 1190 en la evidencia');
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const h32=s=>{let x=0x811c9dc5;for(let i=0;i<s.length;i++){x^=s.charCodeAt(i);x=Math.imul(x,16777619)>>>0;}return x.toString(16);};
const h=await arnes('capas-vista-publicacion',{presupuestoMs:280000});const {page,I,M,check,evid,until,tramas,listos,turno,boton}=h;
const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const comp=()=>I('window.GLTCapas.composicion');
const diag=()=>I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),5000);})`);
// Lectura SOLO de la prueba: copia del lienzo de la vista a un lienzo de CPU (leerlo directamente lo pasaría a CPU) y comparación con listas
// pintadas aparte en lienzos nuevos con el contexto por defecto.
const comparar=listas=>I(`(()=>{const W=1516,H=848,v=document.querySelector('canvas.glt-capas-publicacion');if(!v)return null;const leer=c=>{const l=document.createElement('canvas');l.width=W;l.height=H;const x=l.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);return x.getImageData(0,0,W,H).data;};
 const pintar=L=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);window.GLTTurnRender.draw(x,L,false);return leer(c);};
 const V=leer(v),dif=(A,B)=>{let px=0,can=0,max=0;for(let p=0;p<W*H;p++){let m=0;for(let k=0;k<4;k++){const e=Math.abs(A[p*4+k]-B[p*4+k]);if(e){can++;m=Math.max(m,e);}}if(m){px++;max=Math.max(max,m);}}return {px,canales:can,max};};
 const out={};for(const [k,L] of Object.entries(__L__))out[k]=dif(V,pintar(L));
 // Editor (capas tal como las muestra: contenido real de sus lienzos, compuesto sobre blanco) frente a la vista: informativo.
 const capas=[...document.querySelectorAll('canvas.glt-capas-lienzo')].filter(c=>!c.classList.contains('glt-capas-preview')&&c.style.display!=='none');const e=document.createElement('canvas');e.width=W;e.height=H;const ex=e.getContext('2d');ex.fillStyle='#fff';ex.fillRect(0,0,W,H);
 for(const c of capas){const o=parseFloat(getComputedStyle(c).opacity||'1');if(getComputedStyle(c).visibility==='hidden'||o===0)continue;ex.globalAlpha=o;ex.drawImage(c,0,0);ex.globalAlpha=1;}out.editorPorCapas=dif(V,leer(e));return out;})()`.replace('__L__',JSON.stringify(listas)));
const preparar=async(P,cfg)=>{const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(P)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:false}},()=>r(true)))`);
 await w();await turno({extra:cfg});await w();await turno({extra:cfg});
 await until(()=>hay('Restaurar borrador'),10000);if(!(await boton('Restaurar borrador')))throw Error('sin Restaurar');await until(()=>hay('Sustituir el actual'),3000);if(!(await boton('Sustituir')))throw Error('sin confirmar');};
try{
 // ═══ V1–V4: proyecto de referencia ═══
 await preparar(REAL,{configs:{speed:7}});await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},120000);
 const d1=await diag(),plan=d1.calculo.plan,hPlan=h32(JSON.stringify(plan.map(v=>[v[0],...v.slice(2)]))),f0=tramas().length;evid.plan={ops:plan.length,huella:hPlan};
 if(!(await boton('^Ver como se publicará$')))throw Error('sin botón «Ver como se publicará»');await until(async()=>!!(await comp())?.calculo?.vistaPublicacion,5000);
 const vp=(await comp()).calculo.vistaPublicacion;evid.vista=vp;
 // Primera apertura tras cargar la página: se REGISTRA tal cual (medido: 1 px a ±1 frente a pintar la misma lista después; el ráster de GPU
 // de la primera pintura depende del estado de la GPU de la página). No es una tolerancia: la comprobación estricta es V1, en reapertura.
 await until(async()=>(await comp())?.calculo?.vistaPublicacion?.verificacion!=='pendiente',10000);const vp0=(await comp()).calculo.vistaPublicacion;
 const r0=await comparar({plan,album:ALBUM});evid.primeraApertura={...r0,verificacion:vp0.verificacion,corregida:vp0.corregida,msVerificacion:vp0.msVerificacion};
 check('V1b PRIMERA apertura tras cargar: la vista se declara «verificada» y lo es (0 canales frente al plan y al álbum REAL de 1190)',vp0.verificacion==='verificada'&&r0.plan.px===0&&r0.album.px===0,evid.primeraApertura);
 await boton('^Volver a las capas$');await until(async()=>!(await comp())?.calculo?.vistaPublicacion,5000);await boton('^Ver como se publicará$');await until(async()=>!!(await comp())?.calculo?.vistaPublicacion,5000);
 const r=await comparar({plan,album:ALBUM});evid.v1=r;
 check('V1 la vista «como se publicará» (reabierta) = el plan (1190) pintado aparte = la página del álbum REAL de 1190: 0 canales distintos en 1516×848 (sin tolerancia)',plan.length===1190&&vp.ops===1190&&r.plan.px===0&&r.album.px===0,{plan:r.plan,album:r.album,primeraApertura:{plan:r0.plan,album:r0.album},editorPorCapas:r.editorPorCapas,msPintar:vp.ms});
 const ocultas=new Set(REAL.documento.capas.filter(c=>!c.visible).flatMap(c=>c.historial.filter(e=>e.v).map(e=>JSON.stringify([e.v[0],...e.v.slice(2)]))));
 check('V3 la capa oculta no participa: ninguna de sus 67 operaciones en lo que pinta la vista (el plan)',ocultas.size===67&&plan.filter(v=>ocultas.has(JSON.stringify([v[0],...v.slice(2)]))).length===0,{ocultas:ocultas.size});
 if(!(await boton('^Volver a las capas$')))throw Error('sin «Volver a las capas»');await until(async()=>!(await comp())?.calculo?.vistaPublicacion,5000);
 const d2=await diag(),hPlan2=h32(JSON.stringify(d2.calculo.plan.map(v=>[v[0],...v.slice(2)])));
 check('V2 el plan no cambia al abrir y cerrar la vista (misma huella sin ids, 75877e21) y nada sale a Gartic',hPlan===hPlan2&&hPlan==='75877e21'&&tramas().length===f0&&!(await I("!!document.querySelector('canvas.glt-capas-publicacion')")),{antes:hPlan,despues:hPlan2,tramas:tramas().length-f0});
 // V4: abrir otra vez y empezar a dibujar (un toque en el lienzo): la vista se cierra.
 await boton('^Ver como se publicará$');await until(async()=>!!(await comp())?.calculo?.vistaPublicacion,5000);
 // Un punto del lienzo que no tape ninguna ventana (el elemento bajo el puntero debe estar dentro del escenario).
 const pt=await I("(()=>{const st=document.querySelector('.glt-native-stage'),r=st.getBoundingClientRect();for(const fy of [0.5,0.3,0.7,0.15,0.85])for(const fx of [0.1,0.2,0.3,0.5,0.7]){const x=r.left+r.width*fx,y=r.top+r.height*fy,e=document.elementFromPoint(x,y);if(e&&st.contains(e))return [x,y];}return null})()");
 if(!pt)throw Error('V4: ningún punto libre del lienzo');
 await M({type:'mouseMoved',x:pt[0],y:pt[1]});await M({type:'mousePressed',x:pt[0],y:pt[1],button:'left',buttons:1,clickCount:1});await M({type:'mouseReleased',x:pt[0],y:pt[1],button:'left',buttons:0,clickCount:1});
 await until(async()=>!(await I("!!document.querySelector('canvas.glt-capas-publicacion')")),5000).catch(()=>{});
 check('V4 empezar a dibujar cierra la vista (no recibe eventos y quedaría desfasada)',!(await I("!!document.querySelector('canvas.glt-capas-publicacion')")),{});
 // ═══ V5: proyecto sin composición: dos capas visibles sin borradores y una oculta ═══
 const P={schema:'glt-capas-proyecto-v1'},doc={schema:'glt-capas-nucleo-v1',sec:6,activa:'c3',capas:[
  {id:'c1',nombre:'Fondo',visible:true,bloqueada:false,opacidad:1,estado:'editable',rehacer:[],historial:[{local:'o1',v:[6,0,['#3366CC',1,10],100,100,700,500]},{local:'o2',v:[1,0,['#CC3333',40,4],150,150,200,50,200,60]}]},
  {id:'c2',nombre:'Oculta',visible:false,bloqueada:false,opacidad:1,estado:'editable',rehacer:[],historial:[{local:'o3',v:[1,0,['#00AA00',60,10],300,300,300,0]}]},
  {id:'c3',nombre:'Arriba',visible:true,bloqueada:false,opacidad:1,estado:'editable',rehacer:[],historial:[{local:'o4',v:[1,0,['#FFCC00',30,5],120,400,500,-200]},{local:'o5',v:[1,0,['#222222',8,3],100,300,600,0,20,20]},{local:'o6',v:[2,0,20,800,300,50,0]}]}]};
 const lb={schema:'glt-libro-capas-v1',turno:null,sigRef:7000000,planes:[],ops:[],anomalias:[],huellas:[]};
 const cont={formato:1,turno:0,guardado:Date.now(),documento:doc,libro:lb,sigRef:7000000};const P5={...P,...cont,integridad:fnv(canon(cont))};
 await preparar(P5,{configs:{speed:1}});await until(async()=>(await I('window.GLTCapas.proyecto'))?.documento?.capas?.length===3,10000);
 if(!(await boton('^Ver como se publicará$')))throw Error('V5: sin botón');await until(async()=>!!(await comp())?.calculo?.vistaPublicacion||!!(await I("!!document.querySelector('canvas.glt-capas-publicacion')")),5000);
 const visibles=doc.capas.filter(c=>c.visible).flatMap(c=>c.historial.map(e=>e.v)),r5=await comparar({visibles,conOculta:doc.capas.flatMap(c=>c.historial.map(e=>e.v))});
 check('V5 proyecto sin composición: la vista = las capas visibles en orden (exacta, 0 canales); la capa oculta no participa (con ella sí diferiría)',r5&&r5.visibles.px===0&&r5.conOculta.px>0,r5);
 await boton('^Volver a las capas$');await until(async()=>!(await comp())?.vista,5000);
 // ═══ V6/V7: render sustituido SOLO en la prueba (mundo aislado de GLT); se restaura siempre ═══
 const sustituir=modo=>I(`(()=>{const R=window.GLTTurnRender;window.__renderOriginal=R;let n=0;window.GLTTurnRender={...R,draw(x,l,...m){const r=R.draw(x,l,...m);n++;if(${JSON.stringify(modo)}==='siempre'||n===1){x.fillStyle='rgb('+(n*37%256)+',7,9)';x.fillRect(5+n,5,1,1);}return r;}};return true})()`);
 const restaurar=()=>I('(()=>{if(window.__renderOriginal)window.GLTTurnRender=window.__renderOriginal;delete window.__renderOriginal;return true})()');
 const abrirYEsperar=async()=>{await boton('^Ver como se publicará$');await until(async()=>{const v=(await comp())?.vista;return !!v&&v.verificacion!=='pendiente';},10000);return (await comp()).vista;};
 const textoPanel=()=>I("document.querySelector('#glt-capas .glt-capas-vista-publicacion')?.textContent||''");
 try{await sustituir('siempre');const v6=await abrirYEsperar(),t6=await textoPanel();await restaurar();
  check('V6 control negativo: pinturas que no se repiten → «no verificada» y el panel lo dice (nunca se declara exacta)',v6.verificacion==='no-verificada'&&!v6.corregida&&/no verificada/i.test(t6),{v6,t6:t6.slice(0,200)});
  await boton('^Volver a las capas$');await until(async()=>!(await comp())?.vista,5000);
  await sustituir('primera');const v7=await abrirYEsperar();await restaurar();const r7=await comparar({visibles});
  check('V7 solo la primera pintura difiere → se sustituye por la confirmada: «verificada», «corregida» y exacta (0 canales)',v7.verificacion==='verificada'&&v7.corregida===true&&r7.visibles.px===0,{v7,r7:r7.visibles});}
 finally{await restaurar();}
 check('Z ningún «listo» (15)',listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
check('Z2 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0);
await h.fin();
