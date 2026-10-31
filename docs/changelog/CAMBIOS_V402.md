# v4.0.2 — Administrador de módulos (primera implementación)

- Módulos de Referencias, Fondo, Cronómetro y Lienzo aparecen bajo Configuración global del Core, cada uno con activación propia y contenido desplegable.
- Atajos del visor se alojan bajo el visor en vez de ocupar sección global.
- Al desactivar Referencias se cierra el visor y se bloquea su acceso; al desactivar Fondo se oculta la capa, al desactivar Cronómetro se detiene, al desactivar Lienzo se deshabilitan atajos y botón de configuración.
- Las preferencias `enabled` se guardan de forma aislada por módulo en chrome.storage.local.
- Limitación: aún existe lógica heredada en content.js; todavía no es carga/descarga física de archivos JS por módulo.
