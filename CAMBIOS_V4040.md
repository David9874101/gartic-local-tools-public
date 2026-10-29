# v4.0.40 — Relleno por líneas compacto (experimental)

- Reduce la cantidad de filas por relleno: grosor 24, paso 18, margen 9 en coordenadas nativas. Cambia el resultado visual: puede haber sobrepintado o pequeños huecos en bordes.
- Descarta nuevas operaciones de cola de la sesión anterior al apagar el proxy o cambiar de turno (epoch de envío).
- Límite de 95 líneas por figura; si lo supera, no transmite la figura en lugar de dejar una cola muy larga.
- Mantiene el emisor DrawBot para trazo libre, Windows Ink y el motor local.
- La cubeta local sigue sin traducción al protocolo: esta corrección afecta SOLO al lazo. El servidor no confirma la representación final.
