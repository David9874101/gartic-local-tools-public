# GLT v4.6.20 — OAuth DeviantArt diagnóstico

Base exacta: v4.6.19. Solo se modificaron el módulo `deviant-oauth.js` y la versión del manifest.

El flujo registra una fase segura `gltRefDeviantOAuthDiagnostic` en `chrome.storage.local`, sin tokens ni códigos.

Fases: launchWebAuthFlow-iniciado, launchWebAuthFlow-no-completado, callback-recibido, callback-error, intercambiando-codigo, token-sin-browse, autorizacion-completada.

Para diagnosticar: Chrome/Brave > extensiones > modo desarrollador > GLT > service worker > inspeccionar > consola: `chrome.storage.local.get('gltRefDeviantOAuthDiagnostic').then(console.log)`; compartir SOLO la fase/error, nunca tokens.

Permiso `browse` solicitado según endpoint; aceptación efectiva por DeviantArt sigue sin verificarse. Al fallar la redirección, el mensaje ahora distingue ese fallo de un rechazo confirmado del usuario.
