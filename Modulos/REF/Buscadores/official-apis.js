/* GLT REF only. Official image API adapters; no Pinterest or canvas dependencies. */
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='gltRefApiSearch'||!sender.tab?.url?.startsWith('https://garticphone.com/'))return;
 (async()=>{
  const engine=msg.engine,q=String(msg.query||'').trim().slice(0,100);
  if(!q)throw Error('Escribe un término');
  const creds=await chrome.storage.local.get(['gltRefPixabayKey','gltRefDeviantToken']);
  const fetchJSON=async(url,headers={})=>{const response=await fetch(url,{headers,credentials:'omit',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('HTTP '+response.status+': '+(await response.text()).slice(0,130));return response.json()};
  let images=[];
  if(engine==='pixabay'){
   if(!creds.gltRefPixabayKey)throw Error('Configura tu clave de Pixabay en las opciones REF.');
   const u='https://pixabay.com/api/?'+new URLSearchParams({key:creds.gltRefPixabayKey,q,image_type:'all',per_page:'40',safesearch:'true'});
   const data=await fetchJSON(u);
   images=(data.hits||[]).map(v=>({id:'pixabay-'+v.id,name:v.tags||'Pixabay',src:v.webformatURL||v.previewURL,full:v.largeImageURL||v.webformatURL,origin:v.pageURL}));
  }else if(engine==='deviantart'){
   const daToken=await self.GLTDeviantOAuth.token();
   // /browse/topic was confirmed HTTP 200 by a real authenticated DeviantArt API test.
   // This browses a *topic*, not unrestricted text search.
   const endpoint='https://www.deviantart.com/api/v1/oauth2/browse/topic';
   let offset=0,cursor='',page=0;
   const seen=new Set();
   while(page<3&&images.length<40){
    const params=new URLSearchParams({topic:q,limit:'24',mature_content:'false'});
    if(cursor)params.set('cursor',cursor);else if(offset)params.set('offset',String(offset));
    const data=await fetchJSON(endpoint+'?'+params,{Authorization:'Bearer '+daToken});
    if(!Array.isArray(data.results))throw Error('DeviantArt Topic devolvió una respuesta sin results[].');
    for(const v of data.results){
     const src=v.preview?.src||v.thumbs?.find(t=>t.src)?.src||v.content?.src;
     if(!src||seen.has(v.deviationid))continue;
     seen.add(v.deviationid);
     images.push({id:'deviantart-'+v.deviationid,name:v.title||'DeviantArt',src,full:v.content?.src||v.preview?.src||src,origin:v.url,isAIGenerated:typeof v.is_ai_generated==='boolean'?v.is_ai_generated:null});
     if(images.length>=40)break;
    }
    page++;
    if(!data.has_more||!data.results.length)break;
    const nextCursor=typeof data.next_cursor==='string'?data.next_cursor:'';
    const nextOffset=Number(data.next_offset);
    if(nextCursor&&nextCursor!==cursor)cursor=nextCursor;
    else if(Number.isFinite(nextOffset)&&nextOffset>offset){cursor='';offset=nextOffset;}
    else break;
   }
   console.info('[GLT REF][DeviantArt] browse/topic:',q,'resultados:',images.length,'páginas:',page);
  }else throw Error('Buscador no admitido');
  reply({ok:true,images:images.filter(v=>/^https:\/\//.test(v.src)).slice(0,40)});
 })().catch(e=>reply({ok:false,error:e.message}));return true;
});
