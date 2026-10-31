# GLT 4.6.19 — DeviantArt 403 insufficient_scope

Se corrigió exclusivamente `Modulos/REF/Buscadores/deviant-oauth.js` y `manifest.json`.

- El flujo de autorización PKCE solicita `basic browse` en lugar de `basic`.
- El token guarda y comprueba los scopes concedidos.
- Si persiste el token antiguo, se solicita desconectar y reconectar.
- Si DeviantArt rechaza el scope browse, se muestra un error claro.

**Para actualizar**: instala esta versión, abre REF > DeviantArt, desconecta, vuelve a conectar y autoriza. El flujo OAuth no puede probarse contra una cuenta real sin las credenciales del usuario.
