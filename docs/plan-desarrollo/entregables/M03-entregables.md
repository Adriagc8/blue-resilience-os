# M3. Event Ingestion Gateway — Entregables (descripción extensa)

El Event Ingestion Gateway recibe eventos de múltiples fuentes (app, sensores, laboratorio, federación, operaciones), los **valida** contra los schemas de M4, los envuelve en un **envelope estándar** y los **publica** a colas SQS. No realiza cálculos; solo valida, deduplica y enruta.

Referencia: [../../modulos/M03-event-ingestion-gateway.md](../../modulos/M03-event-ingestion-gateway.md).

---

## M3.1 — Endpoints POST para ingesta (por tipo o único con event_type en body)

### Descripción

El gateway debe exponer uno o varios **endpoints POST** para recibir eventos. Puede ser un único endpoint (por ejemplo POST /v1/events) que espere en el body el campo `event_type` más el payload, o varios endpoints (POST /v1/events/cleanup, POST /v1/events/iot, etc.). La respuesta ante un payload **válido** debe ser **202 Accepted** (evento aceptado y encolado); ante un payload **inválido**, **400 Bad Request** con detalle de errores de validación, sin publicar el mensaje.

### Qué desarrollar

- Implementar endpoint(s) según diseño elegido:
  - Opción A: POST /v1/events con body { event_type, source?, ...payload }. El gateway determina el tipo y valida el payload contra el schema de M4 correspondiente.
  - Opción B: POST /v1/events/cleanup, /v1/events/iot, etc., con body solo el payload; el tipo se infiere de la ruta.
- Validación: cargar el JSON Schema del envelope (si se valida envelope en el request) y del payload según event_type desde el repo/carpeta de M4; validar el body; si falla, responder 400 con lista de errores (ajv o similar devuelve errors array).
- Si la validación pasa: construir el envelope (event_id UUID, event_type, source, timestamp ISO8601, schema_version, payload), publicar a SQS (cola ingest-* correspondiente al tipo), responder 202 con body opcional { event_id }.
- Autenticación: decidir si el endpoint requiere JWT (para app) o API key (para IoT/sensores); documentar y aplicar middleware correspondiente.

### Tests

- **Integración**: POST con body **válido** para un tipo (por ejemplo cleanup_logged con todos los campos requeridos) → 202; comprobar que se ha enviado exactamente un mensaje a la cola SQS (mock de SQS o cola de test) y que el cuerpo del mensaje contiene event_id, event_type, timestamp, payload.
- POST con body **inválido** (campo requerido faltante o tipo incorrecto) → 400; body de respuesta con mensaje o array de errores de validación; comprobar que **no** se ha enviado ningún mensaje a SQS.
- POST con event_type desconocido o no implementado → 400 o 404 según diseño; sin publicación a SQS.

### Criterios de verificación (entregable completo)

1. Payload válido según M4 produce 202 y exactamente un mensaje en la cola correspondiente.
2. Payload inválido produce 400 con detalle de errores y ningún mensaje publicado.

---

## M3.2 — Validación contra schemas M4 (envelope + payload por tipo)

### Descripción

Cada evento debe validarse contra el **envelope** común (si el request incluye esos campos) y contra el **schema del payload** del tipo indicado (event_type). La validación debe ejecutarse antes de asignar event_id y publicar; cualquier fallo (campo requerido faltante, tipo incorrecto, formato inválido) debe rechazar el request y opcionalmente registrar el intento para análisis (sin enviar a la cola principal).

### Qué desarrollar

- Integrar validador JSON Schema (ajv en Node o equivalente); cargar en arranque o bajo demanda los schemas desde el repo M4 (como dependencia npm, submodule o URL).
- Para cada request: 1) Validar que el body cumple la estructura esperada (envelope o solo payload según diseño). 2) Obtener el schema del payload según event_type (events/<tipo>/v1.json). 3) Validar el payload (o el body completo) contra ese schema. 4) Si hay errores, formatear respuesta 400 con errors de ajv (path, message).
- Asegurar que todos los tipos definidos en M4 (cleanup_logged, iot_signal, lab_result, pmds_dataset_ingested, intervention_created, intervention_updated) tienen schema cargado y que un payload válido para cada uno pasa la validación.

### Tests

- **Tests unitarios** (o de integración con schemas reales): para cada tipo de evento, un payload **válido** (fixture) → validación pasa.
- Para cada tipo, al menos un payload **inválido**: falta un campo requerido → validación falla con mensaje que menciona ese campo; tipo incorrecto (ej. string donde se espera number) → validación falla.
- Payload con event_type que no existe en M4 → manejo claro (400 o 404) y sin publicación.

### Criterios de verificación (entregable completo)

1. Todos los tipos definidos en M4 son aceptados cuando el payload es válido.
2. Cualquier payload con campo requerido faltante o tipo incorrecto es rechazado y la respuesta incluye información útil del error.

---

## M3.3 — Deduplicación (idempotency key o hash); no publicar duplicados

### Descripción

Para evitar que el mismo evento se procese dos veces (por reintentos del cliente o doble envío), el gateway debe soportar **deduplicación**. Opciones: 1) El cliente envía un header **Idempotency-Key** (o campo en body); el gateway guarda en Redis (o en BD) la clave con TTL; si la misma clave llega de nuevo, responde 202 con el mismo event_id sin publicar un nuevo mensaje. 2) Calcular un **hash** del body (payload) y usarlo como clave; misma lógica. Así se garantiza que dos requests idénticos no generen dos mensajes en SQS.

### Qué desarrollar

- Definir mecanismo: Idempotency-Key (header o body) o hash del body (SHA-256 del JSON normalizado). Documentar en la API para los clientes.
- Antes de validar o publicar: construir la clave (idempotency key o hash). Consultar Redis (o BD): si la clave ya existe, recuperar el event_id guardado, responder 202 con { event_id } y **no** publicar de nuevo a SQS.
- Si la clave no existe: seguir flujo normal (validar, envelope, publicar); guardar en Redis clave → event_id con TTL (ej. 24 horas) para poder responder idempotente en los próximos intentos.
- Manejar race condition: usar SET NX (set if not exists) en Redis o bloqueo para que dos requests simultáneos con la misma clave no publiquen dos mensajes.

### Tests

- **Integración**: dos POST **idénticos** con el mismo Idempotency-Key (o mismo body si se usa hash) en un intervalo corto → ambos responden 202; comprobar que en SQS solo hay **un** mensaje (no dos). La segunda respuesta debe devolver el mismo event_id que la primera.
- Dos POST con el mismo body pero distinto Idempotency-Key → dos mensajes en SQS (sin dedup entre ellos).
- Un POST con clave K1, otro con clave K2 y body igual → dos mensajes (dedup por clave, no por body si se usa Idempotency-Key).

### Criterios de verificación (entregable completo)

1. El mecanismo de deduplicación está documentado (header o campo y comportamiento).
2. Un test demuestra que dos requests con la misma clave de idempotencia resultan en un solo mensaje en la cola y la misma respuesta event_id.

---

## M3.4 — Envelope estándar y publicación a colas SQS ingest-*

### Descripción

Cada mensaje que se publica a SQS debe tener la forma del **envelope estándar**: event_id (UUID generado por el gateway), event_type, source (del request o por defecto), timestamp (ISO8601 del momento de recepción), schema_version (ej. "1"), payload (el cuerpo validado). La cola de destino puede ser una por tipo (ingest-cleanup, ingest-iot, etc.) o una única cola con un atributo de mensaje event_type para que el consumer enruté. El formato del mensaje debe ser el acordado con M7 (y M4).

### Qué desarrollar

- Tras validar el body, generar event_id (uuid v4), timestamp (new Date().toISOString()), y tomar event_type, source y schema_version del body o valores por defecto.
- Construir objeto envelope = { event_id, event_type, source, timestamp, schema_version, payload } (payload es el objeto validado, sin duplicar campos del envelope si ya venían en el body).
- Publicar a SQS: si hay una cola por tipo, usar la cola correspondiente a event_type (configuración env o map tipo → queue URL); si es una cola única, enviar el mensaje con MessageAttributes con event_type para filtrado. Cuerpo del mensaje: JSON.stringify(envelope).
- Documentar en el código o en la doc del módulo el formato exacto del mensaje para M7.

### Tests

- **Integración**: después de POST válido, obtener el mensaje de la cola (mock o cola de test); parsear el body JSON; comprobar que tiene las propiedades event_id, event_type, source, timestamp, schema_version, payload; event_id es UUID válido; timestamp es ISO8601; payload coincide con lo enviado en el request (para el tipo probado).
- Publicar eventos de dos tipos distintos; comprobar que cada mensaje llega a la cola correcta (o que los atributos de mensaje permiten distinguir el tipo).

### Criterios de verificación (entregable completo)

1. El mensaje en la cola tiene exactamente la estructura del envelope (event_id, event_type, source, timestamp, schema_version, payload).
2. La cola de destino es la correcta según el tipo de evento (o el atributo event_type está presente si se usa una sola cola).

---

## M3.5 — DLQ configurada por cola; documentación para alertas (M15)

### Descripción

Cada cola SQS de ingesta debe tener una **Dead Letter Queue (DLQ)** configurada para recibir mensajes que fallen después de un número máximo de reintentos (o mensajes que el gateway decida no procesar y enviar directamente a DLQ en flujos futuros). La configuración debe estar en IaC (Terraform, CDK, CloudFormation). Además, debe existir **documentación** para el equipo de M15 (Observability) sobre cómo configurar **alertas** cuando lleguen mensajes a la DLQ (CloudWatch alarm o Lambda que notifique).

### Qué desarrollar

- En el código o en IaC: definir para cada cola ingest-* una DLQ asociada; configurar redrive policy (maxReceiveCount, por ejemplo 3) para que los mensajes que no se procesen correctamente por el consumer (M7) pasen a la DLQ.
- Documentar en el repo del gateway o en docs/plan-desarrollo/entregables (o en M15) que las colas tienen DLQ y que se recomienda: 1) Alarma de CloudWatch cuando ApproximateNumberOfMessagesVisible > 0 en la DLQ. 2) Runbook: revisar mensajes en DLQ, analizar causas (validación en M7, formato, etc.) y corregir o reencolar.
- Opcional: test que simule un mensaje inválido que el consumer M7 rechaza; tras N reintentos el mensaje aparece en la DLQ (requiere integración con M7 o mock).

### Tests

- **Verificación de IaC**: si las colas se crean con IaC, un test o apply en entorno de prueba que compruebe que cada cola ingest-* tiene redrive policy apuntando a su DLQ.
- **Documentación**: revisión manual de que existe un documento o sección que describe el comportamiento de la DLQ y las alertas recomendadas para M15.

### Criterios de verificación (entregable completo)

1. Cada cola de ingesta tiene DLQ configurada (en IaC o documentado).
2. Existe documentación que permite al equipo configurar alertas cuando lleguen mensajes a la DLQ y un runbook básico de revisión.
