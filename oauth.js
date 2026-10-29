document.querySelector('#extension').textContent=chrome.runtime.id;
const message=document.querySelector('#message');
async function call(path,method='GET'){
 try{const r=await fetch('http://localhost:8765/'+path,{method,credentials:'omit',signal:AbortSignal.timeout(25000)});const data=await r.json();if(!r.ok)throw Error(data.error||'Error de conexión');return data}
 catch(e){throw Error(e.message==='Failed to fetch'?'Inicia el servicio local y comprueba el ID de la extensión en su configuración.':e.message)}
}
document.querySelector('#login').onclick=async()=>{try{const r=await call('login','POST');const u=new URL(r.url);if(u.origin!=='https://www.pinterest.com'||u.pathname!=='/oauth/')throw Error('Destino OAuth inválido');await chrome.tabs.create({url:u.href});message.textContent='Completa la autorización y pulsa Comprobar conexión.'}catch(e){message.textContent=e.message}};
document.querySelector('#status').onclick=async()=>{try{const r=await call('status');message.textContent=r.connected?'Pinterest conectado. Ya puedes buscar con API v5 en Gartic.':'Pinterest no está conectado.'}catch(e){message.textContent=e.message}};
document.querySelector('#logout').onclick=async()=>{try{await call('logout','POST');message.textContent='Sesión local eliminada.'}catch(e){message.textContent=e.message}};
