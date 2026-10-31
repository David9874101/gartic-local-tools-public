# Etapa 4 — GLTEncoder, v4.2.0

- Añadido `Modulos/Lienzo/encoder.js` con análisis determinista de máscaras de lazo y cubeta.
- Simula la rasterización de `Tool 8` usada por `connectedFill()` para comparar su cobertura esperada con la del laboratorio a 800x480.
- Calcula Intersection over Union, píxeles faltantes, adicionales y porcentaje de diferencia.
- Las métricas viajan en cada operación del registro, en el documento lógico y los diagnósticos.
- **Conservador:** no reescribe, no filtra y no bloquea paquetes WebSocket existentes. La calidad de la reproducción en Gartic no es deducible solo de la simulación.
- No se tocaron los archivos `ws-protocol-main.js`, `painter.js`, `compositor.js` ni `protocol-adapter.js`.
- Próxima etapa: sincronización remota del historial tras investigar el protocolo nativo de deshacer.
