# Capas · Contrato de sincronización con Gartic Phone (envío automático, experimental)

Rama `exp/glt-capas-envio` (desde `8917709`).

| Pieza | Archivo |
|---|---|
| Política (pura) | `Modulos/Lienzo/capas/nucleo/envio.mjs` |
| Integrador | `Modulos/Lienzo/capas/capas-lienzo.js` |
| Aviso de «Listo» | `Modulos/Lienzo/native-canvas.js` |

Solo modo NORMAL y partidas individuales.

## 1. Hechos de partida

- **Gartic no tiene capas.**
  - El álbum es la **lista** de operaciones del turno, en el orden en que llegaron: `d:1` añade, `d:3` sustituye la última y `d:2` quita la última.
  - **No existe una forma verificada de retirar una operación concreta**, así que todo envío es irreversible.
- **E1 (Gartic real, M2 con `mergeCreate`):**
  - 190/190 operaciones guardadas;
  - una trama por operación;
  - 0 px frente a la lista del servidor;
  - ritmo del emisor: 135 ms (≈ 138 ms medidos).
  - E1 no garantiza que cualquier composición sea compatible: eso lo decide el detector.
- **R1-a:** las órdenes con `capas:true` no entran en la resincronización del emisor, así que no se reenvían solas al reconectar. Sus referencias son únicas.
- **E5:** el reloj del turno es del cliente (RÁPIDO: 75 s; LENTO: 300 s). En multijugador solo es una cota superior: el turno puede terminar antes.

## 2. Estrategias comparadas

| | A. Incremental (cada trazo al soltarlo) | B. Diferida (composición estable al final) | **C. Híbrida por frontera (elegida)** |
|---|---|---|---|
| Edición libre de las capas | No: en cuanto se envía algo, lo de debajo queda fijado; editar una capa inferior desordena el álbum | Sí, hasta el envío | Sí en las capas por encima de la frontera hasta que el reloj obliga a enviarlas |
| Botón obligatorio | No | No si el disparo es por el reloj | No (el disparo es el reloj; «Enviar ahora» es opcional) |
| Riesgo de tiempo | Bajo | Alto: todo se concentra al final (100 ops ≈ 14 s) | Se calcula con el reloj: empieza cuando hace falta para que quepa todo, por capas completas de abajo arriba |
| Fidelidad con reordenar, ocultar o deshacer | Se rompe en silencio | Exacta si se envía una sola vez | Exacta: lo enviado se bloquea y lo que no puede reproducirse detiene el envío |
| Copias completas repetidas | No | No | No: cada operación se envía una vez |

**Por qué C:**
- Es la única que concilia, en la medida en que se puede, la ausencia de botón obligatorio con la edición libre.
- **La conciliación total es imposible:** lo enviado no se puede retirar.
- Mecanismo de transición: una **cuenta atrás visible**, ligada al reloj del turno y no a pausas del usuario. Lo enviado pasa a «en vivo» o «bloqueado».

## 3. Reglas (envio.mjs)

- **Frontera** = la capa más alta con algo enviado o intentado.
  - **Por debajo:** no se admiten trazos (`tapadaPorPublicado`). Lo que no se haya enviado ahí se marca como «no se enviará».
  - **La frontera, «en vivo»:** lo nuevo va al final de la lista y se envía al momento. El orden se mantiene porque no hay nada enviado por encima.
  - **Por encima:** las capas son locales y editables. Cuando el reloj marca que `restante − margen(máx(5 s, 10 % del turno)) < duración × 1,5 + 3 s`, se envía la capa más baja con contenido, completa, y así sucesivamente.
- **Detector** (detiene el envío con el motivo; nunca salta ni degrada):
  - opacidad de capa < 1 (Gartic no la tiene; la opacidad por trazo sí, en 10 niveles);
  - borrador que tocaría lo ya enviado de una capa inferior o lo heredado (en Gartic lo borraría);
  - entradas sin conversión (lazo y relleno);
  - modo distinto de estándar;
  - capa oculta: no se envía y, si se envía algo por encima, queda excluida, con aviso.
- **Sin reloj fiable** (clase C: velocidad o inicio desconocidos, o más de un participante visto en el vestíbulo): no hay envío automático.
- **Bloqueos de edición tras enviar:**
  - deshacer lo enviado;
  - vaciar una capa con contenido enviado;
  - mover o eliminar una capa enviada.

  Si aun así algo enviado desaparece en local, es **ERROR de divergencia**.

## 4. Máquina de estados (panel: `data-envio`)

| Estado | Significado |
|---|---|
| `local` | Hay pendientes y queda tiempo («Envío automático en N s»), o no hay nada que enviar |
| `preparando` | La política ordenó enviar; preflight (`decidir`, `sinPresupuesto`) |
| `enviando` | El emisor está recibiendo la capa (ventana de 2 operaciones); «n/m escritas en el socket» |
| `verificacion` | Todo lo intentado está **escrito en el socket**. No es una confirmación del servidor: la comprobación final es el álbum |
| `verificado` | Conciliado con una lista del servidor (estado al reconectar o recargar) |
| `pausado` | Detenido con motivo (composición no fiel, sin reloj, conexión perdida, preflight no superado). El proyecto local se conserva |
| `error` | Anomalía en el libro (escritura no solicitada, duplicado) o divergencia |

**Vínculos de cada publicación:**
- el plan va ligado al **turno** (`plan.turno`, libro por turno) y al **socket** (`captured` al empezar);
- el preflight exige `/draw`, envío activo, un único socket, cola vacía, sin resincronización, espacio 1516×848 a escala 1, 135 ms y `mergeCreate`.

**Parada:** se dispara por cualquiera de estos motivos.
- socket (cerrado, otro distinto o turno desconocido), comprobado **antes** que «envío desactivado»;
- turno o ronda;
- salir de `/draw`;
- resincronización;
- anomalía;
- Lienzo desactivado.

Al parar se ejecuta `cancel-pending` de lo encolado, y nunca se reintenta.

## 5. Reanudación

| Situación | Reanudación |
|---|---|
| Parada sin pérdida de socket (Lienzo desactivado, preflight): consta que lo no escrito se canceló o no se entregó | Automática (`reanudable`: sufijo cancelado o no entregado; nueva huella) |
| Pérdida de socket o recarga (operaciones inciertas) | **Nunca automática.** «Comprobar y reanudar» concilia con la lista del servidor (`turnLog` tras reconectar) y solo reanuda si lo confirmado es un prefijo y el resto consta ausente, cancelado o no entregado |
| Cambio de turno o fin de partida | No se reanuda: el proyecto queda como borrador del turno |

## 6. «Listo»

- **Independiente:** el envío de capas nunca envía `42[2,15,…]`.
- Al pulsar «Listo (GLT)» con pendientes, envío en curso o envío detenido:
  - no se envía nada;
  - aparece un aviso de Core con los motivos;
  - la acción explícita «Marcar listo igualmente» permite seguir.
- Sin nada pendiente, «Listo» funciona como siempre.

## 7. Limitaciones conocidas

- **Multijugador:** sin envío automático (reloj solo como cota). Solo «Enviar ahora».
- **Participantes:** se cuentan en el vestíbulo. Si GLT no lo vio (por ejemplo, al entrar con la partida ya empezada), el reloj se trata como desconocido.
- **Edición tras enviar:** lo enviado no se edita ni se deshace. Con poco tiempo, el envío puede empezar con margen de sobra si el dibujo es grande (100 operaciones ≈ 14 s).
- **Verificación en el turno:** Gartic no confirma nada durante el turno. «Enviado» significa escrito en el socket.
- **Tras una reconexión rápida:** el emisor puede llegar a escribir en el socket nuevo como mucho la ventana de 2 operaciones antes de la parada. Quedan como escritas y se concilian con la lista.
- **Lienzo mostrado frente al álbum:** el lienzo mostrado difiere del álbum en el antialias de los bordes (`putImageData`); el modelo por capas, no.
