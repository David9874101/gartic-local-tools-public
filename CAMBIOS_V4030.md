# v4.0.30 — Diagnóstico inverso

- Botón «Importar desde Gartic»: copia visualmente las capas canvas nativas al lienzo local (800×480). Reemplaza el dibujo del laboratorio tras confirmar, reinicia su historial. No importa trazos vectoriales ni acciones de juego.
- Botón «Exportar diagnóstico inverso»: exporta resumen limitado y sin mensajes completos de operaciones WebSocket entrantes que coincidan con el formato TOOL conocido, junto con estado previo.
- Sin envío automático ni retroalimentación circular. Mantiene los modos experimentales de la rama anterior, apagados por defecto.
- No se asegura que el contenido del canvas nativo esté sincronizado, ni que todos los frames TOOL entrantes sean interpretados: solo los que coincide el parser actual.
