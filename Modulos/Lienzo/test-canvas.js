// Laboratorio local del lienzo. Independiente del dibujo online; sin zoom ni transformaciones.
(()=>{'use strict';
 let panel=null,painter=null,viewportController=null,previewTimer=null,unsubscribers=[],moduleOn=true;function open(){if(!moduleOn)return;
 // El laboratorio flotante y el lienzo nativo son excluyentes: comparten motor y espacio de protocolo (800×480 aquí).
 window.GLTNativeCanvas?.release?.();window.GLTStrokeProtocol?.setSpace?.(800,480);if(panel){panel.hidden=false;window.GLTCanvasProxy?.setMirrorEnabled?.(true);return;}if(!window.GLTPainter)return;
   const core=window.GLTCore;panel=core?.ui?.createWindow?.({id:'glt-painter-lab',title:'Laboratorio de lienzo · prueba local',className:'glt-painter-lab',hidden:false});
   if(!panel){panel=document.createElement('section');panel.id='glt-painter-lab';document.documentElement.append(panel);}
   panel.hidden=false;
   const main=document.createElement('div');main.className='glt-painter-lab-body';
   const note=document.createElement('p');note.textContent='Dibujo EN VIVO cuando el proxy está conectado. Ctrl+Z cancela envíos pendientes; acciones ya escritas requieren reconciliación. Reenviar lienzo es una alternativa lenta. Rueda: zoom · Espacio: mover · Windows Ink.';
   const row=document.createElement('div');row.className='glt-painter-controls';
   const pencil=document.createElement('button');pencil.textContent='Lápiz';pencil.type='button';
   const eraser=document.createElement('button');eraser.textContent='Borrador';eraser.type='button';
   const picker=document.createElement('button');picker.textContent='Cuentagotas';picker.type='button';
   const fill=document.createElement('button');fill.textContent='Relleno';fill.type='button';
   const lasso=document.createElement('button');lasso.textContent='Lazo relleno';lasso.type='button';
   const undo=document.createElement('button');undo.textContent='Deshacer';undo.type='button';
   const redo=document.createElement('button');redo.textContent='Rehacer';redo.type='button';
   const color=document.createElement('input');color.type='color';color.value='#171717';color.title='Color';
   const opacity=document.createElement('input');opacity.type='range';opacity.min='0';opacity.max='100';opacity.step='1';opacity.value='100';opacity.title='Opacidad';
   const opacityLabel=document.createElement('span');opacityLabel.textContent='100%';
   const size=document.createElement('input');size.type='range';size.min='0.2';size.max='300';size.step='0.2';size.value='6';
   const label=document.createElement('span');label.textContent='6 px';
   const history=document.createElement('span');history.className='glt-lab-hint';history.textContent='Historial completo: 0 pasos';
   const hint=document.createElement('span');hint.className='glt-lab-hint';hint.textContent='Atajos: B lápiz · E borrador · I cuentagotas · G relleno · L lazo relleno · Ctrl+Z/Y deshacer/rehacer · [ / ] grosor · 1–5 tamaños · Q/R rotar · Espacio mover · 0 vista inicial (configurables en Core → Lienzo)';
   const diagnostic=document.createElement('button');diagnostic.type='button';diagnostic.textContent='Exportar diagnóstico del proxy';
   const mode=document.createElement('select');mode.title='Experimento de protocolo';for(const [id,name] of [['drawbot-live','E: DrawBot (trazo por trazo)'],['observe','A: Solo observar (sin envío)'],['original','B: Actualizaciones completas'],['start-and-end','C: Inicio y final'],['end-only','D: Solo final']]){const opt=document.createElement('option');opt.value=id;opt.textContent=name;mode.append(opt);}mode.onchange=()=>window.GLTStrokeProtocol?.setMode(mode.value);
   const reverseCopy=document.createElement('button');reverseCopy.type='button';reverseCopy.textContent='Importar desde Gartic';reverseCopy.title='Lee los píxeles visibles del lienzo de Gartic y los copia al laboratorio; no sincroniza trazos.';
   const reverseExport=document.createElement('button');reverseExport.type='button';reverseExport.textContent='Exportar diagnóstico inverso';
   const visualCopy=document.createElement('button');visualCopy.type='button';visualCopy.textContent='Copiar visualmente a Gartic (prueba)';visualCopy.title='Copia píxeles como v4.7; no envía trazos al servidor ni a la reproducción.';
   const snapshotButton=document.createElement('button');snapshotButton.type='button';snapshotButton.textContent='Reenviar lienzo (lento)';snapshotButton.title='Envía solamente el estado actual del laboratorio (reconstrucción opaca con paleta reducida).';
   const mirror=document.createElement('button');mirror.type='button';mirror.textContent='Activar proxy a Gartic';mirror.title='Activa la transmisión en vivo al conectar Gartic.';
   const calibration=document.createElement('select');calibration.title='Grosor visible estimado en Gartic';for(const px of [8,12,16,20,24,28,32]){const o=document.createElement('option');o.value=px;o.textContent=`Grosor visible ${px}px`;if(px===16)o.selected=true;calibration.append(o);}const testFill=document.createElement('button');testFill.type='button';testFill.textContent='Simular lazo · sin enviar';testFill.title='Compara el área real del lazo con las pinceladas estimadas del protocolo, sin gastar una ronda.';
   const exportLog=document.createElement('button');exportLog.type='button';exportLog.textContent='Exportar trazos JSON';exportLog.title='Exporta operaciones locales y su secuencia.';
   const logCount=document.createElement('span');logCount.className='glt-lab-hint';logCount.textContent='Operaciones registradas: 0';
   const proxyStatus=document.createElement('span');proxyStatus.className='glt-lab-hint';proxyStatus.textContent='Proxy desactivado';
   const clear=document.createElement('button');clear.type='button';clear.textContent='Limpiar';
   const close=document.createElement('button');close.type='button';close.textContent='Cerrar';
   const rotL=document.createElement('button');rotL.type='button';rotL.textContent='↶ 15°';const rotR=document.createElement('button');rotR.type='button';rotR.textContent='↷ 15°';const resetView=document.createElement('button');resetView.type='button';resetView.textContent='Vista 100%';const viewInfo=document.createElement('span');viewInfo.className='glt-lab-hint';
   const canvas=document.createElement('canvas');canvas.width=800;canvas.height=480;canvas.className='glt-painter-test-surface';canvas.setAttribute('aria-label','Lienzo de prueba local');
   const preview=document.createElement('canvas');preview.width=800;preview.height=480;preview.className='glt-painter-test-surface glt-lasso-preview';preview.setAttribute('aria-hidden','true');
   const viewport=document.createElement('div');viewport.className='glt-lab-viewport';viewport.append(canvas,preview);
   row.append(pencil,eraser,picker,fill,lasso,color,opacity,opacityLabel,size,label,undo,redo,rotL,rotR,resetView,mirror,snapshotButton,calibration,testFill,diagnostic,exportLog,clear,close);main.append(note,row,hint,history,viewInfo,logCount,proxyStatus,viewport);panel.append(main);
   const testSummary=document.createElement('div');testSummary.className='glt-lab-hint';testSummary.textContent='Simulación: dibuja un lazo y pulsa Simular lazo';
   const testView=document.createElement('canvas');testView.width=800;testView.height=480;testView.style.cssText='display:block;width:400px;max-width:100%;height:auto;border:1px solid #888;background:white;';main.append(testSummary,testView);
   let lastLasso=null;
   const liveHeader=document.createElement('div');liveHeader.className='glt-lab-hint';liveHeader.textContent='Vista en vivo del lienzo original de Gartic (solo lectura)';
   const nativePreview=document.createElement('canvas');nativePreview.width=800;nativePreview.height=480;nativePreview.style.cssText='display:block;max-width:100%;width:400px;height:auto;aspect-ratio:5/3;border:1px solid #888;background:white;';nativePreview.setAttribute('aria-label','Vista en vivo de Gartic');
   main.append(liveHeader,nativePreview);
   let lastNativeHash=0;
   function updateNativePreview(){
    if(!panel||panel.hidden)return;
    const container=document.querySelector('.drawingContainer:not(.ready)')||document.querySelector('.drawingContainer');
    const layers=[...(container?.querySelectorAll('canvas')||[])].filter(c=>c.isConnected&&c.width>400&&c.height>250&&c!==canvas&&c!==nativePreview);
    if(!layers.length){liveHeader.textContent='Vista en vivo: entra a una ronda de dibujo';return;}
    const ctx=nativePreview.getContext('2d');
    try{ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,800,480);ctx.fillStyle='#fff';ctx.fillRect(0,0,800,480);
     for(const layer of layers)ctx.drawImage(layer,0,0,800,480);
     liveHeader.textContent='Vista en vivo de Gartic · '+layers.length+' capas (solo lectura)';
    }catch(err){liveHeader.textContent='Vista en vivo no disponible: '+String(err?.message||err);}
   }
   previewTimer=setInterval(updateNativePreview,120);
   painter=new window.GLTPainter(canvas);painter.preview=preview;viewportController=new window.GLTLabViewport(viewport,canvas);painter.viewport=viewportController;viewportController.isOpen=()=>!!panel&&!panel.hidden;viewportController.onChange=()=>{viewInfo.textContent=`Zoom ${Math.round(viewportController.zoom*100)}% · Rotación ${viewportController.rotation}°`;};viewportController.render();
   unsubscribers.push(window.GLTCanvasProxy?.subscribe((n,op)=>{logCount.textContent='Operaciones registradas: '+n;if(op?.type==='lasso')lastLasso=op;}));
   unsubscribers.push(window.GLTStrokeProtocol?.subscribe(state=>{if(!state.enabled&&state.experiment)mode.value=state.experiment;mode.disabled=!!state.enabled;}));
   window.GLTCanvasProxy?.setMirrorEnabled?.(true);
   unsubscribers.push(window.GLTCanvasProxy?.subscribeStatus(info=>{proxyStatus.textContent=`Proxy: ${info.message}${info.lastError?` (${info.lastError})`:''}`;mirror.classList.toggle('selected',!!info.enabled);mirror.textContent=info.enabled?'Desactivar proxy a Gartic':info.phase==='pending'?'Cancelar espera de conexión':'Preparar proxy a Gartic';}));
   calibration.remove();testFill.textContent='Vista previa de envío';testFill.title='Reconstruye localmente los mismos paquetes que se enviarán';
   testSummary.textContent='Vista previa de la imagen que se enviará. No escribe en Gartic.';
   function prepareVisible(){
    painter.finishActive(false);
    const source=painter.snapshot();
    let doc=null;try{doc=JSON.parse(window.GLTCanvasProxy?.exportDocument?.()||"null");}catch{}
    const {snap,plan,metrics}=window.GLTHybrid.prepare(source,doc);
    testView.width=1516;testView.height=848;testView.style.height='240px';const ctx=testView.getContext('2d');
    for(const packet of plan.packets){ctx.fillStyle=packet.color;for(const [x,y,w,h] of packet.rects)ctx.fillRect(x,y,w,h);}
    testSummary.textContent=`${snap.qualityWarning?snap.qualityWarning+" ":""}Vista previa: ${snap.paletteSize} colores · ${plan.total} paquetes · estimado ${plan.estimatedSeconds} s. Motor ${metrics.mode}; ${metrics.vectorActions} lazos, ${metrics.brushActions} trazos. ${metrics.reason}. ${metrics.comparison?`Diferencia vectorial ${metrics.comparison.differentPercent}%`:""}`;
    return {snap,plan};
   }
   testFill.onclick=()=>{try{prepareVisible();}catch(err){testSummary.textContent=String(err.message||err);}};
   diagnostic.onclick=()=>{const data=JSON.stringify({protocol:window.GLTStrokeProtocol?.status(),diagnostics:window.GLTCanvasProxy?.diagnostics?.(),status:window.GLTCanvasProxy?.getStatus?.()},null,2);const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='glt-diagnostico-proxy.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
   exportLog.onclick=()=>{const data=window.GLTCanvasProxy?.exportData();if(!data)return;const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='gartic-lab-trazos.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
   function findGameCanvases(){
    const region=document.querySelector('.drawingContainer:not(.ready)')||document.querySelector('.drawingContainer');
    return [...(region?.querySelectorAll('canvas')||[])].filter(el=>el.isConnected&&el!==canvas&&el.width>400&&el.height>250);
   }
   reverseCopy.onclick=()=>{
    const sources=findGameCanvases();
    if(!sources.length){proxyStatus.textContent='Inversa: no se encontró lienzo de Gartic en una ronda activa';return;}
    if(!window.confirm('Importar el contenido visible de Gartic reemplazará la imagen actual del laboratorio y su historial. ¿Continuar?'))return;
    try{
     // En Gartic pueden coexistir varias capas canvas. Se componen en orden DOM.
     // Una capa opaca blanca de fondo no debe tapar las capas anteriores si es transparente.
     const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;
     const ctx=temp.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#ffffff';ctx.fillRect(0,0,temp.width,temp.height);
     const copies=[];
     for(const source of sources){try{ctx.drawImage(source,0,0,temp.width,temp.height);copies.push({width:source.width,height:source.height});}catch(err){copies.push({error:String(err?.message||err)});}}
     if(!copies.some(item=>!item.error))throw Error('No se pudo leer ninguna capa del lienzo');
     painter.finishActive(true);painter.pendingBefore=null;painter.undoStack.length=0;painter.redoStack.length=0;
     painter.ctx.save();painter.ctx.setTransform(1,0,0,1,0,0);painter.ctx.drawImage(temp,0,0);painter.ctx.restore();painter.notify();
     window.GLTFwdReverseDebug=Object.freeze({at:new Date().toISOString(),sources:copies,count:sources.length,width:canvas.width,height:canvas.height});
     proxyStatus.textContent=`Importadas ${copies.filter(x=>!x.error).length} capas de Gartic. Copia visual local; NO protocolo.`;
    }catch(err){proxyStatus.textContent='Importación fallida: '+String(err?.message||err);}
   };
   reverseExport.onclick=()=>{
    const data={schema:'glt-reverse-diagnostic-v1',pixelCopy:window.GLTFwdReverseDebug||null,protocol:window.GLTStrokeProtocol?.status?.(),reverse:window.GLTReverseObserver?.status?.()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='glt-diagnostico-inverso.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
   };
   visualCopy.onclick=()=>{
    // Transferencia de v4.7: escritura Canvas2D local, sin evento ni sincronización remota.
    const container=document.querySelector('.drawingContainer:not(.ready)')||document.querySelector('.drawingContainer');
    const candidates=[...(container?.querySelectorAll('canvas')||[])].filter(el=>el.isConnected&&el.width>400&&el.height>250);
    const target=candidates[0];
    if(!target){proxyStatus.textContent='Prueba visual: no se encontró el canvas nativo de dibujo';return;}
    if(!window.confirm('Esto copiará la imagen del laboratorio sobre el canvas visible de Gartic. No se sincroniza con el servidor y puede sobrescribir visualmente el dibujo actual. ¿Continuar?'))return;
    try{
     const ctx=target.getContext('2d');if(!ctx)throw Error('Canvas2D no disponible');
     ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
     ctx.drawImage(canvas,0,0,target.width,target.height);ctx.restore();
     proxyStatus.textContent='Copia local completada en '+target.width+'×'+target.height+'; NO sincronizado con la partida';
    }catch(err){proxyStatus.textContent='Error de copia visual: '+String(err?.message||err);}
   };
   let sentRevision=null;
   snapshotButton.title='Reconstruye la imagen visible; valida todos los paquetes antes de enviar.';
   snapshotButton.onclick=()=>{
    const proxy=window.GLTCanvasProxy;
    if(!proxy?.connected){proxyStatus.textContent='Dibuja primero un punto en Gartic para calibrar la conexión';return;}
    try{
     const {snap,plan}=prepareVisible();
     if(!window.confirm(`${snap.qualityWarning?"ADVERTENCIA: "+snap.qualityWarning+"\n\n":""}Enviar la imagen visible con ${snap.paletteSize} colores y ${plan.total} paquetes (~${plan.estimatedSeconds} s)? Se cubrirá el dibujo anterior. Espera a que termine antes de finalizar la ronda.`))return;
     sentRevision=painter.revision;
     if(!proxy.sendVisibleSnapshot(snap))proxyStatus.textContent=window.GLTStrokeProtocol.status().lastError||'Envío rechazado; no se programó la imagen.';
    }catch(err){proxyStatus.textContent=String(err.message||err);}
   };
   unsubscribers.push(window.GLTStrokeProtocol?.subscribe(state=>{
    const transfer=state.snapshotTransfer;if(!transfer)return;
    snapshotButton.disabled=transfer.state==='sending';
    if(transfer.state==='sending')proxyStatus.textContent=`Enviando imagen: ${transfer.written}/${transfer.total} paquetes. No finalices la ronda.`;
    else if(transfer.state==='complete')proxyStatus.textContent=painter.revision!==sentRevision?'El laboratorio cambió: vuelve a enviar para actualizar Gartic.':`Imagen enviada: ${transfer.written} paquetes escritos. Comprueba el resultado en Gartic.`;
    else if(transfer.state==='failed')proxyStatus.textContent='Envío interrumpido: '+transfer.error+'. Vuelve a enviar la imagen completa.';
   }));
   rotL.onclick=()=>viewportController.rotate(-15);rotR.onclick=()=>viewportController.rotate(15);resetView.onclick=()=>viewportController.reset();mirror.onclick=()=>window.GLTCanvasProxy?.setMirrorEnabled?.(!(window.GLTCanvasProxy?.getStatus?.().enabled||window.GLTCanvasProxy?.getStatus?.().phase==='pending'));
   function sync(){for(const [el,tool] of [[pencil,'brush'],[eraser,'eraser'],[picker,'picker'],[fill,'fill'],[lasso,'lasso']])el.classList.toggle('selected',painter.tool===tool);size.value=String(painter.size);label.textContent=painter.size.toFixed(1)+' px';color.value=painter.color;opacity.value=String(Math.round(painter.opacity*100));opacityLabel.textContent=Math.round(painter.opacity*100)+'%';undo.disabled=!painter.undoStack.length;redo.disabled=!painter.redoStack.length;history.textContent=`Historial: ${painter.undoStack.length} pasos para deshacer · ${painter.redoStack.length} para rehacer`;}
   function setTool(tool){painter.setTool(tool);sync();}painter.onChange=sync;
   pencil.onclick=()=>setTool('brush');
   eraser.onclick=()=>setTool('eraser');picker.onclick=()=>setTool('picker');fill.onclick=()=>setTool('fill');lasso.onclick=()=>setTool('lasso');undo.onclick=()=>painter.undo();redo.onclick=()=>painter.redo();setTool('brush');
   color.oninput=()=>painter.setColor(color.value);opacity.oninput=()=>painter.setOpacity(+opacity.value/100);size.oninput=()=>painter.setSize(+size.value);clear.onclick=()=>painter.clear();close.onclick=()=>{painter.finishActive(false);window.GLTCanvasProxy?.setMirrorEnabled?.(false);panel.hidden=true;};
   function setSize(v){const value=Math.max(.2,Math.min(300,Math.round(v*5)/5));painter.setSize(value);sync();}
   window.GLTCanvasLab=Object.freeze({isOpen:()=>!!panel&&!panel.hidden,execute(action){if(!panel||panel.hidden)return false;switch(action){case 'brush':setTool('brush');return true;case 'eraser':setTool('eraser');return true;case 'picker':setTool('picker');return true;case 'fill':setTool('fill');return true;case 'lasso':setTool('lasso');return true;case 'undo':return painter.undo();case 'redo':return painter.redo();case 'smaller':setSize(painter.size-.2);return true;case 'larger':setSize(painter.size+.2);return true;case 'rotateLeft':viewportController.rotate(-15);return true;case 'rotateRight':viewportController.rotate(15);return true;case 'resetView':viewportController.reset();return true;case 'pan':return true;case 'size1':case 'size2':case 'size3':case 'size4':case 'size5':setSize([.2,2,6,14,300][Number(action.slice(-1))-1]);return true;default:return false;}},getState:()=>({tool:painter.tool,size:painter.size,opacity:painter.opacity,color:painter.color,undo:painter.undoStack.length,redo:painter.redoStack.length})});
 }
 function mount(){const host=document.getElementById('glt-canvas-module-settings');if(!host||host.querySelector('#glt-open-painter-lab'))return;
   const button=document.createElement('button');button.id='glt-open-painter-lab';button.type='button';button.textContent='Abrir laboratorio de dibujo (local)';button.addEventListener('click',open);host.prepend(button);
 }
 // Desactivar Lienzo (Core: glt:module-visibility) libera el laboratorio completo: listeners del pintor y del
 // viewport, intervalo de vista previa, suscripciones, panel y observador de montaje. Activarlo de nuevo lo reconstruye.
 function teardown(){if(!panel)return;try{painter?.finishActive(false);}catch{}clearInterval(previewTimer);previewTimer=null;for(const off of unsubscribers.splice(0))try{off?.();}catch{}
  painter?.dispose?.();viewportController?.dispose?.();window.GLTCanvasProxy?.setMirrorEnabled?.(false);panel.remove();panel=null;painter=null;viewportController=null;}
 const mountObserver=new MutationObserver(mount);
 function watch(on){moduleOn=on;if(on){mountObserver.observe(document.documentElement,{childList:true,subtree:true});mount();}else{mountObserver.disconnect();teardown();document.getElementById('glt-open-painter-lab')?.remove();}}
 window.GLTCore?.events.addEventListener('glt:open-canvas-settings',()=>{if(moduleOn)mount();});
 window.GLTCore?.events.addEventListener('glt:module-visibility',e=>{if(e.detail?.name==='Lienzo')watch(e.detail.enabled!==false);});
 watch(true);
 try{chrome.storage?.local?.get('glt:module:Lienzo:config',d=>{if(d?.['glt:module:Lienzo:config']?.enabled===false)watch(false);});}catch{}
})();
