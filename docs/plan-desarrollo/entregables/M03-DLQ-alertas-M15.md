# M3 — Dead Letter Queues (DLQ) y alertas para M15

Cada cola de ingesta del Event Ingestion Gateway (M3) tiene una **Dead Letter Queue (DLQ)** asociada. Los mensajes que fallen tras un número máximo de reintentos en el consumer (p. ej. workers M7) se redirigen a la DLQ. Este documento describe la configuración y las **alertas recomendadas** para el equipo de Observability (M15).

## Configuración de colas y DLQ

- **Colas principales**: `ingest-<env>-cleanup_logged`, `ingest-<env>-iot_signal`, `ingest-<env>-lab_result`, `ingest-<env>-pmds_dataset_ingested`, `ingest-<env>-intervention` (esta última usada para `intervention_created` e `intervention_updated`).
- **DLQ**: Por cada cola principal existe una cola DLQ `ingest-<env>-<tipo>-dlq`.
- **Redrive policy**: En la cola principal, `maxReceiveCount = 3`. Tras 3 intentos fallidos de procesamiento (p. ej. en el worker M7), el mensaje se mueve a la DLQ.

La definición en IaC está en `blue-resilience-ingest/infra/terraform/`. Tras `terraform apply`, las URLs de las colas principales se obtienen del output `queue_urls` y se configuran en el gateway (variables de entorno `INGEST_QUEUE_*_URL`).

## Alertas recomendadas para M15

1. **Alarma CloudWatch por DLQ con mensajes**
   - **Métrica**: `ApproximateNumberOfMessagesVisible` de la cola DLQ.
   - **Condición**: `> 0` durante al menos 1 evaluación (p. ej. 1 minuto).
   - **Acción**: Notificar al equipo (SNS, PagerDuty, Slack, etc.) para revisar la DLQ.
   - **Recurso**: Crear una alarma por cada cola DLQ (`ingest-<env>-*-dlq`).

2. **Dashboard opcional**
   - Panel con profundidad de cada DLQ (`ApproximateNumberOfMessagesVisible`, `ApproximateNumberOfMessagesNotVisible`) para detectar picos y tendencias.

## Runbook: revisión de mensajes en DLQ

1. **Identificar la DLQ afectada**: Revisar qué tipo de evento tiene mensajes en su DLQ (cleanup, iot, lab, pmds, intervention).
2. **Obtener mensajes**: Usar la consola AWS SQS (Receive message) o CLI para inspeccionar el cuerpo de los mensajes en la DLQ.
3. **Analizar causas**:
   - **Validación en M7**: El payload puede no cumplir lo que el worker ETL espera (schema, campos obligatorios).
   - **Formato o encoding**: Cuerpo mal formado, caracteres no UTF-8.
   - **Datos de origen**: Valores inválidos (fechas, coordenadas fuera de rango, referencias rotas).
   - **Errores transitorios**: Fallos de BD o de red que ya no se reproducen.
4. **Acciones**:
   - **Corregir origen**: Si el problema está en el productor (app, sensores, laboratorio), corregir y reenviar eventos nuevos.
   - **Reencolar**: Si el mensaje es válido y el fallo fue transitorio, se puede mover el mensaje de vuelta a la cola principal (manual o script) para reprocesamiento. Tener cuidado con reintentos infinitos.
   - **Archivar o descartar**: Si el mensaje es inválido y no puede corregirse, documentar y eliminar de la DLQ (o archivar en S3 para auditoría si aplica).
5. **Prevención**: Ajustar schemas (M4), validación en M3 o M7, o documentación de contratos para evitar futuros rechazos.

## Referencias

- [M03 Event Ingestion Gateway](../../modulos/M03-event-ingestion-gateway.md)
- [M03 Entregables — M3.5](M03-entregables.md#m35--dlq-configurada-por-cola-documentación-para-alertas-m15)
- IaC: `blue-resilience-ingest/infra/terraform/main.tf`
