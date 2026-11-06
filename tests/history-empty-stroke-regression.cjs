// D2: un trazo que no cambia píxeles forma parte del historial remoto, así que también ocupa su sitio en la pila local.
// Pintor y registro reales con un canvas simulado: tras cada paso, las dos pilas deben señalar la misma acción.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..'),W=4,H=4;
function env(){const pixels=new Uint8ClampedArray(W*H*4).fill(255);
 class ImageData{constructor(w,h){this.width=w;this.height=h;this.data=new Uint8ClampedArray(w*h*4);}}
 const ctx={lineCap:'',lineJoin:'',save(){},restore(){},setTransform(){},fillRect(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc(){},fill(){},
  getImageData(x,y,w,h){const o=new ImageData(w,h);for(let j=0;j<h;j++)for(let i=0;i<w*4;i++)o.data[j*w*4+i]=pixels[(j+y)*W*4+x*4+i];return o;},
  putImageData(im,x,y){for(let j=0;j<im.height;j++)for(let i=0;i<im.width*4;i++)pixels[(j+y)*W*4+x*4+i]=im.data[j*im.width*4+i];}};
 const canvas={width:W,height:H,getContext:()=>ctx,addEventListener(){},hasPointerCapture:()=>false};
 const window={};const sandbox={window,ImageData,AbortController,JSON,document:{addEventListener(){}},console};sandbox.globalThis=sandbox;vm.createContext(sandbox);
 for(const f of ['size-policy.js','document.js','painter.js'])vm.runInContext(fs.readFileSync(path.join(root,'Modulos/Lienzo',f),'utf8'),sandbox);
 window.addEventListener=()=>{};
 const ledger=window.GLTDocument.create(),wire=[];let seq=0,sid=0;const rec=o=>ledger.observe({...o,sequence:++seq});
 window.GLTCanvasProxy={beginStroke:o=>{const id=++sid;rec({type:'stroke:start',strokeId:id,point:[0,0],...o});return id;},moveStroke(){},endStroke:(id,c)=>rec({type:c?'stroke:cancel':'stroke:end',strokeId:id}),stagePixelChange:c=>ledger.stagePixelChange(c),
  record(o){rec(o);if(o.type==='undo'||o.type==='redo')wire.push([o.type,ledger.historyEvent()?.sourceStrokeId??null]);}};
 const painter=new window.GLTPainter(canvas);
 // Un trazo completo. mark: valor que deja en un píxel propio (null = no cambia nada); cancel: pointercancel.
 const stroke=(mark=null,{cancel=false}={})=>{const id=window.GLTCanvasProxy.beginStroke({tool:'brush',color:'#000000',opacity:1,size:1,device:'mouse'});painter.beginChange();painter.active=1;painter.liveStrokeId=id;if(mark!==null){const i=mark*4;pixels[i]=0;}painter.finishActive(cancel);return id;};
 return {window,painter,ledger,wire,pixels,stroke,dark:()=>{const r=[];for(let i=0;i<W*H;i++)if(pixels[i*4]===0)r.push(i);return r;},aligned:()=>painter.undoStack.length===ledger.cursor};}
const eq=(a,b)=>assert.deepStrictEqual([...a],[...b]);
const T=[];const test=(n,f)=>T.push([n,f]);
test('trazo invisible: las dos pilas crecen a la vez',()=>{const e=env();e.stroke(1);e.stroke();assert.strictEqual(e.painter.undoStack.length,2);assert(e.aligned());});
test('deshacer quita lo mismo en ambos lados',()=>{const e=env();const a=e.stroke(1),n=e.stroke();assert.strictEqual(e.painter.undo(),true);eq(e.dark(),[1]);assert.deepStrictEqual(e.wire,[['undo',n]]);e.painter.undo();eq(e.dark(),[]);assert.deepStrictEqual(e.wire[1],['undo',a]);});
test('deshacer y rehacer consecutivos no se desalinean',()=>{const e=env();e.stroke(1);e.stroke();e.stroke(2);for(let k=0;k<3;k++){e.painter.undo();assert(e.aligned(),'undo '+k);}eq(e.dark(),[]);for(let k=0;k<3;k++){e.painter.redo();assert(e.aligned(),'redo '+k);}eq(e.dark(),[1,2]);assert.strictEqual(e.wire.length,6);});
test('un trazo invisible vacía rehacer, como en el registro',()=>{const e=env();e.stroke(1);e.stroke(2);e.painter.undo();e.stroke();assert.strictEqual(e.painter.redoStack.length,0);assert.strictEqual(e.painter.redo(),false);eq(e.dark(),[1]);assert(e.aligned());});
test('el registro no anota un error por el trazo invisible',()=>{const e=env();e.stroke(1);e.stroke();assert.deepStrictEqual([...e.ledger.errors],[]);assert.strictEqual(e.ledger.staged.length,0);});
test('un trazo cancelado no deja entrada',()=>{const e=env();e.stroke(1);e.stroke(null,{cancel:true});assert.strictEqual(e.painter.undoStack.length,1);});
test('sin registro remoto (boceto local) no se añade entrada',()=>{const e=env();e.painter.localOnly=true;e.painter.beginChange();e.painter.active=1;e.painter.finishActive(false);assert.strictEqual(e.painter.undoStack.length,0);});
test('forma sin cambio de píxeles: sigue sin entrada ni registro',()=>{const e=env();e.painter.beginChange();assert.strictEqual(e.painter.commitChange(),false);assert.strictEqual(e.painter.undoStack.length,0);});
let bad=0;for(const [n,f] of T){try{f();console.log('  ok   '+n);}catch(err){bad++;console.log('  FALLO '+n+' · '+String(err.message).split('\n')[0]);}}
console.log(`${T.length-bad}/${T.length} correctas`);process.exit(bad?1:0);
