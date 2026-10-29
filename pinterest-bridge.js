// v1.6: Reads only Pinterest-rendered images from the authenticated page.
// No access to cookies, tokens, localStorage, passwords, or private APIs.
(()=>{
  let lastSignature='', debounce;
  const pinUrl = value=>{try {if(!value)return null;const u=new URL(value,location.href);return u.protocol==='https:'&&u.hostname==='i.pinimg.com'?u.href:null}catch{return null}};
  function fromSet(raw){
    if(!raw)return [];
    return raw.split(/,\s*(?=https?:\/\/)/).map(part=>{
      const m=part.trim().match(/^(https?:\/\/\S+?)(?:\s+(\d+)(?:w|x))?$/);
      return m&&pinUrl(m[1])?{url:pinUrl(m[1]),weight:Number(m[2]||0)}:null;
    }).filter(Boolean).sort((a,b)=>b.weight-a.weight);
  }
  const normalizedId=url=>{try{const u=new URL(url);return u.pathname.replace(/^\/(?:75x75_RS|170x|236x|474x|564x|736x|originals)\//,'/')}catch{return url}};
  function collect(){
    const results=new Map();const counters={total:0,pinimg:0,candidates:0,matched:0};
    if(!location.pathname.startsWith('/search/'))return {images:[],diagnostic:`Ruta de Pinterest: ${location.pathname}. Comprueba que aparezcan los resultados de búsqueda.`};
    for(const im of document.querySelectorAll('img')){
      counters.total++;
      const best=fromSet(im.getAttribute('srcset'));
      const srcs=[im.currentSrc,im.src,im.getAttribute('data-src'),im.getAttribute('data-lazy-src'),im.getAttribute('src'),...best.map(x=>x.url)].map(pinUrl).filter(Boolean);
      if(!srcs.length)continue;
      counters.pinimg++;
      // Ignore tiny icons, avatars and branding, but keep images waiting to load.
      const box=im.getBoundingClientRect();const pin=im.closest('a[href*="/pin/"]');
      const withinPin=!!(pin||im.closest('[data-test-id*="pin"], [data-grid-item], [role="listitem"]'));
      if(!withinPin&&(box.width<45||box.height<45)&&!(im.naturalWidth>=100&&im.naturalHeight>=100))continue;
      counters.candidates++;
      const preview=pinUrl(im.currentSrc)||pinUrl(im.src)||srcs[0];
      const full=best[0]?.url||srcs[0];
      const id=pin?.href?.match(/\/pin\/(\d+)/)?.[1]||normalizedId(preview);
      if(results.has(id))continue;
      results.set(id,{id:String(id),title:(im.alt||pin?.getAttribute('aria-label')||'Pinterest').trim().slice(0,160),preview,full});
      if(results.size>=120)break;
    }
    counters.matched=results.size;
    let diagnostic=`DOM: ${counters.total} imágenes; ${counters.pinimg} de Pinterest; ${counters.matched} resultados.`;
    if(!counters.total)diagnostic+=' Sin etiquetas img. Revisa el inicio de sesión o la carga de la página.';
    else if(!counters.matched)diagnostic+=' No hay imágenes compatibles en i.pinimg.com. Comprueba que veas pines en Pinterest.';
    return {images:[...results.values()],diagnostic};
  }
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m?.type==='gpPinterestScan')reply({...collect(),pageUrl:location.href,documentState:document.readyState});
  });
  function publish(){const {images}=collect();if(!images.length)return;
    const signature=location.href+'|'+images.map(x=>x.id).join('|');
    if(signature===lastSignature)return;
    chrome.runtime.sendMessage({type:'gpPinterestDOM',images}).then(r=>{if(r?.count)lastSignature=signature}).catch(()=>{});
  }
  function schedule(){clearTimeout(debounce);debounce=setTimeout(publish,700)}
  new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src','srcset']});
  document.addEventListener('scroll',schedule,{passive:true,capture:true});
  for(const delay of [500,1800,3800,8000,14000])setTimeout(publish,delay);
})();
