// D4: la configuración de un trazo se fija al empezar. Lo que cambie durante el trazo vale para el siguiente.
// Pintor real con un canvas simulado que anota el color y el grosor con que se pinta cada segmento.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
function env(){const log=[];
 class ImageData{constructor(w,h){this.width=w;this.height=h;this.data=new Uint8ClampedArray(w*h*4);}}
 const mk=()=>({strokeStyle:'',fillStyle:'',lineWidth:0,globalAlpha:1,save(){},restore(){},setTransform(){},fillRect(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},rect(){},bezierCurveTo(){},closePath(){},arc(){},
  stroke(){log.push({color:this.strokeStyle,width:this.lineWidth,alpha:this.globalAlpha});},fill(){log.push({color:this.fillStyle,alpha:this.globalAlpha,fill:true});},drawImage(){},putImageData(){},getImageData(x,y,w,h){const o=new ImageData(w,h);o.data[0]=this.n=(this.n||0)+1;return o;}});
 const ctx=mk(),on={},canvas={width:4,height:4,getContext:()=>ctx,addEventListener(t,f){const g=on[t];on[t]=g?(e=>{g(e);f(e);}):f;},hasPointerCapture:()=>false,setPointerCapture(){},releasePointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:4,height:4})};
 const window={addEventListener(){}},sb={window,ImageData,AbortController,document:{addEventListener(){}},console};vm.createContext(sb);
 vm.runInContext((fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/size-policy.js'),'utf8')+'\n;'+fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/painter.js'),'utf8')),sb);
 const wire=[];window.GLTCanvasProxy={beginStroke:o=>{wire.push(o);return wire.length;},moveStroke(){},endStroke(){},stagePixelChange(){},record(o){wire.push(o);}};
 const p=new window.GLTPainter(canvas);p.setColor('#111111');p.setSize(10);p.setOpacity(.5);return {p,log,wire,on};}
const ev=(x,y)=>({pointerId:1,pointerType:'mouse',button:0,isPrimary:true,offsetX:x,offsetY:y,clientX:x,clientY:y,preventDefault(){}});
const down=e=>e.on.pointerdown(ev(1,1)),move=(e,x=2,y=2)=>e.on.pointermove(ev(x,y)),up=(e,x=2,y=2)=>e.on.pointerup({...ev(x,y),type:'pointerup'});
const T=[],test=(n,f)=>T.push([n,f]);
test('grosor cambiado a mitad: el resto del trazo conserva el inicial',()=>{const e=env();down(e);e.log.length=0;e.p.setSize(36);e.p.stroke({x:1,y:1},{x:2,y:2});assert.strictEqual(e.log[0].width,10);});
test('color cambiado a mitad: el resto del trazo conserva el inicial',()=>{const e=env();down(e);e.log.length=0;e.p.setColor('#FF0000');e.p.stroke({x:1,y:1},{x:2,y:2});assert.strictEqual(e.log[0].color,'#111111');});
test('el siguiente trazo usa lo nuevo',()=>{const e=env();down(e);e.p.setSize(36);e.p.setColor('#FF0000');e.p.finishActive(false);down(e);e.log.length=0;move(e);assert.strictEqual(e.log[0].width,36);assert.strictEqual(e.log[0].color,'#FF0000');});
test('los controles siguen mostrando el valor nuevo durante el trazo',()=>{const e=env();down(e);e.p.setSize(36);assert.strictEqual(e.p.size,36);});
test('lo enviado al inicio y lo pintado coinciden',()=>{const e=env();down(e);e.p.setSize(36);e.log.length=0;move(e);assert.strictEqual(e.log[0].width,e.wire[0].size);});
test('forma: se pinta y se registra con la configuración inicial',()=>{const e=env();e.p.setShape(4);down(e);e.p.setSize(36);e.p.setColor('#FF0000');e.log.length=0;up(e,3,3);assert.strictEqual(e.log.at(-1).width,10);const r=e.wire.at(-1);assert.strictEqual(r.size,10);assert.strictEqual(r.color,'#111111');});
test('lazo: se rellena y se registra con la configuración inicial',()=>{const e=env();e.p.setTool('lasso');down(e);e.p.setColor('#FF0000');e.p.setOpacity(1);move(e,3,1);move(e,3,3);up(e,1,3);const r=e.wire.at(-1);assert.strictEqual(r.color,'#111111');assert.strictEqual(r.opacity,.5);});
test('borrador: el grosor no cambia a mitad',()=>{const e=env();e.p.setTool('eraser');down(e);e.log.length=0;e.p.setSize(80);e.p.stroke({x:1,y:1},{x:2,y:2});assert.strictEqual(e.log[0].width,10);assert.strictEqual(e.log[0].color,'#ffffff');});
let bad=0;for(const [n,f] of T){try{f();console.log('  ok   '+n);}catch(err){bad++;console.log('  FALLO '+n+' · '+String(err.message).split('\n')[0]);}}
console.log(`${T.length-bad}/${T.length} correctas`);process.exit(bad?1:0);
