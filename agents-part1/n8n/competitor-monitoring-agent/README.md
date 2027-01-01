# competitor-monitoring-agent

- [`competitor-monitoring-local.json`](competitor-monitoring-local.json)

Edita Fuentes con las páginas públicas que quieres seguir. Selecciona tu credencial Postgres en Guardar y detectar y Registrar procesados; host postgres, puerto 5432, base competitor_monitoring, usuario competitor y contraseña de tu .env. Ejecuta manualmente antes de activar Diario.

Requiere la tabla de ../docker-postgres/init.sql. Novedades muestra new_count y new_urls incluso cuando no hay enlaces nuevos. Hasta diez enlaces por ejecución se leen, resumen y registran después del resumen. La siguiente ejecución continúa con los pendientes. Detecta URLs nuevas del mismo origen, también navegación; no detecta cambios en artículos ya registrados ni páginas que requieran JavaScript/login. Informe contiene el digest; no se manda correo. Primera ejecución: línea de base, sin fecha de publicación inferida. El nodo IF usa new_count > 0, no success ni una cadena booleana invertida.

Configuración común de modelos y servicios: [guía general](../README.md).

`Normalizar enlaces` requiere `NODE_FUNCTION_ALLOW_BUILTIN=url` según el
Compose adicional. Aplica ese ajuste antes de probar este ejercicio.
