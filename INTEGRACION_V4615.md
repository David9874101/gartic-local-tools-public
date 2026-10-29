# GLT 4.6.15 — base auténtica 4.6.14

- Modificados: manifest.json, content.js, background.js.
- Nuevos: rednote-bridge.js (REF) y pen-input-global.js (coordinación global).
- Pinterest y Pixiv conservados byte por byte; Core, todo Lienzo y los atajos anteriores conservados.
- RedNote: buscar abre una pestaña; «Actualizar» lee solamente miniaturas visibles (puede requerir iniciar sesión). No promete acceso a imágenes privadas ni extracción automática sin límites.
- TourBox: interruptor experimental en opciones del visor REF; seguimiento global del lápiz mediante eventos PointerEvent; REF usa último punto de lápiz como centro del zoom cuando esté reciente y dentro de REF. El servicio es global y los demás módulos podrán consultarlo, pero NO inyecta posiciones al zoom nativo de Gartic. No captura teclas ni intercepta ruedas por sí mismo.
- Límites: falta validación manual en Chrome/Brave con sesión RedNote y hardware TourBox. Desactivado por defecto.
