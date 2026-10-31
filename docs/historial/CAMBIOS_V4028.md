# v4.0.28 — Corrige excepción al cambiar de pantalla

- `canvas-shortcuts.js`: cuando el laboratorio está abierto sin el `.drawingContainer` nativo, ya no intenta medir un elemento inexistente.
- El engrane de configuración se oculta hasta que el lienzo nativo esté montado.
- No altera los modos de prueba del protocolo ni Windows Ink.
- Error diagnosticado estáticamente; prueba en Chrome pendiente.
