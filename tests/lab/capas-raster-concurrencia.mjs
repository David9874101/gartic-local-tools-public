// Capas · EXP18, veredicto del ráster del documento oculto durante el cálculo, con o sin trabajo de la página (2026-12-08). Extensión real +
// Gartic simulado (solo loopback, sin red ni partidas). Proyecto de referencia (solo lectura). Con el cálculo de la composición en curso, la
// página hace UNA acción y se registra el veredicto del cálculo de esa huella (estado, motivo y sondas del ráster antes y después).
//  --accion nada | nueva-capa (botón del panel) | lienzo-gpu (un lienzo de 1516×848 con el contexto por defecto, pintado) |
//           lienzo-cpu (igual, con willReadFrequently) | muchos-gpu (8 lienzos de GPU)
// MEDIDO (2026-12-08): el trabajo de la página NO cambia el veredicto. Con Chrome 159 y Brave 158 por defecto (Skia Graphite), la sonda da
// ea432544 y «no determinista» incluso con «nada»; con GLT_LAB_FLAGS=--disable-features=SkiaGraphite vuelve 0745481a y el plan de 1190 «lista».
// node tests/lab/capas-raster-concurrencia.mjs --accion nada [--glt CARPETA] [--out ARCHIVO]
import fs from 'node:fs';import crypto from 'node:crypto';import {arnes} from './capas-envio-comun.mjs';
const args=process.argv.slice(2),accion=args.includes('--accion')?args[args.indexOf('--accion')+1]:'nada';
const RUTA='C:/GarticPhoneMod/1283trasosconborrador.json',sha=()=>crypto.createHash('sha256').update(fs.readFileSync(RUTA)).digest('hex'),SHA0=sha(),REAL=JSON.parse(fs.readFileSync(RUTA,'utf8'));
const h=await arnes('capas-raster-concurrencia-'+accion,{presupuestoMs:200000});const {page,I,check,evid,until,tramas,listos,turno,boton,sleep}=h;
const hay=re=>I(`[...document.querySelectorAll('#glt-capas button')].some(b=>new RegExp(${JSON.stringify(re)}).test(b.textContent))`);
const comp=()=>I('window.GLTCapas.composicion');
const diag=()=>I(`new Promise(r=>{const o=URL.createObjectURL;URL.createObjectURL=b=>{URL.createObjectURL=o;b.text().then(t=>r(JSON.parse(t)));return o.call(URL,b);};const b=[...document.querySelectorAll('#glt-capas button')].find(b=>b.textContent==='Exportar diagnóstico de composición');if(!b){r(null);return;}b.click();setTimeout(()=>r(null),5000);})`);
try{
 const w=()=>I(`new Promise(r=>chrome.storage.local.set({'gltCapas:borrador':${JSON.stringify(REAL)},gltCapas:{activo:true,envio:false,repintado:true,sinVerificar:false}},()=>r(true)))`);
 await w();await turno({extra:{configs:{speed:7}}});await w();await turno({extra:{configs:{speed:7}}});
 await page.main("(()=>{const d=document.createElement('div');d.id='gartic-time-sim';d.className='time lock';d.style.cssText='position:fixed;left:4px;top:4px;width:60px;height:60px';document.body.append(d);return true})()");
 await until(()=>hay('Restaurar borrador'),10000);if(!(await boton('Restaurar borrador')))throw Error('sin Restaurar');await until(()=>hay('Sustituir el actual'),3000);if(!(await boton('Sustituir')))throw Error('sin confirmar');
 await until(async()=>!!(await comp())?.calculando,30000);const viejo=(await comp()).calculando.snapshot;evid.huella=viejo;
 const lienzos=(n,cpu)=>I(`(()=>{const out=[];for(let k=0;k<${n};k++){const c=document.createElement('canvas');c.width=1516;c.height=848;c.style.cssText='position:fixed;left:0;top:0;width:10px;height:10px;opacity:.01;pointer-events:none';const x=c.getContext('2d'${cpu?",{willReadFrequently:true}":""});x.fillStyle='#fff';x.fillRect(0,0,1516,848);for(let i=0;i<200;i++){x.strokeStyle='rgba('+(i*7%255)+',40,90,.3)';x.lineWidth=1+i%9;x.lineCap='round';x.beginPath();x.moveTo(i*7%1500,i*13%840);x.lineTo((i*31)%1500,(i*17)%840);x.stroke();}document.body.append(c);out.push(c);}window.__lienzosPrueba=out;return true})()`);
 if(accion==='nueva-capa'){if(!(await boton('^Nueva capa$')))throw Error('sin «Nueva capa»');}
 else if(accion==='lienzo-gpu')await lienzos(1,false);else if(accion==='lienzo-cpu')await lienzos(1,true);else if(accion==='muchos-gpu')await lienzos(8,false);
 else if(accion!=='nada')throw Error('acción desconocida');
 await until(async()=>{const c=await comp();return !c.calculando&&c.calculo?.snapshot===viejo&&c.calculo.estado;},90000).catch(()=>{});
 const c=await comp(),d=await diag();
 evid.calculo={estado:c.calculo?.estado,snapshot:c.calculo?.snapshot,motivo:c.calculo?.motivo,operaciones:c.calculo?.operaciones};
 const r=d?.calculo?.raster||d?.calculo?.sonda||null;evid.sondas=r?{antes:{huella:r.antes?.huella,modo:r.antes?.modo,determinista:r.antes?.determinista,dibujo:r.antes?.dibujo?.huella},despues:{huella:r.despues?.huella,modo:r.despues?.modo,determinista:r.despues?.determinista,dibujo:r.despues?.dibujo?.huella}}:Object.keys(d?.calculo||{});
 check(`R la huella ${viejo} se calcula «lista» con la acción «${accion}» durante el cálculo`,c.calculo?.snapshot===viejo&&c.calculo.estado==='lista',{calculo:evid.calculo,sondas:evid.sondas});
 check('Z nada sale a Gartic y ningún «listo» (15)',tramas().length===0&&listos().length===0);
}catch(e){check('ejecución',false,{error:String(e?.stack||e).slice(0,500)});}
check('Z2 el proyecto de referencia sigue intacto (SHA-256)',sha()===SHA0);
await h.fin();
