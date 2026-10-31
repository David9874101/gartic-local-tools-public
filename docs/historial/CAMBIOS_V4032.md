# v4.0.32 · Lazo compatible con la transmisión DrawBot

- Se transmite la operación `lasso` desde el laboratorio hasta el puente principal.
- El contorno se cierra y se convierte a una operación de pincel nativo.
- El interior se aproxima con líneas horizontales del mismo color y opacidad mediante el protocolo de pincel ya confirmado por el usuario.
- Se conserva la cola del modo E: DrawBot, la sincronización progresiva y la escala de coordenadas actual.
- Por diseño todavía no utiliza el paquete nativo de cubeta de Gartic; los bordes de áreas pequeñas y formas complejas pueden tener artefactos.
- Los lazos de más de 160 pinceladas se rechazan para evitar una cola excesiva.
- El progreso de las operaciones puede tardar, a 135 ms por paquete; el estado del protocolo expone las estadísticas `lasso`.
