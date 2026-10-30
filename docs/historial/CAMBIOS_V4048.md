# v4.0.48 — Tool 8 en un solo paquete

Hallazgo verificado en Gartic Phone Auto Draw 2.0: `buildFillBatchFrame()` coloca todos los rectángulos en `v` y emite `d:1` una sola vez. Las versiones GLT 4.0.44-47 enviaban inicio `d:1` vacío seguido de `d:3` con rectángulos.

La v4.0.48 envía cada componente como un único `d:1` con `[8,strokeId,[color,opacity], ...rectángulos]`. Conserva el contorno Tool 1, la máscara y el árbol anteriores. Mantiene la auditoría `tool8Audit`.

**Experimental**: no hay garantía de aceptación por el servidor; verificar en álbum y exportar diagnóstico.
