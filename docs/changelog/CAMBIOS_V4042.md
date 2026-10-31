# v4.0.42 — Calibración de fidelidad local

- La simulación incluye selector de grosor VISIBLE estimado (8–32 px) mientras mantiene fijo el grosor 24 que enviaría el proxy.
- Esto permite medir la divergencia entre el modelo de Canvas2D y la representación real del juego antes de corregir el codificador.
- No cambia el envío, la geometría de los trazos, la opacidad ni el motor del laboratorio.
- Nota: el mapa es una aproximación, no una confirmación de lo renderizado por el servidor. La superposición de líneas con alfa 43 % acumula opacidad y oscurece zonas.
