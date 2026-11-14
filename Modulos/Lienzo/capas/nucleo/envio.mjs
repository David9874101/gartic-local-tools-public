// Núcleo de capas (experimental, puro) · Envío automático a Gartic SIN botón obligatorio (2026-11-07).
// Gartic no tiene capas y nada de lo enviado puede retirarse: el álbum es la lista de operaciones en el orden en que llegaron. Por eso:
//  · Se envía SIEMPRE de abajo arriba y por capas: la «frontera» es la capa más alta con algo enviado (o intentado). Lo que hay por
//    debajo de la frontera ya no admite trazos (Documento.tapadaPorPublicado) y lo que quedara sin enviar ahí «no se enviará».
//  · La capa frontera queda «en vivo»: lo que se le añade va al final de la lista, encima de lo enviado y debajo de lo que falta: se
//    envía al momento sin alterar el orden.
//  · Las capas por encima de la frontera son LOCALES y totalmente editables hasta que el reloj del turno (E5) obliga a empezar a
//    enviarlas para que quepan: entonces se envía la más baja con contenido (y así sucesivamente). No se usa una pausa del usuario como
//    consentimiento: el plazo es el del turno y la cuenta atrás está a la vista. «Enviar ahora» es opcional.
//  · Sin reloj fiable (clase C: multijugador o tiempo desconocido) no hay envío automático.
//  · Una capa que no se puede reproducir fielmente (opacidad de capa, borrador sobre lo enviado por debajo, operación sin conversión,
//    modo no validado) DETIENE el envío y muestra el motivo: no se salta ni se degrada.
// Nada de esto envía: devuelve decisiones y planes que el integrador ejecuta con el emisor existente (GLTStrokeProtocol.event).
// Composición (repintado multicapa, EXPERIMENTAL, solo con usarComposicion): si en un turno vacío el documento entero solo choca por
// borrador entre capas, se publica la composición completa de una vez (composicion.mjs) en lugar de capa a capa. Exige el reloj del turno
// (A/B) y que quepa con margen: nunca se empieza un envío que previsiblemente quedaría incompleto. Su continuación tras una parada exige
// SIEMPRE la lista del servidor (conciliar), con el plan congelado.
import {tocan} from './geometria.mjs';
import {RITMO_MS} from './planificador.mjs';
import {necesitaComposicion,elegible,instantanea,duracionComposicion,COMPOSICION} from './composicion.mjs';
const copia=x=>JSON.parse(JSON.stringify(x));
// FNV-1a de 64 bits en dos mitades de 32 (mismo resultado que con BigInt, 10-20 veces más rápida; 2026-11-13).
const huellaDe=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const ENVIADA=new Set(['escrita','verificada']);
export const enLibro=(libro,local)=>libro?.estadoDe?.(local)!=null;
// Entradas con operación que todavía no se han enviado ni intentado (contenido efectivo: tras el último «vaciar»).
export function pendientesDe(doc,c,libro){return doc.efectivas(c).filter(e=>(e.v||e.sinConversion)&&!e.publicada&&!enLibro(libro,e.local));}
export function enviadasDe(c,libro){return c.historial.filter(e=>e.v&&(e.publicada||ENVIADA.has(libro?.estadoDe?.(e.local)))).length;}
// Índice de la capa más alta con algo enviado o intentado (−1 si ninguna).
export function frontera(doc,libro){let f=-1;doc.capas.forEach((c,i)=>{if(c.historial.some(e=>e.v&&(e.publicada||enLibro(libro,e.local))))f=i;});return f;}
// Plan de envío de lo pendiente de UNA capa (la más baja enviable). Detector conservador; sal distingue una reanudación probada.
export function planDe(doc,libro,capaId,{modo='estandar',sal=''}={}){const i=doc.capas.findIndex(c=>c.id===capaId);if(i<0)throw Error('Capa inexistente');const c=doc.capas[i],inc=[];
 const grave=(tipo,detalle,local=null)=>inc.push({tipo,capa:c.id,local,detalle,grave:true});
 if(modo==='secreto'||modo==='cadaver')grave('modo-bloqueado',`Envío de capas bloqueado en ${modo}`);else if(modo!=='estandar')grave('modo-no-validado',`Modo ${modo} sin validar para el envío de capas`);
 if(!c.visible)grave('capa-oculta','Capa oculta: no se envía');if(c.opacidad<1)grave('opacidad-de-capa','La opacidad de capa no existe en Gartic: pon la capa al 100 % u ocúltala');
 if(doc.tapadaPorPublicado(c))grave('debajo-de-lo-enviado','Hay capas enviadas por encima: lo nuevo saldría encima de ellas');
 // Lo que ya hay en la lista por debajo (heredado y lo enviado de las capas inferiores): un borrador de esta capa no puede tocarlo.
 const debajo=[...doc.heredado.map(v=>({v,capa:'heredado'}))];for(let k=0;k<i;k++)for(const e of doc.efectivas(doc.capas[k]))if(e.v&&(e.publicada||enLibro(libro,e.local)))debajo.push({v:e.v,capa:doc.capas[k].id});
 const ops=[];for(const e of pendientesDe(doc,c,libro)){if(e.sinConversion){grave('sin-conversion',`${e.origen}: ${e.motivo}`,e.local);continue;}const v=copia(e.v);
  if(v[0]===2){const t=debajo.find(x=>tocan(v,x.v));if(t){grave('borrador-entre-capas',`El borrador tocaría ${t.capa==='heredado'?'lo heredado':'lo enviado de la capa '+t.capa}: en Gartic lo borraría`,e.local);continue;}}
  if(v[0]===8)grave('relleno','Relleno y lazo no se envían desde capas',e.local);
  v[1]=0;ops.push({v,capa:c.id,local:e.local});}
 const items=ops.map(o=>o.v);return {turno:doc.turno,capas:[c.id],ops,items,incidencias:inc,compatible:!inc.length&&ops.length>0,huella:huellaDe(JSON.stringify(items)+'|'+sal)};}
export const duracionDe=n=>n?(n-1)*RITMO_MS:0;
// Decisión de la política. reloj: salida de restante() (clase A/B/C y ms); turnoMs: duración del turno; enCurso: envío activo
// ({capa,total,escritas}); bloqueo: motivo de pausa del integrador (socket, turno, anomalía…); forzar: «Enviar ahora» (opcional).
// Margen de arranque de la composición (cada tick es de 400 ms) y holgura mínima para no empezar algo que no cabe.
export const ARRANQUE_COMPOSICION_MS=1500;
// Capacidad de publicación (EXP10/EXP12). Cuatro conceptos DISTINTOS que no se mezclan:
//  1. Límite TÉCNICO (clase 'tecnica'): lo que este navegador y este turno permiten publicar y RECUPERAR, calculado, no supuesto.
//   · recuperación: base + plan deben caber en el registro de la lista del turno del emisor (listaMax); si no, tras un corte no se podría
//     conciliar con el servidor y la publicación no sería recuperable.
//   · persistencia: el estado recuperable MEDIDO (proyecto + libro con el plan abierto + registro de despacho) debe caber en el almacenamiento
//     libre medido; sin checkpoint no hay recuperación. Con exigirPersistencia, sin medida no se publica (no se promete lo que no se sabe).
//   · tiempo: lo decide decidirComposicion con el reloj (limitado: que quepa; ilimitado: aviso del arranque del reloj; desconocido: bloqueado).
//  2. Límite de SEGURIDAD (clase 'seguridad'): por encima, solo con el permiso explícito del usuario. Es el mayor entre el prudencial inicial
//   (COMPOSICION.maxOps = 400, que además es el umbral del optimizador y NO cambia) y el mayor volumen VALIDADO en real y ADMISIBLE: sube
//   SOLO cuando se registra (por commit revisado) una validación real mayor en VALIDACIONES_REALES. La extensión nunca lo sube sola.
//  3. Mayor volumen VALIDADO en Gartic real: HECHOS con su evidencia (VALIDACIONES_REALES), no una capacidad.
//  4. Volumen EXPERIMENTAL: todo lo que supera lo validado. Que la técnica lo admita (o que el simulado lo publique) no lo convierte en probado.
// Registro de validaciones REALES (EXP15, 2026-11-14). Constante del código: solo cambia con un commit revisado; nunca desde el
// almacenamiento, la red, el laboratorio simulado ni la propia extensión. Cada entrada es trazable (commit probado, carpeta de evidencia
// del laboratorio real, método) y declara su resultado; solo las ADMISIBLES cuentan para el límite de seguridad (validacionAdmisible).
// alcance 'publicacion': volumen publicado y comprobado en el álbum. La recuperación tras un corte es otra cosa (RECUPERACION_REAL).
// Entrada del registro: todo explícito (sin valores de éxito por defecto) y congelado, incluido «resultado».
const R=(o)=>Object.freeze({...o,resultado:Object.freeze({...o.resultado})});
const EXACTO=Object.freeze({albumCoincide:true,rgbaPx:0,faltan:0,duplicadas:0,listoAutomatico:false});
export const VALIDACIONES_REALES=Object.freeze([
 R({origen:'gartic-real',alcance:'publicacion',ops:321,partidas:1,fecha:'2026-11-12',commit:'777c529',evidencia:'research-tools/results/fidelity/real/multicapa-plan321-20261112-234455',metodo:'lista del evento 9 igual byte a byte; ráster del álbum (lienzo nativo) frente a la predicción: 0 px',modo:'NORMAL SLOW SOLO DRAWING',resultado:EXACTO}),
 R({origen:'gartic-real',alcance:'publicacion',ops:353,partidas:1,fecha:'2026-11-12',commit:'de4a6db',evidencia:'research-tools/results/fidelity/real/multicapa-plan353-20261112-194044',metodo:'lista del evento 9 igual byte a byte; ráster del álbum frente a GLTTurnRender en contexto por defecto: 0 px',modo:'NORMAL SLOW SOLO DRAWING',resultado:EXACTO}),
 R({origen:'gartic-real',alcance:'publicacion',ops:1190,partidas:1,fecha:'2026-11-14',commit:'8bd8d70',evidencia:'research-tools/results/fidelity/real/exp14-1190-20261114-112914',metodo:'verificador EXP14 (álbum «coincide» 1190/1190, RGBA 1516×848 idéntico) + real-album.mjs IDÉNTICA + reconstrucción independiente C=B 0 px; instantánea ec33174046e3e041; ids 116976–118165',modo:'OBRA MAESTRA (reloj detenido)',resultado:EXACTO})]);
// Admisión ESTRICTA (EXP15, endurecida tras la revisión de Codex): cada valor se lee UNA vez como propiedad de DATOS PROPIA de un objeto
// CONGELADO (sin getters, sin herencia, sin ejecutar código ajeno); enteros seguros; fecha de calendario válida; evidencia = una carpeta
// concreta del laboratorio real con su sello de fecha (nombre-AAAAMMDD-HHMMSS: ni «.», ni «..», ni subcarpetas); método y resultado
// explícitos y exactos. Devuelve una copia congelada de los datos leídos, o null. La EXISTENCIA de la carpeta no se puede comprobar en el
// navegador: la exige la prueba Node del registro (tests/capas-nucleo/capacidad.test.mjs, K19).
const propia=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&'value' in d?d.value:undefined;};
const fechaValida=f=>{if(typeof f!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(f))return false;const t=Date.parse(f+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===f;};
export const VOLUMEN_MAX_REGISTRABLE=100000;
export function datosValidacion(v){try{
 if(!v||typeof v!=='object'||Array.isArray(v)||!Object.isFrozen(v))return null;const r=propia(v,'resultado');if(!r||typeof r!=='object'||!Object.isFrozen(r))return null;
 const x={origen:propia(v,'origen'),alcance:propia(v,'alcance'),ops:propia(v,'ops'),partidas:propia(v,'partidas'),fecha:propia(v,'fecha'),commit:propia(v,'commit'),evidencia:propia(v,'evidencia'),metodo:propia(v,'metodo'),
  albumCoincide:propia(r,'albumCoincide'),rgbaPx:propia(r,'rgbaPx'),faltan:propia(r,'faltan'),duplicadas:propia(r,'duplicadas'),listoAutomatico:propia(r,'listoAutomatico')};
 const ok=x.origen==='gartic-real'&&x.alcance==='publicacion'&&Number.isSafeInteger(x.ops)&&x.ops>0&&x.ops<=VOLUMEN_MAX_REGISTRABLE&&Number.isSafeInteger(x.partidas)&&x.partidas>=1&&fechaValida(x.fecha)
  &&typeof x.commit==='string'&&/^[0-9a-f]{7,40}$/.test(x.commit)&&typeof x.evidencia==='string'&&/^research-tools\/results\/fidelity\/real\/[a-z0-9][a-z0-9-]*-\d{8}-\d{6}$/.test(x.evidencia)
  &&typeof x.metodo==='string'&&x.metodo.trim().length>=10&&x.albumCoincide===true&&x.rgbaPx===0&&x.faltan===0&&x.duplicadas===0&&x.listoAutomatico===false;
 return ok?Object.freeze(x):null;}catch{return null;}}
export const validacionAdmisible=v=>datosValidacion(v)!==null;
// Límite de seguridad derivado de las validaciones ADMISIBLES, con los valores leídos una sola vez (puro: lo usan las pruebas).
export const limiteSeguridadDe=(validaciones,prudencial=COMPOSICION.maxOps)=>{let m=prudencial;for(const v of Array.isArray(validaciones)?validaciones:[]){const d=datosValidacion(v);if(d&&d.ops>m)m=d.ops;}return m;};
const admisibles=VALIDACIONES_REALES.map(datosValidacion).filter(Boolean),mayorValidada=admisibles.reduce((a,v)=>v.ops>a.ops?v:a);
export const VALIDADO_REAL=Object.freeze({ops:mayorValidada.ops,fecha:mayorValidada.fecha,evidencia:mayorValidada.evidencia,commit:mayorValidada.commit});
export const LIMITE_SEGURIDAD=limiteSeguridadDe(VALIDACIONES_REALES);
// Recuperación tras un corte o una recarga: capacidad SEPARADA del volumen publicado. No probada en Gartic real (solo simulado).
export const RECUPERACION_REAL=Object.freeze({validada:false,motivo:'la reanudación tras un corte o una recarga no se ha probado en Gartic real (solo en Gartic simulado)'});
export const RELOJ_ARRANCADO_MS=37500;
// Cota SUPERIOR de lo que crece el libro serializado al ABRIR una composición (Libro.abrir con planComposicion): un registro por operación
// (local, capa, v, ref, estado, idGartic, paquetes, composicion, indice), la composición congelada (items, locales, cubre) y el plan
// (locales). Se calcula sin copiar el libro ni serializar el proyecto (lo que costaba ≈48 ms con el proyecto de referencia en cada
// composición nueva); tests/capas-nucleo/capacidad.test.mjs la compara con la apertura real. snap: instantánea (huella, tope, cubre).
const REGISTRO_FIJO=JSON.stringify({local:'',capa:'',v:0,ref:0,estado:'planificada',idGartic:null,paquetes:[],composicion:'',indice:0}).length+1;
export function cotaAperturaComposicion(snap,items,{sigRef=0}={}){const L=13+String(items.length).length+3,C=JSON.stringify(String(snap.tope||'')).length,H=JSON.stringify(String(snap.huella||'')).length,dR=String(Math.max(0,sigRef)+items.length).length;
 let n=0;for(let k=0;k<items.length;k++){const v=items[k],lv=JSON.stringify(v).length-String(v[1]).length+1;n+=2*lv+1+REGISTRO_FIJO+3*L+C+H+dR+String(k).length;}
 for(const l of snap.cubre||[])n+=JSON.stringify(String(l)).length+1;return n+1024;}
export function capacidadPublicacion({ops,permitirSinVerificar=false,listaMax=null,baseN=0,bytesNecesarios=null,bytesDisponibles=null,exigirPersistencia=false}={}){const limites=[],motivos=[];
 permitirSinVerificar=permitirSinVerificar===true;// solo un true explícito es permiso (una cadena «false» no lo es)
 const lim=(clase,nombre,ok,valor,maximo,fuente,motivo)=>{limites.push({nombre,clase,ok,valor,maximo,fuente});if(!ok)motivos.push(motivo);};
 if(listaMax!=null)lim('tecnica','recuperacion',baseN+ops<=listaMax,baseN+ops,listaMax,'registro de la lista del turno del emisor',`la lista del turno quedaría en ${baseN+ops} elementos y el registro de recuperación admite ${listaMax}: tras un corte no se podría comprobar con el servidor`);
 if(bytesNecesarios!=null&&bytesDisponibles!=null)lim('tecnica','persistencia',bytesNecesarios<=bytesDisponibles,bytesNecesarios,bytesDisponibles,'estado recuperable medido frente al almacenamiento libre medido',`el estado recuperable (${(bytesNecesarios/1e6).toFixed(1)} MB) no cabe en el almacenamiento libre (${(bytesDisponibles/1e6).toFixed(1)} MB): el progreso no sería recuperable`);
 else if(exigirPersistencia)lim('tecnica','persistencia',false,bytesNecesarios,bytesDisponibles,'estado recuperable medido frente al almacenamiento libre medido','midiendo el estado recuperable y el almacenamiento libre: todavía no se puede prometer la recuperación');
 lim('seguridad','verificacion-real',ops<=LIMITE_SEGURIDAD||permitirSinVerificar,ops,permitirSinVerificar?null:LIMITE_SEGURIDAD,`límite de seguridad ${LIMITE_SEGURIDAD}; validado en Gartic real: ${VALIDADO_REAL.ops} (${VALIDADO_REAL.fecha})`,
  `${ops} operaciones superan lo que se publica sin verificación en Gartic real (límite de seguridad ${LIMITE_SEGURIDAD}; validado en real: ${VALIDADO_REAL.ops}). Solo para pruebas: activa «Permitir publicaciones mayores que lo verificado en Gartic real»`);
 const tec=limites.filter(l=>l.clase==='tecnica');
 const estado=ops<=VALIDADO_REAL.ops?'dentro-de-lo-validado':ops<=LIMITE_SEGURIDAD?'sobre-lo-validado-dentro-del-limite':permitirSinVerificar?'sin-validar-con-permiso':'sin-validar-bloqueado';
 const experimental=ops>VALIDADO_REAL.ops;
 return {ok:!motivos.length,limites,motivos,tecnica:{ok:tec.every(l=>l.ok),limites:tec},
  seguridad:{limite:LIMITE_SEGURIDAD,prudencialInicial:COMPOSICION.maxOps,ok:ops<=LIMITE_SEGURIDAD||permitirSinVerificar,superado:ops>LIMITE_SEGURIDAD,permiso:permitirSinVerificar===true},
  validado:{mayor:VALIDADO_REAL.ops,fecha:VALIDADO_REAL.fecha,validaciones:admisibles.map(v=>({ops:v.ops,fecha:v.fecha,partidas:v.partidas,commit:v.commit})),recuperacion:{...RECUPERACION_REAL}},
  experimental:{es:experimental,ops:experimental?ops:0,sinValidarEnReal:experimental},
  validacion:{ops,validadoReal:VALIDADO_REAL.ops,fecha:VALIDADO_REAL.fecha,evidencia:VALIDADO_REAL.evidencia,limitePrudencial:LIMITE_SEGURIDAD,estado,probado:estado==='dentro-de-lo-validado'}};}
const cabeComposicion=(dur,reloj,turnoMs)=>{const margen=Math.max(5000,.1*(turnoMs||0));return {margen,necesario:dur*1.5+3000+margen,minimo:dur*1.2+3000+margen,envioEnMs:reloj.ms-(dur*1.5+3000+margen)};};
// Decisión de la composición (turno vacío). composicion: lo que el integrador calculó ({snapshot,estado:'lista'|'bloqueada',motivo,duracionMs,…}).
function decidirComposicion(base,{doc,libro,reloj,turnoMs,forzar,automatico,modo,composicion,capacidad=null}){
 const el=elegible(doc,libro,{modo});base.avisos.push(...el.avisos);
 if(!el.ok)return {...base,estado:'pausado',motivo:'Borrador entre capas: no se puede publicar como composición ('+el.motivos.join(' · ')+'). No se envía nada.',accion:null,composicion:{estado:'bloqueada',motivos:el.motivos}};
 const snap=instantanea(doc);
 if(!composicion||composicion.snapshot!==snap.huella)return {...base,estado:'local',motivo:'Preparando la composición por capas…',accion:{tipo:'calcular-composicion',snapshot:snap.huella},composicion:{estado:'calculando',snapshot:snap.huella}};
 if(composicion.estado!=='lista')return {...base,estado:'pausado',motivo:'Composición no publicable: '+(composicion.motivo||'motivo desconocido')+'. No se envía nada.',accion:null,composicion:{estado:'bloqueada',snapshot:snap.huella,motivos:[composicion.motivo]}};
 const dur=composicion.duracionMs,info={estado:'lista',snapshot:snap.huella,operaciones:composicion.operaciones,duracionMs:dur,fidelidad:composicion.fidelidad??null};
 const b={...base,duracionMs:dur,composicion:info};
 // Turno sin límite confirmado: no hay plazo que obligue a enviar (tampoco con el automático); solo «Enviar ahora».
 // Capacidad (EXP10): sin ella no se publica, ni siquiera con «Enviar ahora».
 if(capacidad&&!capacidad.ok)return {...b,estado:'pausado',motivo:'Composición no publicable: '+capacidad.motivos.join(' · ')+'. No se envía nada.',accion:null,capacidad,composicion:{...info,estado:'bloqueada',motivos:capacidad.motivos}};
 if(capacidad)b.capacidad=capacidad;
 if(reloj?.clase==='I'&&dur>RELOJ_ARRANCADO_MS)b.avisos=[...b.avisos,`Si el anfitrión arranca el reloj quedan ≈37 s (≈${Math.floor(RELOJ_ARRANCADO_MS/RITMO_MS)} operaciones): lo que falte quedará como publicación interrumpida, recuperable con «Comprobar y reanudar»`];
 if(reloj?.clase==='I'){if(forzar)return {...b,estado:'preparando',motivo:'Envío de la composición solicitado (turno sin límite)',accion:{tipo:'enviar-composicion',snapshot:snap.huella},envioEnMs:0,ilimitado:true};
  return {...b,estado:'local',motivo:`Turno sin límite (reloj detenido por Gartic): composición lista (${composicion.operaciones} operaciones, ≈${Math.ceil(dur/1000)} s). Se envía solo con «Enviar ahora».`,accion:null,ilimitado:true};}
 if(!reloj||reloj.clase==='C'||!Number.isFinite(reloj.ms))return {...b,estado:'pausado',motivo:'Tiempo del turno desconocido'+(reloj?.motivo?` (${reloj.motivo})`:'')+': la composición se envía entera de una vez y necesita el reloj del turno (partida individual con velocidad conocida).',accion:null,sinReloj:true};
 const t=cabeComposicion(dur,reloj,turnoMs);
 if(reloj.ms<t.minimo)return {...b,estado:'pausado',motivo:`No cabe: la composición necesita ≈${Math.ceil(t.minimo/1000)} s y quedan ≈${Math.floor(reloj.ms/1000)} s. No se inicia un envío que quedaría incompleto.`,accion:null,noCabe:true,necesarioMs:t.minimo};
 // El aviso de «automático desactivado» va DESPUÉS de comprobar el tiempo (EXP10): si no cabe o el tiempo es desconocido, se dice eso.
 if(!automatico&&!forzar)return {...b,estado:'local',motivo:'Envío automático desactivado (composición lista)',accion:null};
 if(forzar||t.envioEnMs<=ARRANQUE_COMPOSICION_MS)return {...b,estado:'preparando',motivo:forzar?'Envío de la composición solicitado':'Hay que empezar a enviar la composición para que quepa en el turno',accion:{tipo:'enviar-composicion',snapshot:snap.huella},envioEnMs:0,necesarioMs:t.necesario};
 return {...b,estado:'local',motivo:`Composición lista (${composicion.operaciones} operaciones, ≈${Math.ceil(dur/1000)} s): envío automático en ${Math.ceil(t.envioEnMs/1000)} s`,accion:null,envioEnMs:t.envioEnMs,necesarioMs:t.necesario};}
// Composición interrumpida: continuar SOLO el sufijo liberado (tras conciliar con la lista del servidor), si cabe.
function decidirContinuacion(base,{libro,reloj,turnoMs,comp,automatico=true,forzar=false}){const r=libro.resumenComposicion(comp.id),faltan=comp.locales.filter(l=>!libro.ops.has(l)).length,info={...r,estadoLibro:r.estado,estado:'parcial',faltan};// estado del resumen aparte: no debe pisar «parcial»
 if(!faltan)return {...base,estado:'pausado',motivo:`Publicación interrumpida (${(r.estados.escrita||0)+(r.estados.verificada||0)}/${r.total} escritas, ${r.estados.verificada||0} comprobadas): pulsa «Comprobar y reanudar» para comprobarla con la lista del servidor; nada se reanuda solo`,accion:null,composicion:info,interrumpida:true};
 // Continuar también es enviar: sin el automático, solo por una acción explícita («Comprobar y reanudar» o «Enviar ahora»).
 if(!automatico&&!forzar)return {...base,estado:'pausado',motivo:`Envío parcial de la composición: faltan ${faltan} de ${r.total}. Envío automático desactivado: no se continúa sin una acción tuya.`,accion:null,composicion:info};
 const dur=duracionComposicion(faltan);if(reloj?.clase==='I')return {...base,estado:'preparando',motivo:`Continuando la composición (turno sin límite): faltan ${faltan} de ${r.total}`,accion:{tipo:'continuar-composicion'},composicion:info,duracionMs:dur};
 if(!reloj||reloj.clase==='C'||!Number.isFinite(reloj.ms))return {...base,estado:'pausado',motivo:'Envío parcial de la composición: tiempo del turno desconocido, no se continúa',accion:null,composicion:info,sinReloj:true};
 const t=cabeComposicion(dur,reloj,turnoMs);if(reloj.ms<t.minimo)return {...base,estado:'pausado',motivo:`Envío parcial de la composición: lo que falta (${faltan} operaciones) ya no cabe en el turno. Lo enviado se queda en Gartic.`,accion:null,composicion:info,noCabe:true};
 return {...base,estado:'preparando',motivo:`Continuando la composición: faltan ${faltan} de ${r.total}`,accion:{tipo:'continuar-composicion'},composicion:info,duracionMs:dur};}
export function estadoEnvio({doc,libro,reloj=null,turnoMs=null,enCurso=null,bloqueo=null,forzar=false,modo='estandar',automatico=true,usarComposicion=false,composicion=null,capacidad=null}){
 const f=frontera(doc,libro),filas=[],avisos=[];
 doc.capas.forEach((c,i)=>{const pend=pendientesDe(doc,c,libro).length,env=enviadasDe(c,libro);let tipo;
  if(i<f)tipo=pend?'excluida':'enviada';else if(i===f)tipo=pend?'en-vivo-pendiente':'en-vivo';else tipo=!pend?'vacia':c.visible?'local':'oculta';
  filas.push({id:c.id,nombre:c.nombre,tipo,pendientes:pend,enviadas:env,visible:c.visible});});
 for(const r of filas){if(r.tipo==='excluida')avisos.push(`«${r.nombre}»: ${r.pendientes} operación(es) por debajo de lo enviado: no se enviarán`);
  if((r.tipo==='enviada'||r.tipo==='en-vivo')&&!r.visible)avisos.push(`«${r.nombre}» está oculta aquí pero ya está en Gartic`);}
 const cand=filas.filter((r,i)=>i>=f&&r.pendientes>0),vis=cand.filter(r=>r.visible);const pendientes=vis.reduce((a,r)=>a+r.pendientes,0);
 const sin=libro?[...libro.ops.values()]:[],escritas=sin.filter(o=>ENVIADA.has(o.estado)).length,verificadas=sin.filter(o=>o.estado==='verificada').length;
 const base={filas,avisos,pendientes,escritas,verificadas,frontera:f,duracionMs:duracionDe(pendientes)};
 if(libro?.anomalias?.length)return {...base,estado:'error',motivo:'Anomalía en el envío: '+libro.anomalias[0].motivo,accion:null};
 // Divergencia: algo enviado ya no está en el contenido local (p. ej. se vació la capa). Gartic lo conserva: no se sigue enviando.
 const perdida=doc.capas.find(c=>{const ef=new Set(doc.efectivas(c));return c.historial.some(e=>e.v&&(e.publicada||enLibro(libro,e.local))&&!ef.has(e));});
 if(perdida)return {...base,estado:'error',motivo:`«${perdida.nombre}»: se quitó en local contenido que ya está en Gartic (no se puede retirar del álbum)`,accion:null};
 if(enCurso)return {...base,estado:'enviando',motivo:enCurso.composicion?`Enviando la composición: ${enCurso.escritas}/${enCurso.total} escritas en el socket${enCurso.lotes>1?` · lote ${enCurso.lote}/${enCurso.lotes}`:''}`:`Enviando «${doc.capa(enCurso.capa).nombre}»: ${enCurso.escritas}/${enCurso.total} escritas en el socket`,accion:null,...(enCurso.composicion?{composicion:{estado:'enviando'}}:{})};
 const comp=libro?.composicionActiva?.()||null;
 if(bloqueo)return {...base,estado:'pausado',motivo:bloqueo,accion:null,...(comp?{composicion:(r=>({...r,estadoLibro:r.estado,estado:'parcial'}))(libro.resumenComposicion(comp.id))}:{})};
 if(comp)return decidirContinuacion(base,{libro,reloj,turnoMs,comp,automatico,forzar});
 const hecha=libro?.composiciones?.at?.(-1);if(hecha)base.composicion={...libro.resumenComposicion(hecha.id),estado:'enviada'};
 if(!vis.length)return {...base,estado:escritas?(verificadas===escritas?'verificado':'verificacion'):'local',motivo:escritas?(verificadas===escritas?'Todo lo enviado está en la lista del servidor':`${escritas} operación(es) escritas en el socket; la comprobación final es el álbum`):'Nada que enviar todavía',accion:null};
 const L=vis[0],hiddenDebajo=cand.filter(r=>!r.visible&&doc.capas.findIndex(c=>c.id===r.id)<doc.capas.findIndex(c=>c.id===L.id));
 for(const r of hiddenDebajo)avisos.push(`«${r.nombre}» está oculta: al enviar las de encima quedará fuera`);
 if(usarComposicion&&f<0&&!libro?.ops.size&&!libro?.planes.length&&necesitaComposicion(doc,{modo}))return decidirComposicion(base,{doc,libro,reloj,turnoMs,forzar,automatico,modo,composicion,capacidad});
 const plan=planDe(doc,libro,L.id,{modo});
 if(!plan.compatible)return {...base,estado:'pausado',motivo:`«${L.nombre}» no se puede enviar fielmente: `+[...new Set(plan.incidencias.map(x=>x.detalle))].join(' · '),accion:null,plan,incompatible:L.id};
 const enVivo=doc.capas.findIndex(c=>c.id===L.id)===f;
 if(forzar)return {...base,estado:'preparando',motivo:'Envío solicitado',accion:{tipo:'enviar',capa:L.id,motivo:'manual'},plan};
 // La capa en vivo también obedece al ajuste: sin el automático, lo nuevo espera a «Enviar ahora».
 if(!automatico)return {...base,estado:'local',motivo:enVivo?`Envío automático desactivado: lo nuevo de «${L.nombre}» (capa en vivo) espera a «Enviar ahora»`:'Envío automático desactivado',accion:null};
 if(enVivo)return {...base,estado:'preparando',motivo:'Capa en vivo: lo nuevo se envía al momento',accion:{tipo:'enviar',capa:L.id,motivo:'en-vivo'},plan};
 if(reloj?.clase==='I')return {...base,estado:'local',motivo:'Turno sin límite (reloj detenido por Gartic): nada obliga a enviar; usa «Enviar ahora» cuando termines',accion:null,ilimitado:true};
 if(!reloj||reloj.clase==='C'||!Number.isFinite(reloj.ms))return {...base,estado:'pausado',motivo:'Tiempo del turno desconocido'+(reloj?.motivo?` (${reloj.motivo})`:'')+': el envío automático necesita el reloj del turno. Puedes usar «Enviar ahora».',accion:null,sinReloj:true};
 const margen=Math.max(5000,.1*(turnoMs||0)),necesario=base.duracionMs*1.5+3000+margen,envioEnMs=reloj.ms-necesario;
 if(envioEnMs<=0)return {...base,estado:'preparando',motivo:'Hay que empezar a enviar para que quepa en el turno',accion:{tipo:'enviar',capa:L.id,motivo:'tiempo'},plan,envioEnMs:0,necesarioMs:necesario};
 return {...base,estado:'local',motivo:`Envío automático en ${Math.ceil(envioEnMs/1000)} s`,accion:null,envioEnMs,necesarioMs:necesario};}
// Lo enviado (escrito o verificado) queda marcado en el documento: no se deshace, mueve ni elimina (reglas del Documento).
// Entradas cubiertas por una composición: se marcan cuando TODA la composición está escrita (estado agregado); sin id propio.
export function marcarEnviadas(doc,libro){let n=0;for(const c of doc.capas)for(const e of c.historial){if(!e.v||e.publicada)continue;const o=libro.ops.get(e.local);if(o&&ENVIADA.has(o.estado)){e.publicada=true;e.idGartic=o.idGartic;n++;continue;}
  const comp=libro.cubiertas?.get(e.local);if(comp&&ENVIADA.has(libro.estadoComposicion(comp))){e.publicada=true;e.composicion=comp;n++;}}return n;}
// ¿Se puede reanudar sin duplicados ni desorden? Solo si lo que no está confirmado es un SUFIJO de lo intentado y cada operación de ese
// sufijo se sabe no escrita (cancelada o no entregada) o ausente de la lista del servidor (tras conciliar). Si se puede, se liberan
// (vuelven a ser pendientes) y el plan siguiente lleva otra sal; si no, se dice por qué y no se reanuda.
export function reanudable(doc,libro,{conLista=false}={}){const ops=[...libro.ops.values()].sort((a,b)=>a.ref-b.ref);
 if(libro.anomalias.length)return {ok:false,motivo:'Hay anomalías en el libro'};
 // Composición sin terminar: solo con la lista del servidor (estado observado), nunca por el despacho local.
 if(!conLista&&libro.composicionActiva?.())return {ok:false,motivo:'Envío parcial de la composición: se necesita la lista del servidor para saber qué llegó'};
 const seguras=new Set(conLista?['cancelada','no_enviada','ausente']:['cancelada','no_enviada']),firmes=new Set(conLista?['verificada']:['escrita','verificada']);
 const k=ops.findIndex(o=>!firmes.has(o.estado));if(k<0)return {ok:true,liberadas:[]};
 const resto=ops.slice(k);const mala=resto.find(o=>!seguras.has(o.estado));
 if(mala)return {ok:false,motivo:mala.estado==='incierta'||mala.estado==='encolada'?'Hay operaciones en estado incierto: se necesita la lista del servidor para saber si llegaron':`Orden no reproducible: una operación posterior está ${mala.estado}`};
 libro.liberar(resto.map(o=>o.local),{confirmado:true});for(const c of doc.capas)for(const e of c.historial)if(resto.some(o=>o.local===e.local)){e.publicada=false;delete e.idGartic;}
 return {ok:true,liberadas:resto.map(o=>o.local)};}
// Antes de «Listo»: ¿queda algo sin enviar o en curso? (el integrador pregunta al usuario; nunca se pulsa «Listo» por esto).
export function antesDeListo(est){if(!est)return null;const r=[];if(est.estado==='enviando')r.push(est.motivo);if(est.pendientes)r.push(`${est.pendientes} operación(es) sin enviar`);
 if(est.sinReloj)r.push('el envío automático no está disponible (tiempo del turno desconocido)');else if(est.estado==='pausado'||est.estado==='error')r.push('envío detenido: '+est.motivo.replace(/\.$/,''));const ex=est.filas.filter(f=>f.tipo==='excluida').reduce((a,f)=>a+f.pendientes,0);if(ex)r.push(`${ex} operación(es) que no se enviarán (debajo de lo enviado)`);
 return r.length?{motivos:r,enviando:est.estado==='enviando',pendientes:est.pendientes}:null;}
