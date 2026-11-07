// Diagnóstico local: extensión real, socket falso, sin pulsar Listo ni navegar a servicios externos.
import fs from 'node:fs';
import path from 'node:path';
import {arnes} from './capas-envio-comun.mjs';
const h=await arnes('capas-v2-diagnostico');
const {I,check,evid,sleep,until,tramas,listos,lista,turno,tiempo,sync,trazos,boton,filaClic,proyecto,compararModelo,comparar,setCapas}=h;
const output=process.argv.includes('--out')?process.argv[process.argv.indexOf('--out')+1]:null;
const terminar=()=>until(async()=>(await sync())?.estado==='verificacion',20000);
async function registrar(nombre,desde){
 const p=await proyecto(),L=lista(desde),s=await sync();
 const esperado=p.documento.capas.filter(c=>c.visible).flatMap(c=>{const k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true);return c.historial.slice(k+1).filter(e=>e.v).map(e=>e.v);});
 const normal=x=>x.map(v=>{const w=structuredClone(v);w[1]=0;return w;});
 const datos={proyecto:p,estado:s,recibidas:tramas().slice(desde),album:L,esperado,modelo:await compararModelo(L),mostrado:await comparar(L),ordenIgual:JSON.stringify(normal(L))===JSON.stringify(normal(esperado)),listos:listos().length};
 evid[nombre]=datos;
 // Artefactos de dibujo sintético: nunca contienen salas, QR ni datos personales.
 if(output){const dir=path.join(path.dirname(output),path.basename(output,'.json')+'-imagenes');fs.mkdirSync(dir,{recursive:true});
  const imgs=await I(`(()=>{const p=window.GLTCapas.proyecto,W=1516,H=848,crear=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;};const a=crear(),ax=a.getContext('2d');ax.fillStyle='#fff';ax.fillRect(0,0,W,H);for(const c of p.documento.capas){if(!c.visible)continue;const t=crear(),k=c.historial.map(e=>!!e.vaciar).lastIndexOf(true);window.GLTTurnRender.draw(t.getContext('2d'),c.historial.slice(k+1).filter(e=>e.v).map(e=>e.v),true);ax.globalAlpha=c.opacidad;ax.drawImage(t,0,0);}const b=crear(),bx=b.getContext('2d');bx.fillStyle='#fff';bx.fillRect(0,0,W,H);const t=crear();window.GLTTurnRender.draw(t.getContext('2d'),${JSON.stringify(L)},true);bx.drawImage(t,0,0);return [a.toDataURL(),b.toDataURL()];})()`);
  for(let i=0;i<2;i++)fs.writeFileSync(path.join(dir,`${nombre}-${i?'album':'local'}.png`),Buffer.from(imgs[i].split(',')[1],'base64'));
 }
 return datos;
}
try{
 await setCapas(true);
 // Reproduce exactamente los contadores 82/61 mediante ocultar, enviar arriba y mostrar abajo.
 let f=tramas().length;await turno();await trazos(82,{col:'#000000',dx:13,size:12});await filaClic(0,'Mostrar u ocultar');
 await boton('^Nueva capa$');await trazos(60,{col:'#CC2020',y0:400,dx:17});await trazos(1,{tool:'eraser',y0:150,size:20});
 tiempo(55000);await terminar();await filaClic(0,'Mostrar u ocultar');await sleep(650);
 let d=await registrar('incidente82-61',f);
 check('R1 reproducción: 82 excluidas, 61 recibidas, pérdida visible de contenido',d.estado.filas[0].pendientes===82&&d.album.length===61&&d.estado.pendientes===0&&d.modelo.fuertes>1000,{estado:d.estado,modelo:d.modelo});
 const panel=await I("document.querySelector('#glt-capas').textContent");
 check('R2 el resumen identifica envío parcial y separa excluidas de pendientes enviables',/envío parcial/.test(panel)&&/excluidas 82/.test(panel)&&/Pendientes enviables 0/.test(panel),{panel});
 const guard=await I('window.GLTCapas.antesDeListo()');
 check('R3 guarda de Listo informa las 82 omitidas; no se pulsa el botón',guard?.motivos.some(x=>/82/.test(x))&&listos().length===0,{guard});
 // Reordenación durante el lote: el documento aún no tiene las marcas del libro.
 f=tramas().length;await turno();await trazos(20,{col:'#000000',dx:30});await boton('^Nueva capa$');await trazos(3,{col:'#CC2020',y0:400});
 tiempo(68000);await until(()=>tramas().length>=f+3,8000);await filaClic(0,'Subir');await sleep(5000);
 d=await registrar('reordenar-en-vuelo',f);
 check('R4 defecto reproducido: mover la capa durante su envío deja otra visible excluida',d.proyecto.documento.capas[0].nombre==='Capa 2'&&d.estado.filas[0].tipo==='excluida'&&d.album.length===20&&d.modelo.fuertes>0,{orden:d.proyecto.documento.capas.map(c=>c.nombre),estado:d.estado,modelo:d.modelo});
 // Composición incompatible conocida ANTES del primer envío: se publica el prefijo inferior.
 f=tramas().length;await turno();await trazos(3,{size:30});await boton('^Nueva capa$');await trazos(1,{tool:'eraser',size:20});
 tiempo(70000);await until(async()=>(await sync())?.estado==='pausado',10000);
 d=await registrar('borrador-prefijo',f);
 check('R5 defecto de alcance del preflight: sale prefijo de 3 y se detiene en borrador superior',d.album.length===3&&/borrador/.test(d.estado.motivo),{estado:d.estado,modelo:d.modelo});
 check('R6 ningún READY automático ni manual',listos().length===0);
}catch(e){check('ejecución',false,{error:String(e.stack||e)});}
await h.fin();
