# Gartic Local Tools (GLT)

Extensión de Chrome (Manifest V3) para Gartic Phone. Incluye el lienzo nativo de GLT (módulo **Lienzo**), el visor de referencias (módulo **REF**) y el panel **Core**, que administra los módulos, los atajos y los temas.

- **Instalación y uso:** [LEEME.md](LEEME.md)
- **Documentación vigente:** [docs/](docs/README.md)
- **Historial técnico:** arquitectura, auditorías, cambios por versión y líneas base en [docs/](docs/README.md) ([historial de cambios](docs/changelog/README.md))
- **Cambios por versión:** [CHANGELOG.md](CHANGELOG.md)

## Estructura
| Ruta | Contenido |
|---|---|
| `manifest.json` y archivos `.js` y `.css` de la raíz | Extensión. Chrome carga **esta carpeta** («Cargar descomprimida»). |
| `Modulos/Lienzo/` y `Modulos/REF/` | Módulos de la extensión. |
| `Core/Configuraciones/` | Valores de referencia de cada módulo (los valores efectivos están en el código). |
| `oauth-local/` | Servicio local opcional para la API oficial de Pinterest. No forma parte de la extensión. |
| `tests/` | Pruebas de regresión en Node (`node tests/<prueba>`); `tests/baselines/` guarda sus datos de referencia. `tests/lab/` son scripts del laboratorio privado del autor (necesitan datos que no están en este repositorio). |
| `docs/` | Documentación por categorías: `architecture/`, `audits/`, `changelog/` y `baselines/`. |

Licencia: [MIT](LICENSE). Proyecto independiente, sin relación con los creadores de Gartic Phone.

Privacidad: sin telemetría, sin JavaScript remoto y sin credenciales en el repositorio. Los secretos de OAuth se leen de variables de entorno (`.env` está excluido).
