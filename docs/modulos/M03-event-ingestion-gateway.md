# M3. Event Ingestion Gateway

## Resumen

Conjunto de **endpoints y/o procesos** que aceptan eventos de múltiples fuentes (app, sensores, laboratorio, federación, operaciones) y los transforman en un **envelope estándar** que se publica a colas SQS. No realiza cálculos; solo valida, asigna identificador y enruta.

## Alcance

- Aceptar los siguientes **tipos de evento** (y otros que se definan en M4):
  - `cleanup_logged` (app)
  - `iot_signal` (sensores)
  - `lab_result` (laboratorio)
  - `pmds_dataset_ingested` (federación/ODIS-like)
  - `intervention_created` / `intervention_updated`
- Validación de schema mínima (contra M4) y deduplicación básica.
- Salida: mensajes en colas SQS con envelope común; mensajes inválidos a DLQ.

## Organización del proyecto

Puede vivir en el mismo repo que la API (M1) como rutas dedicadas o en un servicio separado (p. ej. `blue-resilience-ingest`). Estructura sugerida si es parte de la API:

```
blue-resilience-api/   (o ingest service)
├── src/
│   ├── routes/
│   │   └── v1/
│   │       └── ingest.ts    # POST /v1/events o /v1/ingest
│   ├── services/
│   │   └── ingestService.ts # validar, envelope, publicar SQS
│   ├── queue/
│   │   └── ingestQueues.ts  # clientes SQS ingest-*
│   └── validation/
│       └── eventValidator.ts # usa schemas M4
```

Si es servicio aparte:

```
blue-resilience-ingest/
├── src/
│   ├── index.ts
│   ├── routes/
│   │   └── events.ts
│   ├── services/
│   │   ├── envelope.ts      # construir envelope estándar
│   │   ├── validator.ts     # schema + dedup
│   │   └── publisher.ts     # SQS por tipo de evento
│   └── queue/
│       └── sqsClient.ts
├── package.json
└── Dockerfile
```

- **Schemas**: dependencia a repo/carpeta de M4 para validación en runtime.

## Stack técnico

- **Runtime**: Node.js (API que recibe y publica).
- **Colas**: SQS `ingest-*` (una cola por tipo o cola única con atributo); DLQ por cada cola para mensajes fallidos.
- **Opcional**: Step Functions para flujos multi-etapa si la ingesta requiere varios pasos (p. ej. validar → enriquecer → publicar).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Endpoint(s) de ingesta** | POST que recibe el payload del evento; puede ser un único endpoint con `event_type` en body o varios por tipo. |
| **Validador** | Validar contra JSON Schema (M4) del tipo de evento; rechazar o devolver 400 con detalles. |
| **Deduplicación** | Comprobar si el evento ya fue ingerido (p. ej. por idempotency key o hash del payload); evitar duplicados en SQS. |
| **Envelope** | Construir estructura común: event_id (UUID), event_type, source, timestamp, schema_version, payload. |
| **Publisher** | Enviar mensaje a la cola SQS correspondiente (ingest-cleanup, ingest-iot, etc.) o a una cola única con message attributes. |
| **DLQ** | Mensajes que fallen validación o envío pueden ir a DLQ para análisis sin bloquear el flujo. |

## Desarrollo

### Flujo de datos

1. Cliente envía evento (con o sin autenticación según diseño: puede ser API key para IoT, JWT para app).
2. Gateway valida schema; si falla → 400 y opcionalmente enviar a DLQ para análisis.
3. Deduplicación: si el evento ya existe (clave idempotente), devolver 202 sin publicar de nuevo.
4. Asignar `event_id` (UUID), construir envelope, publicar a SQS.
5. Responder 202 Accepted (o 200 con event_id) sin esperar el procesamiento downstream.

### Puntos de extensión

- **Nuevo tipo de evento**: añadir schema en M4, configurar cola `ingest-<tipo>` (o atributo) y mapeo en el publisher.
- **Step Functions**: si se introduce, el gateway puede invocar una state machine en lugar de publicar directamente a una sola cola.

## Inputs y outputs

- **Input**: HTTP request con body = payload del evento (y opcionalmente event_type, source); headers para idempotency key o auth.
- **Output**: HTTP 202 (aceptado) o 200 con event_id; mensaje en SQS con envelope estándar. En caso de error de validación: 400 con detalles.

Los formatos del payload por tipo están definidos en M4; el envelope es común para todos.

## Consideraciones

- **Idempotencia**: usar idempotency key o hash para no duplicar eventos en colas.
- **Rendimiento**: el gateway debe ser ligero; no hacer ETL ni consultas pesadas; solo validar y publicar.
- **DLQ**: configurar alertas (M15) cuando lleguen mensajes a DLQ para revisar schemas o datos de origen.
- **Seguridad**: autenticar fuentes (API key, JWT) según el tipo de cliente (app vs. IoT vs. laboratorio).

## Referencias cruzadas

- [M0. Principios del sistema](M00-principios-sistema.md): todo entra como evento.
- [M4. Data Contracts & Schemas](M04-data-contracts-schemas.md): schemas usados para validación y forma del envelope.
- [M5. Raw Data Lake](M05-raw-data-lake.md): el worker que consume SQS escribirá en raw.
- [M7. ETL / Normalization Workers](M07-etl-normalization-workers.md): consumen los mensajes publicados por este gateway.
