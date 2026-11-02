// D1b: el registro distingue local, pendiente, enviado y no enviado por acción. «Enviado» significa escrito en el socket, nada
// más: el servidor no confirma trazos durante la ronda, así que ningún estado afirma que Gartic los aceptó.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const sb={window:{},JSON};vm.createContext(sb);vm.runInContext(fs.readFileSync(path.join(__dirname,'../Modulos/Lienzo/document.js'),'utf8'),sb);
const make=()=>{const d=sb.window.GLTDocument.create();let seq=0,sid=0;const px=()=>({x:0,y:0,before:{width:1,height:1,data:[0]},after:{width:1,height:1,data:[1]}});
 const stroke=()=>{const id=++sid;d.observe({type:'stroke:start',strokeId:id,point:[0,0],sequence:++seq});d.stagePixelChange(px());d.observe({type:'stroke:end',strokeId:id,sequence:++seq});return id;};
 const ev=(stage,id,dd=1)=>d.remote({stage,d:dd,tool:1,packetId:1000+id,sourceStrokeId:id,actionId:null});
 const fill=()=>{d.stagePixelChange(px());d.observe({type:'fill',sequence:++seq});return d.lastActionId();};
 return {d,stroke,ev,fill,undo(){d.observe({type:'undo',sequence:++seq});},redo(){d.observe({type:'redo',sequence:++seq});}};};
const T=[],test=(n,f)=>T.push([n,f]);
test('sin paquetes la acción es local',()=>{const e=make();e.stroke();const r=e.d.delivery();assert.strictEqual(r.local,1);assert.strictEqual(r.total,1);});
test('en cola es pendiente; escrita es enviada',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a);assert.strictEqual(e.d.delivery().pendiente,1);e.ev('written',a);const r=e.d.delivery();assert.strictEqual(r.pendiente,0);assert.strictEqual(r.enviado,1);});
test('un d:3 consolidado no deja la acción pendiente',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a,1);e.ev('scheduled',a,3);e.ev('scheduled',a,3);e.ev('written',a,1);e.ev('coalesced',a,3);e.ev('written',a,3);const r=e.d.delivery();assert.strictEqual(r.pendiente,0);assert.strictEqual(r.enviado,1);});
test('descartada al cerrar es no enviada',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a);e.ev('cancelled',a);const r=e.d.delivery();assert.strictEqual(r.noEnviado,1);assert.strictEqual(r.parcial,0);assert.strictEqual(r.enviado,0);});
test('inicio escrito y final descartado: no enviada y parcial',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a,1);e.ev('written',a,1);e.ev('scheduled',a,3);e.ev('cancelled',a,3);const r=e.d.delivery();assert.strictEqual(r.noEnviado,1);assert.strictEqual(r.parcial,1);});
test('lo deshecho no cuenta como pérdida',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a);e.undo();e.ev('cancelled',a);const r=e.d.delivery();assert.strictEqual(r.noEnviado,0);assert.strictEqual(r.total,0);});
test('rehacer y escribir recupera el estado enviado',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a);e.undo();e.ev('cancelled',a);e.redo();assert.strictEqual(e.d.delivery().noEnviado,1);e.ev('scheduled',a);e.ev('written',a);const r=e.d.delivery();assert.strictEqual(r.noEnviado,0);assert.strictEqual(r.enviado,1);});
test('paquetes de una cubeta por actionId',()=>{const e=make();const id=e.fill();e.d.remote({stage:'scheduled',d:1,tool:8,packetId:7,sourceStrokeId:null,actionId:id});e.d.remote({stage:'cancelled',d:1,tool:8,packetId:7,sourceStrokeId:null,actionId:id});assert.strictEqual(e.d.delivery().noEnviado,1);});
test('la marca limita la cuenta a la ronda',()=>{const e=make();e.ev('cancelled',e.stroke());const m=e.d.mark();const b=e.stroke();e.ev('scheduled',b);e.ev('written',b);const r=e.d.delivery(m);assert.strictEqual(r.total,1);assert.strictEqual(r.noEnviado,0);const m2=e.d.mark();e.stroke();assert.strictEqual(e.d.delivery(m,m2).total,1);});
test('ningún estado afirma confirmación del servidor',()=>{const e=make();const a=e.stroke();e.ev('scheduled',a);e.ev('written',a);assert(!Object.keys(e.d.delivery()).some(k=>/confirm|acept/i.test(k)));});
let bad=0;for(const [n,f] of T){try{f();console.log('  ok   '+n);}catch(err){bad++;console.log('  FALLO '+n+' · '+String(err.message).split('\n')[0]);}}
console.log(`${T.length-bad}/${T.length} correctas`);process.exit(bad?1:0);
