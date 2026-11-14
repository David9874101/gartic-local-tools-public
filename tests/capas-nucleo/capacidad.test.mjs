// Núcleo de capas · EXP10: la capacidad TÉCNICA (recuperación, persistencia medida) y el volumen VALIDADO en Gartic real son cosas
// distintas. El límite prudencial de 400 no cambia; la técnica puede admitir miles sin declararlas probadas; sin medida de persistencia
// (cuando se exige) no se promete recuperación.
import {COMPOSICION,instantanea,planComposicion} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';import fs from 'node:fs';import {capacidadPublicacion,VALIDADO_REAL,cotaAperturaComposicion,VALIDACIONES_REALES,LIMITE_SEGURIDAD,limiteSeguridadDe} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {ok} from './comun.mjs';
const T={listaMax:4000,baseN:0,bytesNecesarios:1e6,bytesDisponibles:8e6,exigirPersistencia:true};
ok('K1 límite prudencial intacto (400) y volumen validado = evidencia real medida (353, con su evidencia)',COMPOSICION.maxOps===400&&VALIDADO_REAL.ops===353&&/353/.test(VALIDADO_REAL.evidencia),VALIDADO_REAL);
let c=capacidadPublicacion({ops:200,...T});ok('K2 200: publicable y DENTRO de lo validado (probado)',c.ok&&c.tecnica.ok&&c.validacion.estado==='dentro-de-lo-validado'&&c.validacion.probado===true,c.validacion);
c=capacidadPublicacion({ops:400,...T});ok('K3 400: publicable, por encima de lo validado y dentro del límite prudencial (NO se declara probado)',c.ok&&c.validacion.estado==='sobre-lo-validado-dentro-del-limite'&&c.validacion.probado===false,c.validacion);
c=capacidadPublicacion({ops:401,...T});ok('K4 401 sin permiso: técnica OK pero bloqueado por la validación (motivo explícito)',!c.ok&&c.tecnica.ok&&c.validacion.estado==='sin-validar-bloqueado'&&c.motivos.some(m=>/sin verificación en Gartic real/.test(m)),c.motivos);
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
c=capacidadPublicacion({ops:600,...T});ok('K11 600 sin permiso: técnica OK, seguridad bloquea (400), experimental (supera lo validado: 353)',!c.ok&&c.tecnica.ok&&c.seguridad.limite===400&&c.seguridad.superado&&!c.seguridad.ok&&c.experimental.es&&c.validado.mayor===353,{seguridad:c.seguridad,experimental:c.experimental});
c=capacidadPublicacion({ops:380,...T});ok('K12 380: dentro de seguridad pero EXPERIMENTAL (por encima de lo validado), nunca «probado»',c.ok&&c.seguridad.ok&&!c.seguridad.superado&&c.experimental.es&&!c.validacion.probado,{seguridad:c.seguridad,experimental:c.experimental});
ok('K13 el límite de seguridad solo sube con una validación REAL registrada (registro actual: 321 y 353 → 400; con una hipotética de 600 → 600; nunca baja de 400)',
 LIMITE_SEGURIDAD===400&&VALIDACIONES_REALES.map(v=>v.ops).join()==='321,353'&&limiteSeguridadDe([...VALIDACIONES_REALES,{ops:600}])===600&&limiteSeguridadDe([{ops:100}])===400,{LIMITE_SEGURIDAD});
