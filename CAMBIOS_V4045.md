# v4.0.45: combinación experimental

- Generación de máscara raster de 2px basada en regiones (enfoque GPMod).
- Construcción de runs horizontales conectadas en árbol, recorrido DFS, índice de padre multiplicado por 5 (enfoque Auto Draw).
- Mantiene contorno Tool 1 y relleno Tool 8, color hexadecimal y alfa.
- Descarta máscaras con varias raíces: no crea puentes invisibles artificiales.
- Sigue siendo un experimento sin confirmación de aceptación del servidor.
- El motor de dibujo local, Windows Ink, referencias y el Core no cambian.
