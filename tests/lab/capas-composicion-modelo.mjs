// Capas · Composición (repintado multicapa): planificador del PRODUCTO (capas-repintado.js + capas-nucleo.js) en Chrome sin ventana y
// sin red. Comprueba: (1) que reproduce BYTE A BYTE el plan validado en Gartic real (321 operaciones de speedpaintFail) y que su
// predicción coincide con el ráster real de aquel álbum; (2) casos sintéticos admitidos (predicción exacta en la zona de los borradores,
// fuera idéntico a publicar sin borradores) y bloqueados (con su motivo); (3) instantánea, huella, determinismo y plan de envío.
// node tests/lab/capas-composicion-modelo.mjs [--evidencia DIR_PARTIDA_321] [--out ARCHIVO]
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..'),require=createRequire(path.join(repo,'tests/x.js')),{chromium}=require('playwright');
const args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d,t0=Date.now();
const output=opt('--out',path.join(repo,'tests/results/capas-composicion-modelo.json'));
const EVID=opt('--evidencia','C:/GarticPhoneMod/research-tools/results/fidelity/real/multicapa-plan321-20261112-234455');
const PLAN321=path.join(repo,'laboratorio/multicapa/planes/speedpaintFail-raster-album-321.json'),PROY='C:/GarticPhoneMod/speedpaintFail.json';
const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&fs.existsSync(p));
const rows=[];const check=(n,ok,ev)=>{rows.push({name:n,ok:!!ok,evidence:ev});console.log((ok?'ok ':'FALLO ')+n+' '+JSON.stringify(ev??{}).slice(0,330));};
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(chrome?{executablePath:chrome}:{})});
try{const page=await browser.newPage();await page.setContent('<html><body></body></html>');
 for(const f of ['Modulos/Lienzo/turn-render.js','Modulos/Lienzo/capas/capas-nucleo.js','Modulos/Lienzo/capas/capas-repintado.js'])await page.addScriptTag({path:path.join(repo,f)});
 // Ayudas en la página: documento de prueba, cálculo completo (como el integrador) y comparación con un PNG.
 await page.evaluate(()=>{const N=window.GLTCapasNucleo,RP=window.GLTCapasRepintado.crearRepintado();window.__RP=RP;
  const delta=p=>[p[0][0],p[0][1],...p.slice(1).flatMap((q,i)=>[q[0]-p[i][0],q[1]-p[i][1]])];
  window.__P=(c,g,a,pts)=>[1,0,[c,g,a],...delta(pts)];window.__B=(g,pts)=>[2,0,g,...delta(pts)];
  window.__recta=(x0,y0,x1,y1,n=8)=>Array.from({length:n+1},(_,i)=>[Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n)]);
  window.__calcular=doc=>{const snap=N.instantanea(doc),sinB=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),antes=RP.sonda(sinB),res=RP.planificar(N.documentoDe(snap),{tol:0,modo:'elegido',soloZona:'cambios'}),despues=RP.sonda(sinB),val=N.validarComposicion(snap,res,{raster:{antes,despues}});
   return {snap:{huella:snap.huella,operaciones:snap.operaciones,borradores:snap.borradores,cubre:snap.cubre.length,tope:snap.tope},plan:res.plan,val,ms:res.ms,elegidos:res.elegidos,predictores:res.predictores,parches:res.parches};};
  window.__compararPNG=async(ops,url)=>{const img=new Image();img.src=url;await img.decode();const A=RP.pix(img),M=RP.pix(RP.flat(ops));let px=0,max=0;for(let i=0;i<A.length;i+=4){const m=Math.max(Math.abs(A[i]-M[i]),Math.abs(A[i+1]-M[i+1]),Math.abs(A[i+2]-M[i+2]),Math.abs(A[i+3]-M[i+3]));if(m){px++;if(m>max)max=m;}}return {px,max};};});

 // ── 1. Plan validado en real ──
 const proy=JSON.parse(fs.readFileSync(PROY,'utf8')),p321=fs.readFileSync(PLAN321,'utf8');
 const r321=await page.evaluate(async({proy})=>{const N=window.GLTCapasNucleo,doc=N.Documento.importar(proy.documento);
  const directo=window.__RP.planificar(proy.documento,{tol:0,modo:'elegido',soloZona:'cambios'});const c=window.__calcular(doc);
  const sinR=N.validarComposicion(N.instantanea(doc),directo);
  return {sinR:sinR.motivos,directo:JSON.stringify(directo.plan),porInstantanea:JSON.stringify(c.plan),val:c.val,snap:c.snap,ms:c.ms,necesita:!!N.necesitaComposicion(doc),eleg:N.elegible(doc,new N.Libro({turno:doc.turno}))};},{proy});
 check('R1 el planificador del producto reproduce byte a byte el plan validado (desde el documento)',r321.directo===p321,{bytes:r321.directo.length,esperado:p321.length});
 check('R2 y desde la instantánea inmutable (la vía del integrador)',r321.porInstantanea===p321,{snap:r321.snap});
 check('R3 speedpaintFail necesita composición y es elegible',r321.necesita&&r321.eleg.ok,r321.eleg);
 check('R4 validación: 321 operaciones (126 pinceles, 195 rectángulos, 6 predictores), exacta en la zona',r321.val.ok&&r321.val.operaciones===321&&r321.val.pinceles===126&&r321.val.rectangulos===195&&r321.val.predictores===6&&r321.val.fidelidad.dentroDeZona.px===0,{val:r321.val,ms:r321.ms});
 const album=path.join(EVID,'album-blanco.png');
 if(fs.existsSync(album)){const u='data:image/png;base64,'+fs.readFileSync(album).toString('base64');const cmp=await page.evaluate(({ops,u})=>window.__compararPNG(ops,u),{ops:JSON.parse(p321),u});
  check('R5 la predicción del producto coincide con el ráster REAL del álbum de 321 (0 px, RGBA)',cmp.px===0,cmp);}
 else check('R5 evidencia del álbum real disponible',false,{falta:album});
 const r2=await page.evaluate(({proy})=>JSON.stringify(window.__calcular(window.GLTCapasNucleo.Documento.importar(proy.documento)).plan),{proy});
 check('R6 determinista: dos cálculos, el mismo plan',r2===p321,{});
 check('R7 sonda: ráster determinista y con la huella validada en el álbum real',r321.val.raster?.determinista===true&&r321.val.raster?.huella==='0745481a',r321.val.raster);
 check('R8 sin sonda del ráster el plan no se acepta',r321.sinR.some(m=>/sonda/.test(m)),r321.sinR);

 // ── 2. Casos sintéticos ──
 const casos=await page.evaluate(()=>{const N=window.GLTCapasNucleo,{__P:P,__B:B,__recta:recta}=window,out={};
  const nuevo=()=>new N.Documento({turno:1}),lb=d=>new N.Libro({turno:d.turno});
  const resumen=(d,extra={})=>{const nec=N.necesitaComposicion(d),el=N.elegible(d,lb(d));let c=null;if(nec&&el.ok)c=window.__calcular(d);
   return {necesita:!!nec,elegible:el.ok,motivos:el.motivos,avisos:el.avisos,ok:c?.val.ok??null,motivosPlan:c?.val.motivos,ops:c?.val.operaciones,zona:c?.val.fidelidad,predictores:c?.val.predictores,huella:N.instantanea(d).huella,plan:c?JSON.stringify(c.plan):null,...extra};};
  // Dos capas: trazo rojo abajo; arriba un trazo azul y un borrador que cruza el rojo.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,P('#2040E0',30,10,recta(700,100,700,600)));d.dibujar(b,B(36,recta(500,300,900,300)));out.dosCapas=resumen(d);}
  // Tres capas: el borrador de la superior toca las dos inferiores.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B'),c=d.crear('C');d.dibujar(a,P('#20A040',50,10,recta(100,400,1400,400)));d.dibujar(b,P('#E0A020',40,10,recta(750,100,750,750)));d.dibujar(c,P('#202020',8,10,recta(100,700,1400,100)));d.dibujar(c,B(30,recta(600,400,900,400)));out.tresCapas=resumen(d);}
  // Borrador dentro de una sola capa (nada debajo): camino ordinario, sin composición.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',20,10,recta(100,100,400,100)));d.dibujar(b,P('#2040E0',30,10,recta(700,500,1200,500)));d.dibujar(b,B(20,recta(900,480,1000,520)));out.unaCapa=resumen(d);}
  // Borrados múltiples entre capas.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');for(let i=0;i<6;i++)d.dibujar(a,P(['#E02020','#20A040','#2040E0'][i%3],26,10,recta(100,120+i*100,1400,120+i*100)));d.dibujar(b,P('#FFD000',22,10,recta(300,80,300,760)));
   for(let i=0;i<4;i++)d.dibujar(b,B(24,recta(150+i*300,100,300+i*300,700)));out.multiples=resumen(d);}
  // Borrado sobre degradado (muchos trazos con color progresivo).
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');for(let i=0;i<40;i++){const v=Math.round(i*255/39).toString(16).padStart(2,'0').toUpperCase();d.dibujar(a,P('#'+v+'40'+(255-Math.round(i*255/39)).toString(16).padStart(2,'0').toUpperCase(),14,10,recta(200+i*20,150,200+i*20,700,4)));}
   d.dibujar(b,P('#FFFFFF',18,10,recta(150,420,1100,420)));d.dibujar(b,B(28,recta(300,300,900,560)));out.degradado=resumen(d);}
  // Trazo semitransparente (opacidad 4 de 10) bajo el borrador.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',60,4,recta(200,400,1300,400)));d.dibujar(a,P('#2040E0',20,10,recta(200,300,1300,500)));d.dibujar(b,P('#20A040',16,7,recta(700,150,700,650)));d.dibujar(b,B(40,recta(600,400,800,400)));out.semitransparente=resumen(d);}
  // Opacidad de capa < 100 %: bloqueado.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,P('#2040E0',30,10,recta(700,100,700,600)));d.dibujar(b,B(36,recta(500,300,900,300)));d.opacidad(b,.5);out.opacidadCapa=resumen(d);}
  // Capa oculta por debajo: aviso, fuera de la composición.
  {const d=nuevo(),o=d.crear('Oculta'),a=d.crear('A'),b=d.crear('B');d.dibujar(o,P('#000000',60,10,recta(100,700,1400,700)));d.visible(o,false);d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,B(36,recta(500,300,900,300)));d.dibujar(b,P('#2040E0',10,10,recta(500,200,900,200)));out.oculta=resumen(d);}
  // Cambio de orden de capas: otra huella y otro plan.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B'),c=d.crear('C');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,P('#2040E0',30,10,recta(700,100,700,600)));d.dibujar(c,P('#20A040',30,10,recta(300,100,300,600)));d.dibujar(c,B(36,recta(250,300,900,300)));
   const antes=resumen(d);d.mover(b,0);out.orden={antes,despues:resumen(d)};}
  // Deshacer y rehacer: la huella vuelve a la misma (mismas entradas) y el plan también.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,B(36,recta(500,300,900,300)));const h0=resumen(d);d.deshacer(b);const h1=resumen(d);d.rehacer(b);out.deshacer={h0,h1,h2:resumen(d)};}
  // Formas geométricas, lazo sin conversión y demasiados borradores: bloqueados.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,[5,0,['#2040E0',8,10],300,200,600,400]);d.dibujar(b,B(36,recta(500,300,900,300)));out.formas=resumen(d);}
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,B(36,recta(500,300,900,300)));d.sinConversion(b,'lasso','sin conversión');out.lazo=resumen(d);}
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',200,10,recta(100,400,1400,400)));for(let i=0;i<25;i++)d.dibujar(b,B(6,recta(100+i*50,300,120+i*50,500,2)));out.demasiados=resumen(d);}
  // Libro con algo ya enviado: la composición no se abre.
  {const d=nuevo(),a=d.crear('A'),b=d.crear('B');d.dibujar(a,P('#E02020',40,10,recta(200,300,1200,300)));d.dibujar(b,B(36,recta(500,300,900,300)));const l=lb(d);l.abrir(N.planDe(d,l,a));out.libroUsado=N.elegible(d,l);}
  return out;});
 const exacto=c=>c.ok===true&&c.zona?.dentroDeZona?.px===0&&c.zona?.fueraIgualAPublicacionNormal===true;
 const sin=c=>{const {plan,...r}=c;return r;};
 check('S1 dos capas con borrador entre capas: composición exacta',casos.dosCapas.necesita&&exacto(casos.dosCapas),sin(casos.dosCapas));
 check('S2 tres capas: composición exacta',casos.tresCapas.necesita&&exacto(casos.tresCapas),sin(casos.tresCapas));
 check('S3 borrador dentro de una sola capa (nada debajo): camino ordinario, sin composición',casos.unaCapa.necesita===false,sin(casos.unaCapa));
 check('S4 borrados múltiples: composición exacta',casos.multiples.necesita&&exacto(casos.multiples),sin(casos.multiples));
 check('S5 borrado sobre degradado: composición exacta',casos.degradado.necesita&&exacto(casos.degradado),sin(casos.degradado));
 check('S6 trazos semitransparentes bajo el borrador: composición exacta',casos.semitransparente.necesita&&exacto(casos.semitransparente),sin(casos.semitransparente));
 check('S7 opacidad de capa < 100 %: bloqueada con motivo',casos.opacidadCapa.elegible===false&&casos.opacidadCapa.motivos.some(m=>/opacidad de capa/.test(m)),sin(casos.opacidadCapa));
 check('S8 capa oculta debajo: aviso y fuera de la composición; resto exacto',exacto(casos.oculta)&&casos.oculta.avisos.some(a=>/oculta/.test(a)),sin(casos.oculta));
 check('S9 cambiar el orden de las capas cambia la huella y el plan',casos.orden.antes.huella!==casos.orden.despues.huella&&casos.orden.antes.plan!==casos.orden.despues.plan&&exacto(casos.orden.despues),{antes:sin(casos.orden.antes),despues:sin(casos.orden.despues)});
 check('S10 deshacer cambia la huella; rehacer la devuelve y da el mismo plan',casos.deshacer.h0.huella!==casos.deshacer.h1.huella&&casos.deshacer.h0.huella===casos.deshacer.h2.huella&&casos.deshacer.h0.plan===casos.deshacer.h2.plan,{h0:casos.deshacer.h0.huella,h1:casos.deshacer.h1.huella,h2:casos.deshacer.h2.huella});
 check('S11 formas geométricas: bloqueado (solo pinceles y borradores validados)',casos.formas.elegible===false,sin(casos.formas));
 check('S12 lazo o relleno sin conversión: bloqueado',casos.lazo.elegible===false||casos.lazo.necesita===false,sin(casos.lazo));
 // EXP10: ya no hay tope de borradores (con más de 24 se omite la búsqueda de predictores; el plan sigue siendo exacto).
 check('S13 más de 24 borradores: ya no es un tope, se admite y el plan es exacto en la zona',casos.demasiados.elegible===true&&casos.demasiados.ok===true&&casos.demasiados.zona?.dentroDeZona?.px===0,sin(casos.demasiados));
 check('S14 libro con algo ya enviado en el turno: bloqueado',casos.libroUsado.ok===false,casos.libroUsado);

 // ── 3. Plan de envío y libro ──
 const lib=await page.evaluate(({proy})=>{const N=window.GLTCapasNucleo,doc=N.Documento.importar(proy.documento);doc.turno=3;const snap=N.instantanea(doc),c=window.__calcular(doc),plan=N.planComposicion(snap,c.plan),l=new N.Libro({turno:3});
  const p=l.abrir(plan),cub=doc.capas.flatMap(x=>x.historial.filter(e=>e.v).map(e=>e.local));let dup=false;try{l.abrir(N.planComposicion(snap,c.plan,{sal:'x'}));}catch{dup=true;}
  return {ops:plan.ops.length,locales:new Set(plan.ops.map(o=>o.local)).size,items:JSON.stringify(plan.items)===JSON.stringify(c.plan),cubre:plan.composicion.cubre.length,cubiertas:cub.every(x=>l.estadoDe(x)==='encolada'),dup,tope:plan.capas[0],ultima:doc.capas.at(-1).id};},{proy});
 check('L1 plan de envío: 321 locales únicos, items = plan validado, cubre todas las entradas y bloquea un segundo plan',lib.ops===321&&lib.locales===321&&lib.items&&lib.cubiertas&&lib.dup,lib);
}finally{await browser.close();}
// ── 4. Ráster distinto del validado (misma entrada): el plan se bloquea por el ráster, nunca se acepta en silencio ──
for(const [nombre,flags,espera] of [['lienzo sin acelerar',['--disable-accelerated-2d-canvas'],/sin validar/],['Skia Graphite',['--enable-features=SkiaGraphite'],/sin validar|no es determinista|cambió/]]){
 const b=await chromium.launch({headless:true,args:['--no-sandbox',...flags],...(chrome?{executablePath:chrome}:{})});
 try{const page=await b.newPage();await page.setContent('<html><body></body></html>');for(const f of ['Modulos/Lienzo/turn-render.js','Modulos/Lienzo/capas/capas-nucleo.js','Modulos/Lienzo/capas/capas-repintado.js'])await page.addScriptTag({path:path.join(repo,f)});
  const r=await page.evaluate(({proy})=>{const N=window.GLTCapasNucleo,RP=window.GLTCapasRepintado.crearRepintado(),snap=N.instantanea(N.Documento.importar(proy.documento)),sinB=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),antes=RP.sonda(sinB),res=RP.planificar(N.documentoDe(snap),{tol:0,modo:'elegido',soloZona:'cambios'}),despues=RP.sonda(sinB),v=N.validarComposicion(snap,res,{raster:{antes,despues}});
   return {huella:snap.huella,ops:res.ops,ok:v.ok,motivos:v.motivos,raster:v.raster};},{proy:JSON.parse(fs.readFileSync(PROY,'utf8'))});
  check(`X ${nombre}: misma instantánea, plan bloqueado por el ráster`,r.huella==='294b3172a5476848'&&r.ok===false&&r.motivos.some(m=>espera.test(m)),r);}
 finally{await b.close();}}
const ok=rows.filter(r=>r.ok).length;fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({ok,total:rows.length,rows,ms:Date.now()-t0},null,1));
console.log(`${ok===rows.length?'OK':'FALLOS'} capas-composicion-modelo ${ok}/${rows.length} en ${Math.round((Date.now()-t0)/1000)} s`);process.exitCode=ok===rows.length?0:1;
