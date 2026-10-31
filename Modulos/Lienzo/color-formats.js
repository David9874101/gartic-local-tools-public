// Colores de GLT: conversiones HSV/RGB/HEX y formatos de conjuntos de colores (importación y exportación). Sin DOM ni
// almacenamiento: funciones puras, cargables también en Node para las pruebas (tests/color-formats-tests.js).
// Estado de cada formato (FORMATS[x].status): 'real' = validado con archivos reales; 'fixture' = validado solo con
// fixtures construidas según la especificación publicada (sin archivo real disponible en el equipo de pruebas).
(function(root){'use strict';
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const hex2=n=>clamp(Math.round(n),0,255).toString(16).padStart(2,'0');
 // ---------- Conversiones ----------
 function normHex(s){if(typeof s!=='string')return null;let m=s.trim().replace(/^#/,'');if(/^[0-9a-f]{3}$/i.test(m))m=m.split('').map(c=>c+c).join('');return /^[0-9a-f]{6}$/i.test(m)?'#'+m.toUpperCase():null;}
 const rgbToHex=(r,g,b)=>('#'+hex2(r)+hex2(g)+hex2(b)).toUpperCase();
 function hexToRgb(h){h=normHex(h);if(!h)return null;return {r:parseInt(h.slice(1,3),16),g:parseInt(h.slice(3,5),16),b:parseInt(h.slice(5,7),16)};}
 // h en grados [0,360), s y v en [0,1]; r,g,b en [0,255] sin redondear (el redondeo lo hace rgbToHex).
 function hsvToRgb(h,s,v){h=((h%360)+360)%360;s=clamp(s,0,1);v=clamp(v,0,1);const f=n=>{const k=(n+h/60)%6;return (v-v*s*Math.max(0,Math.min(k,4-k,1)))*255;};return {r:f(5),g:f(3),b:f(1)};}
 function rgbToHsv(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d){if(mx===r)h=60*(((g-b)/d)%6);else if(mx===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);}return {h:(h+360)%360,s:mx?d/mx:0,v:mx};}
 const hsvToHex=(h,s,v)=>{const c=hsvToRgb(h,s,v);return rgbToHex(c.r,c.g,c.b);};
 const hexToHsv=h=>{const c=hexToRgb(h);return c?rgbToHsv(c.r,c.g,c.b):null;};
 // CMYK sin perfil (aproximación; se avisa al importar). c,m,y,k en [0,1].
 const cmykToHex=(c,m,y,k)=>rgbToHex(255*(1-c)*(1-k),255*(1-m)*(1-k),255*(1-y)*(1-k));
 // CIELAB (D50, como Photoshop/ASE) → sRGB (adaptación de Bradford a D65).
 function labToHex(L,a,b){const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200,e=216/24389,k=24389/27,inv=t=>t*t*t>e?t*t*t:(116*t-16)/k;
  const X=0.96422*inv(fx),Y=(L>k*e?Math.pow(fy,3):L/k),Z=0.82521*inv(fz);
  const Xd=0.9555766*X-0.0230393*Y+0.0631636*Z,Yd=-0.0282895*X+1.0099416*Y+0.0210077*Z,Zd=0.0122982*X-0.0204830*Y+1.3299098*Z;
  const lin=[3.2404542*Xd-1.5371385*Yd-0.4985314*Zd,-0.9692660*Xd+1.8760108*Yd+0.0415560*Zd,0.0556434*Xd-0.2040259*Yd+1.0572252*Zd];
  const g=u=>255*(u<=0.0031308?12.92*u:1.055*Math.pow(u,1/2.4)-0.055);return rgbToHex(g(lin[0]),g(lin[1]),g(lin[2]));}

 // ---------- Lectura binaria ----------
 class Reader{constructor(buf){this.b=buf instanceof Uint8Array?buf:new Uint8Array(buf);this.v=new DataView(this.b.buffer,this.b.byteOffset,this.b.byteLength);this.p=0;}
  need(n){if(this.p+n>this.b.length)throw new Error('archivo truncado (byte '+this.p+')');}
  u8(){this.need(1);return this.b[this.p++];}u16(le){this.need(2);const x=this.v.getUint16(this.p,!!le);this.p+=2;return x;}i16(le){this.need(2);const x=this.v.getInt16(this.p,!!le);this.p+=2;return x;}
  u32(le){this.need(4);const x=this.v.getUint32(this.p,!!le);this.p+=4;return x;}f32(){this.need(4);const x=this.v.getFloat32(this.p,false);this.p+=4;return x;}
  bytes(n){this.need(n);const x=this.b.subarray(this.p,this.p+n);this.p+=n;return x;}
  ascii(n){return String.fromCharCode(...this.bytes(n));}
  utf16(chars,le){let s='';for(let i=0;i<chars;i++){const c=this.u16(le);s+=String.fromCharCode(c);}return s.replace(/\0+$/,'');}
  get left(){return this.b.length-this.p;}}
 const utf8=bytes=>new TextDecoder('utf-8').decode(bytes);
 const asText=buf=>typeof buf==='string'?buf:new TextDecoder('utf-8').decode(buf instanceof Uint8Array?buf:new Uint8Array(buf)).replace(/^﻿/,'');
 const entry=(hex,name)=>({hex,...(name?{name:String(name).slice(0,80)}:{})});

 // ---------- Formatos ----------
 // Clip Studio Paint .cls (SLCC). Estructura deducida de los conjuntos instalados con CLIP STUDIO PAINT 1.5 y validada
 // con todos ellos: 'SLCC', u16, u32 tamaño de cabecera, [u16 + nombre UTF-8, u32 0, u16 + nombre UTF-8], u32 (=4),
 // u32 número de colores, u32 bytes de datos; por color: u32 tamaño, R G B A, u32 con nombre (0/1)[, u16 bytes + UTF-16LE].
 function parseCLS(buf){const r=new Reader(buf),w=[];if(r.ascii(4)!=='SLCC')throw new Error('no es un conjunto de colores de Clip Studio (SLCC)');
  r.u16();const hlen=r.u32(true),hend=r.p+hlen,nlen=r.u16(true);const name=utf8(r.bytes(nlen));r.p=hend;
  const fmt=r.u32(true),count=r.u32(true),dlen=r.u32(true);if(fmt!==4)w.push('campo de formato '+fmt+' (esperado 4)');if(dlen>r.left)throw new Error('archivo truncado (datos)');
  const colors=[];for(let i=0;i<count;i++){const size=r.u32(true),start=r.p;r.need(size);const R=r.u8(),G=r.u8(),B=r.u8(),A=r.u8();let cname='';
   if(size>=8&&r.u32(true)===1&&size>=10){const bl=r.u16(true);cname=r.utf16(bl/2,true);}r.p=start+size;if(A===0)w.push('color '+(i+1)+' transparente: se importa opaco');colors.push(entry(rgbToHex(R,G,B),cname));}
  return {sets:[{name:name||'Clip Studio',colors}],warnings:w};}
 // Adobe Photoshop .aco: big-endian, sección v1 (sin nombres) seguida opcionalmente de v2 (con nombres UTF-16BE).
 function parseACO(buf){const r=new Reader(buf),w=[];let best=null;
  while(r.left>=4){const ver=r.u16(),n=r.u16();if(ver!==1&&ver!==2)throw new Error('versión ACO '+ver+' no reconocida');const colors=[];
   for(let i=0;i<n;i++){const sp=r.u16(),a=r.u16(),b=r.u16(),c=r.u16(),d=r.u16();let nm='';if(ver===2){r.u16();const len=r.u16();nm=r.utf16(len);}
    let hex=null;if(sp===0)hex=rgbToHex(a/257,b/257,c/257);else if(sp===1)hex=hsvToHex(a/65535*360,b/65535,c/65535);else if(sp===2){hex=cmykToHex(1-a/65535,1-b/65535,1-c/65535,1-d/65535);w.push('CMYK convertido sin perfil (aproximado)');}
    else if(sp===7){hex=labToHex(a/100,(b<<16>>16)/100,(c<<16>>16)/100);w.push('Lab convertido a sRGB (D50→D65)');}
    else{w.push('espacio de color '+sp+' no admitido: color omitido');continue;}colors.push(entry(hex,nm));}
   if(!best||ver===2)best=colors;if(ver===2)break;}
  if(!best)throw new Error('ACO vacío');return {sets:[{name:'Photoshop',colors:best}],warnings:[...new Set(w)]};}
 // Adobe Swatch Exchange .ase: 'ASEF', v1.0, bloques 0x0001 color, 0xC001 inicio de grupo, 0xC002 fin de grupo.
 function parseASE(buf){const r=new Reader(buf),w=[];if(r.ascii(4)!=='ASEF')throw new Error('no es un archivo ASE (ASEF)');const maj=r.u16();r.u16();if(maj!==1)w.push('versión ASE '+maj);
  const blocks=r.u32(),sets=[],loose={name:'Adobe',colors:[]};let group=null;
  for(let i=0;i<blocks;i++){const type=r.u16(),len=r.u32(),end=r.p+len;r.need(len);
   if(type===0xC001){const nl=r.u16();group={name:r.utf16(nl)||'Grupo',colors:[]};sets.push(group);}
   else if(type===0xC002)group=null;
   else if(type===0x0001){const nl=r.u16(),nm=r.utf16(nl),model=r.ascii(4);let hex=null;
    if(model==='RGB ')hex=rgbToHex(r.f32()*255,r.f32()*255,r.f32()*255);else if(model==='CMYK'){hex=cmykToHex(r.f32(),r.f32(),r.f32(),r.f32());w.push('CMYK convertido sin perfil (aproximado)');}
    else if(model==='Gray'){const g=r.f32()*255;hex=rgbToHex(g,g,g);}else if(model==='LAB '){hex=labToHex(r.f32()*100,r.f32(),r.f32());w.push('Lab convertido a sRGB (D50→D65)');}
    else w.push('modelo '+JSON.stringify(model)+' no admitido: color omitido');if(hex)(group||loose).colors.push(entry(hex,nm));}
   r.p=end;}
  if(loose.colors.length)sets.unshift(loose);if(!sets.length)throw new Error('ASE sin colores');return {sets,warnings:[...new Set(w)]};}
 // GIMP .gpl (texto): 'GIMP Palette', 'Name:', 'Columns:', comentarios '#', líneas 'R G B nombre'.
 function parseGPL(buf){const lines=asText(buf).split(/\r?\n/);if(!/^GIMP Palette\s*$/.test(lines[0]||''))throw new Error('falta la cabecera «GIMP Palette»');let name='GIMP';const colors=[],w=[];
  for(const l of lines.slice(1)){const t=l.trim();if(!t||t.startsWith('#'))continue;const m=/^Name:\s*(.*)$/i.exec(t);if(m){name=m[1]||name;continue;}if(/^Columns:/i.test(t))continue;
   const c=/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(.*))?$/.exec(t);if(!c){w.push('línea ignorada: '+t.slice(0,30));continue;}colors.push(entry(rgbToHex(+c[1],+c[2],+c[3]),c[4]&&c[4]!=='Untitled'?c[4]:''));}
  if(!colors.length)throw new Error('GPL sin colores');return {sets:[{name,colors}],warnings:w};}
 // JSON: formato propio de GLT ({format:'glt-color-sets',sets:[…]}), un conjunto {name,colors} o una lista de HEX.
 function parseJSON(buf){let d;try{d=JSON.parse(asText(buf));}catch(e){throw new Error('JSON no válido');}const w=[];
  const one=s=>{const colors=(Array.isArray(s)?s:s?.colors||[]).map(c=>typeof c==='string'?entry(normHex(c)):entry(normHex(c?.hex||c?.color||''),c?.name)).filter(c=>c.hex);return {name:String(s?.name||'JSON').slice(0,60),colors};};
  const sets=(d?.format==='glt-color-sets'&&Array.isArray(d.sets)?d.sets:Array.isArray(d)&&d.every(x=>typeof x==='string')?[d]:Array.isArray(d)?d:[d]).map(one).filter(s=>s.colors.length);
  if(!sets.length)throw new Error('JSON sin colores reconocibles');return {sets,warnings:w};}
 // Lista HEX (texto): #RRGGBB, RRGGBB o #RGB separados por espacios, comas o líneas (incluye .hex de Lospec).
 function parseHex(buf){const t=asText(buf),colors=[];for(const m of t.matchAll(/(^|[^0-9a-z])#?([0-9a-f]{6}|#[0-9a-f]{3})(?![0-9a-z])/gim)){const h=normHex(m[2]);if(h)colors.push(entry(h));}
  if(!colors.length)throw new Error('no se encontraron colores HEX');return {sets:[{name:'HEX',colors}],warnings:[]};}

 const FORMATS={
  cls:{label:'Clip Studio Paint (.cls)',ext:['cls'],parse:parseCLS,status:'real'},
  aco:{label:'Photoshop (.aco)',ext:['aco'],parse:parseACO,status:'fixture'},
  ase:{label:'Adobe Swatch Exchange (.ase)',ext:['ase'],parse:parseASE,status:'fixture'},
  gpl:{label:'GIMP (.gpl)',ext:['gpl'],parse:parseGPL,status:'fixture'},
  json:{label:'JSON',ext:['json'],parse:parseJSON,status:'fixture'},
  hex:{label:'Lista HEX',ext:['hex','txt'],parse:parseHex,status:'fixture'}};
 // Detección por contenido primero (firma binaria o cabecera) y por extensión después.
 function detect(name,buf){const b=buf instanceof Uint8Array?buf:new Uint8Array(buf),sig=String.fromCharCode(...b.subarray(0,4));
  if(sig==='SLCC')return 'cls';if(sig==='ASEF')return 'ase';if(b.length>=4&&b[0]===0&&(b[1]===1||b[1]===2))return 'aco';
  const head=asText(b.subarray(0,64)).trimStart();if(head.startsWith('GIMP Palette'))return 'gpl';if(head.startsWith('{')||head.startsWith('['))return 'json';
  const ext=String(name||'').toLowerCase().split('.').pop();for(const [k,f] of Object.entries(FORMATS))if(f.ext.includes(ext))return k;return 'hex';}
 const MAX_BYTES=4*1024*1024,MAX_COLORS=4096;
 function importFile(name,buf){const b=buf instanceof Uint8Array?buf:new Uint8Array(buf);if(b.length>MAX_BYTES)throw new Error('archivo demasiado grande (máx. 4 MB)');
  const kind=detect(name,b),res=FORMATS[kind].parse(b),base=String(name||'').replace(/\.[^.]+$/,'');
  let total=0;for(const s of res.sets){if(res.sets.length===1&&base&&['Photoshop','Adobe','GIMP','HEX','JSON','Clip Studio'].includes(s.name))s.name=base;s.colors=s.colors.slice(0,Math.max(0,MAX_COLORS-total));total+=s.colors.length;}
  return {kind,status:FORMATS[kind].status,...res};}
 // ---------- Exportación ----------
 const exportJSON=sets=>JSON.stringify({format:'glt-color-sets',version:1,sets:sets.map(s=>({name:s.name,colors:s.colors.map(c=>({hex:c.hex,...(c.name?{name:c.name}:{})}))}))},null,1);
 const exportGPL=set=>['GIMP Palette','Name: '+set.name.replace(/[\r\n]/g,' '),'Columns: 8','#',...set.colors.map(c=>{const x=hexToRgb(c.hex);return `${String(x.r).padStart(3)} ${String(x.g).padStart(3)} ${String(x.b).padStart(3)}\t${(c.name||c.hex).replace(/[\r\n]/g,' ')}`;})].join('\n')+'\n';
 const exportHex=set=>set.colors.map(c=>c.hex).join('\n')+'\n';
 const api={normHex,rgbToHex,hexToRgb,hsvToRgb,rgbToHsv,hsvToHex,hexToHsv,cmykToHex,labToHex,parseCLS,parseACO,parseASE,parseGPL,parseJSON,parseHex,detect,importFile,exportJSON,exportGPL,exportHex,FORMATS,MAX_COLORS};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.GLTColorFormats=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
