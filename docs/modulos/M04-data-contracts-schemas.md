# M4. Data Contracts & Schemas

## Resumen

Módulo **transversal** que define de forma formal todos los **payloads** (eventos, requests/responses donde aplique) y el **versionado** de cambios. Garantiza que ingestion (M3), workers (M7, etc.) y validadores compartan la misma definición y que la evolución del sistema sea compatible hacia atrás cuando así se decida.

## Alcance

- JSON Schema (u otro mecanismo formal) por tipo de evento, con versiones (v1, v2, …).
- Reglas de compatibilidad (p. ej. backward compatible: no eliminar campos requeridos, no cambiar tipos de forma incompatible).
- Validación en ingestion (M3) y en workers (M7, etc.): el sistema rechaza o envía a DLQ si el payload no cumple el schema.
- Opcional: generación de typings TypeScript y modelos Python a partir de los schemas para uso en API y Lambdas.

## Organización del proyecto

El módulo de contratos suele vivir en un **repositorio compartido** o en una carpeta del monorepo a la que otros servicios referencian como dependencia.

Estructura recomendada:

```
schemas/   (o contracts/, repo blue-resilience-schemas)
├── README.md
├── package.json          # Si se generan typings TS (e.g. json-schema-to-typescript)
├── events/
│   ├── cleanup_logged/
│   │   ├── v1.json
│   │   └── v2.json
│   ├── iot_signal/
│   │   └── v1.json
│   ├── lab_result/
│   │   └── v1.json
│   ├── pmds_dataset_ingested/
│   │   └── v1.json
│   ├── intervention_created/
│   │   └── v1.json
│   └── intervention_updated/
│       └── v1.json
├── envelope.json         # Envelope estándar que envuelve todo evento
├── scripts/
│   ├── generate-ts.sh    # Genera typings para Node/API
│   └── generate-py.sh    # Opcional: modelos Python para Lambdas
├── .github/
│   └── workflows/
│       └── validate.yml  # CI: validate all JSON Schemas, check compatibility
└── CHANGELOG.md          # Cambios por versión, compatibilidad
```

- **events/**: un directorio por tipo de evento; dentro, un JSON Schema por versión.
- **envelope.json**: schema del envelope común (event_id, event_type, source, timestamp, payload, etc.).
- **CI**: en cada PR, validar que los JSON son válidos y que no se rompe la política de compatibilidad acordada.

## Stack técnico

- **JSON Schema** (draft-07 o 2020-12) como fuente de verdad.
- **Herramientas**: `ajv` (Node) o `jsonschema` (Python) para validación en runtime; opcionalmente `json-schema-to-typescript` o similar para generar tipos TS.
- **CI**: Node o Python script que recorre `events/**/*.json` y valida; opcional check de compatibilidad (p. ej. no quitar campos requeridos en la misma versión mayor).

## Componentes

| Componente | Descripción |
|------------|-------------|
| **Envelope estándar** | Estructura común de cada mensaje: event_id, event_type, source, timestamp, schema_version, payload. |
| **Schema por tipo de evento** | Un schema por evento (cleanup_logged, iot_signal, lab_result, etc.) y por versión. |
| **Reglas de compatibilidad** | Documentadas (y si es posible automatizadas): p. ej. en v1→v2 solo se permiten añadir campos opcionales. |
| **Validadores** | Usados en M3 (ingestion) y en workers: validan contra el schema antes de procesar. |
| **Typings / modelos generados** | TypeScript y/o Python generados para evitar desviaciones manuales. |

## Desarrollo

### Flujo de trabajo

1. **Añadir un nuevo tipo de evento**: crear `events/<tipo>/v1.json` y el envelope si aún no existe; documentar en CHANGELOG; actualizar M3 y workers para usar el nuevo tipo.
2. **Evolucionar un evento**: crear `v2.json` respetando compatibilidad; en ingestion/workers, soportar ambas versiones durante la transición (o rechazar v1 a partir de una fecha).
3. **CI**: en cada commit, validar todos los schemas y, si hay reglas de compatibilidad, ejecutar el script que las comprueba.

### Puntos de extensión

- **Nuevo campo en payload**: si es opcional, añadirlo en una nueva versión menor; si es requerido, nueva versión mayor y plan de migración.
- **Nuevo tipo de evento**: nuevo directorio bajo `events/`, schema v1, y actualización de M3 (y M7 si aplica) para aceptar y enrutar.

### Ejemplo de envelope (conceptual)

```json
{
  "event_id": "uuid",
  "event_type": "cleanup_logged",
  "source": "mobile-app",
  "timestamp": "ISO8601",
  "schema_version": "1",
  "payload": { ... }
}
```

El `payload` se valida contra `events/cleanup_logged/v1.json`.

## Inputs y outputs

- **Input**: documentos (mensajes, request body) que se quieren validar.
- **Output**: resultado de validación (ok / lista de errores); artefactos generados (typings TS, modelos Python) que consumen M1, M3, M7, etc.

Los contratos no “reciben” datos en runtime; **definen** la forma de los datos. Quienes reciben son M3 (ingestion) y los workers, que usan estos schemas para validar.

## Consideraciones

- **Versionado semántico**: recomendar versionado claro (v1, v2 o semver) y documentar qué cambios son breaking.
- **Rechazo y DLQ**: si un mensaje no cumple el schema, no debe procesarse; debe rechazarse en M3 o enviarse a DLQ para análisis sin bloquear la cola principal.
- **Idioma único**: los nombres de campos y tipos deben ser consistentes (inglés recomendado) en todos los schemas.
- **Referencias**: usar `$ref` entre schemas para reutilizar estructuras comunes (p. ej. geolocation, timestamp) y evitar duplicación.

## Referencias cruzadas

- [M0. Principios del sistema](M00-principios-sistema.md): todo entrada como evento.
- [M3. Event Ingestion Gateway](M03-event-ingestion-gateway.md): valida con estos schemas antes de publicar a SQS.
- [M7. ETL / Normalization Workers](M07-etl-normalization-workers.md): pueden validar de nuevo en worker y usar typings/models generados.
