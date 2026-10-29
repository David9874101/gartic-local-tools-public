const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..');
// Synthetic full-canvas reproduction of the old near-full fill incident.
const huge={color:'#171717',opacity:1,runs:Array.from({length:480},(_,y)=>[y,0,800])};
assert(huge,'Missing diagnostic fixture');
const calls=[],listeners={};const doc={addEventListener(n,f){listeners[n]=f},dispatchEvent(){}};
const ctx={window:{GLTDocument:{create:()=>({observe(){},historyEvent(){return null},lastActionId(){return 1},status(){return {}},remote(){}})},GLTStrokeProtocol:{event(op){calls.push(op);return true},status(){return {enabled:true,observed:true,socketOpen:true}},enable(){},subscribe(){},cancelPending(){}},GLTEncoder:{analyze(){return {valid:true}}}},document:doc,performance:{now(){return 0}},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'Modulos/Lienzo/proxy.js'),'utf8'),ctx);
ctx.window.GLTCanvasProxy.setMirrorEnabled(true);
const proxy=ctx.window.GLTCanvasProxy;
proxy.record({type:'fill',runs:huge.runs,color:huge.color,opacity:huge.opacity});
assert.equal(calls.length,0,'Huge fill transmitted');
assert.equal(proxy.diagnostics().safety.blockedHugeFills,1);
assert(proxy.diagnostics().safety.lastBlocked.area>=378695);
proxy.record({type:'undo'});
assert.equal(calls.length,0,'Undo must remain local');
proxy.record({type:'fill',runs:[[10,10,20]],color:'#171717',opacity:1});
assert.equal(calls.length,0,'Small fills must remain local until explicit snapshot');
console.log('PASS: synthetic giant fill, undo and small fill remain local (snapshot-only)');
