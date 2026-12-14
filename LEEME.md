# Gartic Local Tools

## Instalar
Extrae el ZIP. En chrome://extensions activa Modo desarrollador y carga la carpeta del repositorio (la que contiene manifest.json), o reemplaza los archivos en la carpeta existente y pulsa Recargar. Desactiva versiones anteriores duplicadas. Recarga Gartic.

## Login oficial y API
En el visor abre ⚙ → Conectar Pinterest (API).
Antes debes configurar la app de Pinterest y ejecutar el servicio local. Sigue oauth-local/INSTRUCCIONES.md: incluye comandos para Windows, la URL de retorno y los requisitos de acceso.
Una vez conectado, selecciona Método → API oficial v5. La búsqueda permanece arriba junto al zoom. No se cambia automáticamente a la pestaña si la API falla: se muestra el error.

El servicio local mantiene el App Secret fuera de la extensión y el token OAuth solo en RAM. No se extraen cookies ni tokens del navegador. No hay telemetría propia ni JavaScript remoto. Al reiniciar el servicio o vencer el token debes conectar de nuevo. No hay renovación automática.

El login no garantiza acceso al endpoint beta de búsqueda general: Pinterest debe autorizarlo para tu aplicación.

## Usar tu Brave abierto (recomendado para esta versión)
1. Instala la extensión en Brave desde brave://extensions (Modo desarrollador → Cargar descomprimida), o pulsa Recargar si sustituiste los archivos de la carpeta existente. Desactiva versiones duplicadas.
2. Recarga Gartic y Pinterest después de actualizar.
3. Abre https://www.pinterest.com/ en el mismo Brave y perfil donde juegas. Inicia sesión normalmente si hace falta y deja esa pestaña abierta.
4. En el visor de Gartic, ⚙ → Método → Mi pestaña abierta de Pinterest.
5. Busca junto al zoom. La pestaña de Pinterest existente navegará a la búsqueda y sus imágenes se enviarán al visor. No necesitas Python, API ni navegador automatizado para este método.

Se prioriza la pestaña ya utilizada para este Gartic, luego una de la misma ventana y, entre equivalentes, la más recientemente usada. Si varias pestañas de Gartic buscan, no reutiliza una pestaña asignada a otra búsqueda activa. No crea una pestaña automáticamente si no encuentra una libre: indica que abras Pinterest.

La búsqueda reemplaza la página mostrada en la pestaña de Pinterest elegida. Conserva la sesión del perfil normal. No lee ni exporta cookies, tokens o contraseñas. Si las imágenes tardan en cargar en segundo plano, abre brevemente Pinterest y vuelve a Gartic. Si navegas manualmente a otra búsqueda, se dejan de aceptar esos resultados para evitar mezclarlos.

Solo se admiten pinterest.com y www.pinterest.com. La extensión debe estar instalada en el mismo navegador y perfil: no puede controlar una pestaña de otro navegador/perfil. Los resultados se reciben durante un máximo de 15 minutos por búsqueda.

## Validación
Sintaxis JS/Python y pruebas locales de origen, estado OAuth, sesión ausente y desconexión comprobadas. Pendiente autorización completa con credenciales reales, búsqueda beta y validación visual en Chrome. Se incluyen pruebas reproducibles en tests.

## Alternativa sin API: py3-pinterest
Consulta oauth-local/PRUEBA_PY3.md para instalar el servicio y probar primero sin login. Si Pinterest exige sesión, ofrece login manual en Brave con un perfil temporal. Las cookies de ese login se usan en RAM del servicio local. Selecciona Método → py3-pinterest (experimental) en el visor.

Login py3: Brave por defecto. Usa --browser default para el navegador predeterminado de Windows (compatible). El modo sin login no abre navegador.

Pruebas v1.5: mensajería simulada comprobó reutilización, ausencia de pestañas nuevas, recarga de búsqueda repetida, rechazo de resultados antiguos y exclusión de pestañas ocupadas. Sintaxis JS comprobada. Pendiente prueba integral en tu Brave con sesión real.


## v2.5 · Reparación de Espacio + arrastrar
- Espacio ahora actúa exclusivamente como modificador de panorámica cuando estás sobre el tablero.
- Bloqueo preventivo de la pulsación y liberación de Espacio para impedir que active botones enfocados (Individual/Ajustar).
- Los atajos de cambiar modo, ajustar y pasar imágenes se suspenden durante la panorámica.
- Flechas tienen un solo manejador, evitando saltos dobles en el visor individual.
- Los campos de texto mantienen el comportamiento normal de Espacio.
- Prueba: clic en Ajustar, coloca cursor sobre tablero, mantén Espacio, arrastra y suelta.

## v2.7 — compatibilidad con lápiz digital
- El zoom por rueda o anillo del lápiz usa la última coordenada recibida del puntero tipo `pen` dentro del visor (hasta 4 s).
- Si el controlador Wintab convierte el lápiz a mouse y Chrome no expone `pointerType=pen`, debe configurarse Windows Ink en el controlador o probar modo de compatibilidad con Pointer Events; JavaScript no puede leer coordenadas Wintab nativas.
- Mouse mantiene el zoom normal alrededor del cursor.
