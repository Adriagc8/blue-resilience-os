# M7. ETL / Normalization Workers — Entregables (descripción extensa)

Los workers ETL consumen mensajes de las colas **ingest-*** (publicados por M3), validan y parsean el payload por tipo de evento, **enriquecen** (h3_id, región, quality flags opcionales), escriben en **S3 curated** y hacen **upsert** en las tablas **cell_features_*** de PostGIS. Deben ser **idempotentes** y manejar **partial batch failure** (solo los mensajes fallidos van a DLQ).

Referencia: [../../modulos/M07-etl-normalization-workers.md](../../modulos/M07-etl-normalization-workers.md).

---

## M7.1 — Lambda(s) Python: handler con batch SQS; partial batch failure (IDs fallidos a DLQ)

### Descripción

El **handler** de la Lambda se invoca con un batch de mensajes de SQS (hasta 10 por invocación). Debe procesar cada mensaje (validar, parsear, enriquecer, escribir); si **algunos** mensajes fallan, la Lambda debe devolver la lista de **messageId** de los fallidos para que SQS los reintente y, tras el número configurado de reintentos, los envíe a la **DLQ**. No debe devolver todo el batch como fallido si solo uno falla (partial batch failure), para no bloquear los mensajes correctos.

### Qué desarrollar

- Implementar handler Python que: 1) Reciba el evento de SQS (Records). 2) Por cada record: parsear body JSON (envelope), validar y procesar; si hay excepción, guardar el messageId en una lista failed_ids. 3) Si failed_ids no está vacío, devolver response con batchItemFailures: [{ itemIdentifier: messageId } for each failed_ids ] para que solo esos ítems se reintenten. 4) Si todos pasan, no devolver batchItemFailures (o array vacío) para que SQS elimine todos los mensajes de la cola.
- Configurar la Lambda con trigger SQS (batch size ej. 10), visibility timeout suficiente para procesar el batch, y redrive policy a DLQ tras N reintentos.
- Documentar el comportamiento en README: partial batch failure y que los mensajes que fallen persistentemente acaban en DLQ.

### Tests

- **Integración**: enviar un batch con 3 mensajes: 2 válidos y 1 con payload que cause error (ej. tipo desconocido o campo obligatorio faltante). Invocar el handler (o publicar a cola de test y esperar invocación); comprobar que la respuesta incluye batchItemFailures con solo el messageId del mensaje inválido. Comprobar que los 2 mensajes válidos se eliminan de la cola (no vuelven a aparecer) y que el inválido tras reintentos acaba en DLQ (o se reintenta).
- Test unitario del handler con evento mock: batch con un record válido y un record inválido; assert que el return incluye exactamente un itemIdentifier (el del inválido).

### Criterios de verificación (entregable completo)

1. El comportamiento de partial batch failure está documentado y solo los ítems fallidos se reportan en batchItemFailures.
2. Un test verifica que en un batch mixto (válidos + inválido) solo el inválido vuelve a la cola/DLQ y los válidos se procesan y eliminan.

---

## M7.2 — Parsers por tipo de evento según M4; extracción fecha, geoloc, métricas

### Descripción

Cada **tipo de evento** (cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated) debe tener un **parser** que lea el payload del envelope y extraiga campos normalizados: **fecha** (timestamp o date), **geolocalización** (lat, lon o geometry), **métricas** (peso, volumen, lecturas de sensores, etc.) en un formato interno común para el writer. Los parsers deben alinearse con los JSON Schema de M4.

### Qué desarrollar

- Crear un módulo o paquete parsers con una función por tipo (parse_cleanup_logged(payload), parse_iot_signal(payload), etc.) que devuelva un objeto normalizado (ej. dict con keys: timestamp, lat, lon, metrics, event_type, event_id). Si el payload no tiene los campos requeridos, lanzar excepción con mensaje claro para que el handler la capture y marque el mensaje como fallido.
- Mapear campos del payload a nombres internos (ej. payload.observation_date → timestamp; payload.location.lat → lat). Documentar el contrato de salida (estructura del objeto normalizado) para el writer y para los tests.
- Cubrir todos los tipos definidos en M4; para tipos que aún no tengan payload real, definir estructura mínima y parser que extraiga lo disponible.

### Tests

- **Tests unitarios**: para cada tipo, un payload **válido** (fixture desde M4 o ejemplo) → el parser devuelve un objeto con timestamp, lat/lon (si aplica) y métricas esperadas; no lanza.
- Para cada tipo, un payload **inválido** (falta lat, o fecha en formato incorrecto) → el parser lanza excepción (ValueError o custom) con mensaje que permita identificar el problema.
- Test que verifique que la salida del parser tiene los campos que el writer de PostGIS y S3 esperan (lista de campos requeridos en assert).

### Criterios de verificación (entregable completo)

1. Existe un parser por cada tipo de evento definido en M4 y la salida tiene la estructura esperada.
2. Los tests unitarios cubren al menos un caso válido y un caso inválido por tipo; la suite pasa en CI.

---

## M7.3 — Enriquecimiento: lat/lon → h3_id, región administrativa; opcional quality (M8)

### Descripción

El paso de **enriquecimiento** toma la salida del parser (con lat, lon y timestamp) y: 1) Calcula **h3_id** con la librería H3 a la resolución configurada (M6). 2) Asigna **región administrativa** (lookup por geometría o por h3_id contra una tabla o servicio de regiones). 3) Opcionalmente llama a lógica de quality (M8) para obtener quality_flag y confidence_score. La salida enriquecida es la que se escribe en S3 y PostGIS.

### Qué desarrollar

- Integrar librería **H3** (h3 en Python): función que recibe (lat, lon, resolution) y devuelve h3_id (string). Resolución desde config o constante (valor documentado en M6).
- **Lookup de región**: si hay tabla o API de regiones (polígonos o relación h3_id → region), implementar función que dado h3_id o (lat, lon) devuelva region_id o region_name; si no hay datos, devolver null o "unknown" y documentar.
- Opcional: llamar a módulo M8 (quality checks) con el evento normalizado y adjuntar quality_flag y confidence_score al objeto que se escribirá; si M8 no está implementado, omitir o usar valores por defecto.
- Tests con coordenadas fijas: comprobar que el h3_id devuelto es el esperado (consultar documentación H3 o valores de referencia).

### Tests

- **Unitarios**: coordenadas (lat, lon) conocidas para una celda H3 conocida (ej. centro de una celda) → enriquecimiento devuelve ese h3_id. Varias coordenadas en distintas celdas → h3_id distintos.
- Si hay lookup de región: mock de la tabla o API que devuelve "Region A" para un h3_id; assert que el objeto enriquecido tiene region = "Region A".
- Test de integración del flujo parser → enriquecimiento: salida con h3_id y región (o null) sin excepción.

### Criterios de verificación (entregable completo)

1. La librería H3 está integrada y el h3_id se calcula con la resolución documentada en M6.
2. Los tests con coordenadas conocidas verifican que el h3_id (y la región si aplica) son correctos.

---

## M7.4 — Writers: S3 curated (ruta por evento); upsert cell_features_* por ventana

### Descripción

El **writer** persiste el evento enriquecido en dos destinos: 1) **S3 curated**: un objeto por evento con ruta según convención M5 (ej. curated/events/2025/03/05/<event_type>/<event_id>.json). 2) **PostGIS**: upsert en la tabla **cell_features_daily** (o weekly/monthly según la ventana derivada del timestamp) con clave (h3_id, window_start) y métricas agregadas o por evento según el modelo (una fila por evento o agregación; si es una fila por evento, el upsert debe usar event_id o (h3_id, event_id, window) para **idempotencia**).

### Qué desarrollar

- **S3 writer**: recibir objeto enriquecido (con event_id, event_type, timestamp, h3_id, metrics); construir clave S3 según docs M5; serializar a JSON; llamar a put_object. Manejar errores (retry, logging).
- **PostGIS writer**: calcular window_start (y window_end) a partir del timestamp (daily: fecha UTC; weekly: lunes de la semana; monthly: primer día del mes). Construir INSERT ... ON CONFLICT (h3_id, window_start) DO UPDATE (o por (h3_id, event_id) si se guarda un evento por fila). Actualizar columnas de métricas (incrementar contadores, sumar pesos, etc. según diseño). Usar transacción si se escriben varias tablas.
- **Idempotencia**: si el mismo event_id se procesa dos veces (reintento), el upsert no debe duplicar filas; ON CONFLICT con event_id en la clave o un check por event_id antes de insertar. Documentar la estrategia.

### Tests

- **Integración**: procesar un evento de prueba (cleanup_logged) de principio a fin (parser → enriquecimiento → writer); comprobar que existe un objeto en S3 en la ruta esperada y que el contenido JSON tiene event_id, h3_id, timestamp, métricas. Comprobar que en cell_features_daily hay una fila (o se actualizó una fila) con ese h3_id y window_start y que las métricas coinciden.
- **Idempotencia**: ejecutar el writer dos veces con el mismo event_id y mismos datos; comprobar que en PostGIS solo hay una fila (o que la fila se actualizó pero no se duplicó) y que en S3 hay un solo objeto (sobrescritura o skip si ya existe).
- Test con BD y S3 de test (contenedores o mocks); limpiar después del test.

### Criterios de verificación (entregable completo)

1. La escritura en S3 sigue la convención de rutas documentada en M5 y el contenido es correcto.
2. El upsert en PostGIS actualiza o inserta en cell_features_* correctamente y la ventana (daily/weekly/monthly) es la esperada.
3. Reprocesar el mismo event_id no crea duplicados en PostGIS ni objetos duplicados en S3.

---

## M7.5 — Triggers SQS, timeouts, memoria, IAM a S3 y PostGIS

### Descripción

La Lambda debe estar correctamente configurada: **trigger** desde la(s) cola(s) ingest-*, **timeout** y **memoria** suficientes para procesar un batch (ej. 60 s timeout, 512 MB RAM); **rol IAM** con permisos para recibir mensajes de SQS, escribir en S3 (raw/curated según responsabilidad) y conectarse a PostGIS (RDS). Sin estos permisos, el flujo fallará en producción.

### Qué desarrollar

- En IaC (SAM, CloudFormation, Terraform): definir la Lambda con runtime Python 3.x, handler apuntando al módulo que implementa el handler de SQS, timeout (ej. 60), memory (ej. 512). Añadir event source mapping desde la(s) cola(s) ingest-* (batch size 10, optional batch window si se usa).
- Política IAM del rol de la Lambda: sqs:ReceiveMessage, sqs:DeleteMessage, sqs:GetQueueAttributes en las colas ingest-*; s3:PutObject (y GetObject si lee) en el bucket y prefijos raw/ y curated/; permisos de red para VPC si RDS está en VPC (security group que permita salida al puerto 5432). No exponer credenciales en código; usar IAM role.
- Documentar en README las variables de entorno (DATABASE_URL, S3_BUCKET, AWS_REGION si aplica) y que la Lambda debe estar en VPC si la BD está en VPC.

### Tests

- **E2E**: publicar un mensaje válido en la cola ingest-cleanup (o la cola configurada); esperar a que la Lambda se invoque (o invocar la Lambda manualmente con un evento que simule SQS); verificar que el mensaje se procesa (objeto en S3 y fila en PostGIS) y que el mensaje desaparece de la cola. Si la Lambda no tiene permisos correctos, el test fallará (timeout o AccessDenied).
- En entorno de integración, comprobar que la Lambda puede conectarse a RDS y a S3 (health check o un mensaje de prueba end-to-end).

### Criterios de verificación (entregable completo)

1. La Lambda se dispara correctamente cuando llega un mensaje a la cola (trigger configurado).
2. Con permisos IAM correctos, la Lambda puede escribir en S3 y en PostGIS sin errores de acceso; un test E2E lo verifica.
