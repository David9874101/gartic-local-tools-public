// GLT CORE / Pen Input v1: global opt-in coordinate provider for TourBox-compatible modules.
(()=>{'use strict';if(window.GLTPenInput)return;
 let enabled=false,last=null,offsetX=0,offsetY=0,ttl=1500;
 const sample=e=>{if(!enabled||!e.isTrusted||e.pointerType!=='pen')return;last={x:e.clientX,y:e.clientY,at:performance.now()};};
 document.addEventListener('pointermove',sample,{capture:true,passive:true});document.addEventListener('pointerdown',sample,{capture:true,passive:true});
 const api={enable(v){enabled=!!v;if(!enabled)last=null;return enabled;},setOffset(x,y){offsetX=Math.max(-300,Math.min(300,Number(x)||0));offsetY=Math.max(-300,Math.min(300,Number(y)||0));},setFreshness(ms){ttl=Math.max(50,Math.min(5000,Number(ms)||1500));},anchor(rect,scope){if(!enabled||!last||performance.now()-last.at>ttl||!rect)return null;const x=last.x+offsetX,y=last.y+offsetY;if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;return {x,y,source:'pen',scope};},status(){return {enabled,last,offsetX,offsetY,freshnessMs:ttl};}};
 window.GLTPenInput=Object.freeze(api);
})();
