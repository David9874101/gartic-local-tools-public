# EXP10 · Publicación escalable sin límite fijo de trazos (2026-11-13)

Rama `exp/glt-capas-escalable` (desde EXP9 `61e6755`): `91356f0`, `de45244`, `35bf5b1` y `b409d14`. Solo Gartic simulado. **Que el servidor falso acepte 3000 operaciones no demuestra que Gartic real lo haga.**

## 1. Inventario de límites (antes → ahora)
| Límite | Dónde | Tipo | Antes | Ahora |
|---|---|---|---|---|
| Operaciones del plan | `COMPOSICION.maxOps` | GLT, prudencial | 400, tope duro | **Compuerta explícita** «sin verificación en Gartic real» (400; medido en real: 321/353): por encima, solo con permiso del usuario |
| Acciones de entrada | `SOLICITUD.maxOps`, `planificador-sw` | GLT | 424 | **Sin tope**: presupuesto de números (4 M) y de bytes del mensaje (16 MB) |
| Borradores | `COMPOSICION.maxBorradores` | GLT | 24 | **Sin tope**: con más de 24 se omite la búsqueda de predictores (exacto igual) |
| Tamaño del mensaje al servicio | `LIM.maxBytes` | GLT, bajo el máximo de Chrome (64 MiB) | 1,5 MB | 16 MB |
| Tiempo del planificador | `LIM.tiempoMs` | GLT | 60 s | 60 s; optimizador acotado (presupuesto de trabajo determinista, 40 s de seguridad) |
| Guardado del proyecto | `MAX_GUARDADO` | GLT; cuota de `chrome.storage.local` de 10 MB (sin `unlimitedStorage`) | 4 MB | 8 MB, y la capacidad exige que quepa en lo libre **real** (`getBytesInUse`) |
| Registro de la lista del turno | `TURNLOG_MAX` (emisor), contrato (4000) | GLT | 4000, sin comprobar | **Capacidad de recuperación**: base + plan ≤ 4000; si no, no se publica |
| Ritmo de envío | emisor 135 ms, medido 138 ms | GLT, medido en real | — | Igual (1190 ≈ 164 s; 3000 ≈ 7 min) |
| Ventana en vuelo | `VENTANA` 2 | GLT | — | Igual |
| Turno | reloj de Gartic | **Gartic** | — | LIMITADO: que quepa; DESCONOCIDO: bloqueado; ILIMITADO: aviso del arranque (37,5 s ≈ 270 operaciones) |
| Pestaña oculta | temporizadores de Chrome | Navegador | — | El envío se detiene (EXP7) |
| Lista `draw` del servidor | Gartic | **Sin verificar** | — | ¿Cuántas operaciones guarda y devuelve? Solo medido hasta 321/353 |
| Velocidad o tamaño aceptados por el servidor | Gartic | **Sin verificar** | — | Desconocidos |

## 2. Arquitectura
- **Plan inmutable y con identidad:** el plan se congela en el libro al abrirlo, junto con su huella, la instantánea y la base del servidor. Se continúa solo por conciliación de contenido (EXP9).
- **Lotes de 50:** son la unidad de checkpoint y de progreso («lote i/N»). El libro se guarda al cerrar cada lote, y entre lotes cada segundo si guardar es barato o cada 5 s si es caro. Los mensajes nativos no cambian, los ids no se reinician y nada se reordena. Una reconexión no reenvía lotes: la conciliación decide.
- **Capacidad (`capacidadPublicacion`):** compuerta, recuperación y persistencia, más el tiempo en la política. Si algo no cabe, se bloquea con su motivo; **nunca se recorta el dibujo**.
- **Barrera de 2 s:** tras un corte o una recarga, la lista del servidor solo vale si llegó al menos 2 s después del corte. Es una mitigación de la carrera socket viejo / estado nuevo, **no una prueba**; hay que calibrarla en real.
- **Optimizador:** omite pinceles redundantes y reempaqueta parches, con presupuesto determinista de trabajo; cede el control y se cancela al dibujar.

## 3. Resultados (HECHOS, laboratorio)
| Acciones | Plan | Optimizado | Plan / optimizador | Montón |
|---|---|---|---|---|
| 488 (real) | 1283 | 1190 | 1,2 s / 2,4 s | ≤8 MB |
| 1000 | 1686 | 1555 | 0,6 s / 8,8 s | 16 MB |
| 2000 | 2497 | 2323 (presupuesto agotado) | 1,2 s / 18,6 s | 23 MB |
| 3000 | 3316 | 3184 (presupuesto agotado) | 1,6 s / 19,4 s | 36 MB |

Determinista: dos ejecuciones dan el mismo plan.

- **Publicación completa de 1190** (turno sin límite, con permiso): 168 s, 24 lotes, álbum reconstruido idéntico en RGBA al plan base (0 canales), ids consecutivos, sin duplicados.
- **3000 acciones:** plan 3316 → 3187, capacidad correcta, dos lotes y «Detener envío» sin duplicados.
- **Lápiz con 3000 acciones** (EXP9 → EXP10): pointerdown p50 69 → 22 ms; pointermove p95 14,7 → 14,3 ms; pointerup 164 → 147 ms; tareas largas 13 → 6, y en reposo 11 → 0. Proyecto real y 1000 acciones: sin cambios demostrables.

**Defectos hallados por el camino:**
1. El contrato del canal descartaba los campos nuevos, así que la barrera y la recuperación no recibían datos.
2. Un cálculo «urgente» con el tiempo desconocido producía picos de 90–230 ms en el lápiz por la GPU del documento oculto.
3. La validación del plan era O(n·m).

## 4. Protocolo de validación real progresiva (PENDIENTE DE AUTORIZACIÓN)
Partidas individuales en sala propia, un participante comprobado antes de START, con la guarda del laboratorio (1 partida, 1 envío, 0 READY):
1. **N = 400** (NORMAL, SLOW): álbum = plan en los 4 canales; lista del evento 9 completa.
2. **N ≈ 600** en OBRA MAESTRA (reloj detenido), con el permiso activado: álbum = plan.
3. **N ≈ 1190** (tu proyecto): álbum = plan base; medir la duración real y comprobar que el servidor devuelve la lista completa.
4. **N ≈ 2000–3000**, solo si 1–3 salen bien: lo mismo.
5. **Corte y recuperación en real:** detener hacia la mitad de un plan de ≥400, recargar (¿se conserva la sala?) y «Comprobar y reanudar»; repetir 3–5 veces para calibrar la barrera de 2 s (cero duplicados en el álbum).

Criterio de parada: cualquier diferencia de píxel, duplicado, operación ausente o READY detiene la escalada. Un fallo se analiza antes de pedir otra partida. Sin el paso 5 en real, la recuperación de publicaciones largas sigue **sin validar**.
