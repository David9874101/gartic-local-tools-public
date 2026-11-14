// EXP15 · Regresiones de la revisión independiente de Codex (exp/glt-capas-exp15-revision, informe EXP15_REVISION.md). Sus reproducciones
// D1, D2, D3 y R1 demostraban defectos; aquí se exige el comportamiento CORREGIDO. Las candidatas se construyen CONGELADAS (como las del
// registro) para probar las reglas de admisión y no solo la congelación. Solo Node. Uso: node tests/capas-nucleo/exp15-revision.test.mjs
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import * as E from '../../Modulos/Lienzo/capas/nucleo/envio.mjs';
import {Documento} from '../../Modulos/Lienzo/capas/nucleo/documento.mjs';import {Libro} from '../../Modulos/Lienzo/capas/nucleo/libro.mjs';
import {COMPOSICION,instantanea,planComposicion,duracionComposicion} from '../../Modulos/Lienzo/capas/nucleo/composicion.mjs';
import {verificarPublicacion} from '../../Modulos/Lienzo/capas/nucleo/verificacion.mjs';import {empaquetar} from '../../Modulos/Lienzo/capas/empaquetar.mjs';
let count=0;const test=(name,fn)=>{fn();console.log(`PASS ${++count} ${name}`);};
const base=E.VALIDACIONES_REALES[2],congela=o=>Object.freeze({...o,resultado:Object.freeze({...(o.resultado||{})})});
const candidate=(extra={})=>congela({...base,ops:3000,...extra});
const T={listaMax:4000,baseN:0,bytesNecesarios:100,bytesDisponibles:1000,exigirPersistencia:true};
test('D1 corregido: evidencia sin sello de fecha, «.», «..», fecha imposible o método ausente: inadmisibles; el límite sigue en 1190',()=>{
 for(const extra of [{evidencia:'research-tools/results/fidelity/real/exp15-revision-evidencia-inventada'},{evidencia:'research-tools/results/fidelity/real/.'},{evidencia:'research-tools/results/fidelity/real/..'},
  {fecha:'2026-99-99'},{fecha:'2026-02-30'},{metodo:undefined},{metodo:''},{commit:'xyz'}]){const v=candidate(extra);assert.equal(E.validacionAdmisible(v),false,JSON.stringify(extra));assert.equal(E.limiteSeguridadDe([...E.VALIDACIONES_REALES,v]),1190);}
 // La etiqueta de origen no autentica: lo que impide registrar datos simulados es que la entrada solo cambia por commit revisado y que la
 // prueba K19 exige que la carpeta EXISTA en el laboratorio real. Limitación documentada del filtro puro (no ve el disco):
 const inventada=candidate({evidencia:'research-tools/results/fidelity/real/inventada-20990101-000000'});
 assert.equal(E.validacionAdmisible(inventada),true);assert.equal(fs.existsSync('C:/GarticPhoneMod/'+inventada.evidencia),false);
});
test('D2 corregido: herencia, objetos mutables, getters (sin ejecutarlos) y enteros no seguros: inadmisibles; nada lanza',()=>{
 assert.equal(E.validacionAdmisible(Object.freeze(Object.create(candidate()))),false);
 assert.equal(E.validacionAdmisible(congela({...base,ops:3000,resultado:Object.create(base.resultado)})),false);
 const mutable={...candidate()};assert.equal(E.validacionAdmisible(mutable),false);mutable.ops=3500;assert.equal(E.limiteSeguridadDe([mutable]),400);
 let reads=0;const changing={...candidate()};Object.defineProperty(changing,'ops',{get:()=>++reads<=2?3000:Infinity});Object.freeze(changing);
 assert.equal(E.limiteSeguridadDe([changing]),400);assert.equal(reads,0,'el getter no se ejecuta');
 const throws={...candidate()};Object.defineProperty(throws,'resultado',{get(){throw Error('getter ejecutado');}});Object.freeze(throws);
 assert.equal(E.validacionAdmisible(throws),false);
 for(const ops of [1e100,2**53,E.VOLUMEN_MAX_REGISTRABLE+1])assert.equal(E.validacionAdmisible(candidate({ops})),false);
 assert.equal(E.validacionAdmisible(candidate()),true,'la misma entrada bien formada y congelada sí es admisible');
});
test('C1 tipos inválidos y evidencias simuladas se rechazan',()=>{
 for(const ops of [NaN,Infinity,-Infinity,0,-1,1190.5,'3000',new Number(3000),null,undefined])assert.equal(E.validacionAdmisible(candidate({ops})),false);
 for(const evidencia of ['tests/lab/capas-escala.mjs','research-tools/results/fidelity/real/../../simulado','research-tools/results/fidelity/real/%2e%2e','research-tools/results/fidelity/real/x/y','research-tools/results/fidelity/real/x\\y','research-tools/results/fidelity/real/x\n'])assert.equal(E.validacionAdmisible(candidate({evidencia})),false);
 for(const patch of [{origen:'gartic-simulado'},{alcance:'recuperacion'},{partidas:'1'},{resultado:{...base.resultado,rgbaPx:'0'}},{resultado:{...base.resultado,faltan:1}},{resultado:{...base.resultado,duplicadas:1}},{resultado:{...base.resultado,listoAutomatico:true}}])assert.equal(E.validacionAdmisible(candidate(patch)),false);
});
test('C2 registro congelado (hasta resultado); los retornos no alteran constantes',()=>{
 assert.equal(E.LIMITE_SEGURIDAD,1190);assert.equal(E.VALIDADO_REAL.ops,1190);
 for(const v of E.VALIDACIONES_REALES){assert(Object.isFrozen(v));assert(Object.isFrozen(v.resultado));assert.throws(()=>{v.resultado.rgbaPx=5;},TypeError);assert.throws(()=>Object.setPrototypeOf(v,{}),TypeError);assert(E.validacionAdmisible(v));}
 assert.throws(()=>E.VALIDACIONES_REALES.push(candidate()),TypeError);assert.throws(()=>{E.VALIDACIONES_REALES[2].ops=9999;},TypeError);
 assert(Object.isFrozen(E.VALIDADO_REAL));assert(Object.isFrozen(E.RECUPERACION_REAL));
 const c=E.capacidadPublicacion({ops:1190,...T});c.validado.validaciones[2].ops=9999;c.validado.recuperacion.validada=true;c.seguridad.limite=9999;
 assert.equal(E.capacidadPublicacion({ops:1191,...T}).ok,false);assert.equal(E.LIMITE_SEGURIDAD,1190);assert.equal(E.RECUPERACION_REAL.validada,false);
});
test('C3 fronteras, experimentales, técnico 4000 y persistencia',()=>{
 for(const ops of [399,400,1189,1190,1191,2000,3000,4000,4001])for(const permiso of [false,true]){const c=E.capacidadPublicacion({ops,...T,permitirSinVerificar:permiso});
  assert.equal(c.ok,ops<=4000&&(ops<=1190||permiso));assert.equal(c.experimental.es,ops>1190);assert.equal(c.validacion.probado,ops<=1190);assert.equal(c.seguridad.limite,1190);
  assert.equal(E.capacidadPublicacion({ops,...T,permitirSinVerificar:permiso,bytesNecesarios:1001}).ok,false);assert.equal(E.capacidadPublicacion({ops,...T,permitirSinVerificar:permiso,bytesNecesarios:null}).ok,false);}
 assert.equal(E.capacidadPublicacion({ops:1190,...T,baseN:2811}).ok,false);
});
const fixture=()=>{const doc=new Documento({turno:3}),a=doc.crear('A'),b=doc.crear('B');doc.dibujar(a,[1,0,['#FF0000',40,10],200,300,1000,0]);doc.dibujar(b,[2,0,36,500,300,400,0]);return {doc,libro:new Libro({turno:3}),snap:instantanea(doc)};};
test('C4 reloj insuficiente o desconocido bloquea a ambos lados de 1190, aun con permiso',()=>{
 for(const ops of [400,1190,1191,2000,3000]){const {doc,libro,snap}=fixture(),composicion={snapshot:snap.huella,estado:'lista',operaciones:ops,duracionMs:duracionComposicion(ops)},capacidad=E.capacidadPublicacion({ops,...T,permitirSinVerificar:true});
  for(const reloj of [{clase:'B',ms:1},{clase:'C',ms:null}]){const e=E.estadoEnvio({doc,libro,composicion,capacidad,reloj,usarComposicion:true,forzar:true});assert.equal(e.accion,null);assert(e.noCabe||e.sinReloj);}
  assert.equal(E.estadoEnvio({doc,libro,composicion,capacidad,reloj:{clase:'I'},usarComposicion:true,forzar:true}).accion?.tipo,'enviar-composicion');}
});
let partialExport,partialAlbum;
test('D3 corregido: tras liberar el sufijo pendiente, la composición incompleta sigue «parcial» (nunca «verificada»)',()=>{
 const {doc,libro,snap}=fixture(),items=Array.from({length:10},(_,i)=>[6,0,['#FFFFFF',1,10],i,0,i+1,1]),plan=planComposicion(snap,items);libro.abrir(plan);
 for(const o of [...libro.ops.values()].slice(0,9)){libro.encolada(o.local);libro.despacho({stage:'scheduled',d:1,packetId:5000+o.indice,ref:o.ref});libro.despacho({stage:'written',d:1,packetId:5000+o.indice,ref:o.ref});}
 libro.cerrar('interrupción');const album=[...libro.ops.values()].slice(0,9).map(o=>{const v=o.v.slice();v[1]=o.idGartic;return v;});
 const options={paginas:[{ops:album}],rgba:{canales:0,px:0,max:0,W:1516,H:848}};assert.equal(verificarPublicacion(libro.exportar(),options).veredicto,'parcial');
 libro.conciliar(album);assert.equal(E.reanudable(doc,libro,{conLista:true}).ok,true);assert.equal(libro.estadoComposicion(plan.composicion.id),'parcial');
 partialExport=libro.exportar();partialAlbum=options;const v=verificarPublicacion(partialExport,options);
 assert.equal(v.veredicto,'parcial');assert.equal(v.socket.estado,'parcial');assert.equal(v.socket.total,10);assert.equal(v.socket.pendientesDelPlan,1);assert.equal(v.publicacion.composicion.completa,false);
});
test('R1 corregido: solo un true explícito es permiso (una cadena «false» no lo es)',()=>{
 for(const permitirSinVerificar of ['false','true',1,{}]){const c=E.capacidadPublicacion({ops:3000,...T,permitirSinVerificar});assert.equal(c.ok,false);assert.equal(c.seguridad.permiso,false);}
 assert.equal(E.capacidadPublicacion({ops:3000,...T,permitirSinVerificar:true}).ok,true);
});
test('C5 paquete clásico = generador, mismas constantes y mismas correcciones',()=>{
 const code=fs.readFileSync(new URL('../../Modulos/Lienzo/capas/capas-nucleo.js',import.meta.url),'utf8');assert.equal(code,empaquetar());
 const context=vm.createContext({window:{}});vm.runInContext(code,context);const N=context.window.GLTCapasNucleo;
 assert(Object.isFrozen(N));assert.equal(N.LIMITE_SEGURIDAD,1190);assert.equal(N.COMPOSICION.maxOps,400);assert.equal(COMPOSICION.maxOps,400);
 assert.equal(N.validacionAdmisible(candidate({evidencia:'research-tools/results/fidelity/real/..'})),false);assert.equal(N.verificarPublicacion(partialExport,partialAlbum).veredicto,'parcial');
 for(const ops of [400,1190,1191,2000,3000,4001])for(const permitirSinVerificar of [false,true])assert.equal(JSON.stringify(N.capacidadPublicacion({ops,...T,permitirSinVerificar})),JSON.stringify(E.capacidadPublicacion({ops,...T,permitirSinVerificar})));
});
console.log(`EXP15 revisión (regresiones): ${count}/${count}`);
