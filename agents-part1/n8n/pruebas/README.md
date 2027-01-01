# Comprobaciones de las versiones locales

`flujos-locales.mjs` comprueba los 14 exports, conexiones, referencias de
expresiones, ausencia de credenciales y APIs sustituidas, sintaxis de Code,
retornos financieros, normalización de URLs y cálculo de accuracy.

`test_media_local.py` comprueba límites de entrada, escape de SVG, rutas HTTP,
descarga, rechazo de traversal y un MP4 real con una única pista de video.
El caso de FFmpeg requiere Linux con la fuente de la imagen Docker; se omite
en un host sin ese entorno. Los comandos están en [la guía general](../README.md).

Validación adicional realizada en un contenedor temporal separado, con la
imagen local de n8n 2.50.20: importación de los exports, disponibilidad de tipos
y versiones de nodos y ejecución del recorrido Fuentes → HTML → normalización
con enlaces de prueba y `NODE_FUNCTION_ALLOW_BUILTIN=url`.
También se validó la combinación de los dos archivos Compose.

No se han descargado modelos ni consumido cuentas de IA. Quedan por verificar
las respuestas reales de Ollama/Codex, los servicios públicos y el recorrido
completo de cada agente en el editor. No se importó ni activó nada en la
instancia del usuario y no se modificaron sus datos de Postgres.
