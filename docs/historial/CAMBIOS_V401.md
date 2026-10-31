# v4.0.1 — Sincronización del tema del Core

- El Core expone `GLTCore.ui.syncTheme()` y `GLTCore.ui.createWindow()` llama a la sincronización.
- El selector global de tema actualiza los tokens del documento para ventanas fuera de `#glt-root`.
- El menú del lienzo usa las variables CSS del tema global para cabecera, botones y grabación de atajos.
- No se modifica el motor de dibujo ni la detección/ejecución de atajos.

## Alcance real de modularidad
`content.js` sigue conteniendo buena parte del visor de referencias. `canvas-shortcuts.js` está separado, pero depende de controles DOM nativos de Gartic. `core.js` centraliza el registro, logs, configuración y creación inicial de ventanas. No es aún una migración total.
