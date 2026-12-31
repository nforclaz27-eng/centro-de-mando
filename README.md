# Centro de mando

App web para organizar el día: prioridades, tareas, hábitos, Pomodoro y una bandeja para anotar rápido. Anda sin internet y sin cuenta. Si querés, conectás tu Google Drive y ves lo mismo en todos tus dispositivos.

**Link:** https://nforclaz27-eng.github.io/centro-de-mando/

## Instalarla

- **PC:** abrí el link en Chrome o Edge y tocá el ícono de instalar en la barra de direcciones.
- **Android:** abrí el link en Chrome, tocá ⋮ y elegí «Agregar a pantalla principal» o «Instalar app».

## Tus datos

Se guardan en tu dispositivo. Para tener una copia, tocá el botón de agregar (**+**) y elegí **Respaldo**.

## Conectar Google Drive

1. Entrá en **Ajustes** y tocá **Conectar con Google**.
2. Elegí tu cuenta y aceptá el permiso. Alcanza solo a los archivos que crea la app.
3. Hacé lo mismo en tus otros dispositivos, con la misma cuenta.

Se acepta una sola vez por dispositivo. Si Google corta el permiso, la app muestra **Volver a conectar**: tocalo cuando puedas. Mientras tanto sigue andando y no se pierde nada.

Más detalles en la página de privacidad (`privacidad.html`).

## Para quien toque el código

HTML, CSS y JavaScript sin dependencias ni compilación.

- Probar: `python -m http.server 8123` y abrir `http://localhost:8123`.
- Pruebas: abrir `http://localhost:8123/pruebas/`.
- Al publicar cambios, subir `VERSION` en `sw.js`. Si se agrega un archivo, sumarlo a la lista de ahí.
- `servidor/worker.js` corre en Cloudflare Workers y solo mantiene la conexión con Google. Necesita una base D1 llamada `DB` y los secretos `GOOGLE_SECRETO` y `CLAVE` (32 bytes al azar en base64). Se cargan en el panel de Cloudflare, nunca en el código.
- La dirección del servidor va en `js/config.js` y en `connect-src`, en `index.html`.
- Nunca subir respaldos ni datos personales.

Tipografías Geist y Geist Mono, con licencia SIL Open Font (`fuentes/LICENCIA.txt`).
