# docker-agents-connections | Conexión automática para n8n

Elige qué proveedores activar en Windows y después agrégalos desde **AI Agent → Chat Model → +**. El instalador conserva el nombre del proyecto Docker y reutiliza los volúmenes de las versiones anteriores.

**Para una instalación de uso exclusivamente personal**, selecciona el modo **P**. Una vez autorizada cada cuenta, el nodo obtiene la clave local de su servicio sin que tengas que copiarla, pegarla o elegir una credencial. La misma conexión se usa para consultar modelos y ejecutar el agente.

> **Antes de elegir P** ten en cuenta que cualquier persona capaz de ejecutar esos nodos en la instancia podrá consumir la cuota de las cuentas conectadas. El modo P también aplica a los nodos personalizados existentes, aunque antes tuvieran una credencial distinta. Si otras personas usan tu n8n, eliges cuentas diferentes por proyecto o expones flujos a terceros, usa **C**.

## 1. Instalar o actualizar

Necesitas Windows con Node.js 18 o posterior, Docker Desktop en modo de contenedores Linux, Docker Compose v2, una instancia local activa de n8n con propietario y una carpeta `.n8n` persistente y escribible. Para el modo P usa preferentemente un volumen Linux administrado por Docker que respete permisos privados. Con 8 GB de RAM, empieza con uno o dos proveedores.

1. Guarda tus flujos, espera a que terminen las ejecuciones y haz una copia de seguridad de n8n. El instalador puede reiniciar n8n y detener servicios que desactives.
2. Extrae **todo** el ZIP en una carpeta nueva. Mantén los volúmenes de Docker y la instalación anterior. Abre Docker Desktop e inicia n8n.
3. Abre **instalar.bat**. Si detecta varias instancias, escribe el número del contenedor principal que quieras configurar.
4. Escribe la lista de proveedores activos. La selección reemplaza la anterior. Si aparece una selección previa, Enter permite conservarla.
5. Elige **P** o **C**. Revisa el resumen y pulsa **S** para aplicar. Otra respuesta cancela antes de modificar la instalación.
6. Si falta una sesión, sigue las indicaciones oficiales de ese proveedor. Si aparece un código temporal, úsalo únicamente en el proceso de autorización del proveedor. El BAT no sustituye el inicio de sesión, la autenticación de dos factores ni las autorizaciones del navegador.
7. Revisa el estado de cada servicio. Abre n8n, pulsa **Ctrl + F5** y vuelve a abrir tu workflow. En **AI Agent → Chat Model → +**, busca el nodo elegido.

| Número | Nodo | Autorización en el contenedor |
|---|---|---|
| 1 | Codex Chat Model | ChatGPT con acceso a Codex |
| 2 | Claude Code Chat Model | Claude Code |
| 3 | Gemini Chat Model | Google mediante Antigravity CLI, `agy` |
| 4 | GitHub Copilot Chat Model | GitHub con acceso a Copilot |

| Entrada en el BAT | Resultado |
|---|---|
| `TODOS` | Activa los cuatro proveedores |
| `1,3` | Activa Codex y Gemini |
| `2,4` | Activa Claude Code y GitHub Copilot |
| `1` | Solo Codex |
| `0` | Desactiva los cuatro y retira sus conexiones automáticas |

Los proveedores desactivados quedan ocultos en el selector y sus servicios se detienen. Conservan sus sesiones en Docker, sus credenciales nativas y sus ejemplos. Los flujos que los necesiten no podrán ejecutarse hasta que vuelvas a activarlos. Para cambiar la selección, ejecuta el mismo BAT.

## 2. Dónde se guardan las credenciales

| Modo | Funcionamiento |
|---|---|
| **P · Personal** | El nodo lee una clave local por proveedor en `.n8n/.docker-agents-connections/`. No requiere el campo Credential. El BAT verifica la clave desde n8n y sus workers detectados. |
| **C · Compartido** | El nodo exige la credencial de n8n del proveedor. El instalador registra la credencial en el espacio del propietario y la vincula a los ejemplos nuevos. Si el editor lo solicita, selecciona la credencial de la lista. |

En P, las claves de los puentes están en archivos locales sin cifrar, con directorio privado y permisos de archivo 0600. Son distintas de los tokens de los proveedores. Protege el acceso a Docker, los volúmenes y las copias de seguridad. Al pasar a C o desactivar un proveedor, el instalador elimina su archivo de conexión automática en los contenedores n8n seleccionados. No revoca la sesión del proveedor.

El paquete conserva el registro de credenciales nativas para compatibilidad. Al cambiar de P a C, revisa los nodos creados en P y selecciona la credencial guardada si hace falta. Los nombres son **Codex Plus Local (Chat Model)**, **Claude Code Local (Chat Model)**, **Gemini Local (Chat Model)** y **GitHub Copilot Local (Chat Model)**. El instalador no reescribe tus workflows.

Las sesiones de Windows no se copian. ChatGPT Plus se utiliza únicamente para Codex. Cada cuenta tiene sus propias cuotas y posibles cargos. Copilot puede solicitar permiso para guardar su sesión en un archivo sin cifrar si no encuentra un llavero. Revisa ese aviso antes de aceptarlo.

## 3. Configurar el agente

- **Model** elige el modelo concreto dentro de un proveedor. El menú del BAT controla proveedores completos. Cada nodo conserva su propia selección.
- **Reasoning Effort** ofrece los niveles que comunica el proveedor. Selecciona primero un modelo explícito. Si cambias de modelo, revisa el nivel o vuelve a Default.
- **Default** omite ese ajuste y deja que la herramienta del contenedor lo resuelva. En Gemini elige un ID de Gemini si necesitas garantizar que Antigravity use ese modelo.

Guarda el workflow. Para tu flujo de chistes, arrastra `joke_topic` desde el panel de entrada de **Set joke_topic** al campo **Prompt (User Message)** del agente. Si el nombre coincide exactamente, la expresión es `{{ $json.joke_topic }}`. Verifica que aparezca el tema y no `undefined`. El inicio de sesión no corrige una expresión sin datos.

## 4. Probar la conexión

1. Abre **Codex Chat Model - Prueba** o el ejemplo del proveedor elegido. Los ejemplos se importan desactivados y conservan modificaciones anteriores.
2. Ejecuta el flujo manualmente. Una prueba puede consumir cuota.
3. Comprueba en el registro que **Calculator** recibió `23*19`, que se ejecutó una vez y que **AI Agent** devolvió `437`.
4. En modo P agrega también un Chat Model nuevo. Comprueba que carga las opciones sin solicitar una clave.

Los adaptadores trabajan con texto, entregan el resultado al terminar y admiten una petición simultánea por proveedor y una herramienta por turno. La memoria se conecta en el AI Agent. Los mensajes, el historial y las descripciones de herramientas llegan al proveedor en la nube. Evita datos sensibles y solicita revisión humana para acciones que modifiquen, envíen o borren información.

## 5. Diagnóstico

Ejecuta estos comandos desde PowerShell en la carpeta extraída.

```powershell
docker compose -p docker-agents-connections ps
docker compose -p docker-agents-connections exec codex codex login status
docker compose -p docker-agents-connections exec claude claude auth status --text
docker compose -p docker-agents-connections exec gemini agy login --status
docker compose -p docker-agents-connections exec gemini agy models
docker compose -p docker-agents-connections exec copilot node /opt/vendor.mjs status
```

Consulta únicamente los proveedores activos. Para ejecutar la instalación sin iniciar nuevos procesos de autorización, usa `.\instalar.bat --sin-login`. El menú sigue apareciendo y las cuentas sin sesión quedan pendientes. Este comando puede modificar la instalación.

| Síntoma | Acción |
|---|---|
| Sigue apareciendo Credential en modo P | Verifica el resumen del BAT, recarga con Ctrl + F5 y abre el nodo personalizado correcto. Comprueba que elegiste la instancia adecuada. |
| Falta autorizar un proveedor | Ejecuta el BAT de nuevo sin `--sin-login` y completa la autorización oficial. |
| No se puede proteger el archivo de conexión | Usa un volumen Docker compatible con permisos privados o elige C. |
| La lista está vacía | Comprueba la sesión, espera 60 segundos y recarga el editor. Si es posible, prueba Default. |
| El BAT detecta dos volúmenes o una clave distinta | Conserva los datos. Comprueba qué volumen usaba tu instalación anterior antes de volver a ejecutar el BAT. |
| Error 429 del servicio local | Espera a que termine la otra petición al proveedor. |
| Error 502 o 504 | Revisa sesión, cuota, salida JSON y duración. El límite del servicio es 600 segundos. |

## 6. Actualización y alcance

El BAT mantiene el proyecto `docker-agents-connections` y puede reutilizar volúmenes con el prefijo antiguo `pablo-codex`. Guarda el archivo generado `compose.override.yaml` junto a `compose.yaml`. No ejecutes ambos proyectos simultáneamente ni elimines los volúmenes anteriores. Si recreas n8n, repite la instalación para conectar la red.

Para retirar las conexiones automáticas, selecciona **0**. Si quieres retirar también la extensión, sustituye sus nodos en tus flujos, mueve `.n8n/custom/codex-chat-model-local` fuera de `custom` y reinicia n8n. Revisa por separado las credenciales, las sesiones y los ejemplos que decidas conservar.

Esta integración privada usa plantillas desde n8n 1.82. Las versiones y las políticas del servidor pueden cambiar su comportamiento. Las pruebas de esta actualización utilizaron LangChain con respuestas simuladas y un entorno Docker simulado. Falta validar la interfaz, los permisos de volumen y las sesiones reales en tu PC.
