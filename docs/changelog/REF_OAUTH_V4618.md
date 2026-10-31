# GLT 4.6.18 — REF: configuración separada y conexión OAuth de DeviantArt

## Pixabay
1. Inicia sesión en https://pixabay.com/api/docs/ y obtén tu clave API personal.
2. En Gartic, abre REF → Pixabay → ⚙ e introduce la clave. Pulsa «Guardar API key de Pixabay».
3. La clave se almacena exclusivamente en `chrome.storage.local` para consultas de Pixabay.

## DeviantArt
1. Inicia sesión en https://www.deviantart.com/developers/apps y registra una **aplicación pública** (Public / OAuth 2.1).
2. Abre REF → DeviantArt → ⚙. Copia la URI que se muestra en el campo de retorno OAuth y agrégala **exactamente** a la lista blanca de redirecciones de la aplicación en DeviantArt.
3. Pega el `client_id` numérico y pulsa **Conectar DeviantArt**.
4. Autoriza en la página oficial de DeviantArt. GLT intercambia el código por tokens mediante **PKCE S256**, sin client secret. Los tokens se almacenan localmente y se renuevan según expire el access token.
5. **Desconectar DeviantArt** borra los tokens locales (no revoca permisos en el portal DeviantArt).

### Seguridad y limitaciones
- Nunca pegues el `client_secret` en una extensión ni compartas tokens OAuth públicamente.
- No se utiliza código de scraping para obtener tokens de sesión ni credenciales de navegador.
- La URI OAuth cambia si cambia el ID de una extensión desempaquetada; actualiza la lista blanca en DeviantArt cuando corresponda.
- La conexión no se ha validado con una aplicación DeviantArt real. La configuración y los flujos están implementados según la documentación del proveedor.
- Las opciones y API son específicas de REF. No se modificaron Pinterest, Pixiv ni `Modulos/Lienzo`.
