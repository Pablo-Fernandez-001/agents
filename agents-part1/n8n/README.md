# Ejercicios n8n sin APIs de pago

Las 14 versiones `*-local.json` adaptan únicamente `all-github-course/n8n`.
Los originales del curso, los PDF y tus tres ejercicios anteriores se conservan.
Los nuevos archivos están desactivados y no incluyen credenciales, IDs de otros
workflows, datos fijados ni destinatarios del instructor.

El objetivo es practicar los mismos conceptos con n8n Community y recursos
locales. Las sustituciones con diferencias funcionales están indicadas abajo.
Ollama no cobra por llamada local; consume RAM, disco, tiempo y electricidad.
No se promete equivalencia de calidad con los modelos de pago.

## Preparar los servicios

Desde `agents-part1/n8n/docker`, con Docker Desktop abierto y tu n8n existente:

```powershell
docker compose -f compose.yaml -f compose.local.yaml up -d --build --no-deps ollama media-local
docker compose -f compose.yaml -f compose.local.yaml exec ollama ollama pull qwen2.5:7b
```

Estos comandos añaden los dos servicios a la red del proyecto existente;
no recrean n8n ni Postgres. El primer comando construye una imagen con FFmpeg;
el segundo descarga varios GB de modelo. No es necesario pagar una API ni
publicar puertos de los nuevos servicios. No ejecutes `down -v`.
Si tu Compose solicita `POSTGRES_PASSWORD`, conserva el valor de tu `.env`
actual; no lo sustituyas por el del curso. Para una instalación nueva, configura
esa variable antes de iniciar n8n y Postgres:

```powershell
docker compose -f compose.yaml -f compose.local.yaml up -d n8n postgres
```

Para monitoreo de competidores, `Normalizar enlaces` usa el módulo estándar
`url`. El archivo adicional de Compose autoriza únicamente ese módulo para
los nodos Code. Para aplicar ese ajuste, guarda tus flujos, espera a que
terminen las ejecuciones y recrea solo n8n (conserva su volumen):

```powershell
docker compose -f compose.yaml -f compose.local.yaml up -d --no-deps n8n
```

Si ya autorizaste otros módulos en tu instalación, conserva esa lista y añade
`url` en vez de reemplazarla. Si administras un task runner externo, aplica
la misma autorización también allí.

Importa un archivo `*-local.json` con **Import from File** en n8n. Cada archivo
es un workflow completo, no se pega en el editor de expresiones de un nodo.
En todos sus nodos **Ollama**, crea/selecciona una credencial Ollama con
**Base URL `http://ollama:11434`**, sin API key. Los modelos se llaman
`qwen2.5:7b`. Es la conexión entre contenedores indicada en la
[documentación de n8n](https://docs.n8n.io/integrations/builtin/credentials/ollama/).

Si prefieres tu integración actual, sustituye cada nodo Ollama por **Codex Chat
Model** y reconéctalo al mismo puerto Model. Así conservas tu flujo de trabajo
actual y evitas la API de OpenAI, pero sigues sujeto al acceso y cuota de tu
cuenta; no convierte una suscripción en un servicio gratuito. Puedes hacerlo
también en los parsers con conexión de modelo. No es necesario cambiar los
prompts ni los nombres de los campos.

Ollama en esta configuración usa CPU. Si se queda sin memoria o es demasiado
lento, usa tu conexión existente. Como alternativa de menor tamaño, descarga
`qwen2.5:3b` y cambia el modelo en cada nodo, sabiendo que puede fallar más al
usar herramientas o seguir esquemas. No se descargan modelos automáticamente
al importar los JSON. Los formularios y chats se prueban desde su nodo inicial.

## Correspondencia con los videos del curso

| Original en `all-github-course/n8n/agents` | Carpeta y archivo propios | Sustitución / límite |
| --- | --- | --- |
| `blog_writer_agent.json` | `blog-writer-agent/blog-writer-local.json` | Reutiliza tu blog: outline, secciones, edición y formulario; Ollama. |
| `joke generator.json` | `joke-generator-agent/joke-generator-local.json` | Reutiliza tu generador y jueces; máximo tres intentos. |
| `expressions.json` | `expression-in-under-5-minutes/expressions-local.json` | Conserva tus ejercicios de expresiones; no requiere IA. |
| `competitor monitoring.json` | `competitor-monitoring-agent/competitor-monitoring-local.json` | HTML público, Postgres, resúmenes locales; informe en la ejecución, sin Gmail automático. |
| `customer support agent.json` | `customer-support-agent/customer-support-local.json` | Herramientas y memoria con pedidos ficticios; no reembolsa dinero real. |
| `deep_research_agent.json` | `deep-research-agent/deep-research-local.json` | Busca y lee Wikipedia; cobertura menor que una búsqueda web general. |
| `evaluation.json` | `evaluation-in-n8n/evaluation-local.json` | Casos editables y accuracy calculada con Code; sin Sheets ajeno ni panel de pago. |
| `financial_analyst_agent.json` | `financial-analyst-agent/financial_analyst_agent-local.json` | Yahoo público y cálculo determinista de retornos; sin Code Interpreter. |
| `invoice_extractor_agent.json` | `invoice-extractor/invoice_extractor_agent-local.json` | PDF con texto y dos pasadas con salida estructurada; no incluye OCR de escaneos. |
| `personal_coach.json` | `personal-coach-agent/personal-coach-local.json` | Chat n8n y memoria de sesión; reemplaza Telegram y el stack Mem0/Neo4j. |
| `testimonial video generator agent.json` | `video-testimonial-generator-agent/testimonial-video-local.json` | Personas y situaciones ficticias → MP4 de tarjetas; sin avatar ni voz. |
| `video_generation_agent.json` | `video-ad-generation-agent/video-generation-local.json` | Concepto y producto → storyboard → MP4 descargable. |
| `image_generation_tool.json` | `video-ad-generation-agent/tools/image_generation_tool-local.json` | Subworkflow: prompt → tarjeta SVG, no imagen generativa. |
| `video_generation_tool.json` | `video-ad-generation-agent/tools/video_generation_tool-local.json` | Subworkflow: storyboard → MP4 silencioso, no Veo. |

La organización de carpetas del disco no se importa automáticamente a n8n.
Puedes crear los workflows con esos nombres y ordenarlos en carpetas si tu
instancia lo permite. Las carpetas de la edición Community registrada se
desbloquean mediante registro gratuito, según la
[comparación de ediciones](https://docs.n8n.io/hosting/community-edition-features/).

## Infraestructura del curso

`docker-postgres/init.sql` es tu copia del esquema. El Dockerfile y Compose de
Postgres del instructor se reemplazan por la imagen oficial y tu Compose
existente: no se duplica la base ni se reutiliza su contraseña. Consulta
[`docker-postgres/README.md`](docker-postgres/README.md).

`mem0-docker.yml` se sustituye funcionalmente por la memoria de sesión del
coach. Copiarlo tal cual mantendría las llamadas y embeddings de OpenAI y no
resolvería el coste. Aquí no se instala Mem0, Neo4j ni Qdrant. Esa memoria
de conversación no ofrece búsqueda semántica ni persistencia permanente.

## Verificación

Desde la raíz del repositorio:

```powershell
node agents-part1/n8n/pruebas/flujos-locales.mjs
python -m unittest discover -s agents-part1/n8n/pruebas -p test_media_local.py
```

Para verificar también el render real en su entorno Linux:

```powershell
docker build -t n8n-course-media-test agents-part1/n8n/docker/media-local
docker run --rm -v "${PWD}/agents-part1/n8n:/workspace:ro" n8n-course-media-test python -m unittest discover -s /workspace/pruebas -p test_media_local.py
```

Las pruebas de estructura no prueban la calidad de las respuestas del modelo.
Importa un ejercicio a la vez y comprueba una entrada pequeña antes de activar
horarios. Cada carpeta incluye sus pasos y límites. Los servicios públicos
pueden rechazar o limitar solicitudes. Los resultados del renderizador son
internos de Docker y efímeros: descarga el binario desde n8n; no abras
`http://media-local:8000` como enlace público del navegador.
