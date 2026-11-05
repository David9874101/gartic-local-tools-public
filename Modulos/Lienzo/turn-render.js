// Lienzo · Reconstrucción visual del turno (prototipo de continuidad, P1). Pinta la lista de operaciones que el registro de MAIN
// dice escritas en el socket durante el turno (GLT y nativas, en su orden) sobre un contexto 2D, como lo haría la lista del
// servidor: pincel suavizado con puntos medios, borrador en blanco, formas por sus dos esquinas y relleno por rectángulos. Las notas
// del modo animación (10) no se pintan: en Gartic van en su propia capa de notas, no en el dibujo.
// compose() separa las capas como el cliente nativo: fondo opaco abajo y, encima, una capa de dibujo propia donde el borrador
// quita alfa (deja ver el fondo), con el dibujo heredado y después la lista del turno. job() hace lo mismo por tramos.
// Solo dibuja: no transmite, no toca el historial del pintor ni la cola. Implementación propia (modelo de REA_FINDINGS, fase 3).
(()=>{'use strict';if(window.GLTTurnRender)return;
 const pathOf=v=>{const pts=[[v[3],v[4]]];for(let i=5;i+1<v.length;i+=2){const q=pts[pts.length-1];pts.push([q[0]+v[i],q[1]+v[i+1]]);}return pts;};
 function curve(c,pts){c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];c.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);}const z=pts[pts.length-1];c.lineTo(z[0],z[1]);c.stroke();}
 function one(c,v,cut){const t=v[0],cfg=v[2];c.save();c.globalCompositeOperation=t===2&&cut?'destination-out':'source-over';c.lineCap=c.lineJoin='round';
  try{
   if(t===1||t===2){if(v.length<5)return;const color=t===1?cfg?.[0]:'#FFFFFF',w=t===1?cfg?.[1]:cfg,a=t===1?(cfg?.[2]??10)/10:1,pts=pathOf(v);if(typeof color!=='string'||!(w>0))return;
    c.strokeStyle=c.fillStyle=color;c.lineWidth=w;c.globalAlpha=Math.max(0,Math.min(1,a));
    if(pts.length===1){c.beginPath();c.arc(pts[0][0],pts[0][1],w/2,0,Math.PI*2);c.fill();}else curve(c,pts);}
   else if(t===8){if(!Array.isArray(cfg)||typeof cfg[0]!=='string')return;c.fillStyle=cfg[0];c.globalAlpha=Math.max(0,Math.min(1,(cfg[1]??10)/10));c.beginPath();for(let i=3;i+3<v.length;i+=5)c.rect(v[i],v[i+1],v[i+2],v[i+3]);c.fill();}
   else if(t>=3&&t<=7){if(!Array.isArray(cfg)||typeof cfg[0]!=='string'||v.length<7)return;const [x1,y1,x2,y2]=v.slice(3,7);c.strokeStyle=c.fillStyle=cfg[0];c.lineWidth=cfg[1];c.globalAlpha=Math.max(0,Math.min(1,(cfg[2]??10)/10));c.beginPath();
    // Misma geometría que el pintor (elipse de Gartic con cuatro curvas de Bézier y centro redondeado), sin instanciarlo.
    const geo=window.GLTPainter?.prototype?.shapePath;
    if(geo){const mode=geo.call({shapeKind:t},c,{x:x1,y:y1},{x:x2,y:y2});mode==='fill'?c.fill():c.stroke();}
    else if(t===3){c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
    else if(t===4||t===6){c.rect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));t===6?c.fill():c.stroke();}
    else{c.ellipse((x1+x2)/2,(y1+y2)/2,Math.abs(x2-x1)/2,Math.abs(y2-y1)/2,0,0,Math.PI*2);t===7?c.fill():c.stroke();}}
  }finally{c.restore();}}
 // Dibuja la lista en orden sobre lo que ya tenga el contexto (normalmente blanco). Devuelve cuántas operaciones pintó.
 function draw(ctx,items,cut=false){let n=0;ctx.save();ctx.setTransform(1,0,0,1,0,0);try{for(const x of items||[]){const v=Array.isArray(x)?x:x?.v;if(Array.isArray(v)){one(ctx,v,cut);n++;}}}finally{ctx.restore();}return n;}
 // Fondo + lista del turno sobre ctx (ya en blanco): el fondo directo; la lista (dibujo heredado incluido) en una capa transparente
 // aparte que se compone encima. La capa se reutiliza entre llamadas del mismo tamaño.
 let layer=null;
 const clearLayer=(W,H)=>{if(!layer||layer.width!==W||layer.height!==H){layer=document.createElement('canvas');layer.width=W;layer.height=H;}const l=layer.getContext('2d');l.setTransform(1,0,0,1,0,0);l.clearRect(0,0,W,H);return l;};
 function compose(ctx,{background=[],items=[]}={}){const W=ctx.canvas.width,H=ctx.canvas.height;let n=draw(ctx,background);
  const l=clearLayer(W,H);
  n+=draw(l,items,true);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(layer,0,0);ctx.restore();l.clearRect(0,0,W,H);return n;}
 // Lo mismo que compose (con background) o draw (sin él), en el mismo orden y sobre el mismo contexto, pero por tramos para no
 // bloquear el hilo principal con listas grandes. step(ms) avanza hasta agotar el presupuesto y devuelve true al terminar. Con flush,
 // el ráster de CPU pendiente se fuerza con una lectura de 1 px cada pocas operaciones, para que su coste caiga dentro del tramo (la
 // capa no se lee). Usa la misma capa que compose (otro ráster de GPU podría variar algún píxel de borde) y la graba entera en un solo
 // paso: repartida entre fotogramas, Chrome la rasteriza por lotes y la imagen deja de ser determinista (medido); grabarla cuesta poco
 // porque el ráster de GPU va fuera del hilo principal. Solo hay un trabajo en curso. Sin temporizadores: avanza quien lo llama.
 function job(ctx,{background=null,items=[]}={},{flush=false,into=null}={}){const W=ctx.canvas.width,H=ctx.canvas.height,layered=Array.isArray(background),lists=layered?[background,items]:[items];
  let phase=0,i=0,n=0,l=null,done=false;
  return {get count(){return n;},get done(){return done;},
   step(ms=8){if(done)return true;const t0=performance.now();let vals=0,ops=0;
    for(;;){const list=lists[phase]||[],cut=layered&&phase===1;
     // La capa se dibuja de una vez y con draw(), igual que compose(): mismas órdenes grabadas, mismo ráster.
     if(cut&&!l){l=clearLayer(W,H);n+=draw(l,list.slice(i),true);i=list.length;}
     if(i>=list.length){if(phase<lists.length-1){phase++;i=0;continue;}
      // into: destino final. Se copia allí lo dibujado en ctx y la capa se compone directamente encima, como hace compose() sobre el
      // pintor (componerla en ctx y copiar después cambia algún píxel de borde del ráster de GPU, medido).
      const d=into||ctx;d.save();d.setTransform(1,0,0,1,0,0);d.globalAlpha=1;d.globalCompositeOperation='source-over';if(into)d.drawImage(ctx.canvas,0,0);if(l)d.drawImage(l.canvas,0,0);d.restore();
      if(l){l.clearRect(0,0,W,H);l=null;}
      done=true;return true;}
     const x=list[i++],v=Array.isArray(x)?x:x?.v;
     if(Array.isArray(v)){const c=cut?l:ctx;c.save();c.setTransform(1,0,0,1,0,0);try{one(c,v,cut);}finally{c.restore();}n++;vals+=v.length;ops++;}
     if(!cut&&(vals>=4000||ops>=64)){if(flush)ctx.getImageData(0,0,1,1);vals=ops=0;if(performance.now()-t0>=ms)return false;}}}};}
 window.GLTTurnRender=Object.freeze({draw,compose,job});
})();
