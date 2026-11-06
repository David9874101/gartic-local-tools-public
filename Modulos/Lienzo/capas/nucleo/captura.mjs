// Núcleo de capas (experimental, puro) · R2: captura de trazos LOCALES en formato del protocolo.
// Implementa la MISMA interfaz que el pintor usa con su proxy (beginStroke, moveStroke, endStroke, record, stagePixelChange), de modo
// que un GLTPainter en modo localOnly le entrega sus llamadas con la opción sink (painter.js, R2). Convierte con las mismas reglas que el emisor (ws-protocol-main.js de 810e430):
//  · coordenadas: escala uniforme centrada s=min(GW/w,GH/h), redondeo al entero; puntos fuera de [0,w]×[0,h] se ignoran;
//  · movimientos nulos tras redondear se omiten; grosor = política.wire(tamaño·s) (tamaño 0/no numérico → 6); opacidad
//    = clamp(round(o·10),1,10); color #RRGGBB en mayúsculas o #000000; borrador = [2,id,grosor,…].
// Lazo y relleno: el emisor los convierte en rectángulos (tipo 8) con un algoritmo propio que aún no está separado del emisor; aquí se
// registran como «sin conversión» y el detector los marca como no publicables hasta que esa conversión sea compartida.
// No transmite: entrega eventos a alEvento({tipo:'op'|'deshacer'|'rehacer'|'vaciar'|'sin-conversion', …}).
export function crearCaptura({espacio={w:1516,h:848},juego={w:1516,h:848},politica,alEvento}){
 if(!politica||typeof politica.wire!=='function')throw Error('Falta la política de grosores (GLTSizePolicy)');
 const s=Math.min(juego.w/espacio.w,juego.h/espacio.h),ox=(juego.w-espacio.w*s)/2,oy=(juego.h-espacio.h*s)/2;
 const aJuego=p=>[Math.round(ox+p[0]*s),Math.round(oy+p[1]*s)];
 const valido=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=0&&p[0]<=espacio.w&&p[1]>=0&&p[1]<=espacio.h;
 const color=c=>/^#[0-9a-f]{6}$/i.test(c)?c.toUpperCase():'#000000',alfa=o=>{const n=Number.isFinite(Number(o))?Math.max(0,Math.min(1,Number(o))):1;return Math.max(1,Math.min(10,Math.round(n*10)));};
 const grosor=g=>politica.wire((Number(g)||6)*s);
 const vivos=new Map();let sec=0;const emitir=e=>{try{alEvento?.(e);}catch{}};
 return Object.freeze({
  beginStroke({tool,color:c,opacity,size,point}){const id=++sec;
   if(!valido(point)||!['brush','eraser'].includes(tool)){vivos.set(id,{invalido:true});return id;}
   const q=aJuego(point),v=tool==='brush'?[1,0,[color(c),grosor(size),alfa(opacity)],q[0],q[1]]:[2,0,grosor(size),q[0],q[1]];vivos.set(id,{v,x:q[0],y:q[1]});return id;},
  moveStroke(id,points){const t=vivos.get(id);if(!t||t.invalido||!Array.isArray(points))return false;
   for(const p of points){if(!valido(p))continue;const q=aJuego(p),dx=q[0]-t.x,dy=q[1]-t.y;if(!dx&&!dy)continue;t.v.push(dx,dy);t.x=q[0];t.y=q[1];}return true;},
  // Cancelado (pointercancel): el pintor descarta el trazo local; no queda operación.
  endStroke(id,cancel=false){const t=vivos.get(id);vivos.delete(id);if(!t)return false;if(!cancel)emitir(t.invalido?{tipo:'sin-conversion',origen:'trazo',motivo:'inicio fuera del lienzo o herramienta desconocida'}:{tipo:'op',v:t.v});return true;},
  record(op){if(!op||typeof op!=='object')return false;
   if(op.type==='undo')return emitir({tipo:'deshacer'}),true;if(op.type==='redo')return emitir({tipo:'rehacer'}),true;if(op.type==='clear')return emitir({tipo:'vaciar'}),true;
   if(op.type==='shape'){if(![3,4,5,6,7].includes(op.tool)||!Array.isArray(op.points)||op.points.length!==2||!op.points.every(valido))return emitir({tipo:'sin-conversion',origen:'forma',motivo:'puntos fuera del lienzo'}),false;
    const [a,b]=op.points.map(aJuego);return emitir({tipo:'op',v:[op.tool,0,[color(op.color),grosor(op.size),alfa(op.opacity)],a[0],a[1],b[0],b[1]]}),true;}
   if(op.type==='lasso'||op.type==='fill')return emitir({tipo:'sin-conversion',origen:op.type,motivo:'conversión a tipo 8 no compartida con el emisor',datos:{color:op.color,opacity:op.opacity}}),true;
   return false;},
  // Los parches de píxeles son del pintor local: la captura no los necesita.
  stagePixelChange:()=>true});}
