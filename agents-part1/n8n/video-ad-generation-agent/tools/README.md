# Herramientas locales de medios

Importa cada JSON como un workflow aparte. No necesitan modelo ni credencial.
El servicio `media-local` debe estar en la red de n8n (ver ../../README.md).
Llámalos con Execute Sub-workflow y selecciona el ID de tu importación, nunca el del instructor.

- Imagen: entrada `{"prompt":"Texto de la tarjeta"}` o `{"query":"Texto de la tarjeta"}`. Devuelve `url`, `kind: svg_text_card`, `prompt`. Es un SVG con texto, no una ilustración generativa.
- Video: entrada `{"storyboard":[{"prompt":"Inicio"},{"prompt":"Final"}]}`. También admite esa estructura serializada en `query`. Devuelve `video.url`, `video.kind: silent_text_cards`, `video.seconds`.

Máximo seis escenas y 500 caracteres por prompt. El video es MP4 H.264 sin audio, cinco segundos por tarjeta. Descarga la URL con HTTP Request en n8n, Response Format File; no es un enlace público para el navegador.
Los dos flujos principales llaman directamente al mismo servicio; no necesitan vincular manualmente estos subworkflows para funcionar.
Los archivos desaparecen al recrear el contenedor y se depuran al generar nuevos (24 horas o 100 archivos).
