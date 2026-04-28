# M15. Observability & Audit — Entregables (descripción extensa)

El módulo de observabilidad define **logs**, **métricas**, **alarmas** y **auditoría** (CloudTrail) para los servicios del Blue Resilience OS. Incluye log groups por servicio/Lambda, alarmas (lag SQS, errores Lambda, latencia API), DLQ alerting, logging estructurado y documentación de políticas (retención, exclusión de PII).

Referencia: [../../modulos/M15-observability-audit.md](../../modulos/M15-observability-audit.md).

---

## M15.1 — IaC: CloudWatch log groups por servicio/Lambda; retención; alarmas; SNS

### Descripción

Cada **servicio** (API, Auth) y cada **Lambda** (o grupo de Lambdas) debe tener un **log group** en CloudWatch con **retención** configurada (ej. 30, 90 o 365 días). Las **alarmas** deben cubrir: lag en colas SQS (ApproximateNumberOfMessagesVisible > umbral), errores de Lambda (Invocations con Errors), latencia de la API (p99 o p95 por endpoint si hay métricas custom). Las alarmas deben tener una **acción** (notificación a **SNS** topic) para que el equipo reciba alertas.

### Qué desarrollar

- En IaC (Terraform, CDK, CloudFormation): crear **log groups** para cada recurso (ej. /aws/lambda/etl-worker, /aws/api/blue-resilience-api) con retention_in_days (variable o constante). Asegurar que las Lambdas y la API están configuradas para escribir en esos log groups (por defecto Lambda usa /aws/lambda/<name>).
- Crear **alarmas**: 1) Por cada cola SQS crítica, alarma sobre ApproximateNumberOfMessagesVisible > N (ej. 1000) con periodo y evaluación adecuados. 2) Por cada Lambda, alarma sobre Errors > 0 (o sobre tasa de error). 3) Para la API, alarma sobre latencia p99 > X ms si se publican métricas custom. Cada alarma con action: arn del SNS topic. Crear **SNS topic** (y suscripciones email/Slack si se desea) para notificaciones.
- Documentar en M15 o en README de infra qué alarmas existen y qué hacer cuando se disparan (runbook básico).

### Tests

- **Deploy/IaC**: ejecutar apply en entorno de prueba; listar log groups y alarmas (AWS CLI o SDK) y comprobar que existen los recursos esperados (nombres, retención). Comprobar que el SNS topic existe y que las alarmas tienen la acción configurada.
- Opcional: inducir una métrica (ej. enviar muchos mensajes a una cola) y verificar que la alarma pasa a estado ALARM (o que la métrica se refleja en CloudWatch). No es obligatorio en cada CI; puede ser verificación manual en staging.

### Criterios de verificación (entregable completo)

1. Los log groups están creados con retención configurada; las alarmas (lag, errores Lambda, latencia API) están definidas y apuntan a SNS.
2. Tras el deploy, una comprobación (manual o script) verifica que los recursos existen y que las alarmas tienen la acción correcta.

---

## M15.2 — Alarma cuando mensajes en DLQ

### Descripción

Cuando un mensaje llega a una **Dead Letter Queue** (DLQ), indica que un mensaje no pudo ser procesado tras varios reintentos. Debe existir una **alarma** que se dispare cuando **ApproximateNumberOfMessagesVisible > 0** en cada DLQ (ingest-DLQ, report-DLQ, notary-DLQ, etc.) para que el equipo sea notificado y pueda revisar los mensajes y el runbook.

### Qué desarrollar

- Por cada DLQ utilizada en el sistema (lista documentada en M3, M7, M13, M14), crear una **CloudWatch Alarm** que monitoree ApproximateNumberOfMessagesVisible (métrica estándar de SQS) con condición > 0 (o >= 1). Periodo y evaluación: por ejemplo 1 datapoint en 1 minuto. Acción: notificación al mismo SNS topic (o uno dedicado a DLQ).
- **Runbook** (documento o sección en M15): qué hacer cuando salta la alarma (revisar mensajes en la DLQ, leer logs de la Lambda que falló, identificar causa, corregir datos o código, reencolar si aplica o archivar). Enlazar el runbook desde la descripción de la alarma o desde la documentación.

### Tests

- **Verificación**: en IaC, comprobar que existe una alarma por cada DLQ documentada y que la condición es "mensajes visibles > 0". Opcional: en entorno de prueba, enviar un mensaje a una DLQ (forzando fallos en la Lambda) y comprobar que la alarma pasa a ALARM y que se recibe notificación (si hay suscripción configurada).
- Revisión del runbook: el documento existe y describe pasos claros para revisar una DLQ y actuar.

### Criterios de verificación (entregable completo)

1. La configuración de alarmas por DLQ está en IaC y documentada; el runbook de revisión de DLQ existe y es accesible.
2. Cuando hay mensajes en una DLQ, la alarma se dispara (verificado en staging o por configuración correcta en IaC).

---

## M15.3 — CloudTrail habilitado para auditoría infra

### Descripción

**CloudTrail** registra las llamadas a la API de AWS (creación de recursos, cambios de IAM, etc.) y permite **auditoría** de infraestructura y cumplimiento. Debe estar **habilitado** en la cuenta (o cuentas) donde corre el Blue Resilience OS, con registro de eventos de gestión (y opcionalmente de datos si se requiere). La **documentación** debe indicar cómo usar CloudTrail para auditoría (consulta de eventos, retención).

### Qué desarrollar

- Habilitar **CloudTrail** (trail) en IaC o mediante documentación de configuración: crear trail que entregue logs a un bucket S3 (y opcionalmente a CloudWatch Logs para búsqueda). Asegurar que el trail está activo y que cubre las regiones usadas.
- Documentar en M15 (o en doc de seguridad): que CloudTrail está habilitado, dónde se almacenan los logs, retención del bucket, y cómo consultar eventos (ej. "quién creó este recurso", "qué cambios IAM hubo en esta fecha") para auditoría y respuesta a incidentes.

### Tests

- **Revisión**: en la cuenta de AWS (o en IaC), comprobar que existe un trail activo y que los eventos de gestión están siendo registrados (lista de eventos recientes en la consola o con CLI). No es obligatorio un test automatizado si la habilitación es manual; puede ser checklist de despliegue.
- Documentación: un revisor puede seguir la doc y verificar que CloudTrail está configurado y cómo usarlo para auditoría.

### Criterios de verificación (entregable completo)

1. CloudTrail está activo en la cuenta/cuentas del proyecto.
2. Existe documentación que describe su uso para auditoría de infraestructura.

---

## M15.4 — Logging estructurado (JSON, correlation_id) en API, Auth, Lambdas

### Descripción

Todos los servicios (API, Auth) y las Lambdas deben emitir **logs estructurados** (formato **JSON**) con campos mínimos: nivel (info, error, warn), mensaje, timestamp, y opcionalmente **correlation_id** (o request_id) para seguir una petición o un job a través de varios componentes. No deben incluirse **PII** ni **secretos** (tokens, contraseñas) en los logs. La documentación debe especificar el formato y las exclusiones.

### Qué desarrollar

- En la **API** (M1) y **Auth** (M2): configurar logger (pino, winston u otro) con formato JSON (serializers que produzcan JSON). En middleware, generar o propagar **correlation_id** (header X-Correlation-ID o UUID por request) y adjuntarlo a cada log. Incluir en cada log: level, message, timestamp, correlation_id, opcionalmente route, statusCode, duration. No loguear body con passwords ni tokens completos.
- En las **Lambdas**: usar logging estándar que salga en JSON (estructura de log con level, message, timestamp, request_id de Lambda, opcionalmente event_id o report_id del mensaje). No loguear payloads completos que puedan contener datos sensibles; solo IDs y metadatos necesarios para debug.
- Documentar en M15 (o en cada repo): formato de log (ejemplo de línea JSON), campos estándar (level, message, timestamp, correlation_id/request_id), y **lista de exclusiones** (no loguear: password, authorization header, tokens, PII como email completo si hay normativa).

### Tests

- **Revisión de código**: comprobar que el logger en API y Auth está configurado para JSON y que en las rutas de login/auth no se imprime el body completo ni el token. Opcional: test que capture stdout de la aplicación y verifique que una línea de log es JSON válido y contiene level y timestamp.
- **Muestra de logs**: en entorno de desarrollo, realizar una petición y comprobar que en CloudWatch (o en consola) aparece una línea JSON con correlation_id y sin datos sensibles.

### Criterios de verificación (entregable completo)

1. El formato de logs es JSON y los campos mínimos (level, message, timestamp y correlation_id cuando aplique) están presentes.
2. La documentación describe el formato y la lista de exclusiones (PII, secretos); una revisión confirma que no se loguean tokens ni contraseñas.

---

## M15.5 — Documentación políticas retención y qué no loguear

### Descripción

Debe existir un **documento** (en M15 o en doc de observabilidad) que defina la **política de retención** de logs por tipo (ej. 30 días para API, 90 para Lambdas de datos, 1 año para auditoría) y una **lista explícita** de qué **no** debe loguearse nunca: tokens, contraseñas, PII (emails, nombres completos si hay RGPD), datos de tarjetas, etc. Así se cumple con buenas prácticas y con requisitos de privacidad y seguridad.

### Qué desarrollar

- Redactar sección **Retención** en docs/modulos/M15-observability-audit.md (o en docs/observability.md): por cada log group o tipo de servicio, indicar retention_in_days y el motivo (coste, cumplimiento, auditoría).
- Redactar sección **Qué no loguear**: lista de datos prohibidos (passwords, authorization headers, refresh_token, email completo en logs de error si identifica persona, etc.); referencia a RGPD o normativa aplicable si existe. Incluir que los desarrolladores deben revisar nuevos logs antes de producción.
- Enlazar este documento desde el README de observabilidad o desde el plan de desarrollo (M15).

### Tests

- No hay tests automatizados. **Revisión**: el documento existe, la retención por tipo está indicada y la lista de exclusiones es clara y accesible para el equipo.

### Criterios de verificación (entregable completo)

1. La política de retención por tipo de log está documentada.
2. La lista de datos que no deben loguearse (PII, tokens, etc.) está publicada y es fácil de encontrar.

---

## M15.6 — (Opcional) Dashboard unificado

### Descripción

Un **dashboard** (CloudWatch Dashboard o Grafana) que muestre en una sola vista métricas clave: salud de la API (latencia, errores), estado de las colas SQS (mensajes visibles, edad del mensaje más antiguo), invocaciones y errores de Lambdas, y opcionalmente costes o uso. Facilita la operación y la respuesta a incidentes.

### Qué desarrollar

- Crear **CloudWatch Dashboard** (en IaC o manualmente) con widgets: gráfico de latencia p99 de la API, gráfico de Invocations y Errors por Lambda, gráfico de ApproximateNumberOfMessagesVisible por cola, contador de mensajes en DLQs. Añadir los widgets necesarios según las métricas que se publiquen (custom metrics de la API si existen).
- Opcional: configurar **Grafana** con datasource de CloudWatch y replicar o ampliar el dashboard; documentar cómo acceder y qué significa cada panel.
- Documentar en M15 la URL o la forma de acceder al dashboard y una breve guía de interpretación (qué umbrales son normales, cuándo actuar).

### Tests

- **Revisión**: el dashboard existe y muestra al menos las métricas de API, colas y Lambdas principales. Opcional: test de smoke que compruebe que las métricas usadas en el dashboard existen en CloudWatch (list_metrics o get_metric_data).

### Criterios de verificación (entregable completo)

1. El dashboard está creado y accesible.
2. Las métricas clave (API, colas, Lambdas) son visibles y la documentación indica cómo interpretarlas.
