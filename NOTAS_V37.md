# v3.7 — limpieza y prueba de rendimiento

- Se elimina **completamente** el deslizador experimental de 0.2–30 px. No tenía efecto real en el trazo.
- Los paneles y ajustes empiezan cerrados al entrar a una nueva ronda. No se alteran ni se borran píxeles del lienzo nativo.
- El modo inmersivo intenta transformar el contenedor `.draw` cuando existe, en vez de la `.core` completa, para reducir la carga de composición. Si no existe, usa el contenedor anterior.
- El lector de coordenadas y sus comprobaciones permanecen; no se genera lienzo superpuesto.
- **Pendiente:** tamaños reales intermedios. No se implementan puntos decorativos; requiere integración con el motor de trazos de Gartic, no simple selección DOM.
- Validar en partida: FPS, input lag y alineación con lápiz Wintab. Un cambio de estructura interna de Gartic puede invalidar la detección.
