# Postgres local del curso

El Dockerfile del curso solo añade variables y este SQL a `postgres:16`.
Aquí se reutiliza directamente esa imagen desde `../docker/compose.local.yaml`,
sin guardar la contraseña del instructor ni crear un segundo servidor.
`../docker/compose.local.yaml` apunta a este `init.sql` propio.

El SQL de inicialización solo se aplica automáticamente a un volumen vacío.
Si la tabla falta en tu volumen existente, ejecuta desde `n8n/docker`:

```powershell
Get-Content ../docker-postgres/init.sql | docker compose -f compose.yaml -f compose.local.yaml exec -T postgres psql -U competitor -d competitor_monitoring -v ON_ERROR_STOP=1
```

Es aditivo (`CREATE TABLE IF NOT EXISTS`); no borres volúmenes para inicializarlo.
La credencial n8n usa host `postgres`, puerto `5432`, usuario `competitor`,
base `competitor_monitoring` y la contraseña de tu `.env` local.
