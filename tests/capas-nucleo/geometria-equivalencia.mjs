// Núcleo de capas · El descarte por cajas de tocan() da EXACTAMENTE el mismo resultado que la comparación exhaustiva (2026-11-13):
// todas las parejas del proyecto real del usuario (si está disponible) y parejas aleatorias de todos los tipos, con casos al límite.
// Uso: node tests/capas-nucleo/geometria-equivalencia.mjs
import fs from 'node:fs';import {tocan,tocanExhaustivo} from '../../Modulos/Lienzo/capas/nucleo/geometria.mjs';
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {instantanea} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';
// Referencia BigInt de la huella FNV-1a 64 (la implementación anterior), para comprobar que la de 32 bits da lo mismo.
const fnvBig=s=>{let h=0xcbf29ce484222325n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=h*0x100000001b3n&0xffffffffffffffffn;}return h.toString(16).padStart(16,'0');};
let n=0,dif=0,si=0;const prueba=(u,v)=>{n++;const a=tocan(u,v),b=tocanExhaustivo(u,v);if(a!==b){dif++;if(dif<4)console.log('DIFERENTE',JSON.stringify(u).slice(0,120),JSON.stringify(v).slice(0,120));}if(b)si++;};
const R='C:/GarticPhoneMod/1283trasosconborrador.json';let tR=null;
if(fs.existsSync(R)){const p=JSON.parse(fs.readFileSync(R,'utf8')),ops=p.documento.capas.flatMap(c=>c.historial.filter(e=>e.v).map(e=>e.v));
 const er=ops.filter(v=>v[0]===2);let t=performance.now();for(const u of er)for(const v of ops)prueba(u,v);
 // también al revés y una muestra de pinceles entre sí
 for(const u of ops)for(const v of er)prueba(u,v);for(let i=0;i<ops.length;i+=7)for(let j=0;j<ops.length;j+=11)prueba(ops[i],ops[j]);tR=Math.round(performance.now()-t);
 let t1=performance.now();for(const u of er)for(const v of ops)tocan(u,v);const nuevo=performance.now()-t1;t1=performance.now();for(const u of er)for(const v of ops)tocanExhaustivo(u,v);const viejo=performance.now()-t1;
 const d=Documento.importar(p.documento),sn=instantanea(d),ref=fnvBig(JSON.stringify({turno:sn.turno,capas:sn.capas.map(c=>[c.id,c.opacidad,c.ops]),cubre:sn.cubre}));n++;if(sn.huella!==ref){dif++;console.log('HUELLA DIFERENTE',sn.huella,ref);}else console.log('huella de la instantánea del proyecto real idéntica a la referencia BigInt:',ref);
 console.log(`proyecto real: ${er.length} borradores × ${ops.length} operaciones · exhaustivo ${viejo.toFixed(0)} ms, con descarte ${nuevo.toFixed(1)} ms`);}
let s=12345;const rnd=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;},ri=(a,b)=>Math.floor(a+rnd()*(b-a));
const trazo=t=>{const k=ri(1,30),v=[t,0,t===1?['#000',ri(1,60),10]:ri(1,60),ri(0,1516),ri(0,848)];for(let i=1;i<k;i++)v.push(ri(-80,80),ri(-80,80));return v;};
const forma=t=>[t,0,['#000',ri(1,40),10],ri(0,1516),ri(0,848),ri(0,1516),ri(0,848)];
const relleno=()=>{const v=[8,0,['#000',1,10]];for(let i=0;i<ri(1,4);i++)v.push(ri(0,1400),ri(0,800),ri(1,120),ri(1,120),0);return v;};
const op=()=>{const t=[1,2,3,4,5,6,7,8][ri(0,8)];return t<=2?trazo(t):t===8?relleno():forma(t);};
for(let i=0;i<200000;i++){const u=op(),v=op();prueba(u,v);}
// Al límite: dos segmentos horizontales paralelos separados exactamente r+s, r+s±1e-9 y enteros vecinos.
for(const g of [0,1e-9,-1e-9,1e-3,-1e-3,1,-1])for(const w of [2,7,20,33]){const r=w/2+1.5,u=[1,0,['#000',w,10],100,100,200,0],v=[2,0,w,100,100+2*r+g,200,0];prueba(u,v);prueba(v,u);}
console.log(`${dif?'FALLO':'OK'} equivalencia: ${n} parejas, ${si} se tocan, ${dif} diferencias${tR!=null?` (proyecto real incluido, ${tR} ms)`:''}`);process.exitCode=dif?1:0;
