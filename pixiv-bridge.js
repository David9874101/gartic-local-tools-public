// Pixiv search + artwork page metadata: thumbnails may be custom-cropped; use actual artwork originals.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message?.type!=='gltPixivSearch')return;
 (async()=>{
  const q=String(message.query||'').trim().slice(0,100);
  const u='https://www.pixiv.net/ajax/search/artworks/'+encodeURIComponent(q)+'?'+new URLSearchParams({word:q,order:'date_d',mode:'safe',p:'1',s_mode:'s_tag',type:'all',lang:'es'});
  const response=await fetch(u,{credentials:'same-origin',headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('Pixiv búsqueda HTTP '+response.status);
  const payload=await response.json();if(payload.error)throw Error(payload.message||'Pixiv rechazó la consulta');
  const body=payload.body||{};
  const raw=body.illustManga?.data||body.illust?.data||[];
  const entries=raw.filter(x=>x&&/^\d+$/.test(String(x.id))&&/^https:\/\/i\.pximg\.net\//.test(x.url||'')).slice(0,36);
  const images=new Array(entries.length);let cursor=0;let resolved=0;
  async function loadOne(x){
   const base={id:String(x.id),title:String(x.title||'Ilustración').slice(0,130),preview:x.url,full:null,regular:null,quality:'miniatura',authorId:/^\d+$/.test(String(x.userId||''))?String(x.userId):null,authorName:String(x.userName||'').slice(0,100),aiType:x.aiType??null};
   try{
    const detail=await fetch('https://www.pixiv.net/ajax/illust/'+encodeURIComponent(x.id)+'/pages?lang=es',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
    if(!detail.ok)throw Error('HTTP '+detail.status);
    const data=await detail.json();if(data.error)throw Error(data.message||'Sin detalles');
    const first=Array.isArray(data.body)?data.body[0]:null;const urls=first?.urls||{};
    const isPx=u=>typeof u==='string'&&/^https:\/\/i\.pximg\.net\//.test(u);
    if(isPx(urls.original)||isPx(urls.regular)){
     base.full=isPx(urls.original)?urls.original:urls.regular;
     base.regular=isPx(urls.regular)?urls.regular:base.full;
     base.quality=isPx(urls.original)?'original':'regular';resolved++;
    }
   }catch{ /* keep search thumbnail if Pixiv blocks detail endpoint */ }
   return base;
  }
  async function worker(){while(cursor<entries.length){const i=cursor++;images[i]=await loadOne(entries[i]);}}
  await Promise.all(Array.from({length:Math.min(6,entries.length)},worker));
  reply({ok:true,images,method:'Pixiv AJAX: '+resolved+'/'+images.length+' originales identificados; '+(images.length-resolved)+' sin original (solo miniatura para identificación)'});
 })().catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
});
