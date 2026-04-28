# M7. ETL / Normalization Workers

## Resumen

Workers (Lambdas Python) que **limpian, enriquecen y normalizan** eventos recibidos vía SQS y los convierten en “features” utilizables: escritura en S3 curated y en tablas PostGIS (cell_features_*). Consumen mensajes de las colas de ingesta, procesan de forma **idempotente** y manejan fallos por ítem (partial batch failure) sin bloquear el resto del lote.

## Alcance

- Parsear payloads por tipo de evento (cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created/updated, etc.).
- Enriquecimiento: región administrativa (a partir de geometría/H3), condiciones meteo/oceanográficas si están disponibles, quality flags (puede integrar lógica de M8).
- Escritura en S3 curated y en PostGIS (cell_features_daily, weekly, monthly según ventana).
- Idempotencia: el mismo evento (p. ej. por event_id) no debe duplicar features; manejo de partial batch failure (reportar fallos a DLQ sin reintentar todo el batch).

## Organización del proyecto

Puede vivir en un repo de workers (p. ej. `blue-resilience-workers`) o en monorepo bajo `workers/etl/`.

```
workers/
├── etl/
│   ├── src/
│   │   ├── handler.py           # Entrypoint Lambda, procesa batch SQS
│   │   ├── parsers/
│   │   │   ├── cleanup_logged.py
│   │   │   ├── iot_signal.py
│   │   │   ├── lab_result.py
│   │   │   └── ...
│   │   ├── enrichment/
│   │   │   ├── region.py        # Asignar región desde H3/geom
│   │   │   ├── quality.py       # Quality flags (o llamar a M8)
│   │   │   └── meteo.py         # Opcional: meteo/oceanografía
│   │   ├── writers/
│   │   │   ├── s3_curated.py
│   │   │   └── postgis_features.py
│   │   └── utils/
│   │       ├── idempotency.py
│   │       └── h3_utils.py
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml            # SAM/CloudFormation para Lambda + SQS trigger
└── ...
```

- Dependencia a **schemas (M4)** para validación opcional en worker; uso de modelos Python generados si existen.
- Conexión a **PostGIS** (M6) y **S3** (M5) con credenciales IAM del rol de la Lambda.

## Stack técnico

- **Runtime**: AWS Lambda Python 3.x.
- **Trigger**: SQS (colas ingest-*); batch size configurable; DLQ en la cola para mensajes fallidos tras reintentos.
- **Almacenamiento**: PostGIS (upsert en cell_features_*), S3 (curated).
- **Librería H3**: para convertir lat/lon a h3_id y alinear con M6.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Handler** | Recibir batch de mensajes SQS; por cada mensaje: validar, parsear, enriquecer, escribir; en caso de fallo por ítem, no reintentar todo el batch y devolver fallidos para que vayan a DLQ (partial batch failure). |
| **Parsers** | Un parser por tipo de evento; extraen campos normalizados (fecha, ubicación, métricas) del payload según M4. |
| **Enrichment** | Añadir región administrativa (lookup H3 → región), quality flags, y si aplica meteo/oceanografía. |
| **Writers** | Escribir en S3 curated (ruta por evento/fecha) y upsert en tablas cell_features_daily/weekly/monthly (M6). |
| **Idempotency** | Comprobar por event_id (o clave equivalente) si el evento ya fue procesado; si ya existe, skip o upsert idempotente para no duplicar. |

## Desarrollo

### Flujo de trabajo

1. Lambda se invoca con un batch de mensajes desde SQS (ingest-*).
2. Por cada mensaje: validar envelope y payload (opcional con M4); parsear según event_type; enriquecer (región, quality); calcular h3_id y ventana temporal.
3. Upsert en PostGIS (cell_features_*) y escribir en S3 curated; usar transacción o escritura atómica donde sea posible.
4. Si un mensaje falla: no reintentar indefinidamente el batch completo; devolver los IDs de mensajes fallidos para que SQS los envíe a DLQ tras los reintentos configurados.
5. Al finalizar correctamente, borrar mensajes del batch de la cola (ack).

### Puntos de extensión

- Nuevo tipo de evento: añadir parser en `parsers/`, schema en M4, y posiblemente nueva cola o atributo en el mensaje para enrutar.
- Integración con M8: llamar a lógica de quality/anomaly dentro del pipeline o en etapa posterior; persistir quality_flag y confidence_score en features.

## Inputs y outputs

- **Input**: mensajes SQS con envelope estándar (event_id, event_type, payload, timestamp, etc.) publicados por M3.
- **Output**: objetos en S3 curated (datos normalizados por evento); filas insertadas/actualizadas en cell_features_daily, cell_features_weekly, cell_features_monthly (M6). Opcional: mensajes a otra cola para siguiente etapa (p. ej. M9 o M8).

## Consideraciones

- **Idempotencia**: mismo evento no debe duplicar features; usar event_id como clave y upsert por (h3_id, window, event_id) o lógica equivalente.
- **Partial batch failure**: configurar Lambda para reportar solo los message IDs fallidos (batch item failure) y no devolver todo el batch como fallido; así los mensajes correctos se eliminan de la cola y los fallidos van a DLQ.
- **Timeouts y memoria**: dimensionar Lambda (memoria, timeout) según tamaño de batch y complejidad de enriquecimiento; si hay llamadas externas (meteo), usar timeouts cortos y reintentos controlados.
- **Conexiones DB**: reutilizar conexión a PostGIS en el mismo invocation; usar pool si el runtime lo permite; no abrir una conexión por mensaje.

## Referencias cruzadas

- [M3. Event Ingestion Gateway](M03-event-ingestion-gateway.md): publica los mensajes que consumen estos workers.
- [M4. Data Contracts & Schemas](M04-data-contracts-schemas.md): schemas de eventos para parseo y validación.
- [M5. Raw Data Lake](M05-raw-data-lake.md): escritura en curated; opcional lectura desde raw.
- [M6. Geospatial Core](M06-geospatial-core.md): tablas cell_features_* y convención H3.
- [M8. Quality Control & Anomaly Detection](M08-quality-control-anomaly.md): integración de quality flags en el pipeline.
