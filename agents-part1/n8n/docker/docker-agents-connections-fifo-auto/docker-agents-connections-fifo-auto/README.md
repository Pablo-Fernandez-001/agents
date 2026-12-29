# docker-agents-connections · FIFO y reparación automática

## Si ya tienes FIFO instalado

Extrae todo el ZIP en una carpeta nueva, espera a que terminen las ejecuciones y abre **instalar.bat** con Docker Desktop y n8n activos. Basta con ese archivo para iniciar la revisión. No hace falta ejecutar el diagnóstico anterior ni el reparador individual. Si tu instalación ya tiene FIFO, el BAT revisa los enlaces sin reiniciar n8n ni los servicios actualizados.

El BAT comprueba los cuatro proveedores. Respeta los que desactivaste y mantiene detenidos los contenedores apagados. Identifica la instancia principal de n8n y sus workers activos del mismo proyecto Compose por sus nombres o imágenes habituales. Si detecta varias instancias principales o una extensión incompatible, se detiene para evitar elegir el destino equivocado.

- **Modo personal.** Verifica la red, el alias de Docker y la autenticación del servicio. Comprueba la huella guardada si existe. Si falta la clave del conector en n8n, la recupera del puente por entrada estándar sin imprimirla. Revisa los permisos de la carpeta privada y de cada archivo (0700 y 0600). Comprueba la lectura mediante la extensión y consulta el catálogo. Conserva claves diferentes o dañadas y avisa para revisarlas. Una clave personal ya autorizada permite usar ese proveedor a cualquier usuario con acceso al nodo.
- **Modo compartido.** Verifica la conectividad del puente y su catálogo. Conserva las credenciales individuales en n8n. Esta prueba no valida la credencial elegida por cada workflow ni crea una conexión personal.
- **Red.** Si n8n perdió su enlace a docker-agents-connections-net, lo reconecta únicamente con una huella registrada coincidente. No desconecta otras redes. Mantén tu modo de acceso actual.
- **Límites.** El BAT no inicia sesión por ti, no renueva suscripciones ni cambia proveedores seleccionados. Una sesión vencida requiere la autorización oficial. Si un proveedor falla en la revisión de enlaces, los demás se siguen revisando.

### Cómo leer el resultado

| Mensaje | Qué hacer |
|---|---|
| Conexion restaurada, Permisos corregidos o Conexion verificada y Modelos mayor que cero | Guarda el flujo, pulsa Ctrl + F5, abre el Chat Model y comprueba Model y Reasoning Effort. |
| Puente comprobado en modo compartido | Verifica la credencial del proyecto en el nodo. |
| Catalogo pendiente | Revisa la sesión de ese proveedor con los comandos de CONFIGURACION.md. |
| Servicio detenido o ausente | Si lo necesitas, inicia su contenedor existente en Docker Desktop y ejecuta instalar.bat de nuevo. Para añadir uno nuevo usa configurar.bat. |
| Clave distinta o huella cambiada | Conserva los volúmenes y revisa que correspondan al proyecto original. No borres las claves para forzar una reparación. |
| Volumen sin permisos privados o EPERM | Revisa propietario y compatibilidad del volumen Linux con permisos privados y enlaces físicos. No concedas acceso global. |

El código de salida 0 indica revisión completada sin incidencias detectadas, 2 indica pendientes y 1 indica un bloqueo. El respaldo y restaurar.bat cubren exclusivamente la versión del código FIFO. No revierten los permisos ni las conexiones reparadas.



## Actualizar una instalación existente en Windows

1. Guarda el workflow, deja que terminen las ejecuciones y evita que arranquen otras durante la actualización. Mantén Docker Desktop abierto. Conserva la carpeta anterior y los volúmenes.
2. Extrae el ZIP completo en una carpeta nueva con permiso de escritura. El BAT necesita los archivos que vienen a su lado y Node.js 18 o posterior en Windows.
3. Haz doble clic únicamente en **instalar.bat**. Si ya existen los contenedores del paquete anterior, el proceso es automático. Si inesperadamente aparece el menú de instalación inicial, cancela y comprueba que Docker Desktop esté usando el contexto correcto.
4. Comprueba que aparezca **OK (salud verificada)** o **ya actualizado** para cada proveedor en uso. Los que estaban detenidos permanecen detenidos y se verifican al volver a ejecutar el BAT después de arrancarlos. Los ausentes siguen sin instalar.

El instalador detecta los servicios codex, claude, gemini y copilot por las etiquetas Compose del proyecto docker-agents-connections. Usa el contexto activo de Docker. Actualiza /opt/bridge.mjs en cada contenedor existente y reinicia brevemente solo los conectores activos que cambiaron. Comprueba el código copiado y consulta /health. Puedes ejecutar el BAT varias veces.

En este modo no modifica el contenedor n8n, sus flujos, las credenciales, la base de datos, los volúmenes de sesión, los modos de acceso, las versiones de las CLI ni la selección de modelos. No requiere copiar claves. Una sesión que ya haya expirado necesitará autorización del proveedor.

## Prueba con tu Blog Writer

1. En Split Out comprueba que la salida contenga los seis items de tu prueba, cada uno con section_title.
2. En Write Sections mantén Codex Chat Model1 y Require Specific Output Format desactivado. Puedes conservar Batch Size en 1. Para probar la cola deja Batch Processing con los valores predeterminados o usa un lote de 6.
3. Pulsa Execute step una sola vez y espera a que termine. Deberías obtener seis items con el campo text. La prueba utiliza la cuota de tu cuenta. Si el agente produjo otra cantidad, compara la cantidad de entradas con la de salidas.
4. Para observar la cola durante la prueba ejecuta este comando desde PowerShell en la carpeta extraída. Puedes sustituir codex por claude, gemini o copilot.

```powershell
docker compose -p docker-agents-connections exec -T codex node -e "fetch('http://127.0.0.1:8787/health').then(r=>r.json()).then(console.log)"
```

El valor fifo debe ser 1. running indica si hay una solicitud en curso y waiting cuenta las pendientes. En reposo verás running en false y waiting en 0.

## Cómo funciona

Cada proveedor ejecuta una generación a la vez y admite hasta 64 en espera. Las solicitudes autenticadas entran por orden de recepción del cuerpo completo. Si llegan seis juntas, una empieza y cinco esperan. Codex y Claude pueden trabajar simultáneamente porque cada contenedor tiene su propia cola. No se garantiza que la red entregue las solicitudes en el orden de los números de sección.

La cola reside en memoria. Un reinicio pierde los trabajos pendientes. Una desconexión cancela la solicitud y un fallo permite continuar con la siguiente. No se repiten automáticamente las generaciones. Las cuotas externas y los límites de n8n siguen vigentes.

| Situación | Acción |
|---|---|
| 429 Hay una tarea en curso | Comprueba fifo en el servicio al que apunta el nodo. Si se recreó con la imagen antigua, ejecuta instalar.bat otra vez. Otros errores 429 pueden proceder del proveedor. |
| 503 Cola llena | Reduce Batch Size en Write Sections o evita ejecutar varios flujos a la vez. |
| 504 o desconexión | Cada generación tiene hasta 600 segundos y cada solicitud dispone de 625 segundos en total contando la espera. Si las secciones tardan mucho, usa Batch Size 1 y revisa también los límites del cliente y de n8n. |
| Procesos activos | Espera a que acaben las tareas o sesiones interactivas y vuelve a ejecutar el BAT. |
| Otra versión o cambios locales | El instalador evita sobrescribir código desconocido. Conserva el respaldo y revisa qué versión usas. |

## Respaldo, persistencia y reversión

Antes de actualizar se guarda el código de los conectores en respaldos dentro de la carpeta extraída. Este respaldo solo cubre el archivo del conector. Mantén tu copia habitual de n8n. Si falla una comprobación durante el cambio se intenta restaurar el código anterior de los servicios afectados. Revisa los mensajes de la consola si falla esa restauración.

Para volver al conector anterior incluido en el ZIP, deja terminar los trabajos y ejecuta **restaurar.bat**. Volverá el límite anterior que rechazaba las solicitudes concurrentes. La restauración comprueba la versión antes de escribir.

La actualización directa sobrevive a un reinicio del contenedor y de Docker Desktop. Si eliminas y recreas un contenedor desde una imagen antigua, vuelve a ejecutar instalar.bat. Las imágenes construidas desde este paquete ya incorporan FIFO. Conserva la carpeta antigua y su compose.override.yaml. Evita docker compose down -v.

## Instalación inicial o cambio de proveedores

Si el proyecto no tiene contenedores reconocidos, instalar.bat abre el asistente original. Para añadir proveedores, cambiar la selección o cambiar de modo deliberadamente, usa **configurar.bat** y lee [CONFIGURACION.md](CONFIGURACION.md). Este asistente sí puede modificar la extensión, reiniciar n8n y pedir autorizaciones. Selecciona también los proveedores que quieras conservar activos.

## Pruebas incluidas

En Linux con Node.js 24, desde esta carpeta, ejecuta por separado:

```sh
node pruebas/cola.mjs
node pruebas/instalador.mjs
node pruebas/reparar.mjs
```

La primera prueba usa el servidor HTTP del paquete y CLI simuladas para los cuatro proveedores. Verifica seis trabajos por proveedor, orden, exclusión mutua, recuperación tras fallo y cancelación de una solicitud pendiente. La segunda usa un Docker simulado para verificar la actualización, la repetición sin reinicios extra, los servicios detenidos, la reversión y el rechazo de código desconocido. La tercera prueba simula la red y los catálogos, utiliza claves ficticias y archivos temporales y verifica los cuatro servicios, los permisos, los conflictos, la repetición y el respeto al modo compartido y a la selección. No usan cuentas reales. Falta validar Windows, Docker Desktop y las sesiones en tu equipo.
