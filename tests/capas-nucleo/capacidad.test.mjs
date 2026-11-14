// Núcleo de capas · EXP10: la capacidad TÉCNICA (recuperación, persistencia medida) y el volumen VALIDADO en Gartic real son cosas
// distintas. El límite prudencial de 400 no cambia; la técnica puede admitir miles sin declararlas probadas.
import {COMPOSICION} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';import {capacidadPublicacion,VALIDADO_REAL} from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {ok} from './comun.mjs';
const T={listaMax:4000,baseN:0,bytesNecesarios:1e6,bytesDisponibles:8e6,exigirPersistencia:true};
ok('K1 límite prudencial intacto (400) y volumen validado = evidencia real medida (353, con su evidencia)',COMPOSICION.maxOps===400&&VALIDADO_REAL.ops===353&&/353/.test(VALIDADO_REAL.evidencia),VALIDADO_REAL);
let c=capacidadPublicacion({ops:200,...T});ok('K2 200: publicable y DENTRO de lo validado (probado)',c.ok&&c.tecnica.ok&&c.validacion.estado==='dentro-de-lo-validado'&&c.validacion.probado===true,c.validacion);
c=capacidadPublicacion({ops:400,...T});ok('K3 400: publicable, por encima de lo validado y dentro del límite prudencial (NO se declara probado)',c.ok&&c.validacion.estado==='sobre-lo-validado-dentro-del-limite'&&c.validacion.probado===false,c.validacion);
c=capacidadPublicacion({ops:401,...T});ok('K4 401 sin permiso: técnica OK pero bloqueado por la validación (motivo explícito)',!c.ok&&c.tecnica.ok&&c.validacion.estado==='sin-validar-bloqueado'&&c.motivos.some(m=>/sin verificación en Gartic real/.test(m)),c.motivos);
c=capacidadPublicacion({ops:3000,...T,permitirSinVerificar:true});ok('K5 3000 con permiso: publicable técnicamente, SIN VALIDAR en real (nunca «probado»)',c.ok&&c.tecnica.ok&&c.validacion.estado==='sin-validar-con-permiso'&&!c.validacion.probado,c.validacion);
c=capacidadPublicacion({ops:300,...T,bytesNecesarios:9e6});ok('K7 estado recuperable mayor que lo libre: técnica NO, aunque esté dentro de lo validado',!c.ok&&!c.tecnica.ok&&c.validacion.probado&&c.motivos.some(m=>/no cabe en el almacenamiento libre/.test(m)),c.motivos);
c=capacidadPublicacion({ops:300,...T,baseN:3800});ok('K8 lista del turno sin sitio para recuperar: técnica NO',!c.ok&&!c.tecnica.ok&&c.motivos.some(m=>/registro de recuperación/.test(m)),c.motivos);
c=capacidadPublicacion({ops:300});ok('K9 sin datos técnicos ni exigencia (uso del núcleo aislado): solo decide la validación',c.ok&&c.tecnica.limites.length===0,c);
