// Capas · Verificación de publicaciones con el álbum (evento 9) (2026-11-14). Extensión real + Gartic simulado (solo loopback, sin red
// ni partidas). Se publica la composición de speedpaintFail (321) y el servidor falso entrega el álbum como Gartic: primero una página
// «load» (marcador) y después la página con «user» (datos personales simulados, que NO deben guardarse) y «data» (la lista).
// Sincronizado por estados y eventos. Un caso por invocación.
//  A  álbum completo → socket «escrita» 321/321, álbum «coincide», píxeles «RGBA idéntico» (comparación a 1516×848 en el documento oculto).
//  B  álbum con 5 operaciones ausentes → álbum «difiere» (faltan 5) y píxeles «difiere».
//  C  álbum con un canal de color cambiado en la última operación → «difiere» (1 distinta) y píxeles «difiere».
//  D  recarga ANTES del álbum (proyecto guardado) y álbum tardío → se verifica igualmente desde el libro guardado: «coincide».
//  E  álbum de otro jugador (ninguna operación publicada) → «No verificable», nunca un aprobado.
// En todos: nada se envía durante la verificación, «user» no aparece en lo guardado y 0 «listo».
// node tests/lab/capas-verificacion.mjs --caso A|B|C|D|E [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),caso=args.includes('--caso')?args[args.indexOf('--caso')+1]:'A';
const PROY=JSON.parse(fs.readFileSync('C:/GarticPhoneMod/speedpaintFail.json','utf8'));
const h=await arnes('capas-verificacion-'+caso,{presupuestoMs:240000});const {page,I,game,check,evid,until,tramas,listos,lista,turno,sync,boton,round,frameTxt}=h;
const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const comp=()=>I('window.GLTCapas.composicion'),verif=()=>I('window.GLTCapas.verificacion');
const USUARIO={nick:'JugadorSecretoXYZ',avatar:7,id:'usr-123-privado'};
const pagina=(data,{load=false}={})=>{const p=load?{load:true,type:1,user:USUARIO}:{type:1,user:USUARIO,data};for(const c of game.conns)c.write(frameTxt('42[2,9,'+JSON.stringify(p)+']'));};
const guardado=()=>I("new Promise(r=>chrome.storage.local.get(['gltCapas:verificacion','gltCapas:verificacion-datos'],d=>r(JSON.stringify(d))))");
try{
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(PROY)},gltCapas:{activo:true,envio:false,repintado:true}},()=>r(true)))`);
 await w();await turno({extra:{configs:{speed:1}}});await w();await turno({extra:{configs:{speed:1}}});
 await until(()=>hay('Restaurar borrador'),10000);if(!(await boton('Restaurar borrador')))throw Error('sin «Restaurar borrador»');await until(()=>hay('Sustituir el actual'),3000);if(!(await boton('Sustituir')))throw Error('sin confirmar');
 await until(async()=>{const c=await comp();return c?.calculo?.estado==='lista'&&c.calculo.snapshot===c.instantanea;},90000);
 await until(()=>hay('^Enviar ahora$'),15000);const f0=tramas().length;if(!(await boton('^Enviar ahora$')))throw Error('sin «Enviar ahora»');
 await until(async()=>(await sync())?.estado==='verificacion',90000);const L=lista(f0);evid.publicadas=L.length;
 // Guardado del libro con todas las operaciones escritas (evento: lo guardado lo refleja).
 await until(()=>I("new Promise(r=>chrome.storage.local.get('gltCapas:borrador',d=>r(((x=>typeof x==='string'?JSON.parse(x):x)(d['gltCapas:borrador'])?.libro?.ops||[]).filter(o=>o.estado==='escrita').length===321)))"),10000);
 if(caso==='D'){const rT=round();await page.cdp.send('Page.reload',{});await until(async()=>{try{return await page.main('!!window.__draw');}catch{return false;}},10000);
  await page.main(`window.__draw('/es/draw?${rT+1}')`);await until(()=>I('!!window.GLTStrokeProtocol?.status?.()?.socketOpen'),10000);}
 // Fin de la partida: pantalla del álbum (ruta /book) y páginas del evento 9.
 await page.main("window.__screen('/es/book')");const t0=tramas().length;
 let data=L.map(v=>v.slice());
 if(caso==='B')data=data.filter((_,i)=>![10,50,100,200,300].includes(i));
 // La ÚLTIMA operación (nada la tapa): el cambio de un canal tiene que verse en los píxeles. Una operación tapada por otras posteriores
 // cambiaría la lista sin cambiar ningún píxel (y entonces «RGBA idéntico» sería el resultado correcto).
 if(caso==='C'){const v=data[data.length-1],c=v[2][0],r=parseInt(c.slice(1,3),16);v[2]=[ '#'+((r+1)%256).toString(16).padStart(2,'0').toUpperCase()+c.slice(3),...v[2].slice(1)];evid.cambio={id:v[1],antes:c,despues:v[2][0]};}
 if(caso==='E')data=[[1,987654,['#123456',6,10],400,400,10,10],[1,987655,['#654321',6,10],500,400,10,10]];
 pagina(null,{load:true});await until(async()=>(await I('window.GLTStrokeProtocol.album()?.rev'))!==null,5000).catch(()=>{});pagina(data);
 const esperado={A:['coincide','identico'],B:['difiere','difiere'],C:['difiere','difiere'],D:['coincide','identico'],E:['no-verificable','no-verificable']}[caso];
 await until(async()=>{const v=await verif();return v&&v.album?.estado===esperado[0]&&(caso==='E'||v.rgba?.estado!=='no-verificable'||esperado[1]==='no-verificable');},30000).catch(()=>{});
 const v=await verif();evid.verificacion=v;
 check(`${caso}1 socket: «escrito» 321/321 (transporte), distinto de la lista y del álbum`,caso==='E'?v?.socket?.estado==='escrito':v?.socket?.estado==='escrito'&&v.socket.escritas===321,v?.socket);
 check(`${caso}2 lista del turno: «no-verificable» (no hubo lista del servidor tras publicar), nunca aprobado sin evidencia`,v?.lista?.estado==='no-verificable',v?.lista);
 check(`${caso}3 álbum: «${esperado[0]}»`+(caso==='B'?' (faltan 5)':caso==='C'?' (1 distinta)':''),v?.album?.estado===esperado[0]&&(caso!=='B'||v.album.faltan===5)&&(caso!=='C'||v.album.distintas===1&&v.album.ejemplos.distintas[0]===evid.cambio.id),v?.album);
 check(`${caso}4 píxeles a resolución nativa: «${esperado[1]}»`,v?.rgba?.estado===esperado[1]&&(esperado[1]!=='difiere'||v.rgba.px>0)&&(esperado[1]!=='identico'||v.rgba.canales===0&&v.rgba.W===1516&&v.rgba.H===848),v?.rgba);
 const g=await guardado();check(`${caso}5 privacidad: lo guardado no contiene «user» ni el nombre; sin listas completas (depuración desactivada)`,!/JugadorSecretoXYZ|usr-123-privado|"user"/.test(g)&&!/verificacion-datos/.test(g),{bytes:g.length});
 check(`${caso}6 la verificación no envía nada a Gartic`,tramas().length===t0,{antes:t0,despues:tramas().length});
 check(`${caso}7 ningún «listo» (15)`,listos().length===0,{listos:listos().length});
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
await h.fin();
