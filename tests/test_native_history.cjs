const vm=require('vm'),fs=require('fs'),assert=require('assert');
class EventTargetFake{constructor(){this.handlers=new Map()}addEventListener(n,fn){const a=this.handlers.get(n)||[];a.push(fn);this.handlers.set(n,a)}dispatchEvent(e){for(const f of this.handlers.get(e.type)||[])f(e);return true}}
class WS extends EventTargetFake{constructor(url){super();this.url=url;this.readyState=1;this.sent=[];}send(raw){this.sent.push(raw)}}
const document=new EventTargetFake(),window={WebSocket:WS},context={window,document,CustomEvent:class{constructor(type,options={}){this.type=type;this.detail=options.detail}},Event:class{constructor(type){this.type=type}},setTimeout,Date,Math,JSON,Map,Set,WeakSet,Uint8Array,Array,Number,String,Object,Promise,console};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../Modulos/Lienzo/ws-protocol-main.js','utf8'),context);
const ws=new window.WebSocket('wss://garticphone.com/socket');ws.send('42[2,7,{"t":0,"d":1,"v":[1,1,["#171717",6,10],400,200]}]');
const command=detail=>document.dispatchEvent({type:'glt:protocol-command',detail});const status=()=>{let v;document.addEventListener('glt:protocol-status',e=>v=e.detail);document.dispatchEvent({type:'glt:protocol-query'});return v};
command({kind:'enable',value:true});
command({kind:'start',strokeId:7,sourceStrokeId:7,tool:'brush',point:[90,50],size:6,color:'#171717',opacity:1});
command({kind:'end',strokeId:7,sourceStrokeId:7,cancel:false});
setTimeout(()=>{const before=status();assert(before.confirmedSocketWrites>=2,'stroke written');command({kind:'cancel-pending',actionId:1,sourceStrokeId:7});command({kind:'remote-undo',actionId:1,sourceStrokeId:7});setTimeout(()=>{const after=status();assert.equal(after.nativeHistory.undoWritten,1,'undo written');assert(ws.sent.some(m=>JSON.parse(m.slice(m.indexOf('[')))[2].d===2));command({kind:'remote-redo',actionId:1,sourceStrokeId:7});setTimeout(()=>{const end=status();assert.equal(end.nativeHistory.redoWritten,1,'redo written');console.log('PASS: brush local actionId=1, sourceStrokeId=7, undo d=2 and redo d=1; writes',end.confirmedSocketWrites)},50)},50)},550);
