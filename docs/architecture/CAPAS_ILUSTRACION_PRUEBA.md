# Capas · Ilustración de prueba por capas (línea y color separados, múltiples borrados)

Rama `exp/glt-capas-multicapa-integracion`. Fecha: 2026-11-13. **Solo local**: extensión real en Chrome sin ventana con perfil temporal y Gartic simulado en loopback. Sin partidas reales ni envíos al servidor de Gartic.

- Referencia visual: `C:\GarticPhoneMod\Gs2qdZCbEAA-V5H.jpg` (1800×3608). Solo se lee en local; no se copia al repositorio ni a los resultados.
- Guion: `tests/lab/capas-ilustracion-guion.mjs`. Ejecución y comprobaciones: `tests/lab/capas-ilustracion.mjs --variante naturales|contenidos|mini`.
- Evidencia: `C:\GarticPhoneMod\research-tools\results\fidelity\capas-ilustracion\<variante>\`: `resultado.json`, `guion.json`, `proyecto.json` (exportación del panel), `diagnostico-composicion.json` (plan y validación), `local.png`, `pantalla.png` y, si se publicó, `album-simulado.png`.

## Resultado en una línea

**Funciona en capas. Publica si los borrados caen sobre manchas lisas (274 operaciones, 274/274 en simulado). Con los borrados donde caerían al afinar, funciona pero no publica: el plan es exacto, pero necesita 580 operaciones y el límite validado es 400.**

## HECHOS OBSERVADOS

### Cómo se construyó

La referencia se reduce a 399×800 y se coloca centrada en el lienzo de 1516×848. Cada píxel se asigna a una paleta medida en la propia imagen (16 colores en 5 grupos más la línea). Los trazos se generan desde esas manchas: relleno en zigzag con pincel grueso para el color, y recorrido del centro de las manchas oscuras para la línea. Es una **reproducción esquemática**: conserva pose, diseño general y separación de línea, color, sombras y brillos; no el detalle del original.

El guion (229 acciones en `naturales`, 230 en `contenidos`) se ejecuta **como un usuario**: botones del panel de Capas (nueva capa, renombrar con doble clic, activar, subir y bajar, deshacer y rehacer, candado, ojo) y eventos de puntero sobre el lienzo de la capa activa. No se importa nada plano.

### Estructura de capas (de abajo arriba) y contenido

| Capa | Contenido | Pinceles | Borradores |
|---|---|---:|---:|
| Boceto | Óvalos de cabeza, torso y cadera, eje de la figura y línea de hombros, en gris al 60 %. Al final, **bloqueada y oculta**. | 6 | 0 |
| Color base | Piel, pelo, rojo (traje y alas) y azul (mangas y medias): 4 colores. Las plumas y garras claras quedan en el papel (sus manchas son menores que el mínimo del guion). | 39 | 2 |
| Sombras | Sombra de piel, pelo, rojo (dos tonos) y azul. | 36 | 4 |
| Brillos | Brillo del rojo y del azul (este al 80 %) y mechones del pelo (70–80 %). | 31 | 2 (1 en `contenidos`) |
| Línea | Tinta de línea, un solo color. | 83 | 3 |
| Correcciones | Repaso de la línea que el borrador se llevó (`naturales`) o refuerzo del contorno (`contenidos`). | 2 (4) | 0 |

Flujo usado: la capa **Línea se crea antes que el color** y las capas de color, sombras y brillos se **bajan** por debajo de ella (reordenación); se **vuelve** a la capa de línea para corregir; tres trazos se **deshacen** y uno se deshace y **rehace**; el boceto se **bloquea** y se **oculta**; Sombras se oculta y se vuelve a mostrar.

### Borrados

| Capa | Tipo | ¿Entre capas? | N.º |
|---|---|---|---:|
| Color base | Color que se sale del contorno, recortado sobre el papel | No (es la capa visible más baja) | 2 |
| Sombras | Sombra que invade otra zona, limpiada sobre el color base | Sí | 4 |
| Brillos | Brillo excesivo adelgazado y remate del extremo | Sí | 2 (`naturales`), 1 (`contenidos`) |
| Línea | Línea equivocada borrada sobre color, sombras y brillos | Sí | 3 |

Total: **11** (`naturales`) y **10** (`contenidos`). La única diferencia entre variantes es **dónde caen**: en `naturales`, donde caerían al afinar (cruzan línea buena, sombras y fronteras de color); en `contenidos`, sobre una mancha lisa de un solo color.

### A. Proyecto local por capas: funciona (las dos variantes)

- I1–I3: todas las acciones se ejecutaron; cada capa contiene **exactamente** los trazos dibujados en ella, operación a operación; orden y visibilidad finales correctos.
- I4–I6: borrados reales repartidos; línea y color separados; boceto bloqueado y oculto, sin borrarse.
- E1–E5: sigue editable (dibujar, deshacer, rehacer); ocultar y reordenar cambian la composición y se recuperan intactos; una capa bloqueada no admite trazos; **borrar en una capa no destruye las inferiores** (cada capa conserva todas sus operaciones).
- E6–E8: exportar (110 KB, con integridad) e importar restaura el mismo proyecto (misma huella, nombres, orden, visibilidad y bloqueo) y sigue editable.
- E9: 0 tramas y 0 «listo» durante toda la edición.
- Construcción: ≈ 10,6 s.

### B. Publicación

| | `naturales` | `contenidos` | `mini` (control, otros colores) |
|---|---|---|---|
| Operaciones en capas visibles (borradores) | 202 (11) | 203 (10) | 17 (2) |
| Ráster del planificador (documento oculto) | `0745481a`, lecturas exactas | igual | igual |
| Plan | **580** = 199 pinceles (8 predictores) + 381 rectángulos | **274** = 199 pinceles (6 predictores) + 75 rectángulos | 128 = 16 pinceles (1 predictor) + 112 rectángulos |
| Zona que cambian los borradores | 6489 px, **0 px de error** | 2928 px, **0 px de error** | 2311 px, 0 px |
| Fuera de la zona | igual que publicar sin borradores | igual | igual |
| Frente a la vista por capas | 433 px a 1 nivel (redondeo) | 434 px a 1 nivel | 0 px |
| Decisión | **BLOQUEADA: «580 operaciones (máximo 400)»** | **Publicable** | Publicable |
| Transporte simulado | 0 tramas (correcto) | **274/274** en 39,0 s, idénticas al plan, ids consecutivos | 128/128 en 18,2 s |
| Lista recibida pintada como álbum, frente a las capas | — | 434 px a 1 nivel, **ninguno con más** | 0 px |
| Historial tras publicar | intacto | intacto, nada aplanado | intacto |
| «Listo» | 0 | 0 | 0 |

### Dónde falla `naturales`, exactamente

No falla el flujo de capas, el historial, los borradores, la composición, el planificador ni el ráster: el plan se calcula, es exacto y el ráster es el validado. Falla la **validación final**, por el **límite de operaciones** (`COMPOSICION.maxOps = 400`).

- Causa medida: los 9 borradores entre capas cruzan tinta con bordes suavizados sobre varios colores, y la corrección exacta necesita 381 rectángulos, de los que 241 son de un píxel.
- El bloqueo es **correcto**, no un defecto: 400 es el margen sobre lo único medido en real (lotes de hasta 321). No se ha rebajado para obtener un PASS.
- Las 580 operaciones durarían ≈ 80 s: cabrían en un turno LENTO (300 s).

## HIPÓTESIS (no demostradas)

- Que un lote de 580 operaciones se guarde y se reproduzca en el álbum real como los de 321. No medido.
- Que el pincel nativo del álbum reproduzca estos trazos (zigzags largos, opacidades 6–8) como el modelo. En real solo están validados el plan de 321 y los planes `escala128` y `alfa20`.
- Que un usuario afine así. Los borrados son sintéticos, colocados por reglas.

## CAMBIOS PROPUESTOS (sin autorizar; no implementados)

1. Medir en real un lote mayor (p. ej. 600) antes de plantear subir el límite de 400.
2. Reducir rectángulos de un píxel en el planificador (tolerancia 1 daba 236 frente a 321 en el fixture): cambia la regla de fidelidad exacta y exigiría otra validación en real.
3. Mostrar en el panel, mientras se dibuja, cuántas operaciones lleva el plan frente al límite, para que el usuario lo vea antes del final del turno.

## Límites de esta prueba

- Solo local y en simulado: **nada de esto está validado en Gartic real**.
- Una máquina, Chrome 157 sin ventana.
- Herramienta, color, grosor y opacidad se fijan en el pintor activo, no en los controles nativos de Gartic (el simulado no los tiene).
