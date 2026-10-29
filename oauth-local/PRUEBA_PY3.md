# Método experimental py3-pinterest — sin API oficial

Se usa py3-pinterest 2.0.0 desde PyPI. Se revisó también el repositorio indicado (commit fdbe3bc64e2ec5bf0e58da01be364d81b6ce689d). No requiere App ID ni App Secret. Es un cliente no oficial de BaseSearchResource; Pinterest puede cambiar o rechazar este método.

## Windows: prueba rápida SIN login
1. Instala/recarga la extensión v1.4.1 y recarga Gartic.
2. En ⚙ → Conectar Pinterest (API), copia el ID de extensión que muestra esa página. No pulses el login OAuth para este método.
3. Abre PowerShell dentro de oauth-local y ejecuta:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-py3.txt
$env:GARTIC_EXTENSION_ID = 'PEGA_EL_ID_DE_32_LETRAS'
.\.venv\Scripts\python.exe py3_server.py --anonymous
```

4. Deja la terminal abierta. En Gartic, ⚙ → Método → py3-pinterest (experimental).
5. Busca junto al zoom. No necesitas abrir una pestaña de Pinterest para cada búsqueda.

## Si Pinterest exige login
Detén el servicio con Ctrl+C y ejecútalo sin --anonymous:

```powershell
.\.venv\Scripts\python.exe py3_server.py
```

Se abrirá una ventana separada de Brave con un perfil temporal. Inicia sesión tú mismo en la página de Pinterest y completa cualquier verificación normal. Cuando veas tu cuenta iniciada, vuelve a PowerShell y pulsa Enter. El servicio recibe las cookies de ESA ventana para hacer las consultas locales mediante py3-pinterest; no lee tu perfil habitual de Chrome. La ventana se cierra y el servicio queda disponible.

Necesitas Brave instalado; se puede descargar automáticamente un controlador Chromium compatible. Si Pinterest rechaza el navegador o pide una verificación que no puedes completar, detén la prueba; no hay mecanismos para saltarla.

## Sesión y límites
- No se pide ni guarda tu contraseña en el programa ni en la extensión.
- Las cookies se usan solo en la memoria del servicio. No se llama al login automático de la biblioteca, que normalmente las guarda en disco. El navegador usa un perfil temporal durante el login.
- Detener el servicio elimina la sesión de memoria; deberás iniciar sesión otra vez para ese modo.
- Solo se exponen consultas de búsqueda. No se exponen funciones de publicar, seguir, enviar mensajes o borrar.
- Escucha únicamente en 127.0.0.1:8766, con comprobación del origen de tu extensión. Las peticiones a Pinterest tienen tiempo límite.
- Cada búsqueda pide una página de 25 resultados, sin paginación automática.
- El modo por pestaña y la API oficial siguen disponibles por separado. No hay cambio automático entre métodos.

## Pruebas
Se instaló realmente py3-pinterest 2.0.0 y una búsqueda anónima de “cat drawing” devolvió 4 resultados, de los cuales 3 tenían URLs de imágenes compatibles con el visor. También se probó la construcción y lectura de respuestas con la biblioteca real y transporte simulado, filtrado de dominios de imágenes, selección de tamaños y deduplicación.
No se ha probado el login con una cuenta real, ni el recorrido completo extensión/navegador del usuario. El éxito de una consulta anónima no garantiza todas las búsquedas o redes.

Fuente: https://github.com/bstoilov/py3-pinterest

## Brave o navegador predeterminado (v1.4.1)
El login abre Brave por defecto. No necesitas instalar Google Chrome.

```powershell
.\.venv\Scripts\python.exe py3_server.py
```

Para usar el navegador predeterminado de Windows para enlaces HTTPS:

```powershell
.\.venv\Scripts\python.exe py3_server.py --browser default
```

Se admiten Brave, Edge, Chrome y Firefox cuando están registrados como predeterminados. Si no se puede detectar o no está soportado, muestra un error; no abre Chrome como alternativa silenciosa. En macOS/Linux usa Brave; la detección de predeterminado solo está implementada para Windows.

Para una instalación portátil o personalizada de Brave:

```powershell
$env:GARTIC_BRAVE_PATH = 'D:\ruta\Brave\brave.exe'
.\.venv\Scripts\python.exe py3_server.py
```

El perfil temporal exige iniciar sesión para esta sesión del servicio; no importa cookies del perfil habitual. El modo --anonymous no abre ningún navegador. La extensión debe estar instalada en Brave u otro navegador compatible con extensiones Chromium; escoger Firefox para el login no instala ni hace compatible la extensión con Firefox.

Pruebas de esta revisión: selección de Brave y lectura de comandos de navegador con datos simulados; sintaxis Python. Apertura real en Windows pendiente.
