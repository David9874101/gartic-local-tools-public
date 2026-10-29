/* REF only: conservative opt-out of explicitly marked AI works. */
(()=>{'use strict';
 const known = value => value === true || value === 1 || value === 2 || value === '1' || value === '2';
 const flag = (item) => {
  if (!item || typeof item !== 'object') return null;
  if (item.aiType != null) return Number(item.aiType)===2;
  if (item.ai_type != null) return Number(item.ai_type)===2;
  for(const key of ['isAI','isAi','aiGenerated','isAIGenerated','isAiGenerated']) if(item[key]!=null)return !!item[key];
  return null;
 };
 const apply=(engine,items,enabled=true)=>{
   const values=Array.isArray(items)?items:[];
   if(!enabled)return {items:values,removed:0,unknown:0};
   if(engine==='pixiv'||engine==='deviantart'){
     const kept=values.filter(v=>flag(v)!==true);
     return {items:kept,removed:values.length-kept.length,unknown:kept.filter(v=>flag(v)==null).length};
   }
   return {items:values,removed:0,unknown:values.length};
 };
 window.GLTRefAIFilter=Object.freeze({apply,flag});
})();
