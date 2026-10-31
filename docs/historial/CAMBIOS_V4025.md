# v4.0.25 — Entrada nativa y verificación local

Esta revisión NO afirma que el proxy esté reparado en una partida real.
El diagnóstico de v4.0.24 confirmó emisión de eventos, pero el usuario confirmó ausencia de dibujo.

Cambios:
- Observador temprano en el contexto MAIN para registrar qué manejadores de entrada instala Gartic en drawingContainer/canvas y cuántas llamadas reciben. Conserva entrega, receptor y retirada de listeners; registra errores y los relanza.
- El proxy usa pointer o mouse según los manejadores directos detectados, en vez de enviar ambas familias. Si no se detectan, usa pointer y registra que no hubo detección.
- Comparación reducida de píxeles de los canvas nativos antes y después del trazo. Un cambio visual NO confirma sincronización de red; un trazo sobre el mismo color puede no producir cambio detectable.
- Selección por hit-test del navegador para canvas superpuestos en un único drawingContainer. No elige arbitrariamente entre diferentes contenedores.
- El diagnóstico incluye nativeHandlers y renderChecks. No captura mensajes de red ni credenciales.

Instalación: desactivar versión anterior, cargar esta carpeta descomprimida y recargar completamente Gartic para instalar el observador antes del juego. En una ronda, dibujar una pequeña línea nativa, abrir laboratorio, activar proxy y dibujar una línea. Esperar un segundo y exportar el diagnóstico antes de terminar la ronda.

Validación: regresiones DOM y sintaxis; llamadas únicas de listeners, conservación de this, retirada de listeners, detección de familia y captura de errores. Sin prueba de partida real desde este entorno.
