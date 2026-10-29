from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parents[1] / 'Modulos' / 'Lienzo'
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page()
 page.goto('about:blank')
 for name in ['snapshot.js','hybrid.js']:page.add_script_tag(path=str(root/name))
 result=page.evaluate('''() => {
  const c=document.createElement('canvas'); c.width=800;c.height=480;let ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,800,480);
  const pts=[[100,100],[400,100],[400,340],[100,340]];
  const act=(id,col,opacity,points)=>({id,kind:'lasso',data:{points,color:col,opacity}});
  let a=[act(1,'#171717',.68,pts),act(2,'#FFFFFF',.5,[[170,140],[350,140],[350,300],[170,300]])];
  for(const v of a){ctx.globalAlpha=v.data.opacity;ctx.fillStyle=v.data.color;ctx.beginPath();ctx.moveTo(...v.data.points[0]);for(const pt of v.data.points.slice(1))ctx.lineTo(...pt);ctx.closePath();ctx.fill()}ctx.globalAlpha=1;
  const img=ctx.getImageData(0,0,800,480),doc={schema:'glt-document-v2',cursor:2,actions:a};
  const x=GLTHybrid.prepare(img,doc);
  const bad=GLTHybrid.prepare(img,{...doc,cursor:1});
  const unsupported=GLTHybrid.prepare(img,{...doc,actions:[...a,{kind:'fill',data:{}}],cursor:3});
  const baseline=GLTSnapshot.plan(GLTSnapshot.build(img));
  return {mode:x.metrics.mode,vectorPackets:x.metrics.vectorPackets,baselinePackets:baseline.total,quality:x.metrics.comparison,reason:x.metrics.reason,undoneMode:bad.metrics.mode,undoneReason:bad.metrics.reason,unsupportedMode:unsupported.metrics.mode,unsupportedReason:unsupported.metrics.reason};
 }''')
 print(result)
 assert result['quality']['rmse']==0,result
 assert result['undoneMode']=='raster',result
 assert result['unsupportedMode']=='raster',result
 browser.close()
