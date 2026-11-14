// Núcleo de capas · Validación del plan OPTIMIZADO (fase B, 2026-11-13): faltar originales solo se admite con la prueba del documento oculto
// (plan base > 400, imagen idéntica, subsecuencia ordenada del plan base). Sin prueba, o con un pincel inventado, se bloquea.
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';
import {instantanea,validarComposicion,RASTER_VALIDADO,COMPOSICION} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';import {capacidadPublicacion,LIMITE_SEGURIDAD} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {ok,P,B,recta} from './comun.mjs';
const EX={alteradas:0,dependeDelContenido:0,exactas:true},S=h=>({huella:h,determinista:true,modo:'acelerado',dibujo:{igual:true,huella:'b1ed152a'},lecturas:EX}),R={raster:{antes:S(RASTER_VALIDADO[0]),despues:S(RASTER_VALIDADO[0])}};
const d=new Documento({turno:3}),a=d.crear('A'),b=d.crear('B');for(let i=0;i<6;i++)d.dibujar(a,P('#E02020',8,10,recta(100+i*40,100,100+i*40,300)));d.dibujar(b,P('#2040E0',20,10,recta(80,200,400,200)));d.dibujar(b,B(16,recta(120,150,300,150)));
const snap=instantanea(d),orig=snap.capas.flatMap(c=>c.ops.filter(v=>v[0]!==2)),rect=k=>[6,0,['#FFFFFF',1,10],10+k,10,11+k,11];
const base=[...orig,...Array.from({length:COMPOSICION.maxOps-orig.length+5},(_,k)=>rect(k))];// plan base de 405 > 400
const opt=[orig[0],orig[2],...orig.slice(3),rect(0),rect(1)];// omite orig[1], reempaqueta los parches
const resDe=(plan,o)=>({plan,tol:0,soloZona:'cambios',dentroDeZona:{px:0,max:0},fueraIgualAPublicacionNormal:true,enZona:10,metricas:{px:0,max:0},...o});
const prueba={optimizacion:{base:base.length,ops:opt.length,estrategia:'omision+reempaquetado',pincelesOmitidos:1,imagenIgual:true,ms:1},planBase:base};
console.log('— plan optimizado');
let v=validarComposicion(snap,resDe(opt,prueba),R);ok('Z1 con la prueba completa: válido, 1 original omitido, 0 predictores',v.ok&&v.optimizacion?.valida&&v.optimizacion.originalesOmitidos===1&&v.predictores===0,v.motivos);
v=validarComposicion(snap,resDe(opt,{}),R);ok('Z2 la misma omisión SIN prueba: bloqueado (faltan originales)',!v.ok&&v.motivos.some(m=>/faltan operaciones originales/.test(m)),v.motivos);
v=validarComposicion(snap,resDe(opt,{...prueba,optimizacion:{...prueba.optimizacion,imagenIgual:false}}),R);ok('Z3 prueba sin imagen idéntica: bloqueado',!v.ok&&v.motivos.some(m=>/optimización sin prueba válida/.test(m)),v.motivos);
v=validarComposicion(snap,resDe(opt,{...prueba,optimizacion:{...prueba.optimizacion,base:300},planBase:base.slice(0,300)}),R);ok('Z4 plan base que ya cabía (≤ 400): no se admite optimizar',!v.ok&&v.motivos.some(m=>/optimización sin prueba válida/.test(m)),v.motivos);
const inventado=[orig[0],P('#000000',5,10,recta(10,10,50,50)),...orig.slice(2),rect(0)];
v=validarComposicion(snap,resDe(inventado,{...prueba,optimizacion:{...prueba.optimizacion,ops:inventado.length}}),R);ok('Z5 pincel que no está en el plan base: bloqueado aunque traiga la prueba',!v.ok&&v.motivos.some(m=>/optimización sin prueba válida/.test(m)),v.motivos);
v=validarComposicion(snap,resDe([orig[1],orig[0],...orig.slice(2),rect(0)],{...prueba,optimizacion:{...prueba.optimizacion,ops:orig.length+1}}),R);ok('Z6 originales reordenados: bloqueado',!v.ok,v.motivos);
// EXP15: el límite de seguridad ya no es 400 (lo deriva el registro de validaciones reales, hoy 1190); la compuerta se prueba justo por encima.
v=validarComposicion(snap,resDe(base,{}),R);const cap=capacidadPublicacion({ops:LIMITE_SEGURIDAD+1}),capSi=capacidadPublicacion({ops:LIMITE_SEGURIDAD+1,permitirSinVerificar:true}),capBase=capacidadPublicacion({ops:base.length});
ok('Z7 EXP10/EXP15: el plan base (405) es exacto (la validación no decide el tamaño); 405 ya está dentro de lo validado (1190) y la compuerta bloquea sin permiso justo por encima del límite',v.ok&&capBase.ok&&!cap.ok&&cap.motivos.some(m=>/sin verificación en Gartic real/.test(m))&&capSi.ok,{v:v.motivos,cap:cap.motivos});
