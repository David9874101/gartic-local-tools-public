// RedNote reference bridge: DOM-only, no cookies, tokens, private endpoints or telemetría.
(()=>{'use strict';
const valid=u=>{try{const x=new URL(u,location.href);return x.protocol==='https:'&&/(^|\.)(xhscdn\.com|rednote\.com|xiaohongshu\.com)$/.test(x.hostname)?x.href:null}catch{return null}};
function collect(){const results=new Map();for(const im of document.querySelectorAll('img')){
 const parent=im.closest('section.note-item,[class*="note-item"],[class*="noteItem"],a[href*="/explore/"],a[href*="/search_result/"]');if(!parent)continue;
 const r=im.getBoundingClientRect();if(Math.max(r.width,im.naturalWidth)<90||Math.max(r.height,im.naturalHeight)<90)continue;
 const urls=[im.currentSrc,im.getAttribute('src'),im.getAttribute('data-src')];const src=urls.map(valid).find(Boolean);if(!src)continue;
 const anchor=parent.matches('a')?parent:parent.querySelector('a[href*="/explore/"],a[href*="/search_result/"]');
 let href=null;try{const u=new URL(anchor?.href||'',location.href);if(u.protocol==='https:'&&/(^|\.)(rednote\.com|xiaohongshu\.com)$/.test(u.hostname))href=u.href}catch{}
 const id=(href||src).slice(0,500);if(results.has(id))continue;
 results.set(id,{id,title:String(im.alt||parent.textContent||'RedNote').trim().slice(0,110),preview:src,full:src,url:href});if(results.size>=120)break;
}return {images:[...results.values()],diagnostic:`RedNote: ${results.size} miniaturas visibles encontradas en ${location.pathname}.`}}
chrome.runtime.onMessage.addListener((m,s,respond)=>{if(m?.type==='gltRedNoteScan')respond(collect())});
})();
