# GLT v4.0.46 — Híbrido de componentes conectados

- Conserva la transmisión original de trazos Tool 1 y Windows Ink.
- La máscara de lazo se rasteriza a segmentos de 2 píxeles; el grafo conecta cada tramo con cualquier segmento de la fila vecina cuando hay contacto geométrico.
- Calcula componentes mediante DFS y arma índices de padre por componente. Ya no rechaza todo el lazo porque tenga dos o tres raíces.
- Cada componente se envía como una operación independiente Tool 8: inicio d=1, regiones d=3. Contorno Tool 1 se emite primero.
- Diagnóstico `connectedFill`: `rectangles`, `components`, `graphEdges`, `queuedPackets`, `lastError`.

Este algoritmo está inspirado en ideas publicadas por GPMod y Auto Draw, no es una copia literal de Fast Fill 2.0. No incluye puentes invisibles, ni garantiza que Gartic acepte los mensajes Tool 8. Los datos del ensayo no deben confundirse con una confirmación de sincronización.
