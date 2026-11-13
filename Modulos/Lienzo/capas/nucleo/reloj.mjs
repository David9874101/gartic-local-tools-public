// Núcleo de capas (experimental, puro) · Reloj del turno (E5). Implementación propia del comportamiento observado: el reloj de
// Gartic es del cliente y empieza al recibir el turno; dibujo 150 s y escritura 40 s de base; RÁPIDO (3) ×0,5, LENTO (1) ×2,
// progresivas (5 decreciente, 8 creciente), primer turno ×0,2 (9) o ×2 (10); 4, 6 y 7 con el reloj bloqueado hasta un evento y
// luego ¼. Medido en real: RÁPIDO 75,00 s y LENTO 300,00 s (±10 ms). Nunca se presenta una estimación como certeza.
export const BASE_MS=Object.freeze({dibujo:150000,escritura:40000});
const REDUCIDAS=new Set([4,6,7]);
// Duración del turno en ms, o null si no se puede saber (velocidad desconocida o reloj bloqueado).
export function duracionTurno({speed,pantalla='dibujo',turnNum=0,turnMax=1,relojIniciado=true}){const r0=BASE_MS[pantalla];if(!r0||!Number.isInteger(speed))return null;
 if(REDUCIDAS.has(speed))return relojIniciado?r0/4:null;
 if(speed===9)return turnNum===0?r0*.2:r0;if(speed===10)return turnNum===0?r0*2:r0;
 if(speed===5||speed===8){if(!(turnMax>0))return null;const t=.2*r0,a=Math.pow((2*r0-t)/100,1/turnMax);return speed===5?t+100*Math.pow(a,turnMax-turnNum):t+100*Math.pow(a,turnNum+1);}
 if(speed===3)return r0*.5;if(speed===1)return r0*2;if(speed===2)return r0;return null;}
// Estimación del tiempo restante. origen del inicio: 'servidor' (elapsedTime al entrar/reconectar), 'evento' (llegada del turno),
// 'ruta' (llegada a /draw, más tarde que el evento: +1 s de margen) o null. Clases: A solo con el dato del servidor y en solitario;
// B estimado en solitario; C desconocido o solo cota superior (multijugador: el turno puede terminar antes).
export function restante({speed,pantalla,turnNum,turnMax,relojIniciado=true,inicioMs=null,origen=null,ahoraMs,multijugador=false}){
 const d=duracionTurno({speed,pantalla,turnNum,turnMax,relojIniciado});
 if(d==null||!Number.isFinite(inicioMs)||!Number.isFinite(ahoraMs)||!origen)return {clase:'C',ms:null,cota:false,motivo:d==null?'duración desconocida':'inicio del turno desconocido'};
 const ms=Math.max(0,d-(ahoraMs-inicioMs)-(origen==='ruta'?1000:0));
 if(multijugador)return {clase:'C',ms,cota:true,motivo:'multijugador: el turno puede terminar antes (cota superior)'};
 return {clase:origen==='servidor'?'A':'B',ms,cota:false,motivo:origen==='servidor'?'tiempo transcurrido enviado por el servidor':'estimado desde el inicio observado del turno'};}
// Estado temporal del turno (2026-11-13), tres valores y nada intermedio:
//  · LIMITADO_CONFIRMADO: cuenta atrás conocida (clase A/B de restante()) con una velocidad que no es de reloj detenido.
//  · ILIMITADO_CONFIRMADO: el propio cliente de Gartic muestra su reloj DETENIDO en este turno (bloqueado=true: el reloj de la pantalla
//    de dibujo está «bloqueado»), en solitario, y la velocidad conocida, si la hay, es de reloj detenido. Según el bundle de referencia,
//    el reloj solo se detiene con las velocidades 4, 6 y 7 (OBRA MAESTRA impone 7, «decisión del anfitrión») y arranca al llegar el
//    evento 25; entonces quedan r/4 (37,5 s en dibujo). Mientras siga detenido, el turno no termina por tiempo.
//  · DESCONOCIDO: todo lo demás (multijugador, velocidad o inicio desconocidos, reloj detenido que ya arrancó, señales contradictorias).
// bloqueado: true (reloj detenido visible), false (reloj visible en marcha) o null (no se ve el reloj). No sustituye a restante().
export const RELOJ_DETENIDO=Object.freeze([4,6,7]);
export function estadoTemporal({reloj=null,speed=null,bloqueado=null,multijugador=false}={}){
 const detenida=Number.isInteger(speed)&&RELOJ_DETENIDO.includes(speed),des=motivo=>({estado:'DESCONOCIDO',reloj:{clase:'C',ms:reloj?.ms??null,cota:!!reloj?.cota,motivo}});
 if(multijugador)return des('multijugador: el turno puede terminar antes');
 if(bloqueado===true)return Number.isInteger(speed)&&!detenida?des(`señales contradictorias: reloj detenido con la velocidad ${speed}`):{estado:'ILIMITADO_CONFIRMADO',reloj:{clase:'I',ms:null,cota:false,motivo:'reloj del turno detenido por Gartic (sin límite mientras no se arranque)'}};
 if(detenida)return des(bloqueado===false?'el reloj detenido ya arrancó en un momento no observado':'velocidad de reloj detenido sin ver el reloj del turno');
 if(reloj&&(reloj.clase==='A'||reloj.clase==='B')&&Number.isFinite(reloj.ms))return {estado:'LIMITADO_CONFIRMADO',reloj};
 return des(reloj?.motivo||'tiempo del turno desconocido');}
