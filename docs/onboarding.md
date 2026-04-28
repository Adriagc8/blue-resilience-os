# Onboarding — Blue Resilience OS

Guía para nuevos desarrolladores y colaboradores. Sigue este checklist antes de tocar código de ingestión, ETL, API o UI.

## 1. Lectura obligatoria

Antes de desarrollar o revisar código que afecte a datos, eventos o arquitectura, debes leer:

- **[M0. Principios del sistema](modulos/M00-principios-sistema.md)** — Reglas base: eventos como unidad de entrada, grid H3 para cálculos, separación de capas (raw, operational, evidence) y pipelines event-driven. Define *cómo* debe comportarse el sistema en conjunto.
- **[M4. Data Contracts & Schemas](modulos/M04-data-contracts-schemas.md)** — Contratos de eventos (JSON Schema), versionado y validación. Necesario para ingesta (M3), workers (M7) y cualquier nuevo tipo de evento.

Sin M0 y M4 es fácil introducir cambios que rompan trazabilidad, grid común o contratos de eventos; la revisión de PRs exige alineación con estos documentos.

## 2. Requisitos

Asegúrate de tener instalado:

- **Node.js** (versión LTS recomendada) — para API, Auth y posiblemente UI.
- **Python** (3.10+) — para workers/Lambdas y scripts de ETL.
- **Docker** y **Docker Compose** — para levantar Postgres, PostGIS, Redis, Auth y API en local.
- **Git** — control de versiones.
- **IDE o editor** — con soporte para TypeScript, Python y Markdown.

Opcional según el módulo en el que trabajes: AWS CLI (si usas SQS/S3 en local o staging), cliente REST (Postman/Insomnia) para probar la API.

## 3. Configuración del entorno

### Clonar e instalar

1. Clona el repositorio (o el monorepo) y entra en la raíz del proyecto.
2. Instala dependencias por servicio según corresponda:
   - En carpetas con `package.json`: `npm install` (o `pnpm install` / `yarn` según el proyecto).
   - En carpetas con `requirements.txt` o `pyproject.toml`: `pip install -r requirements.txt` o el comando equivalente del proyecto.

### Variables de entorno

- Cada servicio (API, Auth, workers) puede requerir variables de entorno. Busca en la raíz o en cada subcarpeta:
  - `.env.example` o `env.example` — cópialo a `.env` y rellena valores locales.
  - Documentación en el README del servicio o en `docs/modulos/` (M1, M2, etc.).
- Variables típicas: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` o path a JWKS, `SQS_QUEUE_URL` (o equivalente local), `AWS_REGION` si aplica.

### Levantar servicios locales

Para un entorno mínimo (API + Auth + Postgres + Redis):

1. Revisa si existe en la raíz o en `docker/` un `docker-compose.yml` que defina:
   - Postgres (y PostGIS si el módulo lo usa).
   - Redis.
   - Servicio de Auth (M2).
   - Servicio de API (M1).
2. Ejecuta `docker-compose up -d` (o `docker compose up -d`) y espera a que los servicios estén listos.
3. Si hay migraciones (Auth, API), ejecuta los comandos indicados en el README del servicio (p. ej. `npm run migrate`).

Si aún no existe un `docker-compose` unificado, consulta el README de cada módulo (M1, M2) para levantar solo los servicios que vayas a modificar. Cuando exista, esta sección se actualizará con los pasos concretos.

## 4. Documentación adicional

- **Módulos del sistema**: [docs/modulos/README.md](modulos/README.md) — Índice de todos los módulos (M0–M16) y dependencias.
- **Plan de desarrollo**: [docs/plan-desarrollo/](plan-desarrollo/) — Entregables por módulo, tests y criterios de verificación.
- **Decisiones de arquitectura**: [docs/adr/README.md](adr/README.md) — ADRs, incluida la adopción de principios M0.

Cuando vayas a implementar un módulo concreto, lee su ficha en `docs/modulos/` (p. ej. M01-api-service.md, M02-auth-service.md) y los entregables asociados en `docs/plan-desarrollo/entregables/`.
