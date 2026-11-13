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

## 9. Diagnóstico del pincel del álbum (2026-11-13, solo con la evidencia de §8; sin partidas ni envíos)

Herramientas (laboratorio, página local sin red): `laboratorio/multicapa/diagnostico-raster.mjs`, `diagnostico-pincel.mjs`, `diagnostico-plan.mjs` y `triptico.mjs`. Resultados: `research-tools/results/fidelity/multicapa/pincel/`.

### 9.1 Causa (HECHOS OBSERVADOS)
- **El algoritmo no es el problema; lo es el tipo de contexto 2D.** El mismo `GLTTurnRender`, con las mismas 353 operaciones, pintado en un contexto `getContext('2d')` **por defecto**, da **0 px distintos** frente al ráster real del álbum. Pintado con `{willReadFrequently:true}` (lo que usaba el optimizador) da los 45 082 px distintos (máx. 84), con el mismo histograma que §8.
- Es repetible: 0 px pintando todo de una vez, una operación por fotograma (como el reproductor del álbum) u ocho por fotograma; con y sin indicadores de GPU; en Chrome 157 sin ventana y en el Chrome con ventana del laboratorio (misma máquina).
- El modelo local de CPU coincide con el del navegador del laboratorio (0 px): la diferencia no viene del equipo ni de la sesión.
- Referencia (solo lectura del cliente de Gartic, sin copiar código): el álbum traza el pincel igual que GLT (curvas por puntos medios, extremos y uniones redondos, `globalAlpha = opacidad/10`, un trazo por operación) y pinta cada operación una sola vez en un lienzo por defecto. Coincide con la medición.
- Los rectángulos de bordes enteros dan lo mismo en ambos rásteres; por eso `escala128` y `alfa20` salieron con 0 px.
- El pintor de GLT (`painter.js`) usa `willReadFrequently:true`: **la vista local de GLT y el álbum no usan el mismo ráster** en ninguna publicación, con o sin capas.

### 9.2 Evidencia por tipo de pincel (álbum frente al modelo de CPU; píxel atribuido a la última operación que lo cubre)

| Pincel (grosor, opacidad) | Zona | Píxeles | Distintos | A más de 2 niveles | Máx. | Media |
|---|---|---:|---:|---:|---:|---:|
| 28, 0,3 | interior | 24 469 | 24 432 | 3616 | 32 | 1,8 |
| 24, 0,1 | interior | 8438 | 8430 | 449 | 32 | 1,8 |
| 18, 0,1 | interior | 1142 | 1142 | 801 | 5 | 3,0 |
| 18, 0,5 | interior | 39 157 | 126 | 22 | 32 | 6,4 |
| 28, 1,0 | interior | 32 501 | 25 | 23 | 32 | 26,6 |
| 3, 1,0 (contornos) | borde | 6558 | 5419 | 4066 | 84 | 14,7 |
| 3, 1,0 | interior | 6949 | 128 | 128 | 64 | 30,1 |
| 8, 1,0 (predictores) | borde | 742 | 222 | 170 | 47 | 11,9 |
| Rectángulos | — | 440 | 0 | 0 | 0 | 0 |

- Trazos translúcidos de opacidad 0,1 y 0,3: casi todo su interior difiere 1–2 niveles (redondeo distinto del alfa). Con 0,5 y 1,0 el interior coincide.
- Trazos opacos: la diferencia está en el borde suavizado (cobertura distinta), hasta 84 niveles en contornos de 3 px.
- Comparación visual: `pincel/triptico.png` (recorte ×6 de la ventana con más errores) y `pincel/base-diff.png`.

### 9.3 Los 191 píxeles
- Los 191 están en píxeles donde los dos rásteres difieren (191/191) y ninguno bajo rectángulo.
- 175 caen dentro de los pinceles predictores, 151 de ellos en su borde suavizado; 16, en bordes de trazos originales.
- **Sí: el cálculo de los predictores dependía de una simulación incorrecta.** El plan daba por buenos los bordes de los predictores según el ráster de CPU y no los parcheó.
- No es un defecto del método de repintado: con el ráster correcto el modelo predice el álbum real del plan enviado con 0 px de error.

### 9.4 Planes recalculados con el ráster del álbum (local, 28/28)

| Plan | Operaciones | Envío estimado | Zona de cambios, predicción para el álbum | Píxeles de la zona que no quedan bajo rectángulo |
|---|---:|---:|---|---:|
| 353 enviado (ráster de CPU) | 353 | 50 s (medido) | 178 px mal, máx. 57 (frente al objetivo con ráster del álbum) | 780 |
| 584 sin predictores (ráster de CPU) | 584 | 82 s | **320 px mal, máx. 57** | 18 |
| **Exacto por zona, ráster del álbum** | **321** | **45 s** | **0 px** | 747 |
| Sin predictores, ráster del álbum | 540 | 77 s | 0 px | 0 |
| Tolerancia 1, ráster del álbum | 236 | 33 s | ≤ 1 nivel | — |

- El modelo correcto **reduce** el plan de 353 a 321 (6 predictores, 195 rectángulos) y predice 0 px en la zona; el resto del lienzo queda idéntico a publicar sin borradores (253 px a 1 nivel de la vista por capas, por redondeo).
- La variante de 584 **no era más segura**: sus rectángulos llevaban los colores del ráster de CPU. La equivalente correcta son 540 operaciones.
- La predicción es repetible (dos cálculos, mismo plan byte a byte). Planes guardados en `laboratorio/multicapa/planes/`.

### 9.5 LÍMITES
- «0 px» es una **predicción** validada contra un único álbum real y en una sola máquina (Chrome 157, ANGLE D3D11, NVIDIA). No está demostrado que el ráster por defecto sea idéntico en otra GPU, controlador o versión de Chrome; el álbum lo pinta el equipo de quien lo mira.
- Por eso, en el plan de 321, los 747 px de la zona sin rectángulo dependen del pincel del equipo que mira. En el de 540 no depende ninguno.
- El objetivo pasa a ser «la composición por capas tal como la pinta el álbum», no la vista local de GLT (ráster de CPU). Igualar la vista local al álbum exigiría cambiar el pintor estable: **no se ha tocado**.

### 9.6 RECOMENDACIÓN
1. Adoptar en el planificador el ráster del álbum: pintar en contexto por defecto y leer copiando a un lienzo de CPU (hecho en `optimizador.mjs`, solo laboratorio).
2. Prueba mínima para cerrar: **una** partida individual SLOW con el plan de 321 (≈45 s). Criterio: álbum = predicción (0 px en todo el lienzo) y zona = objetivo (0 px). No se ha hecho: sin autorización.
3. Si después se quiere independencia del equipo que mira, usar el de 540 (el laboratorio admite hoy 400 operaciones como máximo).
4. Aparte, y solo como propuesta: evaluar que la vista local de GLT use el mismo ráster que el álbum.

El plan de 353 **no es exacto** (191 px medidos). El de 321 no se declara exacto hasta verlo en el álbum.

## 10. Plan de 321 en Gartic real (2026-11-13, autorizado: 1 partida, 1 envío)

Evidencia: `research-tools/results/fidelity/real/multicapa-plan321-20261112-234455/`. Commit probado: `777c529`. Sala privada propia, 1/14 verificado por captura antes de START, NORMAL, SLOW, SOLO DRAWING. Chrome 157 del laboratorio en el monitor 2.

**HECHOS OBSERVADOS**

| | Resultado |
|---|---|
| A. Plan preparado | El archivo guardado `planes/speedpaintFail-raster-album-321.json`, cargado **sin recalcular** (SHA-256 `00926161…`, idéntico byte a byte en el navegador). 321 operaciones: 126 pinceles y 195 rectángulos |
| Guardas antes del envío | 10/10 en verde (origen, sesión, turno, socket, modo, vacío, cola, espacio, visible, tiempo); la declaración, marcada a mano en el panel. Restaban 297,4 s, frente a 122 s exigidos |
| B. Operaciones escritas (CDP) | 321 × `d:1`, iguales al plan y en orden; ids 167643–167963 consecutivos e iguales a los registrados por GLT; 0 borradores, 0 deshacer, 0 READY (15), 1 socket, 1 inicio de partida |
| Tiempo | **45,1 s**; 140,9 ms por operación (intervalo 135–156 ms, mediana 139); turno de 299 997 ms; quedaban 248 s al acabar |
| C. Recibidas por Gartic | El turno acabó por tiempo, sin Listo. El evento 9 del álbum trae una lista de 321 operaciones |
| D. Reconstruidas en el álbum | **Iguales byte a byte** al plan; 0 faltan, 0 sobran |

Ráster nativo del álbum (1516×848, compuesto sobre blanco), RGBA exacto (`analisis-regiones.json`):

| Región | Píxeles | Álbum frente a la predicción | Álbum frente al objetivo por capas |
|---|---:|---|---|
| Todo el lienzo | 1 285 568 | **0 distintos**, máx. 0 en R, G, B y A | 253 distintos, máx. 1 (R, G, B; A 0) |
| Zona de cambios de los borradores | 1101 | **0** | **0** |
| Fuera de la zona | 1 284 467 | **0** | 253, máx. 1 (redondeo de la composición por capas, igual que publicar sin borradores) |
| Bajo rectángulos | 404 | **0** | **0** |
| Zona sin rectángulo (depende del pincel) | 747 | **0** | **0** |

- Las cuatro predicciones calculadas en el navegador del laboratorio son idénticas byte a byte a las del ensayo local sin ventana.
- Controles del análisis (local): si el «álbum» es la propia predicción, 0 px; con el álbum real del plan de 353 detecta 178 px (máx. 57).

**VEREDICTO**
- **PASS PROTOCOLO** y **PASS FIDELIDAD** en esta máquina: el álbum coincide con la predicción en todo el lienzo (0 px) y con el objetivo en toda la zona de los borradores (0 px). Los 253 px a 1 nivel están fuera de la zona y son la desviación ya aceptada de toda publicación por capas.

**LÍMITES**
- Un solo equipo que mira el álbum (Chrome 157, D3D11, NVIDIA). Las 747 posiciones dependen del pincel de quien mire: en otra GPU, controlador o navegador no está medido.
- Un solo proyecto (`speedpaintFail`). Planes de más de 400 operaciones, turnos más cortos y otros modos, sin probar.

**CAMBIOS PROPUESTOS (sin autorizar)**
1. Integrar el planificador en Capas con el ráster por defecto, detrás del bloqueo actual: reserva de tiempo con la regla vigente, seguimiento del libro y reanudación. El pintor estable y el publicador normal no se tocan.
2. Mantener la variante sin predictores (540) como opción para no depender del equipo que mira, y medir el ráster en un segundo equipo antes de elegir una por defecto.
