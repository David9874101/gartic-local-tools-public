const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..');
// Synthetic full-canvas reproduction of the old near-full fill incident.
// Desde 75cd325 los rellenos se transmiten como hace el cliente nativo (confirmado en Gartic real) y el relleno casi completo solo se
// contabiliza en safety. Esta prueba exigía el diseño anterior («solo instantánea»); ahora comprueba el vigente con las mismas
// aserciones: el relleno gigante sale una sola vez y queda contabilizado, el deshacer sin historial no envía nada y el relleno pequeño
// se envía sin contarse como gigante. Con historial, el deshacer se delega una vez en el protocolo.
const huge={color:'#171717',opacity:1,runs:Array.from({length:480},(_,y)=>[y,0,800])};
assert(huge,'Missing diagnostic fixture');
function load(history){
 const calls=[],hist=[],cancels=[],listeners={};const doc={addEventListener(n,f){listeners[n]=f},dispatchEvent(){}};
 const ctx={window:{GLTDocument:{create:()=>({observe(){},historyEvent(){return history},lastActionId(){return 1},status(){return {}},remote(){}})},GLTStrokeProtocol:{event(op){calls.push(op);return true},nativeHistory(kind,h){hist.push([kind,h])},status(){return {enabled:true,observed:true,socketOpen:true}},enable(){},subscribe(){},cancelPending(h){cancels.push(h)}},GLTEncoder:{analyze(){return {valid:true}}}},document:doc,performance:{now(){return 0}},console};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'Modulos/Lienzo/proxy.js'),'utf8'),ctx);
 ctx.window.GLTCanvasProxy.setMirrorEnabled(true);return {proxy:ctx.window.GLTCanvasProxy,calls,hist,cancels};
}
const {proxy,calls,hist,cancels}=load(null);
proxy.record({type:'fill',runs:huge.runs,color:huge.color,opacity:huge.opacity});
assert.equal(calls.length,1,'Huge fill must be transmitted exactly once');
assert.equal(calls[0].type,'fill');assert.equal(calls[0].runs.length,480,'Huge fill runs must be preserved');
assert.equal(proxy.diagnostics().safety.blockedHugeFills,1);
assert(proxy.diagnostics().safety.lastBlocked.area>=378695);
assert(/transmitida/.test(proxy.diagnostics().safety.lastBlocked.reason),'Huge fill must be recorded as transmitted');
proxy.record({type:'undo'});
assert.equal(calls.length,1,'Undo without a history event must not transmit anything');
assert.equal(hist.length+cancels.length,0,'Undo without a history event must not reach the protocol');
proxy.record({type:'fill',runs:[[10,10,20]],color:'#171717',opacity:1});
assert.equal(calls.length,2,'Small fill must be transmitted');
assert.equal(proxy.diagnostics().safety.blockedHugeFills,1,'Small fill must not count as huge');
const withHistory=load({actionId:1,kind:'fill'});
withHistory.proxy.record({type:'undo'});
assert.equal(withHistory.hist.length,1,'Undo with a history event must be delegated once');
assert.equal(withHistory.hist[0][0],'undo');assert.equal(withHistory.cancels.length,1,'Undo must cancel pending packets of that action');
console.log('PASS: synthetic giant fill transmitted once and counted, undo without history stays local, small fill transmitted, undo with history delegated');
