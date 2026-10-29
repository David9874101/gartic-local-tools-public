# v4.0.12 — Historial completo de dibujo local

- Ctrl+Z permite deshacer hasta el lienzo blanco, sin límite fijo de 16 operaciones.
- Ctrl+Y permite rehacer cada operación deshecha.
- Se conserva una entrada por trazo, relleno o limpieza con cambios reales.
- Cada entrada almacena solo el rectángulo de píxeles modificado (antes y después), evitando almacenar un lienzo completo por cada paso.
- Si deshaces y vuelves a dibujar, se descarta la rama de rehacer.
- Indicadores de pasos disponibles dentro del laboratorio.
- El historial permanece en RAM durante la sesión, no se guarda tras cerrar/recargar la pestaña.
- Un historial indefinidamente largo puede consumir mucha RAM, especialmente al rellenar superficies grandes.
- No cambia el zoom, ni el lienzo de Gartic; solo el laboratorio local.
