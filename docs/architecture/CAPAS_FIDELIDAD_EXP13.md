# EXP13 · Auditoría de fidelidad real y depuración multicapa (2026-11-14)

Base: EXP12 `2af15c4` (`exp/glt-capas-escalable`). La estable `a88380c` y `main` no se tocan.
- **Sin partidas reales nuevas.**
- **Sin cambios en el producto:** no se reprodujo ningún defecto. Por eso no hay instalable nuevo; el vigente sigue siendo `exp12`.

## 1. Evidencia de la publicación real
| Evidencia | Disponible | Contenido |
|---|---|---|
| Proyecto `1283trasosconborrador.json` | Sí (SHA-256 `4a4534f3…`, intacto) | 7 capas; Capa 1 oculta con 67 trazos |
| Diagnóstico `glt-capas-composicion-turno0-2026-11-141238.json` | Sí | Instantánea `ec33174046e3e041`, plan, plan base, libro con las 1190 operaciones e IDs, ráster, capacidad |
| Captura del álbum real | La menciona el usuario; no está en el equipo | Imagen escalada: **no sirve** para comparar RGBA |
| Píxeles nativos o lista del álbum (evento 9) | **No** | GLT no lee el álbum; nadie capturó la lista del evento 9 en esa partida |

### HECHOS (diagnóstico)
- **Plan:** base de 1283 → optimizado a 1190 (24 pinceles omitidos y reempaquetado), validado con el ráster `0745481a` y lecturas exactas, antes y después del cálculo.
- **Coherencia plan ↔ emisor:**
  - las 1190 operaciones del libro coinciden **una a una** con el plan validado (0 diferencias, ignorando el id de protocolo);
  - IDs 120171–121360, **consecutivos y únicos**;
  - estado `escrita` 1190/1190, 0 anomalías, un solo inicio (manual, OBRA MAESTRA con reloj detenido, envío automático desactivado), sin paradas.
- **Lo que no está comprobado:** que el servidor las guardara todas (estado `verificada` = 0). Hace falta la lista del servidor, que solo llega en un estado nuevo (recarga) o en el álbum.

### Tres imágenes
- **A. Vista del editor por capas:** cada capa visible se pinta en su propio lienzo transparente y se compone sobre blanco (modelo `local()` del planificador). En pantalla las capas son lienzos apilados en el DOM, escalados a 715×400: su imagen en pantalla tampoco es comparable byte a byte.
- **B. Resultado del plan:** el plan pintado en plano sobre blanco con el ráster validado (`GLTTurnRender`).
- **C. Lo registrado por Gartic:** **no disponible.** No se declara igualdad RGBA.
  - Lo más cercano son las validaciones reales previas de 321 y 353 operaciones. En ellas, la lista del evento 9 coincidió byte a byte con lo enviado, y el álbum, pintado con el mismo modelo, dio 0 px de diferencia con B (`research-tools/results/fidelity/real/multicapa-plan321-…`, `…plan353-…`).
  - Para 1190 eso **no está demostrado**.

## 2. Capas ocultas, orden y borradores (proyecto real)
**HECHOS:**
- **Capa 1 oculta (67 trazos, todos con opacidad propia < 10):** **0 de sus 67 operaciones** aparecen en el plan. La exclusión es efectiva. La instantánea solo toma capas visibles (`composicion.mjs`), y el núcleo avisa antes de publicar de que una capa oculta por debajo de la superior queda fuera y ya no se enviará. El proyecto editable la conserva.
- **Orden de superposición:** los 385 pinceles del plan son una **subsecuencia exacta** de las operaciones visibles en orden de capas, de abajo arriba. Las 24 que faltan (Capa 6: 7, Capa 5: 1, Capa 2: 16) son las omisiones del optimizador, verificadas por imagen idéntica.
- **Borradores:** 12, todos en la Capa 2. El plan no envía ninguno (solo tipos 1 y 6). Dentro de la zona de cambios (3971 px): **0 px** de diferencia con la vista por capas.
- **Opacidad de capa:** todas al 100 %. La opacidad de capa distinta de 100 bloquea la publicación, porque no existe en Gartic.

### Los 1082 px frente a la vista por capas
| | Plan actual | Corregir todo el lienzo hacia A |
|---|---|---|
| Operaciones (base → optimizado) | 1283 → **1190** | 2211 → **2154** (+964, ≈ +135 s) |
| Píxeles distintos de A | 1082, todos fuera de la zona de borradores | 0 |
| Desglose | 1077 a 1 nivel, 3 a 2, 1 a 3, 1 a 18 | — |

- **HECHO:** el mismo proyecto **sin borradores**, publicado en plano como lo hace Gartic, ya difiere de A en **1110 px**. Por tanto, la diferencia no la introduce el plan de composición: está entre la vista del editor y cualquier publicación plana.
- **HECHO:** los 5 píxeles con más de 1 nivel están en (797,281), (703,342), (702,343), (694,353) y **(958,621)**. En este último, A da (0,0,0) y la publicación plana (12,6,18).
- **HIPÓTESIS, coherente con lo medido:**
  - el origen es la composición con alfa **premultiplicado de 8 bits** de los lienzos transparentes por capa: con alfa bajo (176 trazos con opacidad propia < 10) se pierde precisión de color;
  - en ese caso, la imagen menos fiel al álbum sería **A, la vista del editor**, no B;
  - confirmarlo exige C (píxeles o lista del álbum real).
- **No se corrige con tolerancias.** Eliminar la diferencia cuesta un 81 % más de operaciones, casi todas para diferencias de 1 nivel. No se ha implementado.

Herramientas:
- `laboratorio/fidelidad/coste-vista-por-capas.mjs` (coste);
- `laboratorio/fidelidad/pixeles-vista-frente-a-plana.mjs` (píxeles).

## 3. Batería adversaria (Codex, independiente; ejecutada por el coordinador en Gartic simulado)
`tests/lab/capas-fidelidad-adversaria.mjs` en `exp/glt-capas-fidelidad-revision`: `6af9ec2` (original de Codex) y `d6ca7bc` (dos correcciones del test). Ejecutada contra EXP12:

| Caso | Qué ataca | Resultado |
|---|---|---|
| F1 | Dos capas ocultas (320 trazos cada una, debajo y encima) | 17/17: nada oculto sale, RGBA exacto |
| F2 | Capa oculta con borrador que tocaría lo de debajo | 23/23: plan idéntico al del proyecto sin esa capa |
| F3 | Ocultar una capa tras calcular y antes de enviar | 21/21: no sale el plan viejo; el nuevo respeta la visibilidad |
| F4 | Reordenar capas antes de publicar | 23/23: el plan sigue el nuevo orden; RGBA exacto |
| F5 | Borrador superior sobre inferior | 18/18: 0 px en la zona; igual a la publicación normal fuera |
| F6 | Corte durante los parches, recarga, restauración y «Comprobar y reanudar» | 25/25 (dos ejecuciones): completa exactamente el plan |
| F7 | Recargar sin restaurar, dibujar, recargar | 17/17: el original se ofrece como «borrador anterior» y se restaura íntegro |
| F8 | Plan de más de 1190 operaciones con permiso | 22/22: lotes; prefijo exacto, sin duplicados |
| F9 | Capa oculta hecha visible con una publicación interrumpida | 27/27: el plan congelado no continúa, con motivo explícito |

Defectos **del test** corregidos (no del producto):
- el diagnóstico solo trae `planBase` si actuó el optimizador (más de 400 operaciones);
- tras una recarga, los IDs nuevos son crecientes pero no consecutivos (diseño de EXP9).

## 4. Criterios de aceptación
| Criterio | Estado |
|---|---|
| Exclusión completa de las capas ocultas | **Cumple** (proyecto real: 0/67; F1, F2, F3, F9) |
| Sin pérdida del proyecto editable | **Cumple** (F7, EXP12 caso B) |
| Sin duplicados ni operaciones omitidas | **Cumple a nivel de transporte** (diagnóstico real; F6, F8) |
| Coherencia plan validado ↔ emisor | **Cumple** (1190/1190 idénticas; IDs consecutivos) |
| Comparación RGBA completa con los píxeles nativos | **Pendiente:** no hay acceso a los píxeles ni a la lista del álbum de esa partida |
| Fluidez EXP6 y recuperación EXP9–EXP12 | Sin cambios en el producto; baterías de EXP12 en verde |

## 5. Propuestas priorizadas (ninguna implementada: no hay defecto demostrado)
1. **Medir C en la próxima partida autorizada** (paso 3 de `CAPAS_RUTA_VALIDACION_REAL.md`, 1190): registrar la lista del evento 9 del álbum con las herramientas del laboratorio, como en 321 y 353, reconstruirla con `GLTTurnRender` y comparar RGBA con B. Es la única forma de cerrar la fidelidad real.
2. **Comprobación con el servidor sin recargar** (diseño, sin implementar): exportar en el diagnóstico la lista del turno que el emisor ya conoce cuando llega un estado nuevo, para pasar de `escrita` a `verificada` sin intervención.
3. **Vista previa «como se publicará»** (opcional, en el editor): mostrar B en lugar de A al revisar, para que la diferencia de composición no sorprenda. Coste en el lápiz por medir (EXP6).
4. **Modo «fidelidad a la vista por capas»** (opcional y explícito, nunca por defecto): corregir todo el lienzo hacia A, con un coste de +964 operaciones en el proyecto de referencia. Solo tiene sentido si C demuestra que el álbum coincide con A y no con B.
