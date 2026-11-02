// D9: salir del área dibujable no prolonga el trazo por el borde ni lo reanuda al volver. El trazo se recorta en la frontera.
// Pintor real con un canvas simulado de 100×100 en la pantalla (0,0); sin vista, el área dibujable es el propio canvas.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
function env(){const segs=[];let from=null;
 class ImageData{constructor(w,h){this.width=w;this.height=h;this.data=new Uint8ClampedArray(w*h*4);}}
 const ctx={save(){},restore(){},setTransform(){},fillRect(){},clearRect(){},beginPath(){},moveTo(x,y){from=[x,y];},lineTo(x,y){segs.push([from,[x,y]]);},stroke(){},arc(){},fill(){},putImageData(){},getImageData(x,y,w,h){const o=new ImageData(w,h);o.data[0]=this.n=(this.n||0)+1;return o;}};
 const on={},canvas={width:100,height:100,getContext:()=>ctx,addEventListener(t,f){on[t]=f;},hasPointerCapture:()=>false,setPointerCapture(){},releasePointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100,right:100,bottom:100})};
 const w={addEventListener(){}},sb={window:w,ImageData,AbortController,document:{addEventListener(){}},console};vm.createContext(sb);vm.runInContext(fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/painter.js'),'utf8'),sb);
 const wire=[];w.GLTCanvasProxy={beginStroke:o=>{wire.push(['start',o.point]);return wire.length;},moveStroke:(i,p)=>wire.push(['move',...p]),endStroke:()=>wire.push(['end']),stagePixelChange(){},record(){}};
 const p=new w.GLTPainter(canvas),ev=(x,y,buttons=1,type='mouse')=>({pointerId:1,pointerType:type,button:0,buttons,pressure:buttons?.5:0,isPrimary:true,offsetX:x,offsetY:y,clientX:x,clientY:y,preventDefault(){}});
 return {p,on,ev,segs,wire,pts:()=>wire.filter(x=>x[0]==='move').flatMap(x=>x.slice(1))};}
const near=(a,b)=>Math.abs(a-b)<=1.01;
const T=[],test=(n,f)=>T.push([n,f]);
test('salir por la izquierda: el trazo acaba justo en el borde',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(20,50));e.on.pointermove(e.ev(-40,50));const q=e.pts().at(-1);assert(near(q[0],0)&&near(q[1],50),JSON.stringify(q));assert.strictEqual(e.p.active,null);});
test('salir en diagonal por arriba: recorte en la intersección',()=>{const e=env();e.on.pointerdown(e.ev(50,40));e.on.pointermove(e.ev(90,-40));const q=e.pts().at(-1);assert(near(q[1],0)&&near(q[0],70),JSON.stringify(q));});
test('recorrer por fuera no dibuja el contorno',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(-30,50));const n=e.segs.length,m=e.pts().length;for(const y of [40,30,20,10,0,-10])e.on.pointermove(e.ev(-30,y));assert.strictEqual(e.segs.length,n);assert.strictEqual(e.pts().length,m);});
test('volver con el botón pulsado no reanuda ni conecta',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(-30,50));const m=e.wire.length;e.on.pointermove(e.ev(-30,20));e.on.pointermove(e.ev(60,20));e.on.pointermove(e.ev(80,30));assert.strictEqual(e.wire.length,m);});
test('soltar fuera y volver a pulsar dentro empieza un trazo nuevo',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(-30,50));e.on.pointerup({...e.ev(-30,50,0),type:'pointerup'});e.on.pointerdown(e.ev(60,20));assert.strictEqual(e.wire.filter(x=>x[0]==='start').length,2);assert.strictEqual(JSON.stringify(e.wire.at(-1)),JSON.stringify(['start',[60,20]]));});
test('soltar fuera sin movimiento previo fuera: el último tramo se recorta, no se aplasta contra la esquina',()=>{const e=env();e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(80,50));e.on.pointerup({...e.ev(180,180,0),type:'pointerup'});const q=e.segs.at(-1)[1];assert(near(q[0],99.5)&&Math.abs(q[1]-76)<=1.5,JSON.stringify(q));});
test('pulsar fuera del área no empieza trazo',()=>{const e=env();e.on.pointerdown(e.ev(-20,50));assert.strictEqual(e.p.active,null);assert.strictEqual(e.wire.length,0);});
test('con lápiz se comporta igual',()=>{const e=env();e.on.pointerdown(e.ev(50,50,1,'pen'));e.on.pointermove(e.ev(150,50,1,'pen'));const q=e.pts().at(-1);assert(near(q[0],99),JSON.stringify(q));e.on.pointermove(e.ev(60,60,1,'pen'));assert.strictEqual(e.p.active,null);});
test('trazo rápido dentro del área no se corta (D3)',()=>{const e=env();e.on.pointerdown(e.ev(1,1));e.on.pointermove(e.ev(98,98));e.on.pointermove(e.ev(2,97));assert.strictEqual(e.pts().length,2);assert.notStrictEqual(e.p.active,null);});
test('forma: sigue limitada al borde, sin cambio',()=>{const e=env();e.p.setShape(4);e.on.pointerdown(e.ev(50,50));e.on.pointermove(e.ev(-30,150));assert.deepStrictEqual([e.p.shapeTo.x,e.p.shapeTo.y],[0,99]);});
let bad=0;for(const [n,f] of T){try{f();console.log('  ok   '+n);}catch(err){bad++;console.log('  FALLO '+n+' · '+String(err.message).split('\n')[0]);}}
console.log(`${T.length-bad}/${T.length} correctas`);process.exit(bad?1:0);
