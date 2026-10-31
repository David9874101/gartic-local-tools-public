# Cambios

Formato: una sección por versión publicada. Las versiones de prueba anteriores a 4.6.24 se documentan en [docs/historial/](docs/changelog/README.md) (`CAMBIOS_*`, `NOVEDADES_*`, `NOTAS_*`, …).

## 4.6.24 (estable, `a88380c`)
**Lienzo · GLT Native Canvas**
- El lienzo GLT dibuja sobre el lienzo original de Gartic con activación automática; la interfaz nativa (herramientas, grosor, opacidad y color) manda.
- Formas nativas (herramientas 3–7), relleno con lazo (regla nonzero) y cubeta de fondo transmitida.
- Proyección uniforme al canvas nativo de 1516×848, con el grosor escalado.
- Funciones complementarias: historial de colores en la paleta nativa, selector de paleta (Gartic o rueda), capa de boceto local (desactivada por defecto), cuadrícula de referencia, y posición y orden de las herramientas.
- Botón «Listo (GLT)» cuando el de Gartic queda deshabilitado; con «listo» activo se bloquea el dibujo.

**Protocolo**
- Canal y turno desde el estado del servidor. La ruta `/draw?N` solo adelanta el turno: la deducción es max(servidor, ruta).
- Planificador de envío: separaciones de 135 y 1400 ms, consolidación de d:3 acumulativos y un d:1 completo cuando el d:3 sigue en cola. Continuación d:3 cada 1000 ms.
- Recuperación tras reconectar (reenvío de lo pendiente) y rehacer con la cola ocupada.
- Aislamiento entre partidas y controles reinstalables cuando React sustituye la interfaz.

**Aislamiento**: desactivar Lienzo libera listeners, intervalos y elementos sin dejar rastro en Gartic.

**Problemas conocidos** (laboratorio, pendientes de corrección): T1, un trazo dibujado durante una reconexión no llega al servidor; T2, deshacer con el trazo aún en cola y después rehacer no lo reenvía; T3, ventana de 10–30 ms tras un cambio de turno; T4, ruta sin turno del servidor.

## 4.6.23 (base auditada, `95bf3e1`)
Estado de partida auditado, sin cambios funcionales (etiqueta local `v4.6.23-baseline`).
