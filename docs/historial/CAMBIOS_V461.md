# v4.6.1 — Corrección de historial y mínimo de Tool 8

- Mínimo de una celda 2x2 nativa para cada tramo del lazo que la discretización anterior descartaba; rescate de spans de cubeta menores que una celda, sin dilatar todas las regiones.
- Undo comunica la identidad de la acción a la cola, para cancelar los paquetes pendientes de envío. No puede retirar los ya escritos en el socket.
- GLTDocument mantiene referencias a ramas descartadas; detecta cambios de escritura remota sobre acciones que dejaron de estar visibles, comparando membresía en la rama, no ID con cursor.
- El wire-format de Tool 8, Tool 1, escala y zoom se mantienen.
- Gradientes y colores compuestos siguen siendo planificadores/analizadores: no se debe afirmar fidelidad visual final, porque faltan pruebas del servidor.
