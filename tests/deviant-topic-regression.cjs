const fs=require('fs'),vm=require('vm'),assert=require('assert');
const listeners=[];let requests=[];let pix=false;
const response=(body)=>({ok:true,json:async()=>body});
const data1={has_more:true,next_cursor:'cursor-next',results:[{deviationid:'a',title:'Anime artwork',preview:{src:'https://img.example/a.jpg'},content:{src:'https://img.example/a-full.jpg'},url:'https://www.deviantart.com/a',is_ai_generated:false}]};
const data2={has_more:false,results:[{deviationid:'a',title:'duplicate',preview:{src:'https://img.example/a.jpg'}},{deviationid:'b',title:'second artwork',thumbs:[{src:'https://img.example/b.jpg'}],url:'https://www.deviantart.com/b'}]};
const secrets={gltRefPixabayKey:'pixabay-test-key-123'};
const ctx={chrome:{runtime:{id:'glt-ext',onMessage:{addListener:f=>listeners.push(f)}},storage:{local:{get:async()=>({})}}},self:{GLTDeviantOAuth:{token:async()=> 'test-token'},GLTSecretStore:{get:async k=>secrets[k],set:async(k,v)=>{secrets[k]=v},remove:async k=>{delete secrets[k]},has:async k=>!!secrets[k]}},fetch:async(url,opts)=>{requests.push({url:String(url),authorization:opts.headers?.Authorization});return response(requests.length===1?data1:data2)},AbortSignal:{timeout:()=>null},URLSearchParams,console,Error,Set,Number,String,Array};
vm.runInNewContext(fs.readFileSync(require('path').join(__dirname,'../Modulos/REF/Buscadores/official-apis.js'),'utf8'),ctx);
// Receptores: [0] credenciales (estado/guardar/borrar), [1] búsquedas.
assert.equal(listeners.length,2);
const OK_SENDER={id:'glt-ext',url:'https://garticphone.com/es/draw',tab:{url:'https://garticphone.com/es/draw'}};
const send=(i,msg,sender=OK_SENDER)=>new Promise(resolve=>{const r=listeners[i](msg,sender,resolve);if(r!==true)resolve('ignorado');});
const result=()=>send(1,{type:'gltRefApiSearch',engine:'deviantart',query:'anime'});
(async()=>{const r=await result();assert(r.ok,r.error);assert.equal(r.images.length,2);assert.equal(r.images[0].isAIGenerated,false);assert.equal(r.images[1].src,'https://img.example/b.jpg');assert(requests.every(x=>x.url.startsWith('https://www.deviantart.com/api/v1/oauth2/browse/topic?')));assert(requests[1].url.includes('cursor=cursor-next'));assert(requests.every(x=>x.authorization==='Bearer test-token'));console.log('PASS DeviantArt topic: 2 páginas, deduplicación, metadatos, bearer token');
  // Remitentes no válidos: otra extensión, otra web, sin pestaña. Se ignoran (sin respuesta ni acción).
  for(const bad of [{id:'otra-ext',url:'https://garticphone.com/',tab:{url:'https://garticphone.com/'}},{id:'glt-ext',url:'https://evil.example/',tab:{url:'https://evil.example/'}},{id:'glt-ext',url:'https://garticphone.com/'}]){
   assert.equal(await send(1,{type:'gltRefApiSearch',engine:'deviantart',query:'x'},bad),'ignorado');assert.equal(await send(0,{type:'gltPixabayKeySet',key:'abcdefgh1234'},bad),'ignorado');}
  assert.equal(secrets.gltRefPixabayKey,'pixabay-test-key-123');
  // Operación y parámetros: buscador desconocido y clave con formato inválido rechazados.
  assert.equal((await send(1,{type:'gltRefApiSearch',engine:'pinterest',query:'x'})).ok,false);
  const bad=await send(0,{type:'gltPixabayKeySet',key:'<img src=x>'});assert(!bad.ok&&secrets.gltRefPixabayKey==='pixabay-test-key-123');
  // Estado: solo un booleano; la clave nunca aparece en ninguna respuesta.
  const st=await send(0,{type:'gltRefCredStatus'});assert.deepEqual(st,{ok:true,pixabay:true});
  requests=[];const px=await send(1,{type:'gltRefApiSearch',engine:'pixabay',query:'gato'});assert(!JSON.stringify(px).includes('pixabay-test-key-123'),'la clave apareció en la respuesta');
  assert(requests.length===1&&requests[0].url.includes('key=pixabay-test-key-123'),'la petición autenticada sale del service worker');
  await send(0,{type:'gltPixabayKeyClear'});assert.equal((await send(0,{type:'gltRefCredStatus'})).pixabay,false);
  console.log('PASS credenciales: remitente, operación y parámetros validados; estado booleano; sin claves en respuestas');})().catch(e=>{console.error(e);process.exitCode=1});
