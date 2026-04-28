# M4. Data Contracts & Schemas — Entregables (descripción extensa)

El módulo M4 define de forma formal todos los **payloads** (eventos) del sistema y su **versionado**. Los schemas son la fuente de verdad para validación en M3 (ingestion) y en workers (M7, etc.); la CI debe garantizar que no se introduzcan schemas inválidos o incompatibles.

Referencia: [../../modulos/M04-data-contracts-schemas.md](../../modulos/M04-data-contracts-schemas.md).

---

## M4.1 — Repo/carpeta schemas con estructura events/, envelope.json, CHANGELOG.md

### Descripción

El conjunto de contratos de datos debe vivir en un repositorio o carpeta dedicada (`schemas/` o `blue-resilience-schemas`) con una estructura clara: un directorio por tipo de evento bajo `events/`, un schema común para el **envelope** que envuelve todo mensaje (`envelope.json`), y un `CHANGELOG.md` para registrar cambios de versiones y compatibilidad. Esta estructura permite que M3 y los workers referencien los mismos archivos (como dependencia o copia) y que la CI recorra y valide todos los schemas de forma sistemática.

### Qué desarrollar

- Crear el repo o la carpeta `schemas/` en la raíz del monorepo.
- Estructura mínima:
  - `schemas/events/` — directorios por tipo de evento (p. ej. `cleanup_logged/`, `iot_signal/`, `lab_result/`, `pmds_dataset_ingested/`, `intervention_created/`, `intervention_updated/`); dentro de cada uno, al menos `v1.json`.
  - `schemas/envelope.json` — JSON Schema del envelope estándar (campos comunes del mensaje).
  - `schemas/CHANGELOG.md` — registro de versiones y cambios (p. ej. "v1 de cleanup_logged", "v2 añade campo X en Y").
- Añadir un `README.md` en `schemas/` que explique la estructura, cómo añadir un nuevo tipo o versión y cómo se usa en M3/M7 (validación, generación de tipos).
- Asegurar que todos los archivos `.json` bajo `events/` y `envelope.json` son **JSON Schema** válidos (draft-07 o 2020-12).

### Tests

- **CI (validación de schemas)**:
  - Job en GitHub Actions (o equivalente) que en cada PR:
    - Recorra `schemas/events/**/*.json` y `schemas/envelope.json`.
    - Valide que cada archivo es un JSON válido y un JSON Schema válido (con una librería como `ajv` en Node o `jsonschema` en Python).
    - Falle el pipeline si algún archivo no es válido.
  - Opcional: script local `npm run validate-schemas` o `python scripts/validate_schemas.py` que haga lo mismo para desarrollo local.

### Criterios de verificación (entregable completo)

1. La estructura existe: `events/` con subdirectorios por tipo, `envelope.json`, `CHANGELOG.md`.
2. `envelope.json` es un JSON Schema válido (validado por herramienta o CI).
3. El job de CI valida todos los schemas en `events/` y el pipeline falla si hay algún schema inválido.

---

## M4.2 — Envelope estándar definido (event_id, event_type, source, timestamp, schema_version, payload)

### Descripción

Cada mensaje que circula por el sistema (desde M3 hacia SQS y workers) debe tener una estructura común: el **envelope**. En él se incluyen metadatos necesarios para enrutado, trazabilidad y validación: `event_id` (UUID único), `event_type` (tipo de evento), `source` (origen del evento), `timestamp` (ISO 8601), `schema_version` (versión del schema del payload) y `payload` (objeto validado contra el schema del tipo). El schema `envelope.json` debe definir estos campos (tipos, requeridos/opcionales) de forma estricta para que ingestion y workers puedan parsear y validar sin ambigüedad.

### Qué desarrollar

- En `schemas/envelope.json` definir un JSON Schema (draft-07 o 2020-12) con:
  - `event_id`: string, formato UUID (o pattern regex).
  - `event_type`: string, enum con los tipos conocidos (cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated) o sin enum si se prefiere flexibilidad (documentar convención).
  - `source`: string (origen: app, sensor, lab, api, etc.).
  - `timestamp`: string, formato date-time (ISO 8601).
  - `schema_version`: string (ej. "1", "2").
  - `payload`: object (validación detallada por tipo se hace con el schema de `events/<tipo>/v1.json`).
- Añadir en `schemas/` un **documento de ejemplo** (por ejemplo `examples/envelope-valid.json`) que cumpla el envelope y que sirva para tests y documentación.
- Documentar en README del repo schemas que el payload se valida por separado contra el schema del tipo indicado en `event_type` y `schema_version`.

### Tests

- **Test unitario o CI**: un test que cargue `envelope.json` y un documento de ejemplo (o uno generado en el test) y verifique que la validación con un validador (ajv/jsonschema) pasa.
- **Test de campos**: opcionalmente, tests que comprueben que la ausencia de un campo requerido (event_id, event_type, timestamp, etc.) hace fallar la validación.

### Criterios de verificación (entregable completo)

1. `envelope.json` define explícitamente los campos event_id, event_type, source, timestamp, schema_version, payload con tipos adecuados.
2. Existe al menos un ejemplo válido (archivo o test) que pasa la validación contra `envelope.json`.

---

## M4.3 — JSON Schema v1 por tipo: cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated

### Descripción

Cada **tipo de evento** que el sistema acepta debe tener un JSON Schema que describa la forma del `payload`. Así M3 puede validar el body de la petición antes de publicar a SQS, y M7 (y otros workers) pueden validar de nuevo y parsear con seguridad. Los tipos indicados son los mínimos para el blueprint: cleanup_logged (app), iot_signal (sensores), lab_result (laboratorio), pmds_dataset_ingested (federación), intervention_created e intervention_updated (operaciones). Cada uno debe tener al menos una versión v1 en `events/<tipo>/v1.json`.

### Qué desarrollar

- Para cada tipo de evento listado, crear `schemas/events/<tipo>/v1.json` con un JSON Schema válido que defina:
  - Campos requeridos y opcionales del payload (por ejemplo: para cleanup_logged, coordenadas, fecha, peso, tipo de material, identificadores; para iot_signal, sensor_id, lecturas, timestamp; etc.).
  - Tipos de datos (string, number, object, array) y formatos cuando aplique (date-time, uri).
  - Restricciones (mínimos, máximos, patterns) según reglas de negocio.
- Añadir un **payload de ejemplo** por tipo (en `schemas/examples/` o en tests) que sea válido frente al schema correspondiente.
- Documentar en README o en comentarios los campos principales de cada tipo para que M3 y M7 puedan implementar validación y parseo alineados.

### Tests

- **CI**: para cada tipo, un test que cargue `events/<tipo>/v1.json` y un payload de ejemplo y verifique que la validación pasa.
- **Tests de rechazo**: opcionalmente, para cada tipo un payload inválido (campo requerido faltante, tipo incorrecto) y comprobar que la validación falla.
- El job de CI de M4.1 debe seguir validando que todos estos archivos existen y son JSON Schema válidos.

### Criterios de verificación (entregable completo)

1. Existe `events/<tipo>/v1.json` para cada uno de los seis tipos: cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated.
2. Cada archivo es un JSON Schema válido (draft-07 o 2020-12).
3. Para cada tipo hay al menos un payload de ejemplo que valida correctamente (en test o en archivo de ejemplos).

---

## M4.4 — CI de validación en cada PR (validate.yml o equivalente)

### Descripción

Ningún cambio en los schemas debe llegar a la rama principal sin haber pasado una validación automática. El pipeline de CI debe ejecutar en cada PR (o push) un job que valide todos los JSON Schema (envelope + events) y que falle si algún archivo no existe, no es JSON válido o no es un schema válido. Así se evita que M3 o M7 reciban contratos rotos o inconsistentes.

### Qué desarrollar

- Añadir un workflow de CI (por ejemplo `.github/workflows/validate-schemas.yml` en el repo de schemas o en el monorepo) que:
  - Se dispare en pull_request y push a las ramas principales.
  - Instale dependencias necesarias (Node con ajv o Python con jsonschema).
  - Ejecute un script o comando que valide todos los schemas (recorriendo `schemas/` o usando el mismo script de M4.1).
  - Falle el job si la validación no pasa (exit code distinto de 0).
- Documentar en README del repo schemas cómo ejecutar la validación localmente (`npm run validate` o `python scripts/validate_schemas.py`).

### Tests

- El propio pipeline es la verificación: un PR que introduzca un JSON mal formado o un schema inválido debe hacer fallar el job.
- Opcional: test que simule la ejecución del script de validación en el repo y compruebe que termina con éxito con los schemas actuales.

### Criterios de verificación (entregable completo)

1. El job de CI corre en cada PR (o en cada push a la rama objetivo).
2. Si algún schema es inválido o falta un archivo esperado, el pipeline falla y el PR no puede mergearse sin corregir.

---

## M4.5 — Documentación de reglas de compatibilidad y proceso para v2

### Descripción

Para evolucionar los contratos sin romper consumidores existentes, debe haber una **política de compatibilidad** documentada (por ejemplo backward compatible: no eliminar campos requeridos, no cambiar tipos de forma incompatible) y un **proceso** para añadir una nueva versión (v2) de un evento: cuándo crear v2, cómo nombrar el archivo, cómo deben M3 y los workers soportar varias versiones durante la transición.

### Qué desarrollar

- En `schemas/CHANGELOG.md` o en un documento `schemas/COMPATIBILITY.md` (o sección del README):
  - Describir la política de compatibilidad adoptada (ej. "backward compatible: nuevos campos opcionales permitidos; no eliminar campos requeridos ni cambiar su tipo").
  - Listar reglas concretas: no quitar campos, no cambiar string → number, añadir campos opcionales está permitido, etc.
- Documentar el proceso para crear una nueva versión (v2) de un evento:
  - Crear `events/<tipo>/v2.json` con los cambios.
  - Actualizar CHANGELOG con motivo y resumen de cambios.
  - Indicar cómo M3 y los workers deben manejar `schema_version` para enrutar o parsear según versión.
  - Si se usa verificación de compatibilidad automática (comparación de schemas), describirla.
- Opcional: script o checklist en CI que compruebe que v2 es compatible con v1 según las reglas (por ejemplo solo añadir propiedades opcionales).

### Tests

No hay tests automatizados obligatorios para la documentación. Verificación manual:

- Revisar que el documento existe y que un desarrollador puede seguir el proceso para añadir v2 sin ambigüedad.
- Si existe script de compatibilidad, un test que verifique que un v2 que solo añade opcionales pasa y que uno que elimina un requerido falla.

### Criterios de verificación (entregable completo)

1. CHANGELOG o documento de compatibilidad describe la política (backward compatible u otra) de forma clara.
2. El proceso para añadir una nueva versión (v2) de un evento está documentado (pasos y responsabilidades de M3/M7).

---

## M4.6 — (Opcional) Script generación typings TS y/o modelos Python

### Descripción

Para que la API (TypeScript) y los workers (Python) no se desvíen del contrato, se pueden generar **tipos TypeScript** y **modelos o dataclasses Python** a partir de los JSON Schema. Así se reduce el riesgo de errores de tipado y de campos mal nombrados. Este entregable es opcional pero recomendable cuando hay varios consumidores.

### Qué desarrollar

- Script (Node o Python) que:
  - Lea los schemas de `schemas/events/` y opcionalmente `envelope.json`.
  - Genere archivos TypeScript (interfaces o types) con una herramienta como `json-schema-to-typescript` y los escriba en un directorio de salida (por ejemplo `schemas/generated/ts/`) o en un paquete publicable.
  - Opcionalmente genere modelos Python (p. ej. con `datamodel-code-generator` o plantillas propias) en `schemas/generated/py/` o equivalente.
- Documentar en README cómo ejecutar el script y cómo los repos API y workers pueden consumir la salida (npm package, copia, submodule).
- Si la generación se ejecuta en CI, asegurar que los archivos generados se publican o se copian a los repos que los usan.

### Tests

- **Test de generación**: ejecutar el script y comprobar que no termina con error y que se generan archivos en el directorio de salida.
- **Test de uso**: en un proyecto TypeScript de prueba (o en el repo API), importar los tipos generados y comprobar que compilan sin error; opcionalmente en Python, importar los modelos y que no haya errores de sintaxis o de import.

### Criterios de verificación (entregable completo)

1. El script es ejecutable (con npm script o comando documentado) y genera salida sin fallo.
2. La salida (typings TS y/o modelos Python) se puede consumir desde los proyectos que la usan; si hay test de import/compilación, debe pasar.
