# v4.0.24 — Detección compartida del DOM nativo

Base: v4.0.23, derivada de v4.0.21; no incluye v4.0.22.

- Un único detector para el lienzo, herramientas, colores y grosores.
- Puede identificar un canvas por su relación con los controles nativos, sin exigir el nombre drawingContainer.
- Reconoce controles por clases o etiquetas accesibles y recuerda el canvas de una entrada física válida.
- Excluye el laboratorio, controles deshabilitados y contenedores ready; rechaza candidatos ambiguos.
- Revalida el DOM en cada operación; no mantiene referencias a lienzos desconectados entre trazos.
- Emite eventos sobre el canvas para alcanzar también sus manejadores directos.
- El diagnóstico incluye candidatos, ancestros, controles, rectángulos y una instantánea al fallar.

## Instalación y prueba
Desactiva la versión anterior, descomprime el ZIP, carga gpmod_local_privado en chrome://extensions y recarga Gartic.
Durante una ronda de dibujo, dibuja primero una pequeña línea directamente en Gartic. Abre el laboratorio, activa el proxy, dibuja otra línea y cierra el laboratorio para comprobar si aparece.
Si no aparece, exporta el diagnóstico inmediatamente, antes de terminar la ronda.

## Validación y límites
Pruebas de regresión DOM: contenedor renombrado, etiquetas accesibles, coordenadas y destino canvas, herramienta ausente, controles deshabilitados, ronda ready/oculta, sustitución del canvas, ambigüedad, cierre de trazo y exclusión del laboratorio. Comprobación de sintaxis de los archivos JavaScript.
No se ha ejecutado una partida real desde este entorno. Emitir eventos sintéticos no confirma recepción del juego ni sincronización con otros jugadores. connected sigue siendo false hasta disponer de confirmación real. No modifica el protocolo de red, la presión ni las limitaciones de colores/grosores del adaptador anterior.
