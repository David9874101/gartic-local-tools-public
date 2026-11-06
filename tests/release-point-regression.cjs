// D5: el punto de soltar forma parte del mismo trazo y se envía; lo pintado y lo enviado terminan en el mismo sitio.
// Pintor real con un canvas simulado de 100×100 en (0,0).
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
function env(){const segs=[];let from=null;class ImageData{constructor(w,h){this.width=w;this.height=h;this.data=new Uint8ClampedArray(w*h*4);}}
 const ctx={save(){},restore(){},setTransform(){},fillRect(){},clearRect(){},beginPath(){},moveTo(x,y){from=[x,y];},lineTo(x,y){segs.push([from,[x,y]]);},stroke(){},arc(){},fill(){},rect(){},bezierCurveTo(){},closePath(){},drawImage(){},putImageData(){},getImageData(x,y,w,h){const o=new ImageData(w,h);o.data[0]=this.n=(this.n||0)+1;return o;}};
 const add=m=>(t,f)=>{const g=m[t];m[t]=g?(e=>{g(e);f(e);}):f;},on={},won={},canvas={width:100,height:100,getContext:()=>ctx,addEventListener:add(on),hasPointerCapture:()=>false,setPointerCapture(){},releasePointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100,right:100,bottom:100})};
 const w={addEventListener:add(won)},sb={window:w,ImageData,AbortController,document:{hidden:false,addEventListener(){}},console};vm.createContext(sb);vm.runInContext((fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/size-policy.js'),'utf8')+'\n;'+fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/painter.js'),'utf8')),sb);
 const wire=[];let n=0;w.GLTCanvasProxy={beginStroke:o=>{wire.push(['start',...o.point]);return ++n;},moveStroke:(i,p)=>p.forEach(q=>wire.push(['move',...q])),endStroke:(i,c)=>wire.push([c?'cancel':'end']),stagePixelChange(){},record(o){wire.push([o.type]);}};
 const p=new w.GLTPainter(canvas),ev=(x,y,b=1,type='mouse',pr)=>({pointerId:1,pointerType:type,button:0,buttons:b,pressure:pr??(b?.5:0),isPrimary:true,offsetX:x,offsetY:y,clientX:x,clientY:y,preventDefault(){}});
 const up=(x,y,type='mouse')=>on.pointerup({...ev(x,y,0,type),type:'pointerup'});
 return {p,on,won,ev,up,segs,wire,local:()=>segs.at(-1)[1].map(v=>+v.toFixed(2)),sent:()=>{const m=wire.filter(x=>x[0]==='start'||x[0]==='move').at(-1);return [m[1],m[2]];}};}
const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=0.01;
const T=[],test=(n,f)=>T.push([n,f]);
test('soltar 15 px más allá: local y enviado terminan igual',()=>{const e=env();e.on.pointerdown(e.ev(20,50));e.on.pointermove(e.ev(60,50));e.up(75,50);assert(same(e.local(),e.sent())&&same(e.sent(),[75,50]),JSON.stringify([e.local(),e.sent()]));});
test('toque y soltar lejos sin moverse: el punto de soltar entra en el trazo',()=>{const e=env();e.on.pointerdown(e.ev(20,50));e.up(40,70);assert(same(e.sent(),[40,70]),JSON.stringify(e.sent()));});
test('soltar en el mismo punto: sin punto duplicado',()=>{const e=env();e.on.pointerdown(e.ev(20,50));e.on.pointermove(e.ev(60,50));e.up(60,50);assert.strictEqual(e.wire.filter(x=>x[0]==='move').length,1);});
test('un solo trazo: no se crea otro al soltar',()=>{const e=env();e.on.pointerdown(e.ev(20,50));e.on.pointermove(e.ev(60,50));e.up(75,50);assert.strictEqual(e.wire.filter(x=>x[0]==='start').length,1);assert.strictEqual(e.wire.at(-1)[0],'end');});
test('soltar fuera sin movimiento fuera previo: el punto enviado es el recorte en la frontera',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(80,50));e.up(180,180);const s=e.sent();assert(same(e.local(),s)&&s[0]>=99&&s[0]<=100&&Math.abs(s[1]-76)<=1.5,JSON.stringify([e.local(),s]));});
test('D9: si el trazo terminó al salir, soltar después no lo reabre',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(-30,50));const n=e.wire.length;e.up(60,60);assert.strictEqual(e.wire.length,n);});
test('pointercancel: sin tramo final y el trazo se cancela',()=>{const e=env();e.on.pointerdown(e.ev(20,50));e.on.pointermove(e.ev(60,50));const n=e.wire.filter(x=>x[0]==='move').length;e.on.pointercancel({...e.ev(90,90,0),type:'pointercancel'});assert.strictEqual(e.wire.filter(x=>x[0]==='move').length,n);assert.strictEqual(e.wire.at(-1)[0],'cancel');});
test('lápiz con coordenadas (0,0) al soltar: se ignoran, sin tramo a la esquina',()=>{const e=env();e.on.pointerdown(e.ev(50,50,1,'pen'));e.on.pointermove(e.ev(60,50,1,'pen'));e.up(0,0,'pen');assert(same(e.sent(),[60,50]),JSON.stringify(e.sent()));assert(!e.segs.some(s=>s[1][0]===0&&s[1][1]===0));});
test('forma y lazo: sin cambios',()=>{const e=env();e.p.setShape(4);e.on.pointerdown(e.ev(20,20));e.on.pointermove(e.ev(50,50));e.up(60,60);assert.deepStrictEqual([e.p.shapeTo,e.wire.at(-1)[0]].map(String),[String(null),'shape']);});
let bad=0;for(const [n,f] of T){try{f();console.log('  ok   '+n);}catch(err){bad++;console.log('  FALLO '+n+' · '+String(err.message).split('\n')[0]);}}
console.log(`${T.length-bad}/${T.length} correctas`);process.exit(bad?1:0);
