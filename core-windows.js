// Core · Gestor central de ventanas flotantes (CORE Window Manager). ÚNICA autoridad de posición, tamaño, arrastre, enfoque, orden,
// minimización, persistencia y colisiones de las ventanas de GLT; los módulos solo piden ventanas y registran regiones protegidas.
// Capa propia en <html> (position:fixed, isolation:isolate): sus ventanas no dependen de los contextos de apilamiento de la página ni
// de un z-index por ventana. Jerarquía (abajo → arriba): página de Gartic → lienzo de GLT (anfitrión fijo, recortado al canvas) →
// capa de ventanas GLT → avisos de Core. Si Gartic abre un diálogo (role=dialog, aria-modal, <dialog open>), la capa se atenúa y deja
// de recibir el puntero hasta que se cierre: nunca queda un diálogo crítico de Gartic detrás de una ventana GLT.
// Colocación automática: fuera de todas las regiones protegidas (lienzo, controles nativos, otras ventanas de GLT); si a tamaño
// completo no cabe, se compacta; si tampoco, se minimiza a una pastilla. Nunca coloca por sí mismo una ventana grande sobre el lienzo.
// Una ventana movida por el usuario se respeta: solo se corrige si queda fuera de la vista o invade un control crítico.
// Tema: solo tokens --glt-* publicados por Core (también los personalizados); cambiar de tema no exige recargar nada.
(()=>{'use strict';const Core=window.GLTCore;if(!Core||Core.windows)return;
 const CLAVE='glt:core:windows',M=8,PASTILLA={w:156,h:34},CAPA_Z='2147483500';
 const T=(t,f)=>`var(--glt-${t},${f})`;
 const CSS=`#glt-capa-ventanas{position:fixed;inset:0;z-index:${CAPA_Z};isolation:isolate;pointer-events:none;contain:layout style}
 #glt-capa-ventanas[data-dialogo]{opacity:.25}#glt-capa-ventanas[data-dialogo] .glt-v{pointer-events:none}
 .glt-v{position:absolute;pointer-events:auto;box-sizing:border-box;display:flex;flex-direction:column;max-height:calc(100vh - ${2*M}px);border:2px solid ${T('edge','#9b83cc')};border-radius:14px;background:${T('bg','#352b60')};color:${T('text','#fff9ed')};box-shadow:0 8px 26px rgba(0,0,0,.35);font:12px/1.35 system-ui,sans-serif;overflow:hidden;touch-action:none}
 .glt-v[data-enfoque]{border-color:${T('accent','#f1b945')}}
 .glt-v-cab{display:flex;align-items:center;gap:6px;padding:5px 6px 5px 10px;background:${T('bar','#513e7d')};cursor:grab;user-select:none;flex:none}
 .glt-v-cab:active{cursor:grabbing}.glt-v-titulo{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700;letter-spacing:.02em;color:${T('accent','#f1b945')}}
 .glt-v-cab button{flex:none;display:grid;place-items:center;width:24px;height:24px;padding:0;border-radius:8px;border:1px solid ${T('edge','#9b83cc')};background:${T('surface','#47376f')};color:${T('text','#fff9ed')};cursor:pointer}
 .glt-v-cuerpo{flex:1 1 auto;min-height:0;overflow:auto}
 .glt-v[data-min]{width:${PASTILLA.w}px!important;height:${PASTILLA.h}px!important;border-radius:${PASTILLA.h/2}px}.glt-v[data-min] .glt-v-cuerpo{display:none}.glt-v[data-min] .glt-v-cab{height:100%;padding:0 4px 0 12px;cursor:pointer}
 .glt-v svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}`;
 const ICONO={minimizar:'<svg viewBox="0 0 16 16"><path d="M3 11h10"/></svg>',restaurar:'<svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" rx="2"/></svg>'};
 let capa=null,persistido={},cargado=false,zSec=1,obsDialogo=null;const ventanas=new Map(),regiones=new Map();
 const leer=()=>new Promise(r=>{try{chrome.storage.local.get(CLAVE,d=>r(d?.[CLAVE]||{}));}catch{r({});}});
 const escribir=()=>{try{chrome.storage.local.set({[CLAVE]:persistido});}catch{}};
 function asegurarCapa(){if(capa?.isConnected)return capa;let s=document.getElementById('glt-capa-ventanas-estilo');if(!s){s=document.createElement('style');s.id='glt-capa-ventanas-estilo';s.textContent=CSS;document.head.append(s);}
  capa=document.createElement('div');capa.id='glt-capa-ventanas';document.documentElement.append(capa);Core.ui.syncTheme?.();vigilarDialogos();return capa;}
 // Diálogos de Gartic (fuera de GLT): la capa se atenúa y no recibe el puntero mientras exista uno.
 function vigilarDialogos(){if(obsDialogo)return;const mirar=()=>{const hay=[...document.querySelectorAll('[role=dialog],[aria-modal=true],dialog[open]')].some(e=>!e.closest('#glt-root,#glt-capa-ventanas,#glt-notices,[id^=glt-]')&&e.getClientRects().length);
   if(capa)hay?capa.setAttribute('data-dialogo',''):capa.removeAttribute('data-dialogo');};obsDialogo=new MutationObserver(mirar);obsDialogo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['open','aria-modal','role','style','class']});mirar();}
 const cruza=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
 const rect=(x,y,w,h)=>({left:x,top:y,right:x+w,bottom:y+h,width:w,height:h});
 // Regiones protegidas: {id, owner, critical, rects()} (los rectángulos pueden cambiar en cada consulta). Core añade las ventanas
 // heredadas de GLT que aún no gestiona (panel de Core, lanzador, Visor, referencias, ajustes y consola de Lienzo) como no críticas.
 const HEREDADAS='#glt-panel,#glt-launcher,#glt-viewer,#glt-reference,#glt-canvas-settings-gear,#glt-canvas-settings-panel,#glt-log-console';
 function todasLasRegiones(excepto){const out=[];for(const r of regiones.values()){let rs=[],crit=r.critical;try{rs=(r.rects()||[]).filter(Boolean);if(typeof crit==='function')crit=!!crit();}catch{crit=false;}for(const x of rs)if(x.width>0&&x.height>0)out.push({id:r.id,critical:!!crit,transitoria:r.transitoria,r:x});}
  for(const e of document.querySelectorAll(HEREDADAS)){if(e.hidden||!e.getClientRects().length)continue;const x=e.getBoundingClientRect();if(x.width>0&&x.height>0)out.push({id:'heredada:'+e.id,critical:false,r:x});}
  for(const v of ventanas.values())if(v!==excepto&&v.el.isConnected){const x=v.el.getBoundingClientRect();out.push({id:'ventana:'+v.id,critical:false,r:x});}return out;}
 const libre=(r,regs,soloCriticas=false)=>r.left>=M-1&&r.top>=M-1&&r.right<=innerWidth-M+1&&r.bottom<=innerHeight-M+1&&!regs.some(g=>(!soloCriticas||g.critical)&&cruza(r,g.r));
 // Busca el primer hueco para (w,h) que no cruce ninguna región (o solo críticas). Candidatos: junto a cada región y en los bordes.
 function hueco(w,h,regs,soloCriticas){const xs=new Set([M,innerWidth-w-M]),ys=new Set([M,innerHeight-h-M]);
  for(const g of regs){xs.add(Math.round(g.r.right+M));xs.add(Math.round(g.r.left-w-M));xs.add(Math.round(g.r.left));ys.add(Math.round(g.r.top));ys.add(Math.round(g.r.bottom+M));ys.add(Math.round(g.r.top-h-M));}
  const X=[...xs].sort((a,b)=>a-b),Y=[...ys].sort((a,b)=>a-b);
  for(const y of Y)for(const x of X){const r=rect(x,y,w,h);if(libre(r,regs,soloCriticas))return r;}return null;}
 // Sin hueco libre: entre los sitios que no tapan nada crítico, el que menos área tapa de las demás regiones (el lienzo, sobre todo).
 function menosSolape(w,h,regs){const xs=new Set([M,innerWidth-w-M]),ys=new Set([M,innerHeight-h-M]);
  for(const g of regs){xs.add(Math.round(g.r.right+M));xs.add(Math.round(g.r.left-w-M));xs.add(Math.round(g.r.left));ys.add(Math.round(g.r.top));ys.add(Math.round(g.r.bottom+M));ys.add(Math.round(g.r.top-h-M));}
  let mejor=null,area=Infinity;for(const y of ys)for(const x of xs){const r=rect(x,y,w,h);if(!libre(r,regs,true))continue;
   const a=regs.reduce((s,g)=>s+Math.max(0,Math.min(r.right,g.r.right)-Math.max(r.left,g.r.left))*Math.max(0,Math.min(r.bottom,g.r.bottom)-Math.max(r.top,g.r.top)),0);if(a<area){area=a;mejor=r;}}
  return mejor;}
 // Tamaño de la ventana en un modo, sin cambiar su estado (alto natural del contenido al ancho de ese modo, limitado a la vista).
 // Se aplican un instante los atributos del modo (el CSS del contenido depende de data-compacto) y se restauran: sin repintado intermedio.
 function medir(v,modo){const e=v.el,cs=e.style,prev=cs.width,c=e.hasAttribute('data-compacto'),m=e.hasAttribute('data-min'),w=modo==='compacto'?v.anchoCompacto:v.ancho,c2=modo==='compacto';
  // Solo se toca lo que difiere del modo medido (sin cambios, sin mutaciones); la medida queda guardada para el vigilante.
  if(prev!==w+'px')cs.width=w+'px';if(c!==c2)e.toggleAttribute('data-compacto',c2);if(m)e.removeAttribute('data-min');const h=Math.min(e.scrollHeight||v.alto,innerHeight-2*M);
  if(cs.width!==prev)cs.width=prev;if(c!==c2)e.toggleAttribute('data-compacto',c);if(m)e.setAttribute('data-min','');(v.medidas||={})[modo]={w,h};return {w,h};}
 // Escribe solo lo que cambia: recolocar en el mismo sitio no produce mutaciones ni trabajo de estilo.
 function aplicar(v,r,modo){const st=v.el.style,pon=(k,x)=>{if(st[k]!==x)st[k]=x;};pon('left',Math.round(r.left)+'px');pon('top',Math.round(r.top)+'px');
  const min=modo==='min';v.el.toggleAttribute('data-min',min);v.minimizado=min;if(!min)pon('width',(modo==='compacto'?v.anchoCompacto:v.ancho)+'px');
  const c=modo==='compacto';if(c!==v.compacto){v.compacto=c;v.el.toggleAttribute('data-compacto',c);try{v.alCompactar?.(c);}catch{}}if(v.el.dataset.modo!==modo)v.el.dataset.modo=modo;
  if(v.btnMin.dataset.estado!==String(min)){v.btnMin.dataset.estado=String(min);v.btnMin.innerHTML=min?ICONO.restaurar:ICONO.minimizar;v.btnMin.title=min?'Restaurar':'Minimizar';}}
 // Colocación. Automática: completo → compacto → pastilla, siempre fuera de las regiones; con todo ocupado, pastilla sin tapar críticos.
 // Manual (el usuario la movió): se respeta; solo se corrige si queda fuera de la vista o cruza un control crítico.
 function colocar(v,{forzar=false}={}){if(!v.el.isConnected)return;const regs=todasLasRegiones(v),p=persistido[v.id]||{};
  if(v.minimizadoUsuario){const r=p.manual&&p.x!=null?rect(p.x,p.y,PASTILLA.w,PASTILLA.h):hueco(PASTILLA.w,PASTILLA.h,regs,false)||menosSolape(PASTILLA.w,PASTILLA.h,regs)||rect(M,M,PASTILLA.w,PASTILLA.h);aplicar(v,ajustar(r,regs)||r,'min');return;}
  // Si no cabe sin tapar un crítico, compacta y, como último recurso, pastilla (la posición manual guardada no se borra).
  if(p.manual&&p.x!=null){const modo=p.compacto?'compacto':'completo',{w,h}=medir(v,modo),q=ajustar(rect(p.x,p.y,w,h),regs);if(q){aplicar(v,q,modo);return;}
   const c=medir(v,'compacto'),qc=hueco(c.w,c.h,regs,true);if(qc){aplicar(v,qc,'compacto');return;}aplicar(v,menosSolape(PASTILLA.w,PASTILLA.h,regs)||rect(M,M,PASTILLA.w,PASTILLA.h),'min');return;}
  for(const modo of ['completo','compacto']){const {w,h}=medir(v,modo),r=hueco(w,h,regs,false);if(r){aplicar(v,r,modo);return;}}
  const r=hueco(PASTILLA.w,PASTILLA.h,regs,false)||menosSolape(PASTILLA.w,PASTILLA.h,regs)||rect(M,M,PASTILLA.w,PASTILLA.h);aplicar(v,r,'min');}
 // Dentro de la vista y fuera de críticos (desplazamiento mínimo al hueco más cercano).
 function ajustar(r,regs){let x=Math.max(M,Math.min(r.left,innerWidth-r.width-M)),y=Math.max(M,Math.min(r.top,innerHeight-r.height-M)),q=rect(x,y,r.width,r.height);
  if(!regs.some(g=>g.critical&&cruza(q,g.r)))return q;let mejor=null,d=Infinity;
  for(const g of regs.filter(g=>g.critical))for(const c of [rect(g.r.right+M,q.top,r.width,r.height),rect(g.r.left-r.width-M,q.top,r.width,r.height),rect(q.left,g.r.bottom+M,r.width,r.height),rect(q.left,g.r.top-r.height-M,r.width,r.height)]){
   if(libre(c,regs,true)){const dd=Math.hypot(c.left-q.left,c.top-q.top);if(dd<d){d=dd;mejor=c;}}}
  return mejor||hueco(r.width,r.height,regs,true);}
 // ¿Cabe ya un modo mejor? Con las medidas guardadas (sin medir ni tocar el DOM); sin medida previa, se intenta una vez.
 function cabeMejor(v,regs){const m=v.medidas?.[v.minimizado?'compacto':'completo'];return !m||!!hueco(m.w,m.h,regs,false);}
 function enfocar(v){v.el.style.zIndex=String(++zSec);for(const o of ventanas.values())o.el.toggleAttribute('data-enfoque',o===v);}
 function guardarPos(v){const r=v.el.getBoundingClientRect();persistido[v.id]={...(persistido[v.id]||{}),x:Math.round(r.left),y:Math.round(r.top),manual:true,compacto:v.compacto,min:v.minimizadoUsuario};escribir();}
 /** Abre (o devuelve) la ventana `id` del módulo `owner`. Se libera con `signal` (aborta → se quita del DOM y del gestor). */
 function abrir({id,owner,title='',ancho=280,anchoCompacto=76,signal,alCompactar=null}={}){if(!/^[a-z0-9][a-z0-9:-]{0,40}$/.test(String(id)))throw Error('Id de ventana inválido');
  if(ventanas.has(id))return ventanas.get(id).api;asegurarCapa();
  const el=document.createElement('section');el.className='glt-v';el.dataset.ventana=id;el.dataset.owner=String(owner||'');el.setAttribute('role','dialog');el.setAttribute('aria-label',title);
  const cab=document.createElement('div');cab.className='glt-v-cab';const tit=document.createElement('span');tit.className='glt-v-titulo';tit.textContent=title;const acc=document.createElement('span');acc.style.display='contents';
  const btnMin=document.createElement('button');btnMin.type='button';btnMin.innerHTML=ICONO.minimizar;btnMin.title='Minimizar';btnMin.setAttribute('aria-label','Minimizar o restaurar');
  const cuerpo=document.createElement('div');cuerpo.className='glt-v-cuerpo';cab.append(tit,acc,btnMin);el.append(cab,cuerpo);capa.append(el);
  const v={id,owner,el,cab,cuerpo,btnMin,ancho,anchoCompacto,alto:200,compacto:false,minimizado:false,minimizadoUsuario:!!persistido[id]?.min,alCompactar};ventanas.set(id,v);
  const ac=new AbortController(),on=(t,ty,fn,o={})=>t.addEventListener(ty,fn,{...o,signal:ac.signal});
  on(el,'pointerdown',()=>enfocar(v),{capture:true});
  // Arrastre desde la cabecera (no desde sus botones). El puntero no llega al lienzo: la ventana está en otra capa.
  let arr=null;on(cab,'pointerdown',e=>{if(e.target.closest('button'))return;const r=el.getBoundingClientRect();arr={dx:e.clientX-r.left,dy:e.clientY-r.top,x0:e.clientX,y0:e.clientY,movido:false};try{cab.setPointerCapture(e.pointerId);}catch{}e.preventDefault();e.stopPropagation();});
  on(cab,'pointermove',e=>{if(!arr)return;if(Math.hypot(e.clientX-arr.x0,e.clientY-arr.y0)>3)arr.movido=true;if(!arr.movido)return;const r=el.getBoundingClientRect();
   el.style.left=Math.max(0,Math.min(innerWidth-40,e.clientX-arr.dx))+'px';el.style.top=Math.max(0,Math.min(innerHeight-24,e.clientY-arr.dy))+'px';e.preventDefault();});
  on(cab,'pointerup',e=>{if(!arr)return;const m=arr.movido;arr=null;if(m){guardarPos(v);colocar(v);}else if(v.minimizado){v.minimizadoUsuario=false;persistido[id]={...(persistido[id]||{}),min:false};escribir();colocar(v);}});
  // Doble clic en la cabecera: vuelve a la colocación automática.
  on(cab,'dblclick',e=>{if(e.target.closest('button'))return;persistido[id]={min:false};v.minimizadoUsuario=false;escribir();colocar(v);});
  on(btnMin,'click',e=>{e.stopPropagation();v.minimizadoUsuario=!v.minimizado;persistido[id]={...(persistido[id]||{}),min:v.minimizadoUsuario};escribir();colocar(v);});
  const cerrar=()=>{ac.abort();el.remove();ventanas.delete(id);if(!ventanas.size){capa?.remove();capa=null;obsDialogo?.disconnect();obsDialogo=null;}};
  if(signal){if(signal.aborted){cerrar();return null;}signal.addEventListener('abort',cerrar,{once:true});}
  enfocar(v);colocar(v);
  v.api=Object.freeze({id,el,body:cuerpo,acciones:acc,get compacto(){return v.compacto},get minimizado(){return v.minimizado},get manual(){return !!persistido[id]?.manual},
   setTitle:t=>{tit.textContent=t;el.setAttribute('aria-label',t);},focus:()=>enfocar(v),minimize:()=>{v.minimizadoUsuario=true;colocar(v);},restore:()=>{v.minimizadoUsuario=false;colocar(v);},
   reposition:()=>colocar(v),resetPosition:()=>{persistido[id]={};escribir();v.minimizadoUsuario=false;colocar(v);},close:cerrar});
  return v.api;}
 /** Registra una región protegida. critical: control que ninguna ventana puede tapar automáticamente. Devuelve la función para quitarla. */
 function proteger(id,{owner='',critical=false,rects,signal,transitoria=false}={}){if(typeof rects!=='function')throw Error('rects() requerido');regiones.set(id,{id,owner,critical:typeof critical==='function'?critical:!!critical,rects,transitoria:!!transitoria});
  // Una región transitoria (avisos) se evita al colocar, pero no desplaza ventanas ya colocadas: ni su alta ni su baja recolocan.
  const off=()=>{if(regiones.get(id)?.rects===rects){regiones.delete(id);if(!transitoria)programar();}};signal?.addEventListener('abort',off,{once:true});if(!transitoria)programar();return off;}
 // Recolocación: al cambiar el tamaño de la ventana y, cada segundo, si alguna ventana automática choca o una manual cruza críticos.
 let plan=0;function programar(){clearTimeout(plan);plan=setTimeout(()=>{for(const v of ventanas.values())colocar(v);},60);}
 addEventListener('resize',programar);
 setInterval(()=>{if(!ventanas.size)return;for(const v of ventanas.values()){if(!v.el.isConnected)continue;const r=v.el.getBoundingClientRect(),regs=todasLasRegiones(v),p=persistido[v.id]||{};
  const fuera=r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight,critica=regs.some(g=>g.critical&&cruza(r,g.r)),choca=!p.manual&&!v.minimizadoUsuario&&regs.some(g=>!g.transitoria&&cruza(r,g.r));
  const mejorable=!p.manual&&!v.minimizadoUsuario&&(v.compacto||v.minimizado)&&cabeMejor(v,regs);if(fuera||critica||choca||mejorable)colocar(v);}},1000);
 leer().then(d=>{persistido=d&&typeof d==='object'?d:{};cargado=true;for(const v of ventanas.values()){v.minimizadoUsuario=!!persistido[v.id]?.min;colocar(v);}});
 Core.windows=Object.freeze({open:abrir,protect:proteger,relayout:programar,
  list:()=>[...ventanas.values()].map(v=>{const r=v.el.getBoundingClientRect();return {id:v.id,owner:v.owner,modo:v.el.dataset.modo,manual:!!persistido[v.id]?.manual,rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],z:Number(v.el.style.zIndex)||0};}),
  regions:()=>todasLasRegiones(null).map(g=>({id:g.id,critical:g.critical,transitoria:!!g.transitoria,rect:[Math.round(g.r.left),Math.round(g.r.top),Math.round(g.r.width),Math.round(g.r.height)]})),get layer(){return capa;}});
})();
