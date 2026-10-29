# Prueba de Pinterest con sesión iniciada — v1.6

1. Descomprime la extensión y carga `gpmod_local_privado` en `chrome://extensions` (Brave: `brave://extensions`). Desactiva la anterior.
2. Abre **www.pinterest.com** en el MISMO perfil del navegador, inicia sesión y verifica que puedes ver pines en una búsqueda normal.
3. Mantén abierta esa pestaña. En otra, abre Gartic Phone, abre el visor, selecciona Pinterest y en Configuración > Método elige **Mi pestaña abierta de Pinterest**.
4. Escribe algo en Buscar. La pestaña de Pinterest navegará a la búsqueda. Regresa a Gartic; el visor recibe las miniaturas renderizadas.
5. Si dice **DOM: 0 imágenes**, observa la pestaña de Pinterest: puede estar solicitando login, consentimiento o mostrar un bloqueo. Si dice **DOM: 50 imágenes; 0 de Pinterest**, es posible que Pinterest haya cambiado su CDN/HTML. Si indica **No se pudo leer la pestaña**, revisa los permisos de la extensión.
6. La extensión no extrae ni lee cookies, tokens o contraseñas. El navegador usa su sesión normal para cargar Pinterest. Las URLs de miniaturas pasan internamente al visor.

**Limitaciones**: la búsqueda y la carga de miniaturas dependen del HTML actual de Pinterest y de que Pinterest cargue contenido. No se garantiza que cargue HD ni que los resultados coincidan siempre. Las miniaturas requieren conexión a i.pinimg.com. Los métodos py3/OAuth son experimentales y no se usan en este flujo.
