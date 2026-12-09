// Copiada de exp/glt-capas-fidelidad-revision (d6ca7bc, batería de Codex de EXP13) para ejecutarla con el formato de EXP18.
// Independiente del planificador: oráculos por contenido y ráster, solo Gartic simulado.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {arnes} from './capas-envio-comun.mjs';

const args=process.argv.slice(2);
const opt=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
const caso=opt('--caso');
if(!/^F[1-9]$/.test(caso||''))throw Error('Usa --caso F1..F9 [--glt CARPETA] [--out ARCHIVO]');
for(const k of ['--caso','--glt','--out'])if(args.includes(k)&&(!opt(k)||opt(k).startsWith('--')))throw Error('Falta valor de '+k);
if(!args.includes('--out'))process.argv.push('--out',path.join(os.tmpdir(),`capas-fidelidad-adversaria-${caso}-${process.pid}.json`));
const output=process.argv[process.argv.indexOf('--out')+1],inicio=Date.now();
let h,desarmar,fallo=false;
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const fnv=s=>{let hi=0xcbf29ce4,lo=0x84222325;for(let i=0;i<s.length;i++){lo=(lo^s.charCodeAt(i))>>>0;const pl=lo*0x1b3,ph=hi*0x1b3+Math.floor(pl/4294967296)+((lo<<8)>>>0);lo=pl>>>0;hi=ph>>>0;}return hi.toString(16).padStart(8,'0')+lo.toString(16).padStart(8,'0');};
const normal=v=>[v[0],0,...v.slice(2)],firma=v=>JSON.stringify(normal(v));
const igual=(a,b)=>JSON.stringify(a.map(normal))===JSON.stringify(b.map(normal));
const contenido=p=>p.documento.capas.map(c=>({id:c.id,nombre:c.nombre,visible:c.visible,opacidad:c.opacidad,bloqueada:c.bloqueada,
 historial:c.historial.map(e=>({local:e.local,v:e.v&&normal(e.v),vaciar:e.vaciar})),rehacer:c.rehacer.map(e=>({local:e.local,v:e.v&&normal(e.v)}))}));
const efectivo=c=>c.historial.slice(c.historial.map(e=>!!e.vaciar).lastIndexOf(true)+1).filter(e=>e.v).map(e=>e.v);
const pincel=(col,x,y,w=14,dx=70,dy=17)=>[1,0,[col,w,10],x,y,dx,dy];
function sintetico(){
 let sec=0;
 const capa=(nombre,ops,visible=true)=>({id:'c'+(++sec),nombre,visible,bloqueada:false,opacidad:1,estado:'editable',historial:ops.map(v=>({local:'o'+(++sec),publicada:false,v})),rehacer:[]});
 // 25 borradores desactivan la búsqueda de predictores: F4 puede exigir subsecuencia literal.
 const borradores=Array.from({length:25},(_,i)=>[2,0,9,i<3?115+i*18:500+i*9,i<3?113+i*4:400,5,3]);
 const inferior=capa('Inferior',[pincel('#1848A0',90,110,36),pincel('#28A060',120,125,21)]);
 const media=capa('Media',[pincel('#E06020',98,113,24),pincel('#A02080',110,127,13)]);
 const superior=capa('Superior',[pincel('#E0C040',105,116,18),...borradores]);
 const ocultas=Array.from({length:320},(_,i)=>pincel('#'+(0x710000+i*29).toString(16).padStart(6,'0').toUpperCase(),800+i%40*12,30+Math.floor(i/40)*14,2,3,1));
 const oculta=capa('Oculta adversaria',caso==='F2'?[[2,0,180,90,110,100,20]]:ocultas,false);
 const capas=[oculta,inferior,media,superior];
 if(caso==='F1')capas.push(capa('Oculta superior',ocultas.map(v=>pincel(v[2][0],v[3],v[4]+200,2,4,1)),false));
 if(caso==='F2'){capas.shift();capas.push(oculta);}
 if(caso==='F8')for(let i=0;i<1500;i++)superior.historial.push({local:'o'+(++sec),publicada:false,v:pincel('#'+(0x102030+i*97).toString(16).padStart(6,'0').toUpperCase(),300+i%75*15,20+Math.floor(i/75)*25,2,2,0)});
 const documento={schema:'glt-capas-nucleo-v1',turno:0,activa:superior.id,sec,capas,fondo:[],heredado:[]};
 const libro={schema:'glt-libro-capas-v1',turno:0,sigRef:7000000,planes:[],ops:[],anomalias:[],huellas:[]};
 const c={formato:1,turno:0,guardado:1700000000000,documento,libro,sigRef:7000000};
 return {schema:'glt-capas-proyecto-v1',...c,integridad:fnv(canon(c))};
}
// Límite de proceso incluso si CDP o el arranque dejan de responder. El informe parcial no es éxito.
const watchdog=setTimeout(()=>{
 const datos={caso,ok:0,total:1,rows:[{name:'presupuesto global < 5 min',ok:false}],evid:h?.evid,ms:Date.now()-inicio};
 try{fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(datos,null,2));}catch{}
 try{h?.page.close();h?.game.close();h?.chrome.close();}catch{}
 setTimeout(()=>process.exit(2),500);
},290000);

// Se ejecuta en el mundo aislado; no llama al planificador ni reutiliza sus métricas.
function raster(album,plan,base,capas){
 const W=1516,H=848,canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;};
 const papel=()=>{const c=canvas(),x=c.getContext('2d');x.fillStyle='#FFFFFF';x.fillRect(0,0,W,H);return c;};
 const leer=c=>{const l=canvas(),x=l.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);return x.getImageData(0,0,W,H).data;};
 const plano=ops=>{const c=papel();window.GLTTurnRender.draw(c.getContext('2d'),ops,false);return leer(c);};
 const ops=c=>c.historial.slice(c.historial.map(e=>!!e.vaciar).lastIndexOf(true)+1).filter(e=>e.v).map(e=>e.v);
 const local=sinB=>{const c=papel(),x=c.getContext('2d');for(const l of capas.filter(l=>l.visible)){const t=canvas();window.GLTTurnRender.draw(t.getContext('2d'),ops(l).filter(v=>!sinB||v[0]!==2),true);x.globalAlpha=l.opacidad;x.drawImage(t,0,0);}return leer(c);};
 const A=plano(album),P=plano(plan),B=plano(base),T=local(false),S=local(true);
 const N=plano(capas.filter(c=>c.visible).flatMap(ops).filter(v=>v[0]!==2));
 // Zona independiente: cambios del borrador en la vista, más cambios introducidos por predictores.
 const F=plano(base.filter(v=>v[0]!==6)),r={albumPlan:[0,0,0,0],albumBase:[0,0,0,0],zona:0,dentroPx:0,fueraPx:0,totalPx:W*H};
 for(let i=0;i<A.length;i+=4){let zona=false,dentro=false,fuera=false;for(let k=0;k<4;k++){
  if(A[i+k]!==P[i+k])r.albumPlan[k]++;if(A[i+k]!==B[i+k])r.albumBase[k]++;
  zona ||= T[i+k]!==S[i+k]||F[i+k]!==N[i+k];dentro ||= A[i+k]!==T[i+k];fuera ||= A[i+k]!==N[i+k];
 }if(zona){r.zona++;if(dentro)r.dentroPx++;}else if(fuera)r.fueraPx++;}return r;
}

try{
 h=await arnes('capas-fidelidad-adversaria-'+caso,{presupuestoMs:280000});
 const {I,page,until,boton,sync,tramas,lista,proyecto,evid,game}=h;
 evid.caso=caso;evid.fixture='sintética determinista; sin archivos externos';
 const check=(n,ok,e={})=>{h.check(n,ok,e);if(!ok)fallo=true;};
 const exigir=(n,ok,e={})=>{check(n,ok,e);if(!ok)throw Error(n);};
 const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>!b.disabled&&(new RegExp(${JSON.stringify(re)}).test(b.textContent)||new RegExp(${JSON.stringify(re)}).test(b.title)))`);
 const click=async re=>{await until(()=>hay(re),10000);exigir('pulsación '+re,await boton(re));};
 const fila=async(id,title)=>exigir('pulsación '+title+' '+id,await I(`(()=>{const f=[...document.querySelectorAll('#glt-capas .glt-capas-fila')].find(f=>f.dataset.capa===${JSON.stringify(id)});if(!f)return false;const b=[...f.querySelectorAll('button')].find(b=>b.title===${JSON.stringify(title)});if(b&&!b.disabled){b.click();return true;}if(${JSON.stringify(title)}==='Activar'){f.click();return true;}return false;})()`));
 const comp=()=>I('window.GLTCapas.composicion');
 const listo=()=>until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},80000);
 const reloj=()=>page.main("(()=>{document.getElementById('gartic-time-sim')?.remove();const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 const restaurar=async(re='^Restaurar borrador guardado$')=>{await click(re);await click('Sustituir el actual');};
 // EXP18: el borrador se guarda como texto JSON (versiones anteriores, como objeto): se lee en las dos formas.
const storage=()=>I("new Promise(r=>chrome.storage.local.get(['gltCapas:borrador','gltCapas:borrador-anterior'],d=>{for(const k of Object.keys(d))if(typeof d[k]==='string')d[k]=JSON.parse(d[k]);r(d);}))");
 const guardado=async esperado=>until(async()=>{const d=await storage();return d['gltCapas:borrador']&&canon(contenido(d['gltCapas:borrador']))===canon(contenido(esperado));},12000);
 const recargar=async()=>{
  const draw=lista(f0),r=h.round();await page.cdp.send('Page.reload',{});
  await until(async()=>{try{return await page.main('!!window.__draw');}catch{return false;}},10000);
  await page.main(`window.__draw('/es/draw?${r+1}')`);await reloj();
  await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);
  // Barrera de recuperación del producto: reloj real de página, sin falsificarlo.
  await until(()=>I('performance.now()>2100'),10000);
  h.estado({screen:5,turnNum:r,draw,configs:{speed:7},elapsedTime:0});
  await until(()=>I("window.GLTNativeCanvas?.state==='ACTIVE'&&!!window.GLTCapas?.proyecto"),15000);
 };
 const diagnostico=async()=>{
  await I("(()=>{window.__fidDiag=null;window.__fidURL=URL.createObjectURL;URL.createObjectURL=function(b){b.text().then(t=>{try{window.__fidDiag={valor:JSON.parse(t)}}catch(e){window.__fidDiag={error:String(e)}}});return window.__fidURL.call(URL,b);};return true})()");
  try{await click('^Exportar diagnóstico de composición$');await until(()=>I('!!window.__fidDiag'),5000);const d=await I('window.__fidDiag');exigir('diagnóstico JSON válido',!d.error,d);return d.valor;}
  finally{await I('URL.createObjectURL=window.__fidURL;true');}
 };
 const capturar=async()=>{await listo();const d=await diagnostico();
 // (Coordinador) El diagnóstico solo trae planBase si actuó el optimizador (plan base > 400); si no, el plan base ES el plan.
 if(d?.calculo&&!d.calculo.planBase&&!d.calculo.optimizacion&&Array.isArray(d.calculo.plan))d.calculo.planBase=d.calculo.plan;
 exigir('planes exportados no vacíos',d.calculo?.plan?.length>0&&d.calculo?.planBase?.length>0);evid.diagnosticos??=[];evid.diagnosticos.push(d);return d.calculo;};
 const p=sintetico();evid.proyectoInicial=p;let esperado=p,f0=0;
 const sembrar=()=>I(`new Promise((r,j)=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(p)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:true}},()=>chrome.runtime.lastError?j(Error(chrome.runtime.lastError.message)):r(true)))`);
 await sembrar();await h.turno({extra:{configs:{speed:7}}});await sembrar();await h.turno({extra:{configs:{speed:7}}});await reloj();await restaurar();
 exigir('restauración íntegra por contenido',canon(contenido(await proyecto()))===canon(contenido(p)));
 await guardado(await proyecto());let calculo=await capturar(),plan=calculo.plan,base=calculo.planBase;
 f0=tramas().length;exigir('ninguna publicación sin orden',f0===0,{f0});
 const excluidas=p.documento.capas.filter(c=>!c.visible).flatMap(efectivo);
 const excluir=L=>{const firmas=new Set(excluidas.map(firma));check('ninguna operación oculta por contenido',!L.some(v=>firmas.has(firma(v))),{ocultas:firmas.size,examinadas:L.length});};
 const integridad=completo=>{const L=lista(f0),T=tramas().slice(f0),ids=L.map(v=>v[1]);
  check(completo?'servidor = plan completo':'servidor = prefijo exacto',L.length>0&&L.length<=plan.length&&(!completo||L.length===plan.length)&&igual(L,plan.slice(0,L.length)),{recibidas:L.length,plan:plan.length});
  check('sin duplicados, omisiones intermedias ni reescrituras',T.length===L.length&&T.every(t=>t.p.d===1)&&new Set(ids).size===ids.length&&ids.every((v,i)=>!i||v>ids[i-1]),{tramas:T.length,lista:L.length,saltosDeId:ids.flatMap((v,i)=>i&&v!==ids[i-1]+1?[[i,ids[i-1],v]]:[])});
  // (Coordinador) Tras una recarga los ids nuevos se toman por encima de los del servidor (EXP9 R6): crecientes, no necesariamente consecutivos.
  excluir(L);evid.recibido=L;evid.tramas=T;return L;
 };
 const rgba=async(L,soloPlan=false)=>{const r=await I(`(${raster.toString()})(${JSON.stringify(L)},${JSON.stringify(plan)},${JSON.stringify(base)},${JSON.stringify(esperado.documento.capas)})`);evid.rgba={...r,soloPlan};
  check(soloPlan?'RGBA completo: plan = plan base (envío parcial)':'RGBA completo: álbum = plan = plan base',r.totalPx===1516*848&&r.albumPlan.every(n=>n===0)&&r.albumBase.every(n=>n===0),r);
  if(caso==='F5'){check('zona no vacía y exacta frente a vista por capas',r.zona>0&&r.dentroPx===0,r);check('fuera de zona igual a publicación normal',r.fueraPx===0,r);}
 };
 const terminar=()=>until(async()=>(await sync())?.estado==='verificacion',Math.max(1000,270000-(Date.now()-inicio)));
 const iniciar=async()=>{await until(async()=>(await sync())?.capacidad?.ok===true&&(await sync()).temporal==='ILIMITADO_CONFIRMADO',15000);await click('^Enviar ahora$');};
 const quieto=async()=>{const n=tramas().length,t=await I('performance.now()');await until(async()=>{if(tramas().length!==n)exigir('no salen tramas sin orden',false,{antes:n,ahora:tramas().length});return await I('performance.now()')>=t+2200;},5000);check('ventana sin tramas no solicitadas',tramas().length===n,{n,ventanaMs:2200});};
 const corte=n=>{const push=game.inbound.push;let count=0,cortado=false;
  game.inbound.push=function(...frames){for(const f of frames){let a;try{a=JSON.parse(f.t.slice(2));}catch{push.call(this,f);continue;}if(cortado&&a[1]===7)continue;push.call(this,f);if(a[1]===7&&Number.isInteger(a[2]?.d)&&++count===n){cortado=true;evid.corte={n,recibidas:tramas().length-f0,at:Date.now()};for(const s of game.conns)s.destroy();}}return this.length;};
  desarmar=()=>{game.inbound.push=push;};
 };

 if(caso==='F1')exigir('dos capas ocultas, >=300 trazos cada una',p.documento.capas.filter(c=>!c.visible).every(c=>efectivo(c).length>=300));
 if(caso==='F2'){
  const id=p.documento.capas.find(c=>!c.visible).id;await fila(id,'Activar');await click('^Eliminar capa$');await click('^Pulsa otra vez para eliminar$');
  await until(async()=>!(await proyecto()).documento.capas.some(c=>c.id===id));
  esperado=await proyecto();const nuevo=await capturar();check('plan idéntico sin capa oculta borradora',igual(plan,nuevo.plan)&&igual(base,nuevo.planBase));
  plan=nuevo.plan;base=nuevo.planBase;
 }
 if(caso==='F3'||caso==='F4'){
  const anterior=(await comp()).instantanea,prev=plan;
  const objetivo=p.documento.capas.find(c=>c.nombre==='Media');
  if(caso==='F3'){await fila(objetivo.id,'Mostrar u ocultar');excluidas.push(...efectivo(objetivo));}
  else{await fila(objetivo.id,'Activar');await click('^Bajar$');}
  await until(async()=>(await comp()).instantanea!==anterior,10000);const nuevo=await capturar();
  check('edición invalida instantánea y plan anterior',nuevo.snapshot!==anterior&&!igual(prev,nuevo.plan)&&tramas().length===f0,{anterior,nueva:nuevo.snapshot});
  esperado=await proyecto();plan=nuevo.plan;base=nuevo.planBase;
  if(caso==='F4'){const fuente=esperado.documento.capas.filter(c=>c.visible).flatMap(efectivo).filter(v=>v[0]===1).map(firma);let i=0;const brushes=plan.filter(v=>v[0]===1);for(const v of brushes){while(i<fuente.length&&fuente[i]!==firma(v))i++;if(i<fuente.length)i++;else{i=Infinity;break;}}
   check('pinceles del plan son subsecuencia del NUEVO orden',brushes.length>0&&i<=fuente.length,{orden:esperado.documento.capas.map(c=>c.id),pinceles:brushes.length});}
 }
 if(caso==='F7'){
  await guardado(await proyecto());await recargar();await until(()=>hay('^Restaurar borrador guardado$'),15000);
  await I("if(!window.__envT){window.__envT=true;window.GLTNativeCanvas.registerFeature({id:'envio-test',mount(a){window.__a=a;return null;}});}true");
  await until(()=>I('!!window.__a?.activePainter'),5000);await h.trazos(1,{col:'#123456'});
  await until(async()=>(await proyecto()).documento.capas.reduce((n,c)=>n+c.historial.length,0)===1,5000);
  const nuevo=await proyecto();await guardado(nuevo);await recargar();await restaurar('^Restaurar borrador anterior$');
  await until(async()=>canon(contenido(await proyecto()))===canon(contenido(p)),10000);
  await until(async()=>{const s=await storage();return s['gltCapas:borrador-anterior']&&canon(contenido(s['gltCapas:borrador-anterior']))===canon(contenido(nuevo));},12000);
  check('original íntegro y dibujo nuevo conservado como anterior',true,{nuevo:contenido(nuevo)});await listo();await quieto();check('F7 no publica',tramas().length===f0);
 }else if(caso==='F6'||caso==='F9'){
  const indices=plan.map((v,i)=>v[0]===6?i:-1).filter(i=>i>=0);exigir('fase de parches real, con resto pendiente',indices.length>=3&&plan.slice(0,indices[1]).some(v=>v[0]===1),{parches:indices.length});
  corte(indices[1]+1);await iniciar();await until(()=>!!evid.corte,90000);desarmar();desarmar=null;
  await until(async()=>(await sync())?.estado==='pausado',15000);integridad(false);
  exigir('corte tras pinceles y dos parches',lista(f0).filter(v=>v[0]===6).length===2&&lista(f0).length<plan.length,evid.corte);
  await guardado(await proyecto());
  await until(async()=>{const s=await storage(),lb=s['gltCapas:borrador']?.libro;return lb?.composiciones?.some(c=>igual(c.items,plan))&&lb.planes.some(p=>p.cerrado||p.enCurso);},12000);
  await recargar();await restaurar();await until(()=>hay('^Comprobar y reanudar$'),15000);await quieto();
  if(caso==='F9'){
   const id=p.documento.capas.find(c=>!c.visible).id,antes=(await comp()).instantanea;await fila(id,'Mostrar u ocultar');esperado=await proyecto();
   await until(async()=>(await comp()).instantanea!==antes,10000);const n=tramas().length;await click('^Comprobar y reanudar$');
   await until(async()=>/proyecto cambió.*plan anterior no se continúa/i.test((await sync())?.motivo||''),15000);await quieto();
   check('rechazo explícito del plan congelado sin nuevas tramas',tramas().length===n,{estado:await sync(),antes,nueva:(await comp()).instantanea});integridad(false);
  }else{await click('^Comprobar y reanudar$');await terminar();await rgba(integridad(true));}
 }else if(caso==='F8'){
  exigir('plan real >1190, no solo historial grande',plan.length>1190,{plan:plan.length,acciones:p.documento.sec});
  const lotes=new Set();await iniciar();await until(async()=>{const s=await sync(),m=/lote (\d+)\/(\d+)/.exec(s?.motivo||'');if(m)lotes.add(m[1]+'/'+m[2]);return s?.estado==='verificacion'||tramas().length-f0>=Math.floor(plan.length/2)||Date.now()-inicio>225000;},230000);
  const completo=(await sync()).estado==='verificacion';if(!completo){await click('^Detener envío$');await until(async()=>(await sync()).estado==='pausado',15000);await quieto();}
  const L=integridad(completo);check('publicación por varios lotes observados',lotes.size>=2,{lotes:[...lotes],completo});
  if(completo)await rgba(L);else{check('parada a mitad deja resto pendiente',L.length>=100&&L.length<plan.length,{publicadas:L.length,total:plan.length});
   // El álbum parcial se compara con su prefijo; la equivalencia del plan completo con base sigue siendo exigible.
   await rgba(plan,true);const r=await I(`(${raster.toString()})(${JSON.stringify(L)},${JSON.stringify(plan.slice(0,L.length))},${JSON.stringify(plan.slice(0,L.length))},${JSON.stringify(esperado.documento.capas)})`);
   check('RGBA del álbum parcial = prefijo',r.albumPlan.every(n=>n===0),r);}
 }else{await iniciar();await terminar();await rgba(integridad(true));}
 const final=await proyecto();evid.proyectoFinal=final;
 check('proyecto editable conservado íntegro',canon(contenido(final))===canon(contenido(esperado))&&final.documento.capas.every(c=>c.estado==='editable'),{capas:final.documento.capas.map(c=>({id:c.id,estado:c.estado,acciones:c.historial.length}))});
 excluir(plan);excluir(base);if(caso==='F7')excluir(lista(f0));
}catch(e){fallo=true;if(h){h.check('ejecución incompleta',false,{caso,error:String(e?.stack||e)});try{h.evid.ultimoEstado=await h.sync();h.evid.ultimaComposicion=await h.I('window.GLTCapas.composicion');}catch{}}else console.error(e);}
finally{
 desarmar?.();
 if(h){h.check('invariante final: cero tramas Listo (15)',h.listos().length===0,{cantidad:h.listos().length});await h.fin();}
 else{fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({caso,ok:0,total:1,error:'El arnés no pudo arrancar',ms:Date.now()-inicio},null,2));}
 clearTimeout(watchdog);process.exit(fallo||!h?1:process.exitCode||0);
}
