'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
// Dependencia de desarrollo declarada en tests/package.json (cd tests && npm install). Sin ella la prueba falla con este mensaje: no
// se da por superada.
let napi;try{napi=require('@napi-rs/canvas');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;throw Error('Dependencia de desarrollo ausente: @napi-rs/canvas. Instálala con «cd tests && npm install» (ver tests/package.json).');}
const {createCanvas,ImageData}=napi;const root=path.resolve(__dirname,'..');
class Bus{constructor(){this.handlers={};}addEventListener(n,f){(this.handlers[n]??=[]).push(f);}dispatchEvent(e){for(const f of this.handlers[e.type]||[])f(e);return true;}}
class Event{constructor(type,init={}){this.type=type;Object.assign(this,init);}}
function environment(){const window=new Bus(),document=new Bus();window.window=window;const writes=[];class WS extends Bus{constructor(){super();this.url='wss://test.invalid';this.readyState=1;}send(raw){if(this.fail||this.failAfter!=null&&writes.length>=this.failAfter)throw Error('simulated failure');writes.push(raw);}}
 window.WebSocket=WS;const env={window,document,CustomEvent:Event,Event,ImageData,Uint8Array,Uint32Array,performance,console,Date,AbortController,setTimeout:(f)=>setTimeout(f,0)};vm.createContext(env);const load=f=>vm.runInContext(fs.readFileSync(path.join(root,'Modulos/Lienzo',f),'utf8'),env);load('snapshot.js');return {window,document,env,load,writes};}
// Protocolo: desde S4 (b) MAIN y el adaptador del mundo aislado hablan por el canal privado (protocol-contract.js, protocol-channel.js).
// Se cargan en el orden de manifest.json (snapshot.js también en MAIN, antes de ws-protocol-main.js) en un contexto propio, con un WebSocket simulado que registra las escrituras y puede fallar. Temporizadores acelerados, como en environment().
// Esta prueba define su propio Event más arriba: el mundo del protocolo usa las clases globales de Node.
class PMouseEvent extends globalThis.Event{constructor(t,o={}){super(t,o);this._r=o.relatedTarget??null;}get relatedTarget(){return this._r;}}
function protocolWorld(){const writes=[];class WS extends EventTarget{constructor(u){super();this.url=u;this.readyState=1;}send(raw){if(this.fail||this.failAfter!=null&&writes.length>=this.failAfter)throw Error('simulated failure');writes.push(raw);}}
 const document=new EventTarget();document.createElement=()=>new EventTarget();
 const ctx={window:{WebSocket:WS},location:{pathname:'/draw',search:''},document,EventTarget,Event:globalThis.Event,CustomEvent:globalThis.CustomEvent,MouseEvent:PMouseEvent,Reflect,setTimeout:(f)=>setTimeout(f,0),clearTimeout,Date,Math,JSON,Promise,Uint8Array,Map,WeakSet,Set,Array,Number,String,Object,console};
 vm.createContext(ctx);for(const f of ['protocol-contract.js','protocol-channel.js','snapshot.js','size-policy.js','ws-protocol-main.js','protocol-adapter.js'])vm.runInContext(fs.readFileSync(path.join(root,'Modulos/Lienzo',f),'utf8'),ctx);
 return {P:ctx.window.GLTStrokeProtocol,WebSocket:ctx.window.WebSocket,writes};}
function canvas(){const c=createCanvas(800,480);c.style={};c.getBoundingClientRect=()=>({left:0,top:0,x:0,y:0,width:800,height:480,right:800,bottom:480});c.handlers={};c.addEventListener=(n,f)=>c.handlers[n]=f;c.hasPointerCapture=()=>false;c.setPointerCapture=()=>{};return c;}
function painter(e){e.load('painter.js');const p=new e.window.GLTPainter(canvas());p.preview=canvas();return p;}
let tests=0;function ok(v,msg){assert(v,msg);tests++;console.log('PASS',msg);}
function compare(codec,s,plan){const out=new Uint8Array(codec.W*codec.H*3);for(const p of plan.packets){const col=p.color.match(/\w\w/g).map(v=>parseInt(v,16));p.rects.forEach((r,i)=>{const [x,y,w,h,parent]=r;okGeometry(x,y,w,h);if(i){assert(parent%5===0&&parent/5<i);const a=p.rects[parent/5];assert(Math.min(x+w,a[0]+a[2])>Math.max(x,a[0])&&Math.abs(y-a[1])===2);}for(let yy=y/2;yy<(y+h)/2;yy++)for(let xx=x/2;xx<(x+w)/2;xx++)out.set(col,(yy*codec.W+xx)*3);});}
 for(let i=0;i<s.cells.length;i++){const col=s.palette[s.cells[i]].match(/\w\w/g).map(v=>parseInt(v,16));for(let k=0;k<3;k++)assert.equal(out[i*3+k],col[k]);}return out;}
function okGeometry(x,y,w,h){assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=1516&&y+h<=848);}
async function main(){const e=environment(),codec=e.window.GLTSnapshot,p=painter(e);let latest;
 function check(name,draw){p.clear(false);draw(p);const s=codec.build(p.snapshot()),plan=codec.plan(s);compare(codec,s,plan);console.log('METRIC',name,JSON.stringify({colors:s.paletteSize,packets:plan.total,rmse:s.rmse}));ok(true,name+' reconstrucción exacta de la cuadrícula codificada');latest=s;return s;}
 check('blanco',()=>{});
 check('relleno negro completo',p=>{p.color='#171717';p.fill({x:0,y:0});});
 check('detalle horizontal 1px',p=>{p.ctx.fillStyle='#000';p.ctx.fillRect(0,8,800,1);});ok(latest.palette.some(c=>c!=='#FFFFFF'),'fila fina conservada');
 check('80 componentes desconectados',p=>{p.ctx.fillStyle='#F00000';for(let i=0;i<80;i++)p.ctx.fillRect((i%20)*35,Math.floor(i/20)*35,12,12);});
 check('lazos superpuestos 25/33/58%',p=>{for(const [x,a] of [[10,.25],[100,.33],[200,.58]]){p.opacity=a;p.color='#171717';p.lassoPoints=[{x,y:20},{x:x+200,y:20},{x:x+200,y:240},{x,y:240}];p.completeLasso();}});
 check('degradado',p=>{const g=p.ctx.createLinearGradient(0,0,800,0);g.addColorStop(0,'#FF0000');g.addColorStop(1,'#0000FF');p.ctx.fillStyle=g;p.ctx.fillRect(0,0,800,480);});
 p.clear(false);p.undoStack=[];p.redoStack=[];p.opacity=1;p.color='#111111';p.fill({x:0,y:0});p.undo();ok(p.snapshot().data[0]===255,'deshacer relleno restaura blanco');p.redo();ok(p.snapshot().data[0]===17,'rehacer restaura relleno');p.undo();p.color='#FF0000';p.fill({x:0,y:0});ok(!p.redo(),'nueva rama descarta rehacer');
 p.tool='eraser';p.opacity=.25;p.prepareStroke();ok(p.strokeOpacity===1,'goma opaca independiente de opacidad del pincel');
 p.clear(false);p.tool='brush';p.opacity=1;p.size=6;p.color='#000000';
 // El pintor sitúa el puntero con clientX/clientY respecto a su rectángulo (lienzo de 800×480 en el origen: client = offset).
 const evt={pointerId:1,pointerType:'mouse',button:0,offsetX:20,offsetY:20,clientX:20,clientY:20,preventDefault(){}};
 p.canvas.handlers.pointerdown(evt);p.canvas.handlers.pointermove({...evt,offsetX:80,clientX:80,getCoalescedEvents:()=>[]});p.finishActive(false);
 ok(p.ctx.getImageData(60,20,1,1).data[0]===0,'lista coalescida vacía conserva movimiento');
 p.canvas.handlers.pointerdown({...evt,offsetY:50,clientY:50});p.canvas.handlers.pointerup({...evt,type:'pointerup',clientX:120,clientY:50,offsetX:120,offsetY:50});
 ok(p.ctx.getImageData(100,50,1,1).data[0]===0,'pointerup conserva último segmento');
 const logPath=process.argv[2];if(logPath){const log=JSON.parse(fs.readFileSync(logPath));p.clear(false);p.undoStack=[];p.redoStack=[];let previous;
 for(const op of log.operations){if(op.type==='stroke:start'){p.tool=op.tool;p.color=op.color;p.opacity=op.opacity;p.size=op.size;p.beginChange();p.prepareStroke();previous={x:op.point[0],y:op.point[1]};p.stroke(previous,previous);}else if(op.type==='stroke:move'){for(const pt of op.points){const next={x:pt[0],y:pt[1]};p.stroke(previous,next);previous=next;}}else if(op.type==='stroke:end')p.finishStroke(true);else if(op.type==='undo')p.undo();else if(op.type==='redo')p.redo();else if(op.type==='lasso'){p.color=op.color;p.opacity=op.opacity;p.lassoPoints=op.points.map(([x,y])=>({x,y}));p.completeLasso();}}
 const s=codec.build(p.snapshot()),plan=codec.plan(s);const out=compare(codec,s,plan);console.log('METRIC registro12',JSON.stringify({operations:log.operations.length,colors:s.paletteSize,packets:plan.total,rmse:s.rmse}));ok(true,'registro real 12: render y reconstrucción');fs.mkdirSync(path.join(root,'tests/results'),{recursive:true});fs.writeFileSync(path.join(root,'tests/results/laboratorio.png'),p.canvas.toBuffer('image/png'));const c=createCanvas(codec.W,codec.H),im=new ImageData(codec.W,codec.H);for(let i=0;i<s.cells.length;i++){im.data.set(out.subarray(i*3,i*3+3),i*4);im.data[i*4+3]=255;}c.getContext('2d').putImageData(im,0,0);fs.writeFileSync(path.join(root,'tests/results/reconstruccion.png'),c.toBuffer('image/png'));latest=s;}
 const pw=protocolWorld(),P=pw.P;e.writes=pw.writes;const ws=new pw.WebSocket('wss://garticphone.com/socket');ws.send('42[2,7,{"t":7,"d":1,"v":[1,1,["#000000",6,10],0,0]}]');P.enable(true);e.writes.length=0;
 const bad={...latest,cells:latest.cells.slice()};bad.cells[0]=999;ok(!P.snapshot(bad),'emisor devuelve rechazo real');await new Promise(r=>setTimeout(r,5));ok(e.writes.length===0,'rechazo no envía fondo ni paquete');
 ok(P.snapshot(latest),'plan completo aceptado');ok(!P.snapshot(latest),'doble clic rechazado');await drain(P);const plan=codec.plan(latest);ok(e.writes.length===plan.total,'todos los paquetes escritos');for(let i=0;i<plan.total;i++){const wire=JSON.parse(e.writes[i].slice(2))[2];assert.equal(wire.t,7);assert.equal(wire.d,1);assert.equal(wire.v[0],8);assert.equal(wire.v[2][1],10);assert.deepEqual(wire.v.slice(3),Array.from(plan.packets[i].rects.flat()));}ok(true,'paquetes WebSocket coinciden con simulación');ok(P.status().snapshotTransfer.state==='complete','progreso completo');
 e.writes.length=0;ws.fail=true;ok(P.snapshot(latest),'prepara fallo de transporte');await drain(P);ok(e.writes.length===0,'error detiene resto del envío');ok(P.status().snapshotTransfer.state==='failed','fallo visible');ws.fail=false;
 e.writes.length=0;ws.failAfter=3;ok(P.snapshot(latest),'prueba interrupción parcial');await drain(P);ok(e.writes.length===3,'fallo tras tres paquetes cancela el resto');ok(P.status().snapshotTransfer.state==='failed','envío parcial no se marca completo');ws.failAfter=null;
 e.writes.length=0;ok(P.snapshot(latest),'reintento permitido');ws.send('42[2,7,{"t":8,"d":1,"v":[1,2,["#000000",6,10],0,0]}]');e.writes.length=0;await drain(P);ok(e.writes.length===0,'cambio de turno cancela paquetes antiguos');
 console.log('TOTAL',tests,'PASS; simulación local, no servidor real.');}
async function drain(P){for(let i=0;i<2000&&P.status().queued;i++)await new Promise(r=>setTimeout(r,2));assert.equal(P.status().queued,0);}
main().catch(e=>{console.error(e);process.exitCode=1;});
