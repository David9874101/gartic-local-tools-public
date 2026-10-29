const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Evt {constructor(type,opts={}){this.type=type;this.detail=opts.detail;this.data=opts.data;}}
class Target {constructor(){this.l={}}addEventListener(t,f){(this.l[t]??=[]).push(f)}dispatchEvent(e){for(const f of this.l[e.type]||[])f(e);return true}}
class Socket extends Target {constructor(url){super();this.url=url;this.readyState=1;this.sent=[]}send(data){this.sent.push(data)}}
const doc=new Target();const context={window:{WebSocket:Socket},document:doc,CustomEvent:Evt,Event:Evt,Date,Math,JSON,Promise,Uint8Array,Map,WeakSet,Set,Array,Number,String,Object,console,setTimeout};vm.createContext(context);
vm.runInContext(fs.readFileSync(__dirname+'/../Modulos/Lienzo/ws-protocol-main.js','utf8'),context);
const ws=new context.window.WebSocket('wss://garticphone.com/socket');
ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#000000",5,10],30,40]}]');
let last=null;doc.addEventListener('glt:protocol-status',e=>last=e.detail);
function cmd(x){doc.dispatchEvent(new Evt('glt:protocol-command',{detail:x}))}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 cmd({kind:'enable',value:true});
 // One GLT action becomes 2 Tool8 packets: undo reverse and redo original.
 cmd({kind:'lasso',actionId:13,points:[[100,100],[200,100],[200,200],[100,200]],color:'#171717',opacity:1});
 await wait(600);
 let originals=ws.sent.slice(1).map(x=>JSON.parse(x.slice(2))[2]).filter(p=>p.d===1 && p.v[0]===8);
 assert(originals.length>0,'tool8 fill missing');
 cmd({kind:'remote-undo',actionId:13});await wait(80);
 let undo=ws.sent.slice(1).map(x=>JSON.parse(x.slice(2))[2]).filter(p=>p.d===2);
 assert.strictEqual(undo.length,originals.length);assert(undo.every(p=>Number.isInteger(p.v)));
 assert.deepStrictEqual(undo.map(p=>p.v),originals.map(p=>p.v[1]).reverse());
 cmd({kind:'remote-redo',actionId:13});await wait(80);
 const redo=ws.sent.slice(1).map(x=>JSON.parse(x.slice(2))[2]).filter(p=>p.d===1&&p.v[0]===8).slice(originals.length);
 assert.strictEqual(redo.length,originals.length);
 assert.deepStrictEqual(redo.map(p=>p.v[1]),originals.map(p=>p.v[1]));
 // Stroke: redundant d3 frames must become ONE remote undo and ONE full redo.
 cmd({kind:'start',strokeId:55,sourceStrokeId:55,tool:'brush',color:'#171717',opacity:1,size:6,point:[100,200]});
 cmd({kind:'move',strokeId:55,sourceStrokeId:55,points:[[110,200],[120,200]]});
 cmd({kind:'end',strokeId:55,sourceStrokeId:55});
 await wait(450);
 const before=ws.sent.length;
 cmd({kind:'remote-undo',sourceStrokeId:55});await wait(80);
 assert.equal(ws.sent.length,before+1);assert.equal(JSON.parse(ws.sent.at(-1).slice(2))[2].d,2);
 cmd({kind:'remote-redo',sourceStrokeId:55});await wait(270);
 const replay=ws.sent.slice(before+1).map(x=>JSON.parse(x.slice(2))[2]);
 // v4.6.24: rehacer nativo observado = UN d:1 con el trazo acumulado completo (REA_FINDINGS).
 assert.equal(replay.length,1,'rehacer de pincel = un solo paquete');
 assert.equal(replay[0].d,1);assert.equal(replay[0].v[0],1);
 const last=replay.at(-1);assert(last.v.length>5,'el d:1 de rehacer incluye todas las coordenadas');assert.equal(JSON.parse(JSON.stringify((()=>{let state;doc.addEventListener('glt:protocol-status',e=>state=e.detail);doc.dispatchEvent(new Evt('glt:protocol-query'));return state.nativeHistory})())).failures,0);
 console.log('PASS: Tool8 undo reverse, redo original; Tool1 undo once, redo full coords. History stats:',last===null?'':JSON.stringify((()=>{let state;doc.addEventListener('glt:protocol-status',e=>state=e.detail);doc.dispatchEvent(new Evt('glt:protocol-query'));return state.nativeHistory})()));
})().catch(e=>{console.error(e);process.exitCode=1})
