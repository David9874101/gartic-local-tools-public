# Cambios

Formato: una sección por versión publicada. Las versiones de prueba anteriores a 4.6.24 se documentan en [docs/changelog/](docs/changelog/README.md) (`CAMBIOS_*`, `NOVEDADES_*`, `NOTAS_*`, …).

## 4.7.0 RC1 — candidata experimental (sin publicar)
Rama `exp/glt-470-rc1`. El detalle de cambios se completará al preparar la publicación.

**Limitaciones conocidas**
- **Notas del modo animación** (herramienta «notas» de Gartic):
  - GLT no las dibuja ni las muestra en su lienzo;
  - Gartic las guarda y se ven en el álbum;
  - para usarlas, desactiva Lienzo;
  - al elegirlas con Lienzo activo, GLT lo avisa y no dibuja nada.
- **Modo animación:** el lazo con relleno y la cubeta de GLT no están disponibles, porque Gartic no guarda rellenos en ese modo.

## 4.7.0 Fidelity F4 (compilación de laboratorio, sin publicar)
Corrección sobre F3 `f2d0f90`. **No resuelve la fidelidad global del Lienzo:** D5, D6 y D8 siguen abiertos; la sensibilidad a la presión queda como funcionalidad pendiente.

**Lienzo**
- Al salir del área dibujable con el botón o el lápiz pulsado, el trazo se recorta en la frontera y termina: ya no recorre el borde ni se une al volver (D9).
- Pulsar fuera del área dibujable no empieza un trazo. Con zoom, el área es la parte visible del lienzo.

## 4.7.0 Fidelity F3 (compilación de laboratorio, sin publicar)
Corrección sobre F2 `7fba17b`. **No resuelve la fidelidad global del Lienzo:** D5 y D6 siguen abiertos.

**Lienzo**
- Un trazo con muestras muy separadas llega completo a Gartic: la regla de 110 px era de GLT y lo cortaba (D3).
- Si el puntero se mueve sin botón pulsado, el trazo se cierra sin unirse a la posición nueva.

## 4.7.0 Fidelity F2 (compilación de laboratorio, sin publicar)
Corrección sobre F1 `bcf86b0`. **No resuelve la fidelidad global del Lienzo:** D3, D5 y D6 siguen abiertos.

**Lienzo**
- La configuración de cada trazo, forma y lazo se fija al empezar. Lo que cambie durante el trazo vale para el siguiente: lo dibujado ya no difiere de lo enviado (D4).

## 4.7.0 Fidelity F1 (compilación de laboratorio, sin publicar)
Corrección sobre L3.2 `8d3a32b`. **No resuelve la fidelidad global del Lienzo:** D3, D4, D5 y D6 siguen abiertos.

**Lienzo**
- Un trazo que no cambia píxeles conserva su entrada en deshacer y rehacer: Z y X actúan igual en el lienzo y en Gartic (D2).
- El registro distingue operaciones locales, pendientes, enviadas y no enviadas. «Enviada» significa escrita en el socket, no aceptada por el servidor (D1b).
- Indicador de pendientes durante la ronda y aviso, al cerrarse, con las operaciones que no llegaron a enviarse. Sin recuperación automática (D1c).

## 4.7.0 Lifecycle L3.2 (compilación de laboratorio, sin publicar)
Corrección sobre L3.1 `de184ab`.

**Core**
- El aviso de contexto invalidado explica que algunas funciones pueden fallar, que los trazos pendientes podrían no sincronizarse y que finalizar la ronda no garantiza su envío. Ya no sugiere que terminar el dibujo sea seguro.
- Con el contexto invalidado se bloquean en un solo punto los ajustes de Core, los ajustes y búsquedas de REF y los conjuntos de colores: temas, atajos, paletas, importaciones, respaldos y posiciones. Ninguno aparenta guardar.
- Siguen disponibles, porque no guardan nada: cronómetro, fondo, abrir el visor y elegir color para dibujar. Los ajustes de la barra de dibujo siguen actuando en memoria y se pierden al recargar.

## 4.7.0 Lifecycle L3.1 (compilación de laboratorio, sin publicar)
Corrección sobre L3 `ac80adc`.

**Core**
- Si se recarga o actualiza la extensión con Gartic abierto, GLT lo detecta al volver a la pestaña, al usarla o al cambiar de pantalla, y avisa sin bloquear ni recargar. Los interruptores quedan en «Recarga pendiente».
- Lienzo deja terminar la ronda en curso y no vuelve a montarse hasta recargar la página. Fondo y Cronómetro siguen como estaban.
- Si no se puede guardar un cambio de módulo, el módulo vuelve a lo guardado y se muestra un error recuperable. Antes, desactivar Lienzo podía dejarlo encendido en apariencia y sin transmitir.
- Una desactivación fallida ya no se muestra como correcta, y el módulo se puede recuperar volviendo a activarlo.

## 4.7.0 Beta 3.1 (local, sin publicar)
Corrección sobre la Beta 3 `5d1bb0a`.

**Lienzo**
- Funciona en las rutas con idioma de Gartic, como `/es/draw`. Antes montaba y se soltaba sin parar, porque solo reconocía `/draw`.
- Detector de rutas de página con tres estados: ronda, otra pantalla del juego o desconocida. Una ruta desconocida ya no termina una sesión activa.

## 4.7.0 Beta 3 (local, sin publicar)
Segunda ronda de correcciones tras las pruebas reales de la Beta 2, en `integration/glt-4.7.0-beta3` sobre la Beta 2 `5d559fd`.

**Lienzo**
- Cuentagotas: funciona en el modo normal de Gartic, que no tiene botón de cuentagotas (antes la sincronización con la herramienta nativa lo deshacía a los 30 ms). Botón propio «Cuentagotas (GLT)» cuando Gartic no tiene el suyo, `I` para activarlo y `Esc` para cancelar. Tras tomar el color vuelve a la herramienta anterior sin cambiar grosor ni opacidad.
- Grosores de 1 a 200 px (antes 36), con pasos finos abajo y más amplios arriba. El borrador usa el doble con el mismo tope de 200.
- Control de grosor rediseñado: ocupa el hueco de los cinco botones de grosor de Gartic (círculo con el punto del grosor, deslizador como el de la opacidad y valor) y ya no ensancha la barra. Corrige el desplazamiento del control de opacidad de la Beta 2.
- Etiquetas discretas «Grosor», «Opacidad» y «Color», desactivables en los extras del Lienzo.

## 4.7.0 Beta 2 (local, sin publicar)
Primera ronda de correcciones tras las pruebas reales del usuario, en `integration/glt-4.7.0-beta2` sobre la Beta `99bdbc5`.

**Lienzo**
- Un único color activo: los colores elegidos en GLT (rueda, conjuntos, recientes y cuentagotas) se reflejan en el selector original de Gartic, y los elegidos en Gartic pasan a GLT, sin ciclos. La rueda solo actualiza el selector al soltar. Si Gartic no acepta un color, GLT lo conserva y muestra su propio indicador.
- Cuentagotas: el color muestreado se ve en el selector de Gartic; en la capa de boceto, un píxel vacío toma el color del dibujo de debajo (antes devolvía negro).
- Grosores finos de pincel y borrador: 1 a 36 px en una escala no lineal (pasos de 0,5 px abajo y de 4 px arriba) que incluye los cinco nativos. Control al estilo de Gartic junto a sus grosores: punto de vista previa del tamaño del grosor (siempre dentro de su caja) y deslizador por la escala, con el valor debajo; rueda del ratón encima y `[` / `]` (también para TourBox). Mínimo 1 px: por debajo el trazo sale discontinuo. El borrador usa el doble, como en Gartic.

**Visor de referencias**
- Pinterest: los tres métodos de búsqueda experimentales (pestaña abierta, py3-pinterest y API v5 con servidor local) dejan de mostrarse porque no funcionaron. Queda el enlace directo `i.pinimg.com` con HD. Historial y evaluación de la API en `docs/research/PINTEREST_HISTORIAL.md`.

## 4.7.0 Beta (local, sin publicar)
Integración en `integration/glt-4.7.0-beta` sobre la estable `a88380c`. Detalle y pruebas en `ESTADO_ACTUAL.md` del espacio de trabajo y en el informe de la beta.

**Privacidad y seguridad**
- Credenciales del visor (Pixabay, DeviantArt) en un almacén privado del service worker; la página solo ve «configurada / no configurada» (S5).
- Biblioteca de referencias en IndexedDB de la extensión (S3). La biblioteca de GLT 4.6.x se **copia** una sola vez y **nunca se borra**: la estable puede seguir usándola en el mismo perfil. La copia se verifica (id, cantidad, metadatos y SHA-256 recalculado) antes de darse por completada, no duplica contenidos idénticos, no resucita imágenes borradas, se reanuda si se interrumpe y serializa pestañas. Compatible con las bases de versiones de prueba anteriores.
- Eventos internos de GLT en un bus privado del mundo aislado (`GLTCore.events`) (S4 a).
- Canal privado entre el mundo principal y el aislado con contrato v1: secuencia, tamaño y forma validados; los datos del mundo principal se tratan como no confiables (S4 b).
- Sin el permiso `tabs` (S6). Nombres de paletas a salvo de claves reservadas (`__proto__`…). Scripts sin uso retirados.

**Lienzo**
- Administrador de colores: rueda HSV, conjuntos nativos, favoritos y personalizados, importación y exportación (`.cls`, `.gpl`, JSON…), selector flotante `V`.
- Cursores personalizables («Cursor y visualización»): cinco estilos (Clásico GLT, Anillo, Anillo en capa, Cursor del sistema —predeterminado— y Anticipado), anillo del diámetro real, iconos propios de cuentagotas, relleno y lazo con el acento del tema, mano al desplazar con Espacio. Sin bucles en reposo.
- Las funciones del Lienzo ya no acumulan listeners al cambiar ajustes (señal propia por montaje).
- T1: el dibujo se pausa mientras Gartic se reconecta (como el cliente nativo), sin reenvíos.
- T2: rehacer un trazo deshecho antes de enviarse vuelve a transmitirlo.

**Core**
- Copias de seguridad de la configuración: exportar, importar con vista previa y validación de esquema, aplicar con punto de restauración; nunca incluyen credenciales ni la biblioteca privada.

**Repositorio**
- Documentación organizada en `docs/architecture`, `docs/audits`, `docs/research`, `docs/changelog` y `docs/baselines`.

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
