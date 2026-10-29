/* REF-only provider icons. Direct provider favicon URLs; never touches other modules. */
(()=>{'use strict';
 const providers={
  pin:{name:'Pinterest',url:'https://www.pinterest.com/favicon.ico'},
  pixiv:{name:'Pixiv',url:'https://www.pixiv.net/favicon.ico'},
  rednote:{name:'RedNote',url:'https://www.xiaohongshu.com/favicon.ico'},
  pixabay:{name:'Pixabay',url:'https://pixabay.com/favicon.ico'},
  deviantart:{name:'DeviantArt',url:'https://www.deviantart.com/favicon.ico'}
 };
 function decorate(button,id){const provider=providers[id];if(!button||!provider)return;
  const fallback=button.textContent;
  const icon=document.createElement('img');icon.src=provider.url;icon.alt='';icon.width=16;icon.height=16;icon.decoding='async';icon.referrerPolicy='no-referrer';icon.style.cssText='width:16px;height:16px;min-width:16px;object-fit:contain;vertical-align:middle;pointer-events:none;';
  icon.addEventListener('error',()=>{icon.remove();button.textContent=fallback;},{once:true});
  button.replaceChildren(icon);button.title=provider.name;button.setAttribute('aria-label',provider.name);
 }
 window.GLTRefSourceIcons=Object.freeze({decorate});
})();
