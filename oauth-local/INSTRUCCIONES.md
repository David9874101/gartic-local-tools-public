# Configurar login oficial de Pinterest

Esta integración requiere una aplicación propia de Pinterest Developers, sus credenciales y Python 3.10 o posterior. No envíes tu App Secret ni tokens por chat.

1. Registra/configura tu aplicación en https://developers.pinterest.com/ y consulta el acceso aprobado. Para buscar referencias de todo Pinterest, solicita acceso al endpoint beta /search/partner/pins. El login por sí solo no habilita esa función.
2. Registra exactamente esta Redirect URI: http://localhost:8765/callback (retorno local de desarrollo).
3. Instala o recarga esta extensión. Recarga Gartic.
4. En ⚙ pulsa Conectar Pinterest (API). La página que se abre muestra el ID de la extensión; cópialo.
5. En PowerShell, dentro de la carpeta oauth-local, configura las variables y ejecuta el servicio. Sustituye los ejemplos localmente:

```powershell
$env:PINTEREST_APP_ID = 'TU_APP_ID'
$env:GARTIC_EXTENSION_ID = 'ID_DE_32_LETRAS_DE_LA_EXTENSION'
$secret = Read-Host 'App Secret de Pinterest' -AsSecureString
$env:PINTEREST_APP_SECRET = [System.Net.NetworkCredential]::new('', $secret).Password
py server.py
```

6. Deja esa terminal abierta. En la página de conexión pulsa Conectar Pinterest, autoriza los permisos de lectura y vuelve a Comprobar conexión.
7. En Gartic, ⚙, marca Buscar con API oficial v5 y realiza la búsqueda junto al zoom.

El secreto permanece en el entorno del proceso local. El token se guarda solo en RAM, no se devuelve a Gartic ni a la extensión. No se implementa renovación automática: al vencer el token o reiniciar el servicio, conecta de nuevo. El servicio escucha exclusivamente en 127.0.0.1:8765 y permite las llamadas API solo desde el origen de la extensión configurada. El retorno OAuth valida un estado aleatorio de un solo uso, con vencimiento de 10 minutos.

Desconectar localmente borra la sesión de RAM, pero no revoca permisos en Pinterest. Puedes revocarlos desde tu cuenta de Pinterest. Si cambias la carpeta de instalación, comprueba el ID de extensión y actualiza GARTIC_EXTENSION_ID.

Errores: 401 indica sesión ausente/vencida; 403 puede indicar falta de acceso beta o permisos; 429 indica límite de solicitudes. Si el servicio no arranca, comprueba que el puerto 8765 esté libre. Si falla OAuth, verifica credenciales, acceso de la app y Redirect URI exacta.

Validación realizada: sintaxis JS/Python y pruebas locales de aislamiento de origen, callback con estado inválido, estado sin sesión y errores de autenticación. Pendiente prueba completa con aplicación real y acceso beta habilitado.

Fuentes oficiales:
https://developers.pinterest.com/docs/getting-started/set-up-authentication-and-authorization/
https://developers.pinterest.com/docs/getting-started/connect-app/
https://github.com/pinterest/api-description/blob/main/v5/openapi.yaml
