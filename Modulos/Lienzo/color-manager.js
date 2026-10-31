// Selector y administrador de colores de GLT Native Canvas (módulo Lienzo). Tres piezas:
// - GLTColorUI.createWheel: anillo de tono + cuadrado de saturación/valor (HSV), dibujado con degradados del canvas (sin
//   bucles por píxel) y redibujado como mucho una vez por fotograma. Ratón, lápiz y táctil por eventos pointer.
// - Administrador de conjuntos (panel flotante): Gartic (lectura de la paleta nativa), Favoritas, predeterminados y
//   personalizados; crear, renombrar, duplicar, ordenar, eliminar, importar (botón o arrastrar) y exportar. Solo
//   chrome.storage.local ('gltColorSets'): sin servidores, cuentas ni telemetría.
// - Selector flotante junto al puntero, acción 'colorPopup' del sistema de atajos existente (canvas-shortcuts.js).
// Todo vive dentro de la sesión nativa (registerFeature): al desactivar Lienzo se retiran paneles, listeners y la acción.
// El color elegido pasa por GLTNativeExtras.choose (muestra nativa si existe; si no, el motor GLT): el protocolo no cambia.
(()=>{'use strict';
 const NC=window.GLTNativeCanvas,F=window.GLTColorFormats;if(!NC?.registerFeature||!F)return;
 const STORE='gltColorSets',MAX_SETS=200,MAX_FAV=256;
 // Colores de interfaz: SOLO tokens del tema de Core (--glt-*, publicados por GLTCore.ui.syncTheme en :root); el valor de
 // reserva es el del tema por defecto. Los colores de las muestras son datos del usuario y no se tocan.
 const T=(k,d)=>`var(--glt-${k},${d})`,BG=T('bg','#352b60'),SURF=T('surface','#47376f'),BAR=T('bar','#513e7d'),ACC=T('accent','#f1b945'),EDGE=T('edge','#9b83cc'),TXT=T('text','#fff9ed'),MUT=T('muted','#e1d5f5'),CANV=T('canvas','#201a36'),TILE=T('tile','#443664');
 const CSS=`.glt-cw{display:flex;flex-direction:column;align-items:center;gap:5px}.glt-cw canvas{touch-action:none;cursor:crosshair;display:block}
  .glt-cw-row{display:flex;align-items:center;gap:5px;width:100%;justify-content:center}.glt-cw-chip{width:18px;height:18px;border-radius:4px;box-shadow:0 0 0 2px ${TXT};flex:none}
  .glt-cw-hex{width:7.2em;box-sizing:border-box;font:12px monospace;padding:1px 3px;border:1px solid ${EDGE};border-radius:4px;background:${TILE};color:${TXT}}
  .glt-cm-panel,.glt-cm-pop{position:fixed;z-index:2147483646;box-sizing:border-box;background:${BG};color:${TXT};font:12px/1.3 system-ui,sans-serif;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.45);border:1px solid ${EDGE}}
  .glt-cm-panel{width:304px;height:min(560px,calc(100vh - 16px));min-height:min(260px,calc(100vh - 16px));max-height:calc(100vh - 16px);display:flex;flex-direction:column;overflow:hidden}
  .glt-cm-panel *,.glt-cm-pop *{box-sizing:border-box}
  .glt-cm-head{flex:none;display:flex;align-items:center;gap:6px;padding:7px 9px;cursor:move;background:${BAR};border-bottom:1px solid ${EDGE};font-weight:600;touch-action:none}
  .glt-cm-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.glt-cm-count{flex:none;font-weight:400;color:${MUT}}
  .glt-cm-panel button,.glt-cm-pop button,.glt-cm-panel select,.glt-cm-pop select{font:inherit;color:${TXT};background:${SURF};border:1px solid ${EDGE};border-radius:5px;padding:2px 6px;cursor:pointer;min-width:0}
  .glt-cm-panel button:hover,.glt-cm-pop button:hover{background:${BAR}}.glt-cm-panel button:disabled{opacity:.4;cursor:default}
  .glt-cm-panel .glt-cm-sets,.glt-cm-pop .glt-cm-sets{width:100%;background:${TILE}}.glt-cm-bar{flex:none;display:flex;flex-wrap:wrap;gap:4px;padding:6px 9px;border-bottom:1px solid ${EDGE}}.glt-cm-bar.glt-cm-sel{padding-bottom:0;border:0;flex-wrap:nowrap}.glt-cm-panel .glt-cm-sel .glt-cm-sets{flex:1 1 auto;width:auto}
  .glt-cm-scroll{flex:1 1 auto;min-height:60px;overflow-x:hidden;overflow-y:auto;position:relative;margin:6px 9px;border-radius:6px;background:${CANV};overscroll-behavior:contain}
  .glt-cm-space{position:relative;width:100%}.glt-cm-empty{padding:10px;color:${MUT};text-align:center}
  .glt-cm-panel .glt-cm-sw,.glt-cm-pop .glt-cm-sw{position:absolute;width:22px;height:22px;border-radius:4px;border:0;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(127,127,127,.55)}.glt-cm-panel .glt-cm-sw.sel,.glt-cm-pop .glt-cm-sw.sel{box-shadow:0 0 0 2px ${ACC},inset 0 0 0 1px #000}
  .glt-cm-foot{flex:none;display:flex;flex-direction:column;gap:5px;padding:6px 9px 8px;border-top:1px solid ${EDGE};background:${SURF}}
  .glt-cm-foot .glt-cm-bar{padding:0;border:0}.glt-cm-status{min-height:1.3em;max-height:4.2em;overflow:hidden;color:${MUT};white-space:pre-line;font-size:11px}
  .glt-cm-panel.glt-cm-drop{outline:3px dashed ${ACC};outline-offset:-6px}.glt-cm-rename{flex:1;font:inherit;min-width:0;background:${TILE};color:${TXT};border:1px solid ${ACC};border-radius:5px}
  .glt-cm-pop{padding:9px;display:flex;flex-direction:column;gap:6px;width:190px;max-height:calc(100vh - 8px)}.glt-cm-pop .glt-cm-scroll{flex:none;height:96px;margin:0}`;
 const ensureStyle=on=>{let s=document.getElementById('glt-color-manager-style');if(on&&!s){s=document.createElement('style');s.id='glt-color-manager-style';s.textContent=CSS;document.head.append(s);}else if(!on)s?.remove();};
 const el=(tag,props={},kids=[])=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k in e)e[k]=v;else e.setAttribute(k,v);}e.append(...kids);return e;};

 // ---------- Rueda HSV: anillo de tono y cuadrado S/V ----------
 function createWheel({size=120,hsv={h:0,s:1,v:1},onInput=()=>{},onCommit=()=>{},signal}={}){
  const dpr=Math.max(1,Math.min(3,window.devicePixelRatio||1)),N=Math.round(size*dpr),c=N/2,R=c-dpr,ri=R*0.8,half=ri/Math.SQRT2*0.92;
  const cv=el('canvas',{class:'glt-wheel-canvas'});cv.width=cv.height=N;cv.style.width=cv.style.height=size+'px';const g=cv.getContext('2d');
  const chip=el('span',{class:'glt-cw-chip glt-wheel-chip'}),hexIn=el('input',{class:'glt-cw-hex glt-wheel-label',type:'text',maxLength:7,spellcheck:false,title:'Color HEX'});
  const root=el('div',{class:'glt-cw'},[cv,el('div',{class:'glt-cw-row'},[chip,hexIn])]);
  let {h,s,v}=hsv,raf=0,drag=null;
  // Anillo: una sola vez por tamaño (degradado cónico; 0° = derecha, sentido horario, como la rueda anterior).
  const ring=document.createElement('canvas');ring.width=ring.height=N;{const x=ring.getContext('2d'),cg=x.createConicGradient(0,c,c);for(let i=0;i<=12;i++)cg.addColorStop(i/12,`hsl(${i*30},100%,50%)`);
   x.fillStyle=cg;x.beginPath();x.arc(c,c,R,0,Math.PI*2);x.arc(c,c,ri,0,Math.PI*2,true);x.fill('evenodd');}
  const hex=()=>F.hsvToHex(h,s,v);
  const draw=()=>{raf=0;g.clearRect(0,0,N,N);g.drawImage(ring,0,0);const x0=c-half,w=half*2;
   g.fillStyle=`hsl(${h},100%,50%)`;g.fillRect(x0,x0,w,w);let gr=g.createLinearGradient(x0,0,x0+w,0);gr.addColorStop(0,'#fff');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(x0,x0,w,w);
   gr=g.createLinearGradient(0,x0,0,x0+w);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'#000');g.fillStyle=gr;g.fillRect(x0,x0,w,w);
   const a=h*Math.PI/180,rm=(R+ri)/2,mk=(x,y,r)=>{g.lineWidth=2*dpr;g.strokeStyle='#fff';g.beginPath();g.arc(x,y,r,0,7);g.stroke();g.lineWidth=dpr;g.strokeStyle='#000';g.beginPath();g.arc(x,y,r+1.5*dpr,0,7);g.stroke();};
   mk(c+Math.cos(a)*rm,c+Math.sin(a)*rm,(R-ri)/2-dpr);mk(x0+s*w,x0+(1-v)*w,4*dpr);const hx=hex();chip.style.background=hx;if(document.activeElement!==hexIn)hexIn.value=hx;};
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(draw);};
  const local=e=>{const q=cv.getBoundingClientRect();return [(e.clientX-q.left)*N/q.width,(e.clientY-q.top)*N/q.height];};
  const apply=(x,y)=>{if(drag==='ring')h=(Math.atan2(y-c,x-c)*180/Math.PI+360)%360;else{s=Math.min(1,Math.max(0,(x-(c-half))/(2*half)));v=Math.min(1,Math.max(0,1-(y-(c-half))/(2*half)));}schedule();onInput(hex(),{h,s,v});};
  const opt={signal};
  cv.addEventListener('pointerdown',e=>{const [x,y]=local(e),d=Math.hypot(x-c,y-c);drag=d>=ri-3*dpr&&d<=R+4*dpr?'ring':Math.abs(x-c)<=half+5*dpr&&Math.abs(y-c)<=half+5*dpr?'sq':null;
   e.preventDefault();e.stopPropagation();if(!drag)return;try{cv.setPointerCapture(e.pointerId);}catch{}apply(x,y);},opt);
  cv.addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();e.stopPropagation();apply(...local(e));},opt);
  const end=e=>{if(!drag)return;e.stopPropagation();drag=null;onCommit(hex(),{h,s,v});};cv.addEventListener('pointerup',end,opt);cv.addEventListener('pointercancel',end,opt);
  hexIn.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')hexIn.blur();},opt);
  hexIn.addEventListener('change',()=>{const x=F.normHex(hexIn.value);if(!x){hexIn.value=hex();return;}set(x);onCommit(hex(),{h,s,v});},opt);
  // Un HEX sin saturación o sin valor conserva el tono actual (el marcador del anillo no salta a rojo).
  function set(x){if(typeof x==='string'){const q=F.hexToHsv(x);if(!q)return;if(q.s>0&&q.v>0)h=q.h;s=q.s;v=q.v;}else if(x){({h=h,s=s,v=v}=x);}schedule();}
  draw();return {el:root,canvas:cv,set,get hex(){return hex();},get hsv(){return {h,s,v};},destroy(){cancelAnimationFrame(raf);root.remove();}};}

 // ---------- Datos: conjuntos persistentes ----------
 const PRESETS=[
  {id:'p:basic',name:'Básica',colors:['#000000','#404040','#808080','#C0C0C0','#FFFFFF','#7F0000','#FF0000','#FF8000','#FFFF00','#80FF00','#00C000','#008040','#00FFFF','#0080FF','#0000FF','#4000A0','#8000FF','#FF00FF','#FF80C0','#804000','#C08040','#FFE0C0','#004080','#80C0FF']},
  {id:'p:gray',name:'Escala de grises',colors:Array.from({length:11},(_,i)=>F.rgbToHex(255*i/10,255*i/10,255*i/10))},
  {id:'p:skin',name:'Tonos de piel',colors:['#FFE7D6','#FCD9C2','#F5C5A3','#EDB48E','#E0A27A','#C98B62','#B0714B','#8D5A3B','#6E432A','#4F2E1D']},
  {id:'p:pastel',name:'Pastel',colors:['#FFB3BA','#FFDFBA','#FFFFBA','#BAFFC9','#BAE1FF','#D7BAFF','#FFBAF2','#C9C9FF','#B5EAD7','#E2F0CB']},
  {id:'p:pico8',name:'PICO-8',colors:['#000000','#1D2B53','#7E2553','#008751','#AB5236','#5F574F','#C2C3C7','#FFF1E8','#FF004D','#FFA300','#FFEC27','#00E436','#29ADFF','#83769C','#FF77A8','#FFCCAA']},
 ].map(p=>({...p,kind:'preset',colors:p.colors.map(hex=>({hex}))}));
 let data={schema:1,sets:[],favorites:[],active:'gartic'},loaded=false,saveTimer=0;const listeners=new Set();
 const uid=()=>'c:'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
 const cleanColors=a=>(Array.isArray(a)?a:[]).map(c=>({hex:F.normHex(typeof c==='string'?c:c?.hex),...(c?.name?{name:String(c.name).slice(0,80)}:{})})).filter(c=>c.hex).slice(0,F.MAX_COLORS);
 function sanitize(d){return {schema:1,active:typeof d?.active==='string'?d.active:'gartic',favorites:[...new Set((d?.favorites||[]).map(F.normHex).filter(Boolean))].slice(0,MAX_FAV),
  sets:(Array.isArray(d?.sets)?d.sets:[]).filter(s=>s&&typeof s.id==='string').slice(0,MAX_SETS).map(s=>({id:s.id,name:String(s.name||'Conjunto').slice(0,60),kind:'custom',colors:cleanColors(s.colors)}))};}
 const emit=()=>{for(const f of listeners)try{f();}catch{}};
 const save=()=>{clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{chrome.storage.local.set({[STORE]:data});}catch{}},150);emit();};
 // Migración compatible: la primera vez, los colores recientes de GLTNativeExtras pasan a «Mis colores» (sin borrarlos de allí).
 try{chrome.storage.local.get([STORE,'gltNativeExtras'],d=>{if(d?.[STORE])data=sanitize(d[STORE]);else{const rec=cleanColors(d?.gltNativeExtras?.recent);if(rec.length)data.sets.push({id:uid(),name:'Mis colores',kind:'custom',colors:rec});try{chrome.storage.local.set({[STORE]:data});}catch{}}loaded=true;emit();});}catch{loaded=true;}
 const nativeColors=()=>[...document.querySelectorAll('.colors .colorslist:not([data-glt-recent]) .color')].filter(e=>!e.closest('.glt-colors-extra')).map(e=>{const m=String(getComputedStyle(e).backgroundColor).match(/(\d+),\s*(\d+),\s*(\d+)/);return m?{hex:F.rgbToHex(+m[1],+m[2],+m[3])}:null;}).filter(Boolean);
 function allSets(){return [{id:'gartic',name:'Gartic (paleta del juego)',kind:'native',colors:nativeColors()},{id:'fav',name:'★ Favoritas',kind:'fav',colors:data.favorites.map(hex=>({hex}))},...PRESETS,...data.sets];}
 const findSet=id=>allSets().find(s=>s.id===id)||allSets()[0];
 const custom=id=>data.sets.find(s=>s.id===id);
 const ops={
  create(name='Nuevo conjunto',colors=[]){const s={id:uid(),name:String(name).slice(0,60),kind:'custom',colors:cleanColors(colors)};if(data.sets.length>=MAX_SETS)throw new Error('máximo de '+MAX_SETS+' conjuntos');data.sets.push(s);data.active=s.id;save();return s;},
  rename(id,name){const s=custom(id);if(!s||!String(name).trim())return false;s.name=String(name).trim().slice(0,60);save();return true;},
  duplicate(id){const s=findSet(id);return ops.create(s.name+' (copia)',s.colors);},
  move(id,dir){const i=data.sets.findIndex(s=>s.id===id),j=i+dir;if(i<0||j<0||j>=data.sets.length)return false;[data.sets[i],data.sets[j]]=[data.sets[j],data.sets[i]];save();return true;},
  remove(id){const i=data.sets.findIndex(s=>s.id===id);if(i<0)return false;data.sets.splice(i,1);if(data.active===id)data.active='gartic';save();return true;},
  addColor(id,hex){hex=F.normHex(hex);if(!hex)return false;if(id==='fav')return ops.favorite(hex,true);const s=custom(id);if(!s||s.colors.length>=F.MAX_COLORS)return false;s.colors.push({hex});save();return true;},
  removeColor(id,i){if(id==='fav'){data.favorites.splice(i,1);save();return true;}const s=custom(id);if(!s||!s.colors[i])return false;s.colors.splice(i,1);save();return true;},
  favorite(hex,on){hex=F.normHex(hex);if(!hex)return false;const has=data.favorites.includes(hex);if(on===undefined)on=!has;if(on&&!has&&data.favorites.length<MAX_FAV)data.favorites.push(hex);if(!on)data.favorites=data.favorites.filter(x=>x!==hex);save();return on;},
  setActive(id){data.active=id;save();},
  async importFiles(files){const out=[];for(const f of files){try{const r=F.importFile(f.name,new Uint8Array(await f.arrayBuffer()));
    for(const s of r.sets)ops.create(s.name,s.colors);out.push(`${f.name}: ${r.sets.reduce((n,s)=>n+s.colors.length,0)} colores en ${r.sets.length} conjunto(s) · ${F.FORMATS[r.kind].label}${r.status==='fixture'?' (validado con fixtures, sin archivo real)':''}${r.warnings.length?' · '+r.warnings.join('; '):''}`);}
   catch(e){out.push(`${f.name}: no importado (${e.message})`);}}return out;},
  exportText(id,fmt){const s=findSet(id);if(fmt==='all')return {name:'glt-conjuntos.json',type:'application/json',text:F.exportJSON(data.sets)};
   const base=s.name.replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]+/g,'_').trim()||'conjunto';return fmt==='gpl'?{name:base+'.gpl',type:'text/plain',text:F.exportGPL(s)}:fmt==='hex'?{name:base+'.hex',type:'text/plain',text:F.exportHex(s)}:{name:base+'.json',type:'application/json',text:F.exportJSON([s])};},
 };

 // ---------- Sesión: panel, selector flotante y acción del atajo ----------
 let current=null;// {api, panel, pop, last:{x,y}}
 const choose=(api,hex)=>{if(window.GLTNativeExtras?.choose)window.GLTNativeExtras.choose(api,hex);else api.setColor(hex);};
 const activeHex=api=>F.normHex(api.getColor?.()||api.painter?.color||'')||'#000000';
 // Cuadrícula virtualizada: un único contenedor desplazable; solo existen en el DOM las muestras de las filas visibles (más
 // un margen), así que 10, 371 o 4096 colores cuestan lo mismo al desplazarse. Celdas de 22 px con 3 px de separación.
 const CELL=22,GAP=3,PAD=4;
 function virtualGrid(scroll,{signal}){const space=el('div',{class:'glt-cm-space'});scroll.append(space);let items=[],opts={},raf=0;
  const cols=()=>Math.max(1,Math.floor((scroll.clientWidth-2*PAD+GAP)/(CELL+GAP)));
  const draw=()=>{raf=0;space.replaceChildren();if(!items.length){space.style.height='auto';space.append(el('div',{class:'glt-cm-empty',text:opts.empty||'Sin colores'}));return;}
   const c=cols(),rows=Math.ceil(items.length/c),step=CELL+GAP;space.style.height=(rows*step-GAP+2*PAD)+'px';
   const r0=Math.max(0,Math.floor((scroll.scrollTop-PAD)/step)-2),r1=Math.min(rows,Math.ceil((scroll.scrollTop+scroll.clientHeight)/step)+2),now=opts.selHex;
   for(let i=r0*c;i<Math.min(items.length,r1*c);i++){const it=items[i],b=el('button',{class:'glt-cm-sw'+(it.hex===now?' sel':''),type:'button',title:(it.name?it.name+' · ':'')+it.hex+(opts.editable?'\nClic derecho: quitar':'')});
    b.style.background=it.hex;b.style.left=PAD+(i%c)*step+'px';b.style.top=PAD+Math.floor(i/c)*step+'px';b.dataset.hex=it.hex;b.dataset.index=i;space.append(b);}};
  const req=()=>{if(!raf)raf=requestAnimationFrame(draw);};
  scroll.addEventListener('scroll',req,{passive:true,signal});
  space.addEventListener('click',e=>{const b=e.target.closest('.glt-cm-sw');if(!b)return;e.preventDefault();e.stopPropagation();opts.onPick?.(b.dataset.hex);},{signal});
  space.addEventListener('contextmenu',e=>{const b=e.target.closest('.glt-cm-sw');if(!b||!opts.editable)return;e.preventDefault();opts.onRemove?.(Number(b.dataset.index));},{signal});
  const ro=new ResizeObserver(req);ro.observe(scroll);signal?.addEventListener('abort',()=>{ro.disconnect();cancelAnimationFrame(raf);},{once:true});
  return {set(list,o){const reset=o.resetScroll;items=list;opts=o;if(reset)scroll.scrollTop=0;draw();},get rendered(){return space.querySelectorAll('.glt-cm-sw').length;}};}
 function openPanel(){const S=current;if(!S)return false;if(S.panel){closePanel();return true;}const api=S.api,pac=new AbortController(),sig=pac.signal;
  const panel=el('div',{class:'glt-cm-panel',role:'dialog','aria-label':'Conjuntos de colores'}),title=el('span',{class:'glt-cm-title'}),count=el('span',{class:'glt-cm-count'}),close=el('button',{type:'button',text:'✕',title:'Cerrar (Esc)'});
  const head=el('div',{class:'glt-cm-head'},[title,count,close]);
  const sel=el('select',{class:'glt-cm-sets','aria-label':'Conjunto'}),scroll=el('div',{class:'glt-cm-scroll'}),status=el('div',{class:'glt-cm-status',role:'status'}),grid=virtualGrid(scroll,{signal:sig});
  const btn=(text,t,fn)=>{const b=el('button',{type:'button',text,title:t});b.addEventListener('click',e=>{e.preventDefault();try{fn();}catch(err){status.textContent=err.message;}},{signal:sig});return b;};
  const file=el('input',{type:'file',multiple:true,accept:'.aco,.ase,.gpl,.json,.hex,.txt,.cls',hidden:true});
  const fmt=el('select',{'aria-label':'Formato de exportación'},[el('option',{value:'json',text:'JSON'}),el('option',{value:'gpl',text:'GIMP .gpl'}),el('option',{value:'hex',text:'HEX'}),el('option',{value:'all',text:'Todos (JSON)'})]);
  const id=()=>sel.value,isCustom=()=>!!custom(id()),editable=()=>isCustom()||id()==='fav';
  const bNew=btn('Nuevo','Crear un conjunto vacío',()=>ops.create()),bDup=btn('Duplicar','Copia editable del conjunto',()=>ops.duplicate(id())),
   bRen=btn('Renombrar','Cambiar el nombre',()=>{const s=custom(id());if(!s)return;const inp=el('input',{class:'glt-cm-rename',value:s.name,maxLength:60});let done=false;const fin=ok=>{if(done)return;done=true;if(ok)ops.rename(s.id,inp.value);inp.replaceWith(sel);render();};
    inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')fin(true);if(e.key==='Escape')fin(false);});inp.addEventListener('blur',()=>fin(true),{once:true});sel.replaceWith(inp);inp.focus();inp.select();}),
   bUp=btn('↑','Subir el conjunto',()=>ops.move(id(),-1)),bDown=btn('↓','Bajar el conjunto',()=>ops.move(id(),1)),
   bDel=btn('Eliminar','Eliminar el conjunto (pulsa dos veces)',()=>{if(bDel.dataset.armed){ops.remove(id());delete bDel.dataset.armed;bDel.textContent='Eliminar';}else{bDel.dataset.armed='1';bDel.textContent='¿Seguro?';setTimeout(()=>{delete bDel.dataset.armed;bDel.textContent='Eliminar';},2500);}}),
   bAdd=btn('+ Color actual','Añadir el color activo a este conjunto',()=>ops.addColor(id(),activeHex(api))),bFav=btn('★','Marcar o quitar el color activo de Favoritas',()=>{const on=ops.favorite(activeHex(api));status.textContent=on?'Añadido a Favoritas':'Quitado de Favoritas';}),
   bImp=btn('Importar…','Importar .aco, .ase, .gpl, .json, .hex o .cls (también arrastrando aquí)',()=>file.click()),
   bExp=btn('Exportar','Descargar el conjunto en el formato elegido',()=>{const x=ops.exportText(id(),fmt.value),u=URL.createObjectURL(new Blob([x.text],{type:x.type})),a=el('a',{href:u,download:x.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);status.textContent='Exportado: '+x.name;});
  panel.append(head,el('div',{class:'glt-cm-bar glt-cm-sel'},[sel,bUp,bDown]),el('div',{class:'glt-cm-bar'},[bNew,bRen,bDup,bDel]),scroll,
   el('div',{class:'glt-cm-foot'},[el('div',{class:'glt-cm-bar'},[bAdd,bFav]),el('div',{class:'glt-cm-bar'},[bImp,fmt,bExp,file]),status]));
  let shown=null;
  function render(){if(S.panel!==panel)return;const sets=allSets(),act=sets.some(s=>s.id===data.active)?data.active:'gartic';
   sel.replaceChildren(...sets.map(s=>el('option',{value:s.id,text:s.name+' ('+s.colors.length+')'+(s.kind==='preset'||s.kind==='native'?' · solo lectura':'')})));sel.value=act;
   const s=findSet(act);title.textContent=s.name;title.title=s.name;count.textContent=s.colors.length+' colores';
   const opts={selHex:activeHex(api),editable:editable(),onRemove:i=>ops.removeColor(s.id,i),empty:s.kind==='fav'?'Sin favoritas: elige un color y pulsa ★':'Conjunto vacío: «+ Color actual» o importa un archivo'};
   opts.onPick=hex=>{choose(api,hex);setTimeout(()=>{if(S.panel===panel)grid.set(s.colors,{...opts,selHex:activeHex(api)});},60);};
   grid.set(s.colors,{...opts,resetScroll:shown!==s.id});shown=s.id;
   const ci=data.sets.findIndex(x=>x.id===s.id);bRen.disabled=bDel.disabled=!isCustom();bUp.disabled=ci<=0;bDown.disabled=ci<0||ci>=data.sets.length-1;bAdd.disabled=!editable();}
  sel.addEventListener('change',()=>{ops.setActive(sel.value);},{signal:sig});
  file.addEventListener('change',async()=>{const fs=[...file.files];file.value='';status.textContent=(await ops.importFiles(fs)).join('\n');},{signal:sig});
  panel.addEventListener('dragover',e=>{if([...(e.dataTransfer?.types||[])].includes('Files')){e.preventDefault();panel.classList.add('glt-cm-drop');}},{signal:sig});
  panel.addEventListener('dragleave',e=>{if(!panel.contains(e.relatedTarget))panel.classList.remove('glt-cm-drop');},{signal:sig});
  panel.addEventListener('drop',async e=>{e.preventDefault();panel.classList.remove('glt-cm-drop');const fs=[...(e.dataTransfer?.files||[])];if(fs.length)status.textContent=(await ops.importFiles(fs)).join('\n');},{signal:sig});
  panel.addEventListener('keydown',e=>{if(e.key==='Escape')closePanel();e.stopPropagation();},{signal:sig});
  close.addEventListener('click',()=>closePanel(),{signal:sig});
  // Arrastre por la cabecera; la posición se mantiene dentro de la ventana también al redimensionarla.
  const clamp=()=>{const q=panel.getBoundingClientRect();panel.style.left=Math.max(0,Math.min(innerWidth-q.width,q.left))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-q.height,q.top))+'px';};
  let drag=null;head.addEventListener('pointerdown',e=>{if(e.target===close)return;const q=panel.getBoundingClientRect();drag={dx:e.clientX-q.left,dy:e.clientY-q.top};try{head.setPointerCapture(e.pointerId);}catch{}},{signal:sig});
  head.addEventListener('pointermove',e=>{if(!drag)return;panel.style.left=e.clientX-drag.dx+'px';panel.style.top=e.clientY-drag.dy+'px';clamp();},{signal:sig});
  head.addEventListener('pointerup',()=>{drag=null;},{signal:sig});window.addEventListener('resize',clamp,{signal:sig});
  const q=document.querySelector('.colors')?.getBoundingClientRect();panel.style.left=(q?q.right+8:80)+'px';panel.style.top=(q?q.top:80)+'px';
  document.body.append(panel);S.panel=panel;S.panelAc=pac;S.renderPanel=render;clamp();render();return true;}
 function closePanel(){const S=current;if(!S?.panel)return;S.panelAc.abort();S.panel.remove();S.panel=null;S.renderPanel=null;}
 function closePopup(){const S=current;if(!S?.pop)return;S.pop.ac.abort();S.pop.wheel.destroy();S.pop.el.remove();S.pop=null;}
 function openPopup(){const S=current;if(!S)return false;if(S.pop){closePopup();return true;}const api=S.api,ac=new AbortController(),sig=ac.signal;
  const box=el('div',{class:'glt-cm-pop',role:'dialog','aria-label':'Selector de color'}),now=activeHex(api);
  const wheel=createWheel({size:168,hsv:F.hexToHsv(now),signal:sig,onInput:hex=>(api.previewColor||api.setColor)(hex),onCommit:hex=>choose(api,hex)});
  const setSel=el('select',{class:'glt-cm-sets','aria-label':'Conjunto'}),scroll=el('div',{class:'glt-cm-scroll'}),grid=virtualGrid(scroll,{signal:sig});
  const fill=()=>{const sets=allSets().filter(s=>s.colors.length);setSel.replaceChildren(...sets.map(s=>el('option',{value:s.id,text:s.name})));setSel.value=sets.some(s=>s.id===data.active)?data.active:(data.favorites.length?'fav':'gartic');
   grid.set(findSet(setSel.value).colors,{selHex:activeHex(api),onPick:hex=>{choose(api,hex);wheel.set(hex);},resetScroll:true});};
  setSel.addEventListener('change',()=>ops.setActive(setSel.value),{signal:sig});fill();
  box.append(wheel.el,setSel,scroll);document.body.append(box);
  // Junto al puntero (ratón, lápiz o, con una tecla de TourBox, la última posición conocida) y dentro de la ventana.
  const p=S.last||(()=>{const r=api.stage.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})(),bw=box.offsetWidth,bh=box.offsetHeight;
  box.style.left=Math.max(4,Math.min(innerWidth-bw-4,p.x-bw/2))+'px';box.style.top=Math.max(4,Math.min(innerHeight-bh-4,p.y-bh/2))+'px';
  // Pulsar fuera lo cierra; si se pulsa sobre el lienzo, esa pulsación no dibuja.
  document.addEventListener('pointerdown',e=>{if(box.contains(e.target))return;if(api.stage.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();}closePopup();},{capture:true,signal:sig});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopImmediatePropagation();closePopup();}},{capture:true,signal:sig});
  box.addEventListener('keydown',e=>e.stopPropagation(),{signal:sig});
  S.pop={el:box,wheel,ac,fill};return true;}
 const onData=()=>{current?.renderPanel?.();current?.pop?.fill();};listeners.add(onData);
 NC.registerFeature({id:'colorManager',mount(api){
  ensureStyle(true);const ac=new AbortController(),S=current={api,ac,panel:null,pop:null,last:null};
  // Última posición del puntero (ratón o lápiz, también en vuelo) para abrir el selector flotante junto a él.
  document.addEventListener('pointermove',e=>{S.last={x:e.clientX,y:e.clientY};},{capture:true,passive:true,signal:ac.signal});
  api.signal?.addEventListener?.('abort',()=>ac.abort(),{once:true});
  const offAction=NC.registerAction?.('colorPopup',()=>openPopup())||(()=>{});
  return()=>{offAction();closePopup();closePanel();ac.abort();if(current===S)current=null;ensureStyle(false);};}});
 window.GLTColorUI=Object.freeze({createWheel});
 window.GLTColorManager=Object.freeze({openPanel:()=>openPanel(),closePanel:()=>closePanel(),openPopup:()=>openPopup(),closePopup,get loaded(){return loaded;},sets:()=>allSets().map(s=>({id:s.id,name:s.name,kind:s.kind,colors:s.colors.map(c=>({...c}))})),
  get data(){return JSON.parse(JSON.stringify(data));},...Object.fromEntries(Object.entries(ops).map(([k,f])=>[k,(...a)=>f(...a)]))});
})();
