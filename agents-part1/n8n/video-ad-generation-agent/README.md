# video-ad-generation-agent

- [`video-generation-local.json`](video-generation-local.json)

Inicia media-local según ../README.md. Abre Formulario e introduce Concept y Product. Descarga el binario data en Descargar MP4.

Genera tres tarjetas con texto, cinco segundos cada una y sin audio. Es un storyboard renderizado, no video generativo. Los archivos son efímeros y sus URLs solo funcionan dentro de Docker. Las herramientas auxiliares en tools/ se pueden importar y llamar desde Execute Sub-workflow; el flujo principal llama al mismo renderizador directamente para evitar IDs ajenos.

Configuración común de modelos y servicios: [guía general](../README.md).
