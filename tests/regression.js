'use strict';
const fs=require('fs');const path=require('path');const crypto=require('crypto');const cp=require('child_process');
const root=path.resolve(__dirname,'..');const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
function ok(condition,message){if(!condition)throw Error(message);console.log('PASS',message);}
ok(manifest.version==='4.7.0'&&manifest.version_name==='4.7.0 Lifecycle L3.1','versión 4.7.0 Lifecycle L3.1');
const scripts=manifest.content_scripts.flatMap(s=>s.js);
for(const file of [...new Set([...scripts,manifest.background.service_worker])]){
 const full=path.join(root,file);ok(fs.existsSync(full),`archivo existe: ${file}`);
 cp.execFileSync('node',['--check',full],{stdio:'pipe'});
}
const order=['painter.js','protocol-adapter.js','compositor.js','encoder.js','complexity.js','document.js','proxy.js'];
const lienzo=scripts.filter(s=>s.startsWith('Modulos/Lienzo/')).map(s=>path.basename(s));
for(let i=1;i<order.length;i++)ok(lienzo.indexOf(order[i-1])>=0&&lienzo.indexOf(order[i])>lienzo.indexOf(order[i-1]),`orden de carga: ${order[i-1]} -> ${order[i]}`);
const protocol=fs.readFileSync(path.join(root,'Modulos/Lienzo/ws-protocol-main.js'),'utf8');
ok(protocol.includes('packets.push({d:1,v:payload});'),'Tool 8: paquete único d:1');
const report=JSON.parse(fs.readFileSync(path.join(root,'tests','baselines','BASELINE_V450_HASHES.json'),'utf8'));
// v4.6.24: zoomer.js añade dispose() para liberar listeners al desactivar Lienzo (lifecycle-disable).
// S4 (fix/ref-privacy): core.js publica el bus privado GLTCore.events para los eventos internos.
const intentionallyModified=new Set(['core.js','Modulos/Lienzo/document.js','Modulos/Lienzo/zoomer.js','Modulos/Lienzo/painter.js','Modulos/Lienzo/protocol-adapter.js','Modulos/Lienzo/test-canvas.js','Modulos/Lienzo/ws-protocol-main.js','Modulos/Lienzo/native-dom.js','Modulos/Lienzo/proxy.js','content.js','background.js']);
for(const [file,hash] of Object.entries(report.protected)){
 if(intentionallyModified.has(file)){console.log(`INFO archivo auditado y cambiado: ${file}`);continue;}
 const current=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');ok(current===hash,`base preservada: ${file}`);
}
ok(!protocol.includes('const first=polygon[0],strokeId=nextId++'),'Lazo sin Tool 1 de contorno extra');
ok(protocol.includes("packets.push({d:1,v:payload});"),'Tool 8 único por región');
ok(protocol.includes("function bootstrapWhite(){bootstrap.attempted++;"),'Calibración protegida sin falsificar turno');
console.log('OK: smoke/regression local; no valida servidor Gartic.');
