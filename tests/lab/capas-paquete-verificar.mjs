// Capas · Verificación del contenido REAL de un instalable experimental (no de las fuentes) y carga como extensión descomprimida de una
// copia idéntica, en Chrome y en Brave (perfil temporal, sin red). node tests/lab/capas-paquete-verificar.mjs [--paquete CARPETA] [--repo WORKTREE]
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';
const arg=(k,d)=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:d,PK=arg('--paquete','C:/GarticPhoneMod/dist/glt-4.7.0-capas-composicion-exp4'),WT=arg('--repo','C:/GarticPhoneMod/glt-capas-multicapa-wt'),rows=[],ok=(n,c,e)=>{rows.push(!!c);console.log((c?'ok ':'FALLO ')+n+(e!==undefined?' '+JSON.stringify(e).slice(0,300):''));};
const m=JSON.parse(fs.readFileSync(path.join(PK,'manifest.json'),'utf8')),V=JSON.parse(fs.readFileSync(path.join(PK,'VERSION_EXPERIMENTAL.json'),'utf8')),ex=f=>fs.existsSync(path.join(PK,f));
ok('manifest MV3 válido con service worker',m.manifest_version===3&&m.background?.service_worker==='background.js'&&ex('background.js'));
ok('permiso offscreen presente y sin permisos inesperados',JSON.stringify(m.permissions)===JSON.stringify(['storage','declarativeNetRequestWithHostAccess','identity','offscreen']),m.permissions);
ok('sin externally_connectable ni web_accessible_resources (una web no alcanza el servicio ni el documento oculto)',!m.externally_connectable&&!m.web_accessible_resources);
const refs=[...m.content_scripts.flatMap(c=>[...(c.js||[]),...(c.css||[])]),...m.declarative_net_request.rule_resources.map(r=>r.path)],faltan=refs.filter(f=>!ex(f));
ok(`los ${refs.length} archivos que cita el manifest existen`,!faltan.length,faltan);
const bg=fs.readFileSync(path.join(PK,'background.js'),'utf8'),imp=[...bg.matchAll(/importScripts\('([^']+)'\)/g)].map(x=>x[1]);
ok('todo lo que importa el service worker existe (incluido el planificador)',imp.includes('Modulos/Lienzo/capas/planificador-sw.js')&&imp.every(ex),imp);
const html=fs.readFileSync(path.join(PK,'Modulos/Lienzo/capas/planificador-oculto.html'),'utf8'),src=[...html.matchAll(/src="([^"]+)"/g)].map(x=>path.posix.normalize('Modulos/Lienzo/capas/'+x[1]));
ok('el documento oculto y sus cinco scripts existen (con el optimizador exacto)',src.length===5&&src.every(ex)&&src.includes('Modulos/Lienzo/capas/capas-optimizador.js'),src);
ok('el planificador ya no se inyecta en la página de Gartic',!refs.includes('Modulos/Lienzo/capas/capas-repintado.js')&&ex('Modulos/Lienzo/capas/capas-repintado.js'));
ok('ajustes experimentales desactivados por defecto en el código del paquete',/let ajustes=\{activo:false,envio:true,repintado:false\}/.test(fs.readFileSync(path.join(PK,'Modulos/Lienzo/capas/capas-lienzo.js'),'utf8')));
// Cada archivo = el del commit (salvo manifest, LEEME y VERSION).
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');let dif=[],n=0;
for(const [f,h] of Object.entries(V.archivos)){const b=fs.readFileSync(path.join(PK,f));if(sha(b)!==h){dif.push('huella:'+f);continue;}if(['manifest.json','LEEME_CAPAS_COMPOSICION.md'].includes(f))continue;n++;
 const g=execFileSync('git',['-C',WT,'show',`${V.commit}:${f}`],{maxBuffer:1<<26});if(!g.equals(b))dif.push('commit:'+f);}
// HEAD puede avanzar con commits que no tocan lo empaquetado (pruebas, docs): se exige que el código empaquetado no haya cambiado desde V.commit.
const empaquetado=['Core','Modulos',...Object.keys(V.archivos).filter(f=>!f.includes('/')&&!['LEEME_CAPAS_COMPOSICION.md'].includes(f))];
const cambiado=execFileSync('git',['-C',WT,'diff','--name-only',V.commit,'HEAD','--',...empaquetado]).toString().trim();
ok(`${n} archivos idénticos byte a byte al commit ${V.commit.slice(0,7)}, huellas correctas y sin cambios en lo empaquetado hasta HEAD`,!dif.length&&!cambiado,{dif:dif.slice(0,5),cambiado:cambiado.split('\n').slice(0,5)});
const gen=execFileSync('node',[path.join(PK,'Modulos/Lienzo/capas/empaquetar.mjs'),'--comprobar']).toString();
ok('scripts generados del paquete al día con sus fuentes (capas-nucleo.js, capas-repintado.js y capas-optimizador.js)',/capas-nucleo\.js al día/.test(gen)&&/capas-repintado\.js al día/.test(gen)&&/capas-optimizador\.js al día/.test(gen),gen.trim());
// _metadata/generated_indexed_rulesets lo escribe el propio navegador al cargar la carpeta (índice de declarative_net_request): se tolera solo eso.
const meta=ex('_metadata')?fs.readdirSync(path.join(PK,'_metadata'),{recursive:true}).map(f=>String(f).replace(/\\/g,'/')).filter(f=>fs.statSync(path.join(PK,'_metadata',f)).isFile()):[];
ok('sin restos de pruebas ni metadatos ajenos en el paquete',!ex('tests')&&!ex('laboratorio')&&!ex('docs')&&meta.every(f=>/^generated_indexed_rulesets\/_ruleset\d+$/.test(f)),meta);
// Carga como extensión descomprimida: copia idéntica (Chrome escribe _metadata en la carpeta que carga).
const T=fs.mkdtempSync(path.join(os.tmpdir(),'glt-paquete-')),copia=path.join(T,'ext');fs.cpSync(PK,copia,{recursive:true});
let helper=fs.readFileSync('C:/GarticPhoneMod/research-tools/lib/ext-lab.mjs','utf8').replace('  reapOrphanLabChromes();','  // Solo este navegador.');
for(const k of ['recorder','chrome'])helper=helper.replace(`'./${k}.mjs'`,JSON.stringify(pathToFileURL(`C:/GarticPhoneMod/research-tools/lib/${k}.mjs`).href));fs.writeFileSync(path.join(T,'ext-lab.mjs'),helper);
const {launchExtChrome}=await import(pathToFileURL(path.join(T,'ext-lab.mjs')).href);
for(const [nombre,exe] of [['Chrome',null],['Brave',path.join(process.env.LOCALAPPDATA,'BraveSoftware/Brave-Browser/Application/brave.exe')]]){
 if(exe)process.env.GLT_LAB_BROWSER=exe;else delete process.env.GLT_LAB_BROWSER;let c=null;
 try{c=await launchExtChrome(copia,{});
  const r=await c.swEval(`(async()=>{const mf=chrome.runtime.getManifest();const h=await fetch(chrome.runtime.getURL('Modulos/Lienzo/capas/planificador-oculto.html'));const e=await self.GLTCapasPlanificador.estado();
   await chrome.offscreen.createDocument({url:'Modulos/Lienzo/capas/planificador-oculto.html#prueba-de-carga',reasons:['DOM_PARSER'],justification:'prueba de carga del paquete'});const hola=await chrome.runtime.sendMessage({type:'gltCapasOculto',testigo:'prueba-de-carga',op:'hola'});await chrome.offscreen.closeDocument();
   return {nombre:mf.name,version:mf.version_name,permisos:mf.permissions,offscreen:typeof chrome.offscreen?.createDocument,html:h.ok,estado:{doc:e.documento,cola:e.cola},hola};})()`);
  ok(`${nombre}: el paquete se carga como extensión descomprimida; el worker arranca con el servicio y el documento oculto carga el planificador`,r.nombre===m.name&&r.permisos.includes('offscreen')&&r.offscreen==='function'&&r.html&&r.estado.doc===false&&r.hola?.ok===true&&r.hola.listo===true,r);}
 catch(e){ok(`${nombre}: carga como extensión descomprimida`,false,String(e).slice(0,200));}finally{try{await c?.close();}catch{}}}
fs.rmSync(T,{recursive:true,force:true});
const p=rows.filter(Boolean).length;console.log(`${p===rows.length?'OK':'FALLOS'} verificación del paquete ${p}/${rows.length}`);process.exitCode=p===rows.length?0:1;
