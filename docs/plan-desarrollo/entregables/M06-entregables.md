# M6. Geospatial Core — Entregables (descripción extensa)

El Geospatial Core define el **modelo de datos** en PostGIS: tablas de celdas (cells), features por ventana temporal (cell_features_daily, weekly, monthly) y scores actuales (cell_scores_current). Incluye índices espaciales y temporales, resolución H3 y documentación para consumidores (M7, M9, M10, M11, M1).

Referencia: [../../modulos/M06-geospatial-core.md](../../modulos/M06-geospatial-core.md).

---

## M6.1 — RDS PostgreSQL + PostGIS provisionado (IaC o doc)

### Descripción

El núcleo geoespacial requiere una base de datos **PostgreSQL** con la extensión **PostGIS** habilitada. Puede provisionarse con IaC (RDS en AWS, o instancia gestionada) o documentarse cómo usar una instancia compartida (por ejemplo la misma que usa la API). La extensión PostGIS es necesaria para tipos geometry, funciones espaciales e índices GIST.

### Qué desarrollar

- Si se usa IaC: módulo que cree un RDS PostgreSQL (o Aurora) con PostGIS habilitada (parameter group o script post-creación: CREATE EXTENSION postgis;). Configurar seguridad (VPC, security groups) para que la API y los workers puedan conectarse.
- Si se usa instancia compartida: documentar en M06 o en README que la BD debe tener PostGIS; proporcionar script o comando para ejecutar CREATE EXTENSION IF NOT EXISTS postgis; y verificar con SELECT postgis_version();.
- Variables de entorno o documentación: DATABASE_URL (o host, port, database, user, password) para que los servicios que consumen M6 se conecten.

### Tests

- **Test de conexión**: script o test que se conecte a la BD con la URL configurada y ejecute SELECT postgis_version();. La respuesta debe ser una cadena de versión (ej. "3.3 USE_GEOS=1...").
- En CI o en entorno de integración, el test puede usar un contenedor Postgres con PostGIS o la instancia real; debe pasar de forma repetible.

### Criterios de verificación (entregable completo)

1. La instancia de BD está accesible (IaC desplegado o documento de configuración).
2. La extensión PostGIS está habilitada y SELECT postgis_version() devuelve un resultado válido.

---

## M6.2 — Migraciones: cells, cell_features_daily/weekly/monthly, cell_scores_current; índices

### Descripción

Las **migraciones** crean el esquema del núcleo geoespacial: tabla **cells** (id, geom, h3_id, region, flags, etc.); tablas **cell_features_daily**, **cell_features_weekly**, **cell_features_monthly** (h3_id, window_start, window_end, métricas por tipo de evento o agregadas); tabla **cell_scores_current** (h3_id, score_risk, score_impact, score_priority, score_coverage, updated_at, etc.). Deben crearse **índices** espaciales (GIST en geom) e índices por (h3_id, window_start) para consultas rápidas por celda y ventana temporal.

### Qué desarrollar

- Crear migraciones (con herramienta de migraciones del proyecto: node-pg-migrate, Knex, Flyway, SQL plano con numeración):
  - Migración 1: CREATE TABLE cells (id, geom GEOMETRY, h3_id VARCHAR, region VARCHAR, flags JSONB, created_at, updated_at); CREATE INDEX idx_cells_geom ON cells USING GIST(geom); CREATE INDEX idx_cells_h3 ON cells(h3_id); CREATE INDEX idx_cells_region ON cells(region);
  - Migración 2: CREATE TABLE cell_features_daily (id, h3_id, window_start DATE, window_end DATE, métricas...); índices (h3_id, window_start), (window_start). Idem para cell_features_weekly y cell_features_monthly con ventanas apropiadas.
  - Migración 3: CREATE TABLE cell_scores_current (h3_id PRIMARY KEY o UNIQUE, score_risk, score_impact, score_priority, score_coverage, model_version, updated_at); índice en h3_id y en updated_at si se filtra por actualización.
- Definir tipos de datos y constraints (NOT NULL, CHECK) según diseño; documentar en comentarios o en M06 el significado de columnas clave.
- Asegurar que las migraciones son reversibles (down) si la herramienta lo soporta.

### Tests

- **Aplicar migraciones**: ejecutar up en una BD limpia; verificar que no hay errores y que las tablas existen (SELECT FROM information_schema.tables).
- **Índices**: consultar pg_indexes (o equivalent) y comprobar que existen los índices GIST en cells y los índices en (h3_id, window_start) en las tablas de features.
- **Inserts/selects**: insertar una fila de prueba en cells y en cell_features_daily; seleccionar por h3_id y por window; verificar que las consultas usan índices (EXPLAIN) si es posible en el entorno de test.

### Criterios de verificación (entregable completo)

1. Las migraciones se aplican sin error y crean todas las tablas descritas.
2. El esquema (columnas y tipos) coincide con la documentación del módulo M06.
3. Los índices GIST y los índices por (h3_id, ventana) están creados y las consultas típicas los utilizan.

---

## M6.3 — Resolución H3 por defecto documentada; opcional tabla de configuración por región

### Descripción

Todo el sistema debe usar una **resolución H3** consistente (por ejemplo 7, que corresponde a celdas de ~5 km² a nivel del ecuador) para que las celdas generadas por ETL, Impact Engine y la API sean comparables. La resolución puede ser global o configurable por país/región; en ese caso una tabla de configuración (region, h3_resolution) permite variar la resolución sin cambiar código.

### Qué desarrollar

- Documentar en M06 (o en geospatial-model.md) la **resolución por defecto** (ej. 7) y el criterio de elección (escala de análisis, rendimiento).
- Si se soporta resolución por región: crear tabla config (region_id, h3_resolution) y poblar con valores; documentar que los workers deben consultar esta tabla (o un cache) para obtener la resolución antes de calcular h3_id. Si no, dejar constancia de que la resolución es fija y cuál es.
- En el código de ETL (M7) o en un módulo compartido, usar la resolución documentada al llamar a la librería H3 (lat_lon_to_cell con resolución 7 u 8).

### Tests

- **Documentación**: revisión de que el valor por defecto está escrito y es fácil de encontrar.
- Si existe tabla de configuración: test que inserte una región y resolución, y que una función o query de lectura devuelva el valor correcto; test que para una región sin config se use el valor por defecto.

### Criterios de verificación (entregable completo)

1. La resolución H3 por defecto (y por región si aplica) está documentada.
2. Si hay tabla de configuración, un test verifica la lectura de resolución por región (y valor por defecto).

---

## M6.4 — Documentación del esquema (columnas, tipos) para M7, M9, M10, M11, M1

### Descripción

Los módulos que escriben o leen en el Geospatial Core (M7, M9, M10, M11, M1) necesitan una **referencia clara** de las tablas, columnas y tipos de datos. La documentación debe permitir implementar escrituras (upserts) y lecturas (queries) sin ambigüedad sobre nombres de columnas, tipos y significado (por ejemplo window_start en features, unidades de los scores).

### Qué desarrollar

- En docs/modulos/M06-geospatial-core.md (o en un doc dedicado geospatial-model.md dentro del repo de BD o de docs) añadir:
  - Descripción de cada tabla: cells, cell_features_daily, cell_features_weekly, cell_features_monthly, cell_scores_current.
  - Para cada tabla: lista de columnas con nombre, tipo (VARCHAR, INTEGER, DOUBLE PRECISION, GEOMETRY, TIMESTAMPTZ, JSONB, etc.), nullable, y breve descripción (ej. "window_start: inicio de la ventana diaria en UTC").
  - Convenciones: formato de window_start/window_end para daily (fecha), weekly (lunes a domingo?), monthly (primer día del mes); unidades de scores (0-1, 0-100, etc.).
- Enlazar o referenciar este doc desde M7, M9, M10, M11 y M1 en sus respectivos documentos de módulo.

### Tests

- No hay tests automatizados. **Revisión**: un desarrollador debe poder implementar un upsert en cell_features_daily y una query de cell_scores_current solo leyendo la documentación, sin inspeccionar la BD.

### Criterios de verificación (entregable completo)

1. El documento existe y describe tablas y columnas con tipos y significado.
2. Los consumidores (M7, M9, M10, M11, M1) pueden usar esta documentación como única referencia para implementar sus queries y escrituras.

---

## M6.5 — (Opcional) Seed o script para celdas H3 zona piloto

### Descripción

Para pruebas o para pre-poblar el mapa en una zona piloto, puede ser útil un **script o migración seed** que genere filas en la tabla **cells** para un conjunto de celdas H3 (por ejemplo todas las celdas de resolución 7 que intersectan un bbox o un país). Así la API y los workers pueden asumir que cells ya existe para esas celdas y no tienen que crearlas on-the-fly.

### Qué desarrollar

- Script (Node o Python) que: 1) Reciba o lea un bbox o una región (ej. coordenadas de un país). 2) Use la librería H3 para obtener la lista de h3_id que cubren esa zona a la resolución configurada. 3) Para cada h3_id, opcionalmente calcule la geometría (h3_to_geo_boundary o equivalente) y convierta a WKT/EWKT para PostGIS. 4) Inserte en cells (h3_id, geom, region si aplica) con ON CONFLICT DO NOTHING o UPDATE.
- Documentar en README cómo ejecutar el script (parámetros, variables de entorno DATABASE_URL) y para qué zonas está pensado.
- Opcional: llamar al script desde una migración o desde un job de inicialización en el primer despliegue.

### Tests

- **Test del script**: ejecutar el script con un bbox pequeño (pocas celdas); verificar que no hay error y que la tabla cells contiene el número esperado de filas (o que las filas insertadas tienen h3_id y geom coherentes). Puede usarse una BD de test o un contenedor Postgres con PostGIS.

### Criterios de verificación (entregable completo)

1. El script está documentado y se puede ejecutar con parámetros claros.
2. La ejecución del script en un entorno de prueba inserta filas en cells y no termina con error.
