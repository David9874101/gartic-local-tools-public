// Lienzo · Laboratorio de microparches (EXPERIMENTAL) · núcleo puro, sin DOM ni red. Reconstrucción independiente (2026-11-10):
// sustituye como base a las revisiones exp1–exp8, que quedan archivadas. Implementación propia.
// Hechos que conserva (Gartic real, 2026-11-09, rama exp/glt-microparches-real 91bd49c): estas 8 formas tipo 6 opacas, enviadas con el
// emisor existente, llegaron al álbum con los mismos ids y orden y 0 px distintos; 994 ms; ningún READY.
// Cada guarda se decide con un hecho comprobable que se exporta con su valor; lo desconocido bloquea (velocidad desconocida NO es
// tiempo ilimitado, historial NO es tinta visible). Ni contadores arbitrarios ni supuestos.
(()=>{'use strict';
 // [color, x0, y0, x1, y1] en el espacio del juego 1516×848; grosor de protocolo 1, alfa 10 (opaco).
 const PLAN=Object.freeze([
  ['#ABCDEF',140,40,141,41],['#ABCDEF',145,40,146,48],['#ABCDEF',150,40,158,41],['#ABCDEF',160,40,162,42],
  ['#304060',200,100,216,116],['#FFD3C9',207,107,208,108],['#FFE7D6',220,100,221,116],['#FFE7D5',220,107,221,108]].map(p=>Object.freeze(p)));
 const LIMITES=Object.freeze({ops:8,presupuestoMs:12000,minimoMs:20000,margenFinMs:5000,llegadaMaxMs:10000,esperaMs:30,espacio:Object.freeze({w:1516,h:848,scale:1})});
 const PREVIA=Object.freeze({x:132,y:32,w:96,h:96});
 // p[5] (opcional): opacidad de protocolo 1–10 (décimas; el protocolo no representa 0,75 ni 0,25). Sin él, 10 (opaco).
 const vector=p=>[6,0,[p[0],1,p[5]??10],p[1],p[2],p[3],p[4]];

 // Planes de validación (2026-11-12). Deterministas, solo formas tipo 6 de grosor 1 y coordenadas enteras; un plan por carga de página.
 // escala128: 128 rectángulos opacos, cada uno con un color único (el canal R identifica el orden): 4 en las esquinas y bordes del
 //  lienzo, 92 en rejilla con 12 tamaños (1×1 … 64×48), 8 pares solapados (el orden se ve en el ráster) y 16 tramos contiguos de 1 px
 //  de alto en dos filas desfasadas (como las filas de un repintado).
 // alfa20: 20 rectángulos con opacidades 10, 8, 7, 5, 3, 2 y 1 sobre blanco y sobre una base opaca, dos solapados con alfa 5
 //  (acumulación), dos de 1×1 y un tramo de 1 px a caballo del borde de la base.
 const unico=i=>'#'+[(i*37+11)&255,(i*91+53)&255,(i*151+7)&255].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 const ESCALA=(()=>{const T=[[1,1],[2,2],[1,8],[8,1],[3,5],[5,3],[16,16],[40,24],[1,40],[40,1],[2,30],[64,48]],p=[],add=(x,y,w,h)=>p.push([unico(p.length),x,y,x+w,y+h]);
  add(0,0,1,1);add(1515,847,1,1);add(0,847,8,1);add(1515,0,1,8);
  for(let i=4;i<96;i++){const [w,h]=T[i%12];add(40+(i%16)*90,30+(i>>4)*100,w,h);}
  for(let k=0;k<8;k++){add(60+k*170,650,40,30);add(90+k*170,670,20,20);}
  for(let f=0;f<2;f++){let x=300+f*3;for(let w=1;w<=8;w++){add(x,740+f,w,1);x+=w;}}
  return p;})();
 const AL=[10,8,7,5,3,2,1],ALFA=[...AL.map((a,k)=>['#D03010',200+k*40,100,224+k*40,124,a]),['#2060C0',190,150,490,194,10],
  ...AL.map((a,k)=>['#D03010',200+k*40,160,224+k*40,184,a]),['#108040',200,220,240,250,5],['#108040',220,235,260,265,5],
  ['#000000',300,230,301,231,5],['#FFFFFF',195,152,196,153,1],['#F0C020',486,170,494,171,3]];
 const congelar=l=>Object.freeze(l.map(p=>Object.freeze(p)));
 // presupuestoMs: tope del envío (el emisor separa los paquetes 135 ms; medido en real: 141 ms por forma). minimoMs: tiempo de turno
 // que debe quedar para empezar = presupuesto + 10 s (nunca menos de 20 s).
 const plan=(id,nombre,ops)=>{const presupuestoMs=Math.max(12000,ops.length*350);return Object.freeze({id,nombre,ops:congelar(ops),presupuestoMs,minimoMs:Math.max(20000,presupuestoMs+10000)});};
 const PLANES=Object.freeze({micro8:plan('micro8','8 microparches opacos',PLAN),escala128:plan('escala128','Escalabilidad: 128 rectángulos opacos',ESCALA),alfa20:plan('alfa20','Transparencia: 20 rectángulos con alfa',ALFA)});
 const planDe=id=>PLANES[id]||PLANES.micro8;
 // Plan externo (2026-11-12): un plan de repintado ya calculado (operaciones originales de pincel + rectángulos), en vectores de
 // protocolo [1|6,0,[color,grosor,alfa],…]. Se valida entero antes de aceptarlo; cualquier operación inválida lo rechaza completo.
 const vectorDe=p=>Array.isArray(p[2])?p:vector(p);
 const MAX_EXTERNO=Object.freeze({ops:400,numeros:80000});
 function planExterno(nombre,vs){const mal=m=>({ok:false,motivo:m});if(!Array.isArray(vs)||!vs.length)return mal('Plan vacío');if(vs.length>MAX_EXTERNO.ops)return mal('Más de '+MAX_EXTERNO.ops+' operaciones');let numeros=0;
  const ent=n=>Number.isInteger(n),dentro=(x,y)=>ent(x)&&ent(y)&&x>=0&&y>=0&&x<=LIMITES.espacio.w&&y<=LIMITES.espacio.h;
  for(let i=0;i<vs.length;i++){const v=vs[i],c=v?.[2],e='Operación '+(i+1)+': ';if(!Array.isArray(v)||![1,6].includes(v[0])||v[1]!==0||!Array.isArray(c)||c.length!==3)return mal(e+'forma no admitida (solo pincel 1 y rectángulo 6)');
   if(!/^#[0-9A-F]{6}$/.test(c[0])||!ent(c[1])||c[1]<1||c[1]>200||!ent(c[2])||c[2]<1||c[2]>10)return mal(e+'color, grosor u opacidad no válidos');numeros+=v.length;
   if(v[0]===6){if(v.length!==7||c[1]!==1||!dentro(v[3],v[4])||!dentro(v[5],v[6])||v[5]<=v[3]||v[6]<=v[4])return mal(e+'rectángulo no válido');continue;}
   if(v.length<5||v.length%2!==1||!dentro(v[3],v[4]))return mal(e+'pincel no válido');let x=v[3],y=v[4];
   for(let k=5;k<v.length;k+=2){if(!ent(v[k])||!ent(v[k+1])||(!v[k]&&!v[k+1]))return mal(e+'desplazamiento no entero o nulo');x+=v[k];y+=v[k+1];if(!dentro(x,y))return mal(e+'punto fuera del lienzo');}}
  if(numeros>MAX_EXTERNO.numeros)return mal('Plan demasiado grande');
  return {ok:true,plan:plan('externo',String(nombre||'Plan externo').slice(0,60)+' ('+vs.length+' operaciones)',JSON.parse(JSON.stringify(vs)))};}

 // Reloj. hechos: {reloj (status().reloj del emisor), turn, ronda (roundsEnded), ahora (performance.now), duracion (ms o null)}.
 // Distingue inicio monotónico, duración configurada, transcurrido y restante; ningún caso desconocido se trata como ilimitado.
 function reloj(h,minimoMs=LIMITES.minimoMs){const r=h?.reloj||{},d={speed:r.speed??null,speedFuente:r.speedFuente??null,origen:r.origen??null,
   inicioMs:Number.isFinite(r.inicio)?r.inicio:null,llegadaMs:Number.isFinite(r.llegada)?r.llegada:null,ahoraMs:Number.isFinite(h?.ahora)?h.ahora:null,
   duracionMs:Number.isFinite(h?.duracion)?h.duracion:null,transcurridoMs:null,restanteMs:null,minimoMs,ilimitado:false};
  const fin=(estado,motivo)=>({ok:estado==='suficiente',estado,motivo,...d});
  if(r.turno!==h?.turn||r.ronda!==h?.ronda||d.inicioMs===null||!['evento','servidor'].includes(d.origen))return fin('desconocido','Inicio del turno no anotado para esta ronda');
  if(d.speed===null)return fin('desconocido','Velocidad desconocida ('+(d.speedFuente||'ajustes no observados')+'): no equivale a tiempo ilimitado');
  if(d.duracionMs===null)return fin('desconocido','Duración no determinable con speed '+d.speed+' (reloj condicionado o progresivo): no se trata como ilimitado');
  if(d.ahoraMs===null)return fin('desconocido','Sin hora monotónica');
  d.transcurridoMs=d.ahoraMs-d.inicioMs;
  if(d.transcurridoMs<0)return fin('contradictorio','El inicio del turno es posterior a ahora');
  // Por evento, el estado del turno y la navegación a /draw son casi simultáneos (el orden no está medido en real: se acepta cualquiera).
  // Si la página se cargó ya dentro de la ronda, o la llegada está lejos del inicio, el inicio no es el del turno visible.
  if(d.origen==='evento'&&r.llegadaCarga===true)return fin('contradictorio','La página se cargó dentro del turno: su inicio real no se conoce');
  if(d.origen==='evento'&&(d.llegadaMs===null||Math.abs(d.llegadaMs-d.inicioMs)>LIMITES.llegadaMaxMs))
   return fin('contradictorio','El inicio anotado no corresponde a la llegada a este turno (llegada '+(d.llegadaMs===null?'desconocida':Math.round(d.llegadaMs-d.inicioMs)+' ms respecto al inicio')+')');
  if(d.transcurridoMs>d.duracionMs+2000)return fin('contradictorio','El turno ya debería haber terminado: '+(d.transcurridoMs/1000).toFixed(1)+' s de '+(d.duracionMs/1000).toFixed(1)+' s');
  d.restanteMs=Math.max(0,d.duracionMs-d.transcurridoMs);
  return d.restanteMs>=minimoMs?fin('suficiente','Quedan '+(d.restanteMs/1000).toFixed(1)+' s (estimado'+(d.origen==='servidor'?' con dato del servidor':'')+')')
   :fin('insuficiente','Quedan '+(d.restanteMs/1000).toFixed(1)+' s; mínimo '+minimoMs/1000+' s');}

 // Guardas. hechos (los reúne el integrador, todo copiado y serializable):
 //  origen, pantalla, turn, ronda, roundContext, observed, enabled, socketOpen, openSockets, queued, resync, oculta, space,
 //  modo:{secreto, referencia, base:{background,marks,floor}|null}, lista:{turn, items, overflow, base}|null, pixeles:{revisados, conTinta}|null,
 //  capasActivas, declaracion:{privada, normal}, usado, enCurso, reloj (salida de reloj()).
 function guardas(h){h=h||{};const g=[],a=(id,ok,motivo,valores)=>g.push({id,ok:!!ok,motivo:ok?null:motivo,valores});
  a('origen',h.origen==='https://garticphone.com','Fuera de garticphone.com',{origen:h.origen??null});
  a('sesion',!h.usado&&!h.enCurso,h.enCurso?'Hay un envío en curso':'El envío de esta sesión de prueba ya se usó (una sesión = una carga de página)',{usado:!!h.usado,enCurso:!!h.enCurso});
  a('turno',h.pantalla==='draw'&&Number.isInteger(h.turn)&&Number.isInteger(h.ronda),'No hay un turno de dibujo válido',{pantalla:h.pantalla??null,turno:h.turn??null,ronda:h.ronda??null});
  a('socket',h.enabled===true&&h.socketOpen===true&&h.openSockets===1&&h.roundContext===true&&h.observed===true,'WebSocket del juego no verificado (uno solo, abierto y con la ronda)',
   {habilitado:!!h.enabled,abierto:!!h.socketOpen,abiertos:h.openSockets??null,ronda:!!h.roundContext,observado:!!h.observed});
  const b=h.modo?.base;
  a('modo',!h.modo?.secreto&&!h.modo?.referencia&&!!b&&!b.background&&!b.marks&&!b.floor,'Turno no estándar o sin estado del servidor (fondo, heredado, referencia o SECRETO)',
   {secreto:!!h.modo?.secreto,referencia:!!h.modo?.referencia,estadoServidor:!!b,fondo:b?.background??null,marcas:b?.marks??null,heredado:b?.floor??null});
  const l=h.lista,px=h.pixeles;
  a('vacio',!!l&&l.turn===h.turn&&!!l.base&&!l.overflow&&l.items===0&&!!px&&px.revisados>0&&px.conTinta===0&&!h.capasActivas,
   h.capasActivas?'Capas está activo: desactívalo (el laboratorio no comparte el turno con un proyecto de capas)':!l||l.turn!==h.turn||!l.base?'Sin la lista del servidor de este turno':l.overflow||l.items!==0?'El turno ya tiene operaciones ('+l.items+')':!px?'No se pudo leer el lienzo':px.conTinta?'Hay tinta visible en el lienzo ('+px.conTinta+' px)':'Lienzo no comprobado',
   {operacionesTurno:l?.items??null,listaServidor:!!l?.base,desbordado:!!l?.overflow,lienzos:px?.revisados??null,pixelesConTinta:px?.conTinta??null,capasActivas:!!h.capasActivas});
  a('cola',h.queued===0&&h.resync!=='resending','Hay paquetes en cola o una resincronización activa',{cola:h.queued??null,resincronizacion:h.resync??null});
  a('espacio',h.space?.w===LIMITES.espacio.w&&h.space?.h===LIMITES.espacio.h&&h.space?.scale===LIMITES.espacio.scale,'Resolución o escala distintas de 1516×848 ×1',{w:h.space?.w??null,h:h.space?.h??null,escala:h.space?.scale??null});
  a('visible',h.oculta===false,'La pestaña está oculta',{oculta:h.oculta??null});
  a('tiempo',h.reloj?.ok===true,h.reloj?.motivo||'Reloj sin evaluar',h.reloj||null);
  a('declaracion',h.declaracion?.privada===true&&h.declaracion?.normal===true,'Falta tu confirmación: partida privada en solitario y modo Normal',{privada:h.declaracion?.privada===true,normal:h.declaracion?.normal===true,fuente:'declaración del usuario'});
  const f=g.find(x=>!x.ok);return {ok:!f,bloqueo:f?.id??null,motivo:f?.motivo??null,guardas:g};}
 // ¿Se puede ofrecer el botón? Todo salvo la declaración, que se pide en el diálogo.
 const listoParaConfirmar=h=>guardas(h).guardas.every(x=>x.ok||x.id==='declaracion');

 // Transmisión: las 8 formas, una a una, por el emisor existente; cada una espera su escritura antes de la siguiente. Se detiene ante
 // cualquier cambio de los hechos iniciales, al agotar 12 s o si el turno queda con menos de 5 s. Nunca reintenta ni pulsa Listo.
 // dep: {hechos(conPixeles), enviar(v,ref)→bool, cancelar(ref), suscribir(fn)→off, referencia()→int, ahora(), esperar(ms), signal}
 async function transmitir(dep){const PL=dep.planObj||planDe(dep.plan),h0=dep.hechos(true),pre=guardas(h0),ops=[];const res=x=>({...x,preflight:pre,ops,msTotal:ops.length?Math.round(dep.ahora()-t0):0});
  let t0=dep.ahora();if(!pre.ok)return res({ok:false,estado:'bloqueado',motivo:pre.motivo});
  let actual=null,parada=null;
  const off=dep.suscribir(d=>{const o=actual;if(!o||(d.actionId??d.sourceStrokeId)!==o.ref)return;o.etapas.push({etapa:d.stage,id:d.packetId??null,ms:Math.round(dep.ahora()-t0)});
   if(d.stage==='scheduled')o.id=d.packetId??o.id;else if(d.stage==='written'){if(o.estado==='escrita')parada='Escritura duplicada';o.estado='escrita';o.id=d.packetId??o.id;}
   else if(d.stage==='cancelled'||d.stage==='error'){o.estado=d.stage==='error'?'error':'cancelada';parada='El emisor '+(d.stage==='error'?'falló':'canceló')+' una operación';}});
  const vigilar=()=>{if(dep.signal?.aborted)return 'Lienzo o el laboratorio se desactivaron';if(dep.ahora()-t0>=PL.presupuestoMs)return 'Presupuesto de '+Math.round(PL.presupuestoMs/1000)+' s agotado';
   const h=dep.hechos(false);if(h.pantalla!=='draw'||h.turn!==h0.turn||h.ronda!==h0.ronda)return 'Cambio de turno o de ronda';
   if(!h.enabled||!h.socketOpen||h.openSockets!==1||!h.roundContext)return 'WebSocket perdido o cambiado';if(h.oculta)return 'Pestaña oculta';
   if(h.space?.w!==h0.space?.w||h.space?.h!==h0.space?.h||h.space?.scale!==h0.space?.scale)return 'Resolución o escala cambiadas';
   if(h.resync==='resending')return 'Resincronización del emisor';
   const r=reloj({...h.relojHechos},LIMITES.margenFinMs);if(!r.ok)return 'Tiempo: '+r.motivo;return null;};
  try{for(const p of PL.ops){parada ||= vigilar();if(parada)break;
    const o={orden:ops.length+1,ref:dep.referencia(),v:vectorDe(p),estado:'pendiente',id:null,etapas:[]};ops.push(o);actual=o;
    if(dep.enviar(o.v,o.ref)!==true){o.estado='rechazada';parada='El emisor no admitió la operación';break;}
    while(o.estado==='pendiente'&&!parada){parada=vigilar();if(!parada)await dep.esperar(LIMITES.esperaMs);}
    if(parada)break;actual=null;}
  }catch(e){parada='Excepción local: '+String(e?.message||e).slice(0,120);}
  finally{if(actual?.estado==='pendiente'){dep.cancelar(actual.ref);actual.estado='cancelada';}off?.();}
  const n=PL.ops.length,ok=!parada&&ops.length===n&&ops.every(o=>o.estado==='escrita');
  return res({ok,plan:PL.id,estado:ok?'enviado':'interrumpido',motivo:parada||n+'/'+n+' escritas en el socket; la aceptación se comprueba en el álbum'});}

 window.GLTMicrolabNucleo=Object.freeze({PLAN,PLANES,planDe,planExterno,vectorDe,LIMITES,PREVIA,vector,reloj,guardas,listoParaConfirmar,transmitir});
})();
