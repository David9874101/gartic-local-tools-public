/* Local, version-checked adapter for Gartic's coordinate helper.
   Runs before the game's webpack modules. No network hooks, synthetic input,
   drawing buffers, authentication access or replacement drawing engine. */
(() => {
 'use strict';
 const KEY=Symbol.for('glt.nativeCoordinates.v1');
 if(window[KEY])return;
 window[KEY]=true;
 let ready=false;
 const expected='function a(t,e,i){let s=arguments.length>3&&void 0!==arguments[3]?arguments[3]:0,r=e.getBoundingClientRect(),a=t.touches?[t.touches[0].clientX,t.touches[0].clientY]:[t.clientX,t.clientY];return[Math.round((a[0]-r.left+s)/i),Math.round((a[1]-r.top)/i)]}';
 function publish(){if(document.documentElement)document.documentElement.dataset.gltNativeCoordinates=ready?'ready':'waiting'}
 publish();document.addEventListener('DOMContentLoaded',publish,{once:true});
 const factories=new WeakSet();
 function adapt(original){
  if(typeof original!=='function'||Function.prototype.toString.call(original).replace(/\s/g,'')!==expected.replace(/\s/g,''))return original;
  ready=true;publish();
  return function(event,element,divisor,offset=0){
   const host=element?.closest?.('.glt-vp-host');
   const scale=host?Number(host.getAttribute('data-glt-vp-scale')):1;
   if(!host||!host.isConnected||!Number.isFinite(scale)||scale<=0||scale>12||!Number.isFinite(divisor)||divisor<=0)return original.apply(this,arguments);
   const point=event.touches?event.touches[0]:event;
   if(!point||!Number.isFinite(point.clientX)||!Number.isFinite(point.clientY))return original.apply(this,arguments);
   const rect=element.getBoundingClientRect();
   // Invert only OUR outer transform. The native divisor still accounts for
   // Gartic's page scale, native zoom, shape and drawing density.
   return [Math.round(((point.clientX-rect.left)/scale+offset)/divisor),Math.round((point.clientY-rect.top)/scale/divisor)];
  };
 }
 function patch(chunk){
  const modules=chunk?.[1];if(!modules||typeof modules!=='object')return;
  const original=modules[953];if(typeof original!=='function'||factories.has(original))return;
  function factory(module,exports,require){
   const wrappedRequire=new Proxy(require,{get(target,key,receiver){
    if(key!=='d')return Reflect.get(target,key,receiver);
    return function(out,definitions){
     if(out===exports&&typeof definitions.G1==='function'){
      const replacement=adapt(definitions.G1());
      definitions={...definitions,G1:()=>replacement};
     }
     return target.d(out,definitions);
    };
   }});
   return original.call(this,module,exports,wrappedRequire);
  }
  factories.add(factory);modules[953]=factory;
 }
 const chunks=window.webpackChunk_N_E=window.webpackChunk_N_E||[];
 for(const chunk of chunks)patch(chunk);
 const wrapPush=fn=>function(...items){for(const item of items)patch(item);return fn.apply(this,items)};
 let wrapped=wrapPush(chunks.push);
 // Webpack assigns its own push during boot. Keep interception BEFORE its
 // module registration, including for chunks queued before the runtime.
 Object.defineProperty(chunks,'push',{configurable:true,get:()=>wrapped,set(fn){if(fn!==wrapped&&typeof fn==='function')wrapped=wrapPush(fn)}});
})();
