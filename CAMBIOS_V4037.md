# v4.0.37 — Integridad de trazos y True Color

- Bloquea puntos fuera del lienzo y saltos de más de 110 px locales entre muestras consecutivas del mismo trazo para reducir líneas fantasma por cambios de foco o pérdida de captura.
- Rechaza puntos posteriores al salto y registra contadores y distancia en `protocol.strokeIntegrity` (disponible en el diagnóstico).
- Cada trazo conserva sus propias coordenadas absolutas y desplazamientos relativos. No se juntan puntos de diferentes `strokeId`.
- Mantiene los colores hexadecimales RGB seleccionados (True Color) sin convertir a la paleta nativa; opacidad normalizada por trazo.
- Los modos de relleno nativo siguen desactivados: no se enviarán paquetes inventados ni tramados.
- Mantiene Windows Ink, laboratorio y cola DrawBot existente.

**Limitaciones:** saltos genuinos extremadamente rápidos (más de 110 px entre muestras) pueden truncarse. Este cambio requiere una prueba real; no garantiza eliminar todas las líneas fantasma.
