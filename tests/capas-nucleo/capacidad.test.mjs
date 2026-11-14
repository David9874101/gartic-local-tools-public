// Núcleo de capas · EXP10: la capacidad TÉCNICA (recuperación, persistencia medida) y el volumen VALIDADO en Gartic real son cosas
// distintas. El límite prudencial de 400 no cambia; la técnica puede admitir miles sin declararlas probadas; sin medida de persistencia
// (cuando se exige) no se promete recuperación.
import {COMPOSICION,instantanea,planComposicion} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';import fs from 'node:fs';import {capacidadPublicacion,VALIDADO_REAL,cotaAperturaComposicion,VALIDACIONES_REALES,LIMITE_SEGURIDAD,limiteSeguridadDe,validacionAdmisible,RECUPERACION_REAL} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {ok} from './comun.mjs';
const T={listaMax:4000,baseN:0,bytesNecesarios:1e6,bytesDisponibles:8e6,exigirPersistencia:true};
ok('K1 EXP15: umbral del optimizador intacto (400) y volumen validado = 1190 (evidencia real admisible, commit 8bd8d70)',COMPOSICION.maxOps===400&&VALIDADO_REAL.ops===1190&&VALIDADO_REAL.commit==='8bd8d70'&&/exp14-1190/.test(VALIDADO_REAL.evidencia),VALIDADO_REAL);
let c=capacidadPublicacion({ops:200,...T});ok('K2 200: publicable y DENTRO de lo validado (probado)',c.ok&&c.tecnica.ok&&c.validacion.estado==='dentro-de-lo-validado'&&c.validacion.probado===true,c.validacion);
c=capacidadPublicacion({ops:400,...T});ok('K3 EXP15: 400 publicable sin permiso y DENTRO de lo validado (probado)',c.ok&&c.validacion.estado==='dentro-de-lo-validado'&&c.validacion.probado===true&&!c.experimental.es,c.validacion);
c=capacidadPublicacion({ops:1191,...T});ok('K4 EXP15: 1191 sin permiso: técnica OK pero bloqueado por seguridad (motivo explícito, límite 1190)',!c.ok&&c.tecnica.ok&&c.validacion.estado==='sin-validar-bloqueado'&&c.motivos.some(m=>/sin verificación en Gartic real \(límite de seguridad 1190/.test(m)),c.motivos);
c=capacidadPublicacion({ops:3000,...T,permitirSinVerificar:true});ok('K5 3000 con permiso: publicable técnicamente, SIN VALIDAR en real (nunca «probado»)',c.ok&&c.tecnica.ok&&c.validacion.estado==='sin-validar-con-permiso'&&!c.validacion.probado,c.validacion);
c=capacidadPublicacion({ops:300,...T,bytesNecesarios:null});ok('K6 persistencia exigida sin medida: no publicable (no se promete recuperación)',!c.ok&&!c.tecnica.ok&&c.motivos.some(m=>/midiendo el estado recuperable/.test(m)),c.motivos);
c=capacidadPublicacion({ops:300,...T,bytesNecesarios:9e6});ok('K7 estado recuperable mayor que lo libre: técnica NO, aunque esté dentro de lo validado',!c.ok&&!c.tecnica.ok&&c.validacion.probado&&c.motivos.some(m=>/no cabe en el almacenamiento libre/.test(m)),c.motivos);
c=capacidadPublicacion({ops:300,...T,baseN:3800});ok('K8 lista del turno sin sitio para recuperar: técnica NO',!c.ok&&!c.tecnica.ok&&c.motivos.some(m=>/registro de recuperación/.test(m)),c.motivos);
c=capacidadPublicacion({ops:300});ok('K9 sin datos técnicos ni exigencia (uso del núcleo aislado): solo decide la validación',c.ok&&c.tecnica.limites.length===0,c);
// K10: la cota de apertura nunca queda por debajo de lo que el libro crece de verdad al abrir la composición, y no es desmesurada.
{const REAL=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/1283trasosconborrador.json','utf8')),d=Documento.importar(REAL.documento),snap=instantanea(d);
 let s=7;const r=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};const fallos=[];
 const todas=d.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>e.v));
 for(const n of [1,2,50,321,1190,3300]){const items=Array.from({length:n},(_,k)=>{const v=JSON.parse(JSON.stringify(todas[Math.floor(r()*todas.length)]));v[1]=Math.floor(r()*99999);return v;});
  for(const sig of [7000000,9999990,123]){const L=new Libro({turno:snap.turno,sigRef:sig}),antes=JSON.stringify(L.exportar()).length,pl=planComposicion(snap,items,{sal:'s1'});pl.composicion.base={n:0,huella:'0'.repeat(16)};pl.composicion.solitario=true;L.abrir(pl);
   const real=JSON.stringify(L.exportar()).length-antes,cota=cotaAperturaComposicion(snap,items,{sigRef:sig});if(cota<real||cota>real*1.15+2048)fallos.push({n,sig,real,cota});}}
 ok('K10 cota de apertura ≥ crecimiento real del libro (y ≤ 1,15× + 2 KB), 1–3300 operaciones, varios sigRef',!fallos.length,fallos);}
// K11–K13 (EXP12): técnico, seguridad, validado y experimental, por separado.
c=capacidadPublicacion({ops:2000,...T});ok('K11 EXP15: 2000 sin permiso: técnica OK, seguridad bloquea (1190), experimental',!c.ok&&c.tecnica.ok&&c.seguridad.limite===1190&&c.seguridad.superado&&!c.seguridad.ok&&c.experimental.es&&c.validado.mayor===1190,{seguridad:c.seguridad,experimental:c.experimental});
c=capacidadPublicacion({ops:1190,...T});ok('K12 EXP15: 1190 publicable SIN permiso experimental, dentro de lo validado y no experimental',c.ok&&c.seguridad.ok&&!c.seguridad.superado&&!c.experimental.es&&c.validacion.probado===true,{seguridad:c.seguridad,validacion:c.validacion.estado});
ok('K13 EXP15: registro actual 321, 353 y 1190 (todas admisibles) → límite 1190; con una hipotética admisible de 2000 → 2000; nunca baja de 400',LIMITE_SEGURIDAD===1190&&VALIDACIONES_REALES.map(v=>v.ops).join()==='321,353,1190'&&VALIDACIONES_REALES.every(validacionAdmisible)&&limiteSeguridadDe([...VALIDACIONES_REALES,Object.freeze({...VALIDACIONES_REALES[2],ops:2000})])===2000&&limiteSeguridadDe([])===400,{LIMITE_SEGURIDAD});
// K14–K19 (EXP15): el registro no se puede inflar con datos no verificados; recuperación separada; 3000 sigue experimental.
{const base=VALIDACIONES_REALES[2],malas=[
 {...base,ops:5000,origen:'gartic-simulado'},{...base,ops:5000,alcance:'recuperacion'},{...base,ops:5000,resultado:{...base.resultado,rgbaPx:3}},
 {...base,ops:5000,resultado:{...base.resultado,albumCoincide:false}},{...base,ops:5000,resultado:{...base.resultado,faltan:1}},{...base,ops:5000,resultado:{...base.resultado,duplicadas:2}},
 {...base,ops:5000,resultado:{...base.resultado,listoAutomatico:true}},{...base,ops:5000,evidencia:'tests/lab/capas-escala.mjs'},{...base,ops:5000,evidencia:'research-tools/results/fidelity/real/../../simulado'},
 {...base,ops:5000,commit:'zzz'},{...base,ops:5000,partidas:0},{...base,ops:5000,fecha:'ayer'},{...base,ops:5000,resultado:undefined},{ops:5000},null,'5000'];
 const admitidas=malas.filter(validacionAdmisible).length;
 ok('K14 ninguna entrada simulada, de recuperación, con diferencias, sin evidencia real, con «Listo» automático o malformada cuenta: el límite sigue en 1190',admitidas===0&&limiteSeguridadDe([...VALIDACIONES_REALES,...malas])===1190,{admitidas});}
let roto=false;try{VALIDACIONES_REALES.push({ops:9999});}catch{roto=true;}let roto2=false;try{VALIDACIONES_REALES[2].ops=9999;}catch{roto2=true;}
ok('K15 el registro es inmutable en tiempo de ejecución (congelado): no se puede añadir ni alterar una entrada',roto&&roto2&&LIMITE_SEGURIDAD===1190&&VALIDACIONES_REALES[2].ops===1190&&Object.isFrozen(VALIDACIONES_REALES[2].resultado));
c=capacidadPublicacion({ops:300,...T});ok('K16 la recuperación es una capacidad SEPARADA y no validada en real (el volumen publicado validado no la implica)',RECUPERACION_REAL.validada===false&&c.validado.recuperacion?.validada===false&&c.validado.mayor===1190,c.validado.recuperacion);
c=capacidadPublicacion({ops:3000,...T});const c2=capacidadPublicacion({ops:3000,...T,permitirSinVerificar:true});
ok('K17 3000 sigue siendo experimental: sin permiso bloqueado; con permiso «sin validar con permiso», nunca probado',!c.ok&&c.experimental.es&&c2.ok&&c2.validacion.estado==='sin-validar-con-permiso'&&!c2.validacion.probado);
c=capacidadPublicacion({ops:1190,...T,bytesNecesarios:9e6});ok('K18 1190 con persistencia insuficiente: sigue bloqueado (técnica NO), aunque esté dentro de lo validado',!c.ok&&!c.tecnica.ok&&c.validacion.probado,c.motivos);
// Cada evidencia registrada existe de verdad en el laboratorio real y tiene su informe (los datos del registro son comprobables).
{const fs=await import('node:fs');const faltan=VALIDACIONES_REALES.filter(v=>!fs.existsSync('C:/GarticPhoneMod/'+v.evidencia)).map(v=>v.ops);const sinRes=VALIDACIONES_REALES.filter(v=>v.ops===1190&&!fs.existsSync('C:/GarticPhoneMod/'+v.evidencia+'/RESULTADO.md')).length;
 ok('K19 las carpetas de evidencia del registro existen (y la de 1190 tiene RESULTADO.md)',!faltan.length&&!sinRes,{faltan});}
