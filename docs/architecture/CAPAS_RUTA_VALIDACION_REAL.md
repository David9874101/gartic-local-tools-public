# Capas · Límites de publicación y ruta de validación real progresiva (2026-11-14)

Rama `exp/glt-capas-escalable`. Este documento **no** declara validado nada que solo se haya observado en laboratorio. Los resultados del Gartic simulado (servidor falso en loopback) prueban que la extensión funciona contra **ese** servidor, no que Gartic real acepte lo mismo.

## 1. ¿EXP11 publica más de 400 operaciones o solo las calcula? (HECHO, código y laboratorio)
**Las publica, con el permiso explícito del usuario.** Sin ese permiso, las calcula y las bloquea.

- **Cálculo:** el planificador del documento oculto ya no tiene tope de operaciones.
  - Solo hay presupuesto de bytes (16 MB) y de números (4 M) en la solicitud.
  - El optimizador se intenta por encima de 400; si agota su presupuesto, se usa el plan base.
- **Bloqueo:** el único sitio donde el número de operaciones bloquea es `capacidadPublicacion` (`nucleo/envio.mjs`, límite `verificacion-real`).
  - Por encima del límite de seguridad (400), la composición queda «no publicable» y no aparece «Enviar ahora».
  - Con la casilla «Permitir publicaciones mayores que lo verificado en Gartic real» (`gltCapas.sinVerificar`, desactivada por defecto) se publica entera, por lotes, si caben los límites técnicos.
- **Lo que no tiene límite de operaciones:**
  - el envío por capas sin composición (planes por capa, `planDe`), que solo está sujeto a la política de tiempo;
  - el emisor, salvo el registro de la lista del turno (4000).
- **Laboratorio (simulado):**

  | Volumen | Resultado |
  |---|---|
  | 400 | Publicadas sin permiso |
  | ≈600 (570) | Bloqueadas sin permiso; publicadas con permiso |
  | 1190 | Publicadas enteras con permiso; álbum idéntico en RGBA |
  | 3000+ | Lotes y «Detener envío» comprobados; envío completo no ejecutado (≈7 min) |

- **Gartic real:** validado hasta **353**. Nada por encima.

## 2. Cuatro conceptos separados (código: `capacidadPublicacion` → `tecnica`, `seguridad`, `validado`, `experimental`)
| Concepto | Qué es | Valor actual | Cómo cambia |
|---|---|---|---|
| **Límite técnico** | Lo que este navegador y este turno permiten publicar **y recuperar**: lista del turno ≤ 4000 (recuperación); estado recuperable medido ≤ almacenamiento libre medido (persistencia); tiempo del turno (limitado: que quepa; desconocido: bloqueado) | Calculado en cada composición | Nunca por decisión: depende de la medida |
| **Límite de seguridad** | Por encima, solo con permiso explícito. Es el mayor entre el prudencial inicial (400) y el mayor volumen validado en real | **400** | Sube **solo** cuando se registra, por commit revisado, una validación real mayor en `VALIDACIONES_REALES`. La extensión nunca lo sube sola (`limiteSeguridadDe`, núcleo K13) |
| **Mayor volumen validado en Gartic real** | HECHOS con evidencia | **353** (y 321), 2026-11-12, 1 partida cada uno, álbum idéntico byte a byte | Se añade una entrada a `VALIDACIONES_REALES` tras cada paso superado en real |
| **Volumen experimental** | Todo lo que supera lo validado (>353), aunque la técnica lo admita | Desde 354 | Se reduce a medida que se valida |

En el panel aparecen tres líneas:
- «Capacidad técnica: … »;
- «Límite de seguridad: 400 operaciones (por encima, solo con tu permiso explícito) · este plan es EXPERIMENTAL…»;
- «Validado en Gartic real: 353 operaciones (2026-11-12) · este plan: N → …».

Un plan solo cuenta como «probado» si queda dentro de lo validado.

**Cómo deja de ser fijo el límite de 400:**
- Cada paso real superado se registra y eleva el límite de seguridad a lo validado.
- Con miles validados, el límite de seguridad será esa cifra, y los únicos topes duros serán los técnicos, calculados y medidos.
- No se elimina ninguna protección sin la evidencia correspondiente.

## 3. Ruta de validación real progresiva (PENDIENTE DE AUTORIZACIÓN; cada paso necesita la suya)
**Condiciones comunes:**
- partida individual en sala privada propia;
- antes de START, captura y CDP para comprobar que el único participante es el del laboratorio;
- navegador del laboratorio (`launchLabBrowser`) en el monitor 2;
- guarda con presupuesto: 1 partida, 1 envío, 0 «Listo»;
- se registra la lista del evento 9 (álbum) y la captura de la lista del turno.

**Antes de cada paso, ensayo en el simulado con el mismo criterio:** `tests/lab/capas-ruta-ensayo.mjs --paso 400|600`, `capas-escala.mjs` (1190) y `capas-escala-limites.mjs --caso S6` (3000).

| Paso | Modo y ajustes | Volumen publicado | Permiso | Qué se mide | Si sale bien |
|---|---|---|---|---|---|
| 1 | NORMAL, velocidad SLOW (reloj limitado) | **400** | No (dentro del límite de seguridad) | Álbum = plan (4 canales), lista del servidor completa, ms por operación, sin duplicados | Se registra `{ops:400}` → límite de seguridad 400 (sin cambio) y validado 400 |
| 2 | OBRA MAESTRA (reloj detenido) | **≈600** (plan base 630 → ≈600 tras el optimizador) | Sí | Igual + duración real | Se registra `{ops:≈600}` → límite de seguridad ≈600 |
| 3 | OBRA MAESTRA | **1190** (proyecto de referencia `1283trasosconborrador.json`) | Sí | Igual + que el servidor devuelve la lista completa | Se registra `{ops:1190}` → límite de seguridad 1190 |
| 4 | OBRA MAESTRA | **2000–3000** (solo si 1–3 salen bien) | Sí | Igual + duración (≈7 min con 3000) | Se registra → el límite de seguridad sigue a lo validado |
| 5 | NORMAL u OBRA, plan ≥ 400 | Corte a mitad: «Detener envío» y recarga | Según el volumen | ¿Se conserva la sala tras recargar? «Comprobar y reanudar» sin duplicados en el álbum; repetir 3–5 veces para calibrar la barrera de 2 s | Recuperación de publicaciones largas validada en real |

**Criterio de parada:** cualquier diferencia de píxel, duplicado, operación ausente o «Listo» detiene la escalada. El fallo se analiza en local antes de pedir otra partida. Un paso solo se registra como validado con su evidencia (carpeta en `research-tools/results/fidelity/real/`).

## 4. Restauración tras recargar (S3b, 2026-11-14)
Ver el informe de EXP12 en `CAPAS_ESCALABLE_EXP10.md` §3d.
