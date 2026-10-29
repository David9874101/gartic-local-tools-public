'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const window={};vm.runInNewContext(fs.readFileSync(path.join(root,'Modulos/Lienzo/document.js'),'utf8'),{window,Uint8Array,Number,Map,JSON,Math,Set});
const d=window.GLTDocument.create();
function change(){const data=new Uint8Array([0,0,0,255]);d.stagePixelChange({x:0,y:0,before:{width:1,height:1,data},after:{width:1,height:1,data}})}
function stroke(id,seq){change();d.observe({type:'stroke:start',strokeId:id,point:[1,1],sequence:seq});d.observe({type:'stroke:end',strokeId:id,sequence:seq+1})}
stroke(1,1);stroke(2,3);d.remote({stage:'written',packetId:200,sourceStrokeId:2});d.observe({type:'undo',sequence:5});assert.equal(d.historyEvent().sourceStrokeId,2);assert.equal(d.status().remoteDivergences,1);
stroke(3,6);assert.equal(d.status().discardedActions,1);assert.equal(d.status().total,2);assert.equal(d.actions[1].id,3);
d.remote({stage:'written',packetId:300,sourceStrokeId:3});assert.equal(d.status().remoteDivergences,2); // discarded old write + undo, not ID/cursor false positive
const pre=d.status().remoteDivergences;d.remote({stage:'written',packetId:201,sourceStrokeId:2});assert.equal(d.status().remoteDivergences,pre+1);assert(d.discarded[0].remote.packetIds.includes(201));
const src=fs.readFileSync(path.join(root,'Modulos/Lienzo/ws-protocol-main.js'),'utf8');assert(src.includes('cancelledStrokes.has(meta.sourceStrokeId)'));assert(src.includes('if(x1<=x0&&xx[i+1]>xx[i])'));assert(src.includes('if(!covered&&b>a)'));assert(src.includes('packets.push({d:1,v:payload});'));
console.log('PASS historial: undo, bifurcación, acción válida y paquete tardío');console.log('PASS mínimo de celda y formato Tool 8 preservado');
