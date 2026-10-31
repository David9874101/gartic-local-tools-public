# v4.0.23 — Selección nativa y diagnóstico del proxy

Base: v4.0.21. No incorpora la v4.0.22 descartada.

## Fallo reproducido
El adaptador buscaba herramientas solamente por title/aria-label/data-tool. En un DOM con las clases identificadas en GPMod (.tools .tool.pen, .ers, .fil), sin esas etiquetas, configureNative devolvía false antes de emitir el primer evento. El estado seguía mostrando «Lienzo localizado». Esto explica una ruta posible hacia los contadores en cero, no demuestra por sí solo la causa en la sesión del usuario.

## Cambios
- Reconocimiento de clases nativas pen, ers, fil, dropper, undo y redo; conserva búsqueda por etiquetas como alternativa.
- Reconocimiento de .thickness y estado seleccionado .sel.
- Búsqueda del ancestro con herramientas sin depender exclusivamente de .draw.
- Eventos de trazo dirigidos a .drawingContainer, conservando coordenadas calculadas con el rectángulo visible del canvas.
- Diagnóstico incluye operaciones registradas, intentos de envío, eventos emitidos, fallos y herramientas encontradas. Conserva como máximo 40 entradas de traza auxiliar.
- Un fallo al seleccionar herramienta muestra el paso y la causa.
- Desactivar el proxy emite el cierre del trazo activo.

## Validación realizada
Prueba automatizada con jsdom y DOM de ejemplo basado en las clases del código recuperado: la v4.0.21 emite cero eventos; la nueva versión emite inicio, dos movimientos y final. Verificados selección de herramienta/grosor, alternativa sin .draw, error de herramienta ausente y cierre al desactivar. Sintaxis JavaScript validada.
No es una prueba contra Gartic real. No se pudo ejecutar Chromium en este entorno; su descarga no produjo un archivo válido.

## Prueba en tu navegador
1. Descomprime en una carpeta nueva. Desactiva la copia anterior para no ejecutar dos extensiones a la vez.
2. En chrome://extensions, activa modo desarrollador y carga la carpeta gpmod_local_privado como extensión descomprimida.
3. Recarga Gartic Phone. Entra en una ronda de dibujo de prueba.
4. Abre el laboratorio, activa el proxy y dibuja una línea corta con lápiz.
5. Cierra el laboratorio y comprueba si la línea está en el lienzo original. Comprueba también el resultado/reproducción al terminar la ronda.
6. Si falla, vuelve a abrir el laboratorio y usa «Exportar diagnóstico del proxy» después de dibujar; comparte ese JSON.

## Límites pendientes
Se mantiene connected:false porque emitir eventos no confirma sincronización. No se accede a WebSocket ni se incorpora el sistema de GPMod. El código recuperado de GPMod sí muestra llamadas prx.tool(1/3, datos) y un protocolo propio; no sería correcto afirmar que nuestra ruta DOM equivale a ese protocolo.
El proxy aún aproxima colores/grosores nativos y no adapta la opacidad; el lazo conserva su restricción experimental de la v4.0.21. No se ha demostrado la equivalencia del historial local con el nativo. Primero validar una línea, luego ampliar compatibilidad.
