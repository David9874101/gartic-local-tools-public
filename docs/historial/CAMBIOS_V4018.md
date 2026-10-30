# v4.0.18 — recuperación Windows Ink al cambiar de ventana

- Cierre seguro de trazos en pérdida de captura, desenfoque o pestaña oculta.
- Evita retener un `pointerId` obsoleto después de volver al laboratorio.
- Acepta entradas `pen` incluso si `isPrimary` no coincide temporalmente; conserva un único trazo activo.
- Finalización de trazos capturados al soltar fuera del canvas y al cerrar la ventana.
- Mantiene zoom, opacidad, herramientas e historial. Sin sincronización con Gartic.
