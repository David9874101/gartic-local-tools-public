// Capas · ILUSTRACIÓN DE PRUEBA · generador del guion de dibujo (puro, sin navegador ni red).
// A partir de la referencia reducida a la escala del lienzo (píxeles RGB) produce un GUION de acciones de usuario para el panel de Capas:
// crear y renombrar capas, activar, dibujar con pincel, borrar, deshacer y rehacer, reordenar, bloquear y ocultar. Lo ejecuta
// capas-ilustracion.mjs en la extensión real con eventos de puntero (como una tableta). Implementación propia: la referencia solo aporta
// la pose, las manchas de color y la línea; los trazos se generan aquí.
//   Boceto (guía; al final se bloquea y se oculta) · Color base (piel, pelo, rojo, azul, claro) · Sombras · Brillos · Línea · Correcciones
// Trazos: cada mancha se rellena con un pincel grueso en zigzag (un trazo por tramo conexo de filas); la línea sigue el centro de las
// manchas oscuras. Borrados: los propios de afinar (color que se sale, sombra que invade otra zona, brillo excesivo, líneas equivocadas).
const hex=c=>'#'+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('').toUpperCase();
// Paleta medida en la referencia (k-medias) y su papel. grupo: mancha de color base; nivel: base, sombra o brillo; línea aparte.
export const PALETA=[
 {c:[233,213,194],grupo:'piel',nivel:'base'},{c:[196,171,156],grupo:'piel',nivel:'sombra'},
 {c:[174,126,187],grupo:'pelo',nivel:'base'},{c:[144,116,121],grupo:'pelo',nivel:'sombra'},
 {c:[161,42,42],grupo:'rojo',nivel:'base'},{c:[195,54,47],grupo:'rojo',nivel:'brillo'},{c:[134,34,34],grupo:'rojo',nivel:'base'},{c:[99,22,23],grupo:'rojo',nivel:'sombra'},{c:[52,8,10],grupo:'rojo',nivel:'sombra2'},
 {c:[81,81,132],grupo:'azul',nivel:'base'},{c:[96,98,150],grupo:'azul',nivel:'brillo'},{c:[63,63,116],grupo:'azul',nivel:'base'},{c:[35,36,74],grupo:'azul',nivel:'sombra'},
 {c:[234,229,226],grupo:'claro',nivel:'base'},
 {c:[15,14,25],grupo:'linea',nivel:'linea'},{c:[100,78,81],grupo:'linea',nivel:'linea'}];
export const COLOR={piel:'#E9D5C2',pelo:'#AE7EBB',rojo:'#A12A2A',azul:'#515184',claro:'#EAE5E2',
 'piel:sombra':'#C4AB9C','pelo:sombra':'#8A5C9E','rojo:sombra':'#631617','rojo:sombra2':'#34080A','azul:sombra':'#23244A',
 'rojo:brillo':'#C3362F','azul:brillo':'#6062A0','pelo:brillo':'#D9A8E4',linea:'#1A1820',boceto:'#8E99A8',correccion:'#1A1820'};
// Clasifica cada píxel: -1 fondo, o índice de PALETA.
export function clasificar({w,h,rgb}){const n=w*h,cl=new Int8Array(n).fill(-1);
 for(let i=0;i<n;i++){const R=rgb[i*3],G=rgb[i*3+1],B=rgb[i*3+2];if(R>236&&G>236&&B>236)continue;let bk=0,bd=1e9;for(let k=0;k<PALETA.length;k++){const c=PALETA[k].c,d=(R-c[0])**2+(G-c[1])**2+(B-c[2])**2;if(d<bd){bd=d;bk=k;}}cl[i]=bk;}
 return cl;}
const mascara=(w,h,f)=>{const m=new Uint8Array(w*h);for(let i=0;i<w*h;i++)if(f(i))m[i]=1;return m;};
// Filtro de mayoría 3×3 (quita motas) y dilatación.
const mayoria=(m,w,h,min=5)=>{const o=new Uint8Array(w*h);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let s=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)s+=m[(y+dy)*w+x+dx];if(s>=min)o[y*w+x]=1;}return o;};
// La línea no deja huecos en el color: cada píxel de línea toma el grupo de color más cercano (hasta «radio» px).
function repartirLinea(cl,w,h,radio=4){const g=new Array(w*h).fill(null);for(let i=0;i<w*h;i++)if(cl[i]>=0&&PALETA[cl[i]].grupo!=='linea')g[i]=PALETA[cl[i]].grupo;
 let cur=g;for(let r=0;r<radio;r++){const nx=cur.slice();for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(cur[i]||cl[i]<0)continue;const cnt={};for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;const v=cur[yy*w+xx];if(v)cnt[v]=(cnt[v]||0)+1;}const b=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];if(b)nx[i]=b[0];}cur=nx;}
 return cur;}
// Relleno en zigzag de una máscara con un pincel de grosor S: filas cada «paso»; los tramos de filas consecutivas que se solapan forman
// una cadena (un trazo). Devuelve listas de puntos en coordenadas de la máscara.
function cadenas(m,w,h,{S,paso,minTramo=2,linea=false,encoge=null}){const r=encoge??Math.max(0,Math.floor(S/2)-1),filas=[];
 for(let y=Math.floor(paso/2);y<h;y+=paso){const runs=[];let x=0;while(x<w){if(!m[y*w+x]){x++;continue;}let a=x;while(x<w&&m[y*w+x])x++;let b=x-1;if(b-a+1<minTramo)continue;a+=r;b-=r;if(b<a){const c=Math.round((a+b)/2);a=b=c;}runs.push({a,b,y});}filas.push(runs);}
 const abiertas=[],hechas=[];
 for(const runs of filas){const usadas=new Set(),sig=[];
  for(const run of runs){let best=null,bo=-1;for(const ch of abiertas){if(usadas.has(ch))continue;const u=ch.at(-1),o=Math.min(u.b,run.b)-Math.max(u.a,run.a);if(o>=-2&&o>bo){bo=o;best=ch;}}
   if(best){usadas.add(best);best.push(run);sig.push(best);}else{const ch=[run];sig.push(ch);}}
  for(const ch of abiertas)if(!usadas.has(ch))hechas.push(ch);abiertas.length=0;abiertas.push(...sig);}
 hechas.push(...abiertas);
 return hechas.map(ch=>{const pts=[];let dir=1;for(const u of ch){if(linea&&u.b-u.a<=6){pts.push([Math.round((u.a+u.b)/2),u.y]);continue;}
   // continuidad: se entra por el extremo más cercano al punto anterior
   if(pts.length){const p=pts.at(-1);dir=Math.abs(p[0]-u.a)<=Math.abs(p[0]-u.b)?1:-1;}
   const fila=[];if(u.a===u.b)fila.push([u.a,u.y]);else{const n=Math.max(1,Math.round((u.b-u.a)/14));for(let k=0;k<=n;k++)fila.push([Math.round(u.a+(u.b-u.a)*k/n),u.y]);}
   if(dir<0)fila.reverse();pts.push(...fila);dir=-dir;}
  let largo=0;for(let i=1;i<pts.length;i++)largo+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);return {pts,largo,filas:ch.length,area:ch.reduce((s,u)=>s+(u.b-u.a+1),0)};});}
const partir=(pts,max)=>{const out=[];for(let i=0;i<pts.length;i+=max-1)out.push(pts.slice(i,i+max));return out.filter(p=>p.length>1||pts.length===1);};
// Genera el guion. ref: {w,h,rgb:Uint8Array}; ox,oy: posición de la figura en el lienzo de 1516×848.
export function generar(ref,{ox,oy,borrados='naturales'}={}){const {w,h}=ref,cl=clasificar(ref),grupos=repartirLinea(cl,w,h);
 const P={Sbase:10,pasoBase:6,minBase:36,Ssom:7,pasoSom:5,minSom:30,Sbri:5,pasoBri:4,minBri:24,Slin:2,pasoLin:2,minLin:7};
 const guion=[],T=(pts)=>pts.map(([x,y])=>[x+ox,y+oy]);
 const trazo=(color,size,pts,op=10)=>guion.push({a:'trazo',tool:'brush',color,size,op,pts:T(pts)}),borra=(size,pts)=>guion.push({a:'trazo',tool:'eraser',size,pts:T(pts)});
 const capa=n=>guion.push({a:'capa',nombre:n}),activar=n=>guion.push({a:'activar',nombre:n});
 const resumen={capas:{},borrados:[],deshechos:0,rehechos:0};
 const cuenta=(n,k=1)=>{resumen.capas[n]=(resumen.capas[n]||0)+k;};
 const mGrupo=g=>mayoria(mascara(w,h,i=>grupos[i]===g),w,h,4),mNivel=(g,niv)=>mayoria(mascara(w,h,i=>cl[i]>=0&&PALETA[cl[i]].grupo===g&&PALETA[cl[i]].nivel===niv),w,h,5);
 const caja=m=>{let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return {x0,y0,x1,y1,cx:(x0+x1)/2,cy:(y0+y1)/2};};
 const ovalo=(b,n=22)=>Array.from({length:n+1},(_,i)=>{const t=i/n*Math.PI*2;return [Math.round(b.cx+(b.x1-b.x0)/2*Math.cos(t)),Math.round(b.cy+(b.y1-b.y0)/2*Math.sin(t))];});
 const figura=mascara(w,h,i=>cl[i]>=0),bordeDer=y=>{for(let x=w-1;x>=0;x--)if(figura[y*w+x])return x;return null;},bordeIzq=y=>{for(let x=0;x<w;x++)if(figura[y*w+x])return x;return null;};
 // Zonas planas de un grupo: centros cuya ventana (±ax, ±ay) es toda del color base de ese grupo, separadas entre sí. Sirven para los
 // borrados «contenidos» (sobre una mancha lisa, sin cruzar línea, sombra ni otro color).
 const planas=(g,ax,ay,n)=>{const out=[];for(let y=ay+2;y<h-ay-2&&out.length<n;y+=5)for(let x=ax+2;x<w-ax-2&&out.length<n;x+=5){let ok=true;for(let dy=-ay;dy<=ay&&ok;dy++)for(let dx=-ax;dx<=ax;dx++){const k=cl[(y+dy)*w+x+dx];if(k<0||PALETA[k].grupo!==g||PALETA[k].nivel!=='base'){ok=false;break;}}
   if(ok&&out.every(q=>Math.abs(q[0]-x)>2*ax+8||Math.abs(q[1]-y)>2*ay+8))out.push([x,y]);}return out;};
 const C=borrados==='contenidos';
 // ── 1. Boceto: ejes y volúmenes (guía) ──
 capa('Boceto');const bPelo=caja(mGrupo('pelo')),bRojo=caja(mNivel('rojo','base')),bAzul=caja(mGrupo('azul')),bPiel=caja(mGrupo('piel'));
 for(const b of [bPelo,{...bPiel,y1:Math.min(bPiel.y1,bPiel.y0+(bPiel.y1-bPiel.y0)*.6)},bAzul]){trazo(COLOR.boceto,3,ovalo({...b,cx:(b.x0+b.x1)/2,cy:(b.y0+b.y1)/2}),6);cuenta('Boceto');}
 trazo(COLOR.boceto,3,[[Math.round(bPelo.cx),bPelo.y0],[Math.round(bPiel.cx),Math.round(bPiel.cy)],[Math.round(bAzul.cx),Math.round(bAzul.cy)],[Math.round(bAzul.cx-20),bAzul.y1]],6);cuenta('Boceto');
 trazo(COLOR.boceto,3,[[bRojo.x0,Math.round(bRojo.cy)],[Math.round(bRojo.cx),Math.round(bRojo.cy-30)],[bRojo.x1,Math.round(bRojo.cy)]],6);cuenta('Boceto');
 // Un trazo de guía equivocado, deshecho; y uno deshecho y rehecho (historial de la capa).
 trazo(COLOR.boceto,3,[[20,60],[200,300],[380,700]],6);guion.push({a:'deshacer'});resumen.deshechos++;
 trazo(COLOR.boceto,3,[[bPiel.x0,Math.round(bPiel.cy)],[bPiel.x1,Math.round(bPiel.cy)]],6);guion.push({a:'deshacer'},{a:'rehacer'});resumen.deshechos++;resumen.rehechos++;cuenta('Boceto');
 // ── 2. Línea: se crea ANTES que el color (como al entintar sobre el boceto) y luego se sube por encima de las capas de color ──
 capa('Línea');const mLin=mascara(w,h,i=>cl[i]>=0&&PALETA[cl[i]].grupo==='linea');
 const lin=cadenas(mLin,w,h,{S:P.Slin,paso:P.pasoLin,minTramo:1,linea:true,encoge:0}).filter(c=>c.largo>=P.minLin);
 for(const c of lin)for(const p of partir(c.pts,140)){trazo(COLOR.linea,P.Slin,p);cuenta('Línea');}
 // ── 3. Color base, debajo de la línea ──
 capa('Color base');guion.push({a:'mover',nombre:'Color base',d:-1});
 for(const g of ['piel','pelo','rojo','azul','claro']){const cs=cadenas(mGrupo(g),w,h,{S:P.Sbase,paso:P.pasoBase,minTramo:3}).filter(c=>c.area>=P.minBase);
  for(const c of cs)for(const p of partir(c.pts,140)){trazo(COLOR[g],P.Sbase,p);cuenta('Color base');}}
 // Color que se sale del contorno (dos veces) y se recorta con el borrador: borrado dentro de la capa más baja visible.
 for(const [yy,lado,col] of [[Math.round(h*.30),'der',COLOR.piel],[Math.round(h*.80),'izq',COLOR.azul]]){const xb=lado==='der'?bordeDer(yy):bordeIzq(yy),s=lado==='der'?1:-1;
  trazo(col,P.Sbase,[[xb-s*14,yy-6],[xb+s*30,yy-2],[xb+s*34,yy+8],[xb-s*10,yy+10]]);cuenta('Color base');
  borra(34,[[xb+s*24,yy-22],[xb+s*25,yy+2],[xb+s*24,yy+26]]);cuenta('Color base');resumen.borrados.push({capa:'Color base',tipo:'recorte de color que se sale del contorno',entreCapas:false});}
 // ── 4. Sombras (entre el color y la línea) ──
 capa('Sombras');guion.push({a:'mover',nombre:'Sombras',d:-1});
 for(const [g,niv] of [['piel','sombra'],['pelo','sombra'],['rojo','sombra'],['rojo','sombra2'],['azul','sombra']]){const cs=cadenas(mNivel(g,niv),w,h,{S:P.Ssom,paso:P.pasoSom,minTramo:3}).filter(c=>c.area>=P.minSom);
  for(const c of cs)for(const p of partir(c.pts,140)){trazo(COLOR[g+':'+niv],P.Ssom,p);cuenta('Sombras');}}
 // Sombra que invade otra zona de color (tres veces) y se limpia con el borrador: BORRADOR ENTRE CAPAS (debajo está el color base).
 const invade=C?[...planas('piel',17,9,2).map(q=>[...q,COLOR['piel:sombra']]),...planas('rojo',17,9,1).map(q=>[...q,COLOR['rojo:sombra']]),...planas('azul',17,9,1).map(q=>[...q,COLOR['azul:sombra']])]
  :[[.36,.52,COLOR['piel:sombra']],[.60,.40,COLOR['rojo:sombra']],[.86,.50,COLOR['azul:sombra']],[.16,.55,COLOR['pelo:sombra']]].map(([fy,fx,c])=>[Math.round(w*fx),Math.round(h*fy),c]);
 for(const [x,y,col] of invade){
  if(C){trazo(col,P.Ssom,[[x-12,y],[x,y+1],[x+12,y]]);cuenta('Sombras');borra(8,[[x-2,y-3],[x+6,y-2],[x+14,y-3]]);}
  else{trazo(col,P.Ssom+3,[[x-26,y-8],[x,y+4],[x+28,y-6]],7);cuenta('Sombras');borra(14,[[x-30,y-9],[x-8,y+1],[x+10,y+2],[x+31,y-7]]);}
  cuenta('Sombras');resumen.borrados.push({capa:'Sombras',tipo:C?'sombra demasiado larga; se recorta sobre una mancha lisa de color':'sombra que invade otra zona; se limpia sobre el color base',entreCapas:true});}
 // ── 5. Brillos y detalles ──
 capa('Brillos');guion.push({a:'mover',nombre:'Brillos',d:-1});
 for(const g of ['rojo','azul']){const cs=cadenas(mNivel(g,'brillo'),w,h,{S:P.Sbri,paso:P.pasoBri,minTramo:2}).filter(c=>c.area>=P.minBri);
  for(const c of cs)for(const p of partir(c.pts,140)){trazo(COLOR[g+':brillo'],P.Sbri,p,g==='azul'?8:10);cuenta('Brillos');}}
 // Mechones de brillo en el pelo (semitransparentes) y uno excesivo que se reduce con el borrador (entre capas).
 const mx=Math.round(bPelo.cx),my=Math.round(bPelo.y0+(bPelo.y1-bPelo.y0)*.38);
 for(const d of [-18,0,16]){trazo(COLOR['pelo:brillo'],4,[[mx+d-10,my+6],[mx+d,my-4],[mx+d+12,my-8]],7);cuenta('Brillos');}
 if(C){for(const [x,y] of planas('pelo',15,8,1)){trazo(COLOR['pelo:brillo'],6,[[x-11,y],[x,y-1],[x+11,y]],8);cuenta('Brillos');borra(6,[[x+3,y+3],[x+13,y+3]]);cuenta('Brillos');resumen.borrados.push({capa:'Brillos',tipo:'brillo excesivo; se adelgaza sobre el pelo liso',entreCapas:true});}}
 else{trazo(COLOR['pelo:brillo'],10,[[mx-34,my+26],[mx-6,my+14],[mx+30,my+20]],8);cuenta('Brillos');
  borra(8,[[mx-36,my+31],[mx-8,my+20],[mx+31,my+26]]);cuenta('Brillos');resumen.borrados.push({capa:'Brillos',tipo:'brillo excesivo; se adelgaza por abajo',entreCapas:true});
  borra(6,[[mx+18,my+14],[mx+32,my+18]]);cuenta('Brillos');resumen.borrados.push({capa:'Brillos',tipo:'remate del extremo del brillo',entreCapas:true});}
 // ── 6. Vuelta a la línea: tres líneas equivocadas que se borran (sobre color, sombras y brillos) ──
 activar('Línea');
 const malas=C?[...planas('azul',16,8,3).slice(1),...planas('rojo',16,8,2).slice(1)].map(([x,y])=>[x-11,y-3,22,6]):[[.42,.30,60,26],[.70,.62,46,-34],[.24,.62,34,30]].map(([fy,fx,dx,dy])=>[Math.round(w*fx),Math.round(h*fy),dx,dy]);
 for(const [x,y,dx,dy] of malas){trazo(COLOR.linea,P.Slin+1,[[x,y],[x+dx/2,y+dy/2+(C?0:4)],[x+dx,y+dy]].map(p=>p.map(Math.round)));cuenta('Línea');
  borra(C?8:10,[[x-2,y-1],[x+dx/2,y+dy/2+(C?0:4)],[x+dx+2,y+dy+1]].map(p=>p.map(Math.round)));cuenta('Línea');resumen.borrados.push({capa:'Línea',tipo:C?'línea equivocada borrada sobre una mancha lisa':'línea equivocada borrada (se lleva también algo de línea buena)',entreCapas:true});}
 // ── 7. Correcciones: se repasa la línea buena que el borrador se llevó (o, si no se llevó nada, se refuerza el contorno) ──
 capa('Correcciones');
 if(C){for(const c of [...lin].sort((a,b)=>b.largo-a.largo).slice(0,4)){trazo(COLOR.correccion,3,c.pts.slice(0,Math.min(c.pts.length,26)));cuenta('Correcciones');}}
 else for(const [x,y,dx,dy] of malas){const mm=mascara(w,h,i=>{const px=i%w,py=(i-px)/w;if(!mLin[i])return false;const t=Math.max(0,Math.min(1,((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy)));return Math.hypot(px-(x+t*dx),py-(y+t*dy))<=7;});
  for(const c of cadenas(mm,w,h,{S:P.Slin,paso:2,minTramo:1,linea:true,encoge:0}).filter(c=>c.largo>=4)){trazo(COLOR.correccion,P.Slin,c.pts);cuenta('Correcciones');}}
 // Un remate equivocado deshecho, y la corrección final del ojo.
 trazo(COLOR.correccion,4,[[30,30],[60,40]]);guion.push({a:'deshacer'});resumen.deshechos++;
 // ── 8. Orden final y capas auxiliares ──
 guion.push({a:'bloquear',nombre:'Boceto'},{a:'ocultar',nombre:'Boceto'},{a:'ocultar',nombre:'Sombras'},{a:'mostrar',nombre:'Sombras'},{a:'activar',nombre:'Correcciones'});
 resumen.orden=['Boceto (oculta, bloqueada)','Color base','Sombras','Brillos','Línea','Correcciones'];resumen.trazos=guion.filter(g=>g.a==='trazo').length;resumen.borradores=guion.filter(g=>g.a==='trazo'&&g.tool==='eraser').length;
 resumen.puntos=guion.filter(g=>g.a==='trazo').reduce((n,g)=>n+g.pts.length,0);resumen.parametros=P;resumen.borradosModo=borrados;
 return {guion,resumen};}
// Operaciones del protocolo equivalentes al guion (para la vista previa sin navegador de extensión): capas de abajo arriba.
export function aDocumento(guion){const capas=[],por={};let act=null;const delta=p=>[p[0][0],p[0][1],...p.slice(1).flatMap((q,i)=>[q[0]-p[i][0],q[1]-p[i][1]])];
 for(const g of guion){if(g.a==='capa'){act={nombre:g.nombre,visible:true,ops:[],rehacer:[]};por[g.nombre]=act;capas.push(act);}
  else if(g.a==='activar')act=por[g.nombre];
  else if(g.a==='trazo'){act.ops.push(g.tool==='eraser'?[2,0,g.size,...delta(g.pts)]:[1,0,[g.color,g.size,g.op??10],...delta(g.pts)]);act.rehacer=[];}
  else if(g.a==='deshacer'){if(act.ops.length)act.rehacer.push(act.ops.pop());}else if(g.a==='rehacer'){if(act.rehacer.length)act.ops.push(act.rehacer.pop());}
  else if(g.a==='mover'){const i=capas.indexOf(por[g.nombre]);capas.splice(i,1);capas.splice(i+g.d,0,por[g.nombre]);}
  else if(g.a==='ocultar')por[g.nombre].visible=false;else if(g.a==='mostrar')por[g.nombre].visible=true;}
 return capas;}
