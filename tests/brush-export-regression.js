'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const context={window:{},Uint8Array,Uint32Array,Map,Math,Array};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/snapshot.js'),'utf8'),context);
const codec=context.window.GLTSnapshot;
const image={width:800,height:480,data:new Uint8ClampedArray(800*480*4)};
for(let i=0;i<image.data.length;i+=4)image.data.set([255,255,255,255],i);
// Simula un pincel de 6px con antialias, sin regiones rellenas.
for(let k=0;k<5;k++){const cy=55+k*75;for(let x=70;x<680;x++)for(let y=cy-5;y<=cy+5;y++){
const dist=Math.abs(y-cy+2*Math.sin(x/33)),coverage=Math.max(0,Math.min(1,3.4-dist));
const v=Math.round(255*(1-coverage));const idx=(y*800+x)*4;image.data[idx]=v;image.data[idx+1]=v;image.data[idx+2]=v;
}}
const snap=codec.build(image),plan=codec.plan(snap);
assert(snap.paletteSize>0&&plan.total>0&&plan.total<=2048);
console.log('PASS pinceladas antialias: exportación preparada sin bloqueo',{colors:snap.paletteSize,packets:plan.total,rmse:snap.rmse,warning:snap.qualityWarning});
