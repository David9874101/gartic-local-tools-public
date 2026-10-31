/* REF / DeviantArt only: OAuth 2.1 public client with PKCE, no client secret. */
(()=>{
 const KEYS=['gltRefDeviantClientId'];
 const authBase='https://www.deviantart.com/oauth2/';
 const REQUIRED_SCOPES=['basic','browse'];
 const DIAG_KEY='gltRefDeviantOAuthDiagnostic';
 async function audit(stage,extra={}){await chrome.storage.local.set({[DIAG_KEY]:{stage,scope:REQUIRED_SCOPES.join(' '),time:new Date().toISOString(),...extra}});}
 function safeError(e){const msg=String(e?.message||e||'Error desconocido');return msg.length>250?msg.slice(0,250):msg;}
 const hasScopes=auth=>REQUIRED_SCOPES.every(scope=>(auth?.scope||'').split(/\s+/).includes(scope));
 function b64url(buf){return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
 function random(n){return b64url(crypto.getRandomValues(new Uint8Array(n)))}
 async function connect(id){
  if(!/^\d{1,24}$/.test(String(id||'')))throw Error('Introduce el Client ID numérico de tu aplicación pública de DeviantArt.');
  const redirect=chrome.identity.getRedirectURL('deviantart');
  const verifier=random(48),challenge=b64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))),state=random(24);
  const url=authBase+'authorize?'+new URLSearchParams({response_type:'code',client_id:id,redirect_uri:redirect,scope:REQUIRED_SCOPES.join(' '),state,code_challenge:challenge,code_challenge_method:'S256'});
  await audit('launchWebAuthFlow-iniciado',{redirectHost:new URL(redirect).host,redirectPath:new URL(redirect).pathname});
  let reply;try{reply=await chrome.identity.launchWebAuthFlow({url,interactive:true});}catch(e){await audit('launchWebAuthFlow-no-completado',{error:safeError(e),hint:'No se recibió una redirección válida hacia chromiumapp.org. Comprueba pantalla y permisos de DeviantArt.'});throw Error('OAuth DeviantArt: no terminó la autorización/redirección: '+safeError(e));}
  await audit('callback-recibido');
  if(!reply)throw Error('No se recibió autorización de DeviantArt.');
  const cb=new URL(reply);if(!reply.startsWith(redirect+'?')&&!reply.startsWith(redirect+'#'))throw Error('URI de retorno inesperada.');
  if(cb.searchParams.get('state')!==state)throw Error('Estado OAuth inválido.');
  if(cb.searchParams.get('error')){await audit('callback-error',{error:cb.searchParams.get('error'),description:(cb.searchParams.get('error_description')||'').slice(0,180)});throw Error('DeviantArt: '+cb.searchParams.get('error'));}
  const code=cb.searchParams.get('code');if(!code)throw Error('No se recibió el código OAuth.');
  await audit('intercambiando-codigo');
  const auth=await exchange({grant_type:'authorization_code',client_id:id,code,redirect_uri:redirect,code_verifier:verifier});
  if(!hasScopes(auth)){await audit('token-sin-browse',{grantedScopes:auth.scope});throw Error('DeviantArt no concedió browse; consulta permisos de la aplicación y reconecta.');}
  await chrome.storage.local.set({gltRefDeviantClientId:String(id)});await self.GLTSecretStore.set('gltRefDeviantAuth',auth);
  await self.GLTSecretStore.remove('gltRefDeviantToken');await audit('autorizacion-completada',{grantedScopes:auth.scope});
  return {connected:true,redirect};
 }
 async function exchange(params){
  const res=await fetch(authBase+'token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),credentials:'omit',signal:AbortSignal.timeout(25000)});
  const data=await res.json();if(!res.ok||!data.access_token)throw Error('OAuth DeviantArt: '+(data.error_description||data.error||res.status));
  return {access_token:data.access_token,refresh_token:data.refresh_token||'',scope:String(data.scope||''),expires_at:Date.now()+Math.max(60,Number(data.expires_in||3600)-90)*1000};
 }
 async function token(){
  const obj={...(await chrome.storage.local.get(['gltRefDeviantClientId'])),gltRefDeviantAuth:await self.GLTSecretStore.get('gltRefDeviantAuth'),gltRefDeviantToken:await self.GLTSecretStore.get('gltRefDeviantToken')};let auth=obj.gltRefDeviantAuth;
  if(auth?.access_token&&!hasScopes(auth))throw Error('Token OAuth antiguo sin permiso browse. Desconecta y vuelve a conectar DeviantArt.');
  if(auth?.access_token&&auth.expires_at>Date.now())return auth.access_token;
  if(auth?.refresh_token&&obj.gltRefDeviantClientId){
   const previousRefresh=auth.refresh_token;auth=await exchange({grant_type:'refresh_token',client_id:obj.gltRefDeviantClientId,refresh_token:previousRefresh});if(!auth.refresh_token)auth.refresh_token=previousRefresh;if(!auth.scope)auth.scope=String(obj.gltRefDeviantAuth.scope||'');if(!hasScopes(auth))throw Error('El token renovado no incluye browse: reconecta DeviantArt.');
   await self.GLTSecretStore.set('gltRefDeviantAuth',auth);return auth.access_token;
  }
  // Legacy manual token remains accepted for users who already configured one.
  if(obj.gltRefDeviantToken)return obj.gltRefDeviantToken;
  throw Error('Conecta DeviantArt mediante OAuth en las opciones de REF.');
 }
 chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(!(sender?.id===chrome.runtime.id&&sender.tab&&String(sender.url||sender.tab.url||'').startsWith('https://garticphone.com/'))||!['gltDeviantConnect','gltDeviantStatus','gltDeviantDisconnect'].includes(msg?.type))return;
  (async()=>{
   if(msg.type==='gltDeviantConnect')return {ok:true,...await connect(String(msg.clientId||'').trim())};
   if(msg.type==='gltDeviantDisconnect'){await self.GLTSecretStore.remove('gltRefDeviantAuth');await self.GLTSecretStore.remove('gltRefDeviantToken');return {ok:true,connected:false};}
   const data={...(await chrome.storage.local.get(['gltRefDeviantClientId',DIAG_KEY])),gltRefDeviantAuth:await self.GLTSecretStore.get('gltRefDeviantAuth')};return {ok:true,oauthDiagnostic:data[DIAG_KEY]||null,connected:!!data.gltRefDeviantAuth?.access_token,needsReconnect:!!data.gltRefDeviantAuth?.access_token&&!hasScopes(data.gltRefDeviantAuth),clientId:data.gltRefDeviantClientId||'',redirect:chrome.identity.getRedirectURL('deviantart')};
  })().then(reply).catch(e=>reply({ok:false,error:String(e.message||e)}));return true;
 });
 self.GLTDeviantOAuth=Object.freeze({token});
})();
