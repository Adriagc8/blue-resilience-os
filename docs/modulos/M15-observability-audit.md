# M15. Observability & Audit

## Resumen

Módulo transversal de **monitoreo y auditoría** operacional y de cumplimiento. Cubre logs (API, auth, Lambdas, DLQs), métricas (lag en colas, tasa de fallos, latencia API, costes por pipeline) y uso de CloudWatch y CloudTrail; opcionalmente dashboards internos (p. ej. Grafana) para visión unificada.

## Alcance

- **Logs**: API (M1), Auth (M2), Lambdas (por job/función), DLQs (alertas cuando lleguen mensajes).
- **Métricas**: lag en colas SQS, tasa de fallos por Lambda/pipeline, latencia API por endpoint, costes aproximados por pipeline (opcional).
- **Auditoría**: CloudTrail para cambios de infraestructura; logs de acceso y cambios de permisos en Auth; trazabilidad de eventos y evidence (M14, M13).
- **Alertas**: umbrales para lag, errores, latencia y notificaciones (SNS, PagerDuty, etc.) según SLA.

## Organización del proyecto

La observabilidad suele implementarse en **infraestructura como código** (Terraform, CDK, CloudFormation) y en **configuración de aplicación** (logging, métricas custom). No hay un único repo “M15”; cada servicio y cada Lambda incluye logging y métricas, y la infra centraliza dashboards y alarmas.

Estructura sugerida:

```
infra/
├── observability/
│   ├── cloudwatch/
│   │   ├── log_groups.tf       # Retención, suscripciones
│   │   ├── metrics_alarms.tf   # Alarmas por cola, Lambda, API
│   │   └── dashboards.tf       # Dashboard resumen (opcional)
│   ├── cloudtrail.tf          # Auditoría infra
│   └── sns_alerts.tf          # Topic para notificaciones
└── ...
```

Cada aplicación (API, Auth, workers) debe:
- Escribir logs estructurados (JSON) con correlation_id, tenant_id (si aplica), nivel y mensaje.
- Emitir métricas custom si hace falta (contadores de jobs, duración, errores por tipo).
- No almacenar datos sensibles en logs (enmascarar tokens, PII).

## Stack técnico

- **Logs**: CloudWatch Logs (log groups por servicio/Lambda); retención configurable; opcional export a S3 o a sistema externo para análisis largo plazo.
- **Métricas**: CloudWatch Metrics (nativas: SQS ApproximateNumberOfMessagesVisible, Lambda Invocations/Errors/Duration; custom: latencia API, jobs procesados por tipo).
- **Alarmas**: CloudWatch Alarms sobre métricas (lag > N, error rate > X%, latencia p99 > Y); acciones SNS para notificar.
- **Auditoría**: CloudTrail para cambios en recursos AWS; logs de aplicación para auditoría de negocio (quién hizo qué, cuándo).
- **Opcional**: Grafana (o similar) con datos de CloudWatch para dashboards unificados; Prometheus + sidecar si se adopta stack alternativo.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Log groups** | Un log group por servicio (api, auth) y por Lambda o grupo de Lambdas; formato estructurado; retención según normativa (30–90 días o más). |
| **DLQ alerting** | Cuando un mensaje llega a una DLQ, alarma CloudWatch (métrica o filter en log) y notificación para revisión; evitar acumulación silenciosa. |
| **Métricas API** | Latencia por ruta (p50, p95, p99), códigos de estado (4xx, 5xx), tasa de requests; opcional: métricas por tenant. |
| **Métricas Lambdas** | Invocations, Errors, Duration, Throttles; custom: eventos procesados por tipo, fallos por schema. |
| **Métricas colas** | ApproximateNumberOfMessagesVisible (lag), NumberOfMessagesSent/Received; alarmas cuando el lag supere umbral. |
| **CloudTrail** | Habilitado para cuenta/cuentas; logs de cambios en IAM, S3, Lambda, SQS, etc. para auditoría de infra. |
| **Dashboards** | Vista unificada: salud API, colas, Lambdas, tasa de errores; opcional Grafana con datasource CloudWatch. |

## Desarrollo

### Prácticas por servicio

- **API (M1)**: middleware de logging (request_id, tenant_id, ruta, status, duration); métricas por endpoint; no loguear body con tokens o PII.
- **Auth (M2)**: log de intentos de login (éxito/fallo sin password); cambios de permisos y altas/bajas; auditoría para compliance.
- **Lambdas**: log al inicio y fin de procesamiento (batch size, event_type); en error, log con contexto suficiente para debug; métricas custom si aportan (ej. eventos procesados por tipo).
- **DLQ**: suscripción o Lambda que detecte mensajes en DLQ y dispare alarma o notificación; proceso de revisión documentado.

### Flujo de alertas

1. Métrica o log pattern supera umbral → CloudWatch Alarm en estado ALARM.
2. Alarm envía notificación a SNS topic → suscriptores (email, Slack, PagerDuty).
3. Runbook o documentación indica qué revisar (logs, DLQ, métricas) y acciones correctivas.

### Puntos de extensión

- **Costes**: tags por proyecto/módulo en recursos AWS; Cost Explorer o custom dashboard con coste aproximado por pipeline (SQS, Lambda, S3).
- **Trazabilidad end-to-end**: correlation_id propagado desde API hasta workers y logs; facilita seguir un request o un evento a través del sistema.

## Inputs y outputs

- **Input**: logs y métricas generados por cada aplicación y por AWS (CloudWatch nativo, CloudTrail); configuración de alarmas y dashboards.
- **Output**: log groups con logs; métricas en CloudWatch; alarmas y notificaciones; dashboards para operaciones y compliance; registros de auditoría (CloudTrail + logs de aplicación).

## Consideraciones

- **Retención**: definir política de retención de logs según normativa y coste; archivar a S3/Glacier si se necesitan más años.
- **PII y secretos**: no incluir en logs; enmascarar o omitir; cumplir RGPD/equivalent según jurisdicción.
- **Coste**: volumen de logs y métricas impacta en facturación; muestreo o agregación donde sea suficiente.
- **Compliance**: CloudTrail y logs de acceso/permisos son base para auditorías; documentar qué se retiene y dónde.

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): logging y métricas de latencia/errores.
- [M2. Auth Service](M02-auth-service.md): auditoría de accesos y cambios de permisos.
- [M3. Event Ingestion Gateway](M03-event-ingestion-gateway.md): logs de ingestion y fallos de validación.
- [M7. ETL / Normalization Workers](M07-etl-normalization-workers.md): logs por job y métricas de procesamiento.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): logs de generación de reportes y fallos.
