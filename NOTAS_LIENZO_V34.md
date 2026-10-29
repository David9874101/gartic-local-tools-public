# Lienzo v3.4 — base v3.3.1

- Partimos del ZIP v3.3.1, sin fusionar Core de versiones posteriores.
- Zoom inmersivo F9 y controles superiores.
- Botón cuadrado ⚙ junto a la cabecera del lienzo; abre configuración de rueda cromática y paneles.
- Panel de rueda cromática y herramientas al entrar en modo inmersivo.
- [ / ] o teclado numérico - / +: cambian los cinco grosores nativos. Lápiz y borrador comparten un único grosor.
- Sin emulación, presión, offsets, motor de dibujo propio ni ajustes duplicados en el Core.

**Compatibilidad**: el adaptador de coordenadas está condicionado a una firma exacta de un módulo de Gartic; si cambia, se bloquea la ampliación para evitar trazos desplazados. La detección de grosores depende del DOM de Gartic en cada partida. Probar en ronda real.
