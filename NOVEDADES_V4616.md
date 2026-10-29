# GLT 4.6.16 — REF: Pixabay + DeviantArt

Base: archivo completo v4.6.15. Se conservan íntegros los puentes Pinterest, Pixiv y todos los ficheros de Lienzo.

- REF añade pestañas PB y DA, resultados en el propio visor y panel de credenciales.
- Adaptadores oficiales aislados: `Modulos/REF/Buscadores/official-apis.js`.
- Pixabay exige API key personal; DeviantArt exige token OAuth Bearer válido. No se proporciona ni solicita client secret.
- Tokens guardados localmente en Chrome mediante `chrome.storage.local`. Para clientes públicos DeviantArt el flujo recomendado es OAuth/PKCE; esta versión requiere que el usuario facilite un access token válido, no implementa PKCE.
- No se ha probado contra APIs en vivo sin credenciales. Fallos quedan limitados a estas pestañas.
- Los resultados muestran miniaturas/remiten a la fuente; respeta las licencias y atribuciones de cada sitio.
