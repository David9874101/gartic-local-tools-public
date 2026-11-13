# Publicación multicapa en Gartic Normal: escala, transparencia y repintado por zona de cambios (2026-11-12)

Rama `exp/glt-multicapa-publicacion`, worktree `glt-multicapa-wt`, base **`1cd9462`** (`exp/glt-microlab-limpio`, la reconstrucción limpia del laboratorio; a su vez sobre `5ed39c1`). No parte de exp1–exp8.

Evidencia real: `research-tools/results/fidelity/real/multicapa-escala128-20261112-190507/` y `multicapa-alfa20-20261112-191156/`.
Evidencia local: `research-tools/results/fidelity/multicapa/`.

## 1. HECHOS OBSERVADOS

### 1.1 Arquitectura (código)
- El álbum reproduce la lista de operaciones sobre **un solo lienzo plano**. Un borrador nativo borra todo lo que hay debajo; por eso Capas bloquea el borrador entre capas.
- El emisor separa los paquetes **135 ms como mínimo** (`sched.spacingMs`, nunca menos). El coste de publicar es lineal: operaciones × ~141 ms.
- La opacidad del protocolo es un entero **1–10** (décimas). 0,75 y 0,25 no existen: se probaron 10, 8, 7, 5, 3, 2 y 1.
- Publicar plano un proyecto por capas **sin ningún borrador** ya se desvía de la vista local por redondeo de composición de 8 bits: 375 px (máx. 2) en `DibujoSpeedPainttesting`, 530 px (máx. 3) en `testborradorColor` y 526 px (máx. 2) en `speedpaintFail` sin sus borradores. Es la fidelidad de la publicación normal ya aceptada.

### 1.2 Escalabilidad real (1 partida, 1 ejecución)
Sala privada propia, PLAYERS 1/14 por DOM y captura antes de START; preset NORMAL personalizado (SLOW, SOLO DRAWING), igual que la prueba de 8.

| | Resultado |
|---|---|
| Plan | `escala128`: 128 rectángulos tipo 6 opacos, color único por operación; 4 en esquinas y bordes del lienzo, 92 en rejilla (12 tamaños, de 1×1 a 64×48), 8 pares solapados y 16 tramos contiguos de 1 px |
| Preflight | 10/10 guardas ✓; restante 285,7 s; mínimo exigido 54,8 s |
| Tramas (CDP) | 128 × `d:1`, idénticas al plan y en orden; ids 177930–178057 consecutivos |
| Tiempo | **17,89 s**; 140,9 ms por operación; intervalo mín. 135, mediana 141, p95 148, máx. 152 ms |
| Álbum (evento 9) | 128 operaciones, **iguales byte a byte** a las enviadas; 0 faltan, 0 sobran |
| Ráster del álbum | **0 px distintos, máx. 0** frente a la referencia entera (47 901 px de tinta), incluidos bordes del lienzo y solapes (orden) |
| Otros | 1 socket, 1 inicio, 0 READY; turno de 299 995 ms; navegador cerrado y verificado |

**PASS PROTOCOLO, PASS FIDELIDAD y PASS ESCALABILIDAD** para 128 operaciones tipo 6 opacas.

### 1.3 Transparencia real (1 partida, 1 ejecución)
| | Resultado |
|---|---|
| Plan | `alfa20`: 20 rectángulos tipo 6; opacidades 10, 8, 7, 5, 3, 2, 1 sobre blanco y sobre una base opaca; dos solapados con alfa 5; dos de 1×1; un tramo de 1 px a caballo de la base |
| Tramas y álbum | 20/20, ids 139303–139322; álbum **igual byte a byte** (el servidor conserva la opacidad) |
| Tiempo | 2,70 s; 142,3 ms por operación |
| Álbum frente al modelo de GLT (`GLTTurnRender` directo sobre blanco) | **0 px distintos** en todo el lienzo |
| Álbum frente a la composición ideal en coma flotante | máx. **1 nivel** (6138 px a 1): es la aritmética de 8 bits del lienzo; p. ej. negro al 50 % sobre blanco da 127, no 128 |
| Lienzo del álbum | opaco (alfa 255 en todos los píxeles) |

**PASS PROTOCOLO y PASS TRANSPARENCIA**: el alfa de los rectángulos se compone como «source-over» nativo y GLT lo predice exactamente.

Incidencia: el primer intento de pulsar «Enviar» se detuvo por un patrón erróneo del guion de comprobación (no por una guarda). No salió ninguna trama; se verificó (0 tramas `7`) y se hizo el único envío.

### 1.4 Repintado local de `speedpaintFail.json` (130 operaciones, 10 borradores)
`node tests/lab/multicapa-repintado.mjs` (página local sin red; 28/28 en 24 s). Modelo: el que el álbum reprodujo con 0 px.

| Variante | Operaciones | Envío estimado | Error en la zona que cambian los borradores | Resto del lienzo |
|---|---:|---:|---|---|
| Referencia exacta (método del plan de 930, con el empaquetador nuevo) | 901 | 126,9 s | 0 | 0 px en todo el lienzo |
| Exacto con predictores elegidos | 809 | 113,9 s | 0 | 0 px |
| **Exacto por zona de cambios** | **353** | **49,6 s** | **0 px, máx. 0** (1215 px de zona) | idéntico a publicar sin borradores (497 px, máx. 2, vista local) |
| Tolerancia 1 por zona de cambios | 242 | 34,0 s | 411 px a 1 nivel | idéntico a publicar sin borradores |
| Tolerancia 2 por zona de cambios | 234 | 32,9 s | 572 px, máx. 2 | idéntico |

El plan de 353 tiene 120 originales, 5 pinceles predictores y 228 rectángulos (184 de 1 px). No contiene borradores.
Controles sin borradores (`DibujoSpeedPainttesting`, `testborradorColor`): el plan son las operaciones originales, 0 parches. Siete sintéticos con borrador entre capas: zona 0 px y resto idéntico.

## 2. HIPÓTESIS
- Que el pincel nativo del álbum coincida con `GLTTurnRender` en los bordes suavizados de un proyecto completo. Hoy solo está medido para rectángulos (0 px). Si difiere, los parches (opacos) siguen siendo exactos, pero los píxeles de la zona que el modelo dio por buenos dependerían del pincel nativo, igual que en cualquier publicación normal.
- Que 353 operaciones se comporten como 128 (misma cadencia, sin pérdidas). 100 y 128 están medidas; más de 128, no.
- Que el redondeo de 8 bits (máx. 2–3) de la publicación plana sea aceptable también en proyectos con mucha transparencia apilada.

## 3. ESTRATEGIA ELEGIDA
**Operaciones originales + predictores elegidos por simulación + rectángulos tipo 6 solo en la zona de cambios.**

1. Se publican las operaciones originales en orden de capas, sin los borradores (nunca se envía un borrador que destruya lo inferior).
2. Zona de cambios = píxeles donde los borradores cambian la composición local, más los que cambie lo añadido por el plan. Solo ahí se corrige.
3. En cada borrador se prueba un pincel predictor (mismo trazo, color dominante de lo inferior; entero, por tramos o por color) y se adopta solo si el plan reproducido entero queda con menos operaciones.
4. El residuo se cubre con rectángulos opacos empaquetados en 2D. Con tolerancia 0 cada rectángulo es de un solo color.
5. El plan se valida reproduciéndolo completo antes de cualquier envío.

Por qué: el 930 exigía igualdad absoluta con la vista por capas en todo el lienzo, y unos 450 de sus parches corregían el redondeo de 1 nivel que **cualquier** publicación plana tiene, con o sin borradores. Limitar la corrección a lo que el borrador cambia mantiene exacto el efecto del borrador y deja el resto como la publicación normal.

Descartado con datos: parches sin predictores (553 con tolerancia 1); predictor de trazo entero siempre (peor que elegirlo). El alfa de los rectángulos queda validado pero no reduce operaciones aquí: los píxeles sueltos son bordes suavizados de color único. H1 y fondos protegidos no se han reabierto.

## 4. CAMBIOS
| Commit | Qué |
|---|---|
| `f9bab30` | Laboratorio de microparches: planes `micro8`, `escala128` y `alfa20`, con presupuesto y mínimo de turno por plan. Núcleo 44/44; humo simulado 9/9 por plan y 15/15 el original |
| `4637193` | `laboratorio/multicapa/optimizador.mjs` y `tests/lab/multicapa-repintado.mjs` (28/28). Solo laboratorio |

Sin cambios en emisor, Core, Capas, publicador normal, READY ni protecciones. El borrador entre capas **sigue bloqueado**. Node 45/45. Sin instalable, push, merge ni release.

Herramienta de análisis del laboratorio: `research-tools/fidelity/multicapa-analisis.mjs`.

## 5. PRESUPUESTO TEMPORAL
- Medido: 141 ms por operación (máx. 152 ms entre tramas en 148 operaciones reales).
- 353 operaciones ≈ 50 s de envío. Con la regla vigente (×1,5 + 3 s + 10 % del turno): 93 s en un turno de 150 s, 108 s en uno de 300 s, y no cabe en uno de 75 s.
- Con tolerancia 1 (242): 34 s de envío; 69 s con la regla en 150 s.

## 6. RIESGOS Y PENDIENTES
1. El plan completo de `speedpaintFail` **no se ha enviado**: sin álbum real no se declara resuelto el borrador multicapa.
2. Lotes de más de 128 operaciones, sin medir.
3. Pincel nativo frente al modelo en bordes suavizados (hipótesis de §2).
4. Integración en Capas: reserva del proyecto durante el envío, seguimiento del plan convertido en el libro, cancelación y reanudación sin duplicados. No implementada.
5. Multijugador, otras velocidades, recarga dentro del turno: como en el informe del microlab.
6. `run-plan` (Chrome 9223) y `fixtures` completo: no ejecutados.

## 7. QUÉ FALTA PARA PUBLICAR `speedpaintFail.json` FIELMENTE
1. Autorización para **una** partida individual SLOW con el plan de 353 operaciones (≈50 s, 250 s de margen) y comparación del álbum con el objetivo por zonas.
2. Si pasa: integrar el planificador en la preparación de Capas (sustituye al de 930), con snapshot inmutable y el emisor existente.
3. Decisión del usuario sobre la tolerancia 1 (242 operaciones): no se habilita por defecto.

## 8. Plan completo en Gartic real (2026-11-12, autorizado después: 1 partida, 1 envío)

Evidencia: `research-tools/results/fidelity/real/multicapa-plan353-20261112-194044/`. Misma sala y configuración (1/14 verificado, SLOW, SOLO DRAWING). Commit probado: `de4a6db` (plan externo en el laboratorio: pinceles con las mismas órdenes que Capas, un `d:1` completo por trazo).

**HECHOS OBSERVADOS**

| | Resultado |
|---|---|
| Plan | Calculado en el navegador del laboratorio antes de START: 353 operaciones (125 pinceles, 228 rectángulos), **idéntico byte a byte** al ensayado en local |
| Tramas (CDP) | 353 × `d:1`, iguales al plan y en orden; ids 183702–184054 consecutivos; 0 borradores, 0 deshacer, 0 READY, 1 socket |
| Tiempo | **50,0 s**; 142 ms por operación; intervalo 134–153 ms; turno de 299 992 ms |
| Álbum (evento 9) | 353 operaciones, **iguales byte a byte**; 0 faltan, 0 sobran |
| Zona de cambios (1153 px), sin corregir | 1153 px distintos del objetivo, 1146 a más de 2 niveles, máx. 255 |
| Zona de cambios, álbum real | **191 px distintos** (175 a más de 2 niveles, máx. 47) |
| Píxeles de la zona cubiertos por parche | 378; **0 distintos** del objetivo |
| Píxeles de la zona sin parche | 775; 191 distintos |
| Resto del lienzo, álbum frente al modelo de GLT | 44 891 px distintos, máx. 84 (34 965 a 1–2 niveles; 9926 a más de 2) |

- **PASS PROTOCOLO** y **PASS ESCALABILIDAD** hasta 353 operaciones mixtas (el pincel más largo, 5688 puntos en un solo `d:1`).
- **Fidelidad: parcial.** El daño del borrador en la zona baja un 83 % en píxeles y de 255 a 47 de máximo; los rectángulos son exactos. El resto del error no es del repintado: el pincel nativo del álbum no coincide con `GLTTurnRender`, y eso afecta igual a todo el dibujo, con o sin borradores (hipótesis de §2, ahora refutada para pinceles).

**HIPÓTESIS**
- La diferencia de pincel procede de cómo el álbum rasteriza los trazos (suavizado o trazos translúcidos); no está diagnosticada.

**CAMBIOS PROPUESTOS**
1. Variante sin predictores, ya calculada en local: **584 operaciones** (≈82 s), con los 1153 px de la zona cubiertos por rectángulos opacos. No depende del pincel nativo dentro de la zona. Sin probar en real.
2. Diagnosticar la diferencia entre el pincel del álbum y `GLTTurnRender` con la evidencia ya guardada (`album-blanco.png` frente a `modelo-plan.png`), sin partidas nuevas. Mejoraría toda publicación, no solo el borrador.
3. No declarar resuelto el borrador multicapa ni retirar el bloqueo hasta decidir entre 1 y 2.
