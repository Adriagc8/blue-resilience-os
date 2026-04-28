# M5. Raw Data Lake (S3)

## Resumen

Capa de **almacenamiento inmutable** donde se guarda todo lo que entra al sistema (eventos en bruto) y todo lo que se usa como evidencia (packs de auditoría, exports). S3 se organiza en prefijos claros: raw, curated, evidence y exports, con políticas de ciclo de vida para control de costes y cumplimiento.

## Alcance

- **raw/**: eventos tal cual llegaron (inmutables; append-only o nuevos objetos).
- **curated/**: datos normalizados y enriquecidos por ETL (M7).
- **evidence/**: packs para auditoría (datasets, hashes, versiones de modelos).
- **exports/**: archivos generados para descarga por el cliente (reportes, evidence packs descargables).
- Cifrado (KMS) y lifecycle policies para transiciones o expiración según normativa y coste.

## Organización del proyecto

Este módulo es principalmente **infraestructura** (IaC). La definición de buckets y políticas puede vivir en:

- Repositorio de infraestructura (Terraform, CloudFormation, CDK) o en el mismo monorepo bajo `infra/`.

Estructura sugerida:

```
infra/   (o repo blue-resilience-infra)
├── s3/
│   ├── buckets.tf          # Definición bucket(s), versionado, cifrado
│   ├── lifecycle.tf        # Reglas por prefijo (raw, curated, evidence, exports)
│   └── policies.tf         # IAM / bucket policies para Lambdas y API
├── docs/
│   └── data-lake.md        # Este documento o enlace a docs/modulos/M05
└── ...
```

Convención de rutas dentro del bucket (ejemplo):

```
s3://blue-resilience-datalake/
├── raw/
│   ├── events/
│   │   └── {year}/{month}/{day}/{event_type}/{event_id}.json
│   └── ...
├── curated/
│   └── {domain}/{year}/{month}/{day}/...
├── evidence/
│   └── {tenant_id}/{report_id}/...
└── exports/
    └── {tenant_id}/{request_id}/...
```

La documentación de rutas exactas y convenciones de nombres debe mantenerse en este doc o en un README junto a la IaC.

## Stack técnico

- **Almacenamiento**: Amazon S3 (o compatible S3).
- **Cifrado**: AWS KMS (SSE-KMS) para datos en reposo si se requiere.
- **Versionado**: opcional en buckets para raw/evidence para no sobrescribir; desactivar en exports si solo se sirven archivos temporales.
- **Lifecycle**: políticas para mover a Glacier o eliminar según retención (p. ej. exports tras N días).

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Prefijo raw/** | Escritura por ingest/workers que persisten el evento original; solo append o nuevos objetos; nunca sobrescritura. |
| **Prefijo curated/** | Escritura por ETL workers (M7); datos normalizados y enriquecidos por evento o por lote. |
| **Prefijo evidence/** | Escritura por workers de reporting (M13); packs con referencias a datasets, hashes, versiones; puede ser entrada para M14 (notaría). |
| **Prefijo exports/** | Salida de reportes y evidence packs para descarga; URLs firmadas generadas por la API (M1); pueden tener TTL y lifecycle de limpieza. |
| **Cifrado y políticas** | KMS para cifrado; bucket policies e IAM para que solo los roles de Lambdas/API accedan a los prefijos que correspondan. |

## Desarrollo

### Responsabilidad por capa

- **Ingest worker** (o el primer worker que recibe desde SQS): escribe en `raw/` el payload del evento (envelope o payload crudo) con una ruta determinística (event_id, fecha, tipo).
- **ETL workers (M7)**: leen desde raw (o desde el evento ya en cola) y escriben en `curated/` y en PostGIS; no modifican raw.
- **Report/evidence workers (M13)**: generan evidence packs y los escriben en `evidence/`; copias o enlaces para descarga en `exports/` si aplica.

### Lifecycle y costes

- Definir retención por prefijo: raw puede retenerse años; exports puede expirar en 7–30 días.
- Opcional: transición a Glacier para raw/curated antiguos si la normativa lo permite.
- Monitorear tamaño y coste por prefijo (métricas S3, Cost Explorer) para M15.

### Puntos de extensión

- Añadir nuevo tipo de dato en raw: extender convención de rutas y documentar; los workers que lean raw deben conocer la estructura.
- Añadir prefijo nuevo (p. ej. `archive/`): definir en IaC y en este doc; actualizar políticas IAM.

## Inputs y outputs

- **Input**: escrituras desde workers (raw desde ingest; curated desde M7; evidence/exports desde M13).
- **Output**: objetos S3 que otros componentes leen (ETL lee raw; API sirve URLs firmadas para evidence/exports). No hay “API” del data lake; la interacción es vía SDK S3 y políticas IAM.

## Consideraciones

- **Inmutabilidad**: raw no se edita ni se borra (salvo políticas de retención o cumplimiento); cualquier corrección se modela como nuevo evento o versión.
- **Auditoría**: evidence y hashes permiten demostrar qué datos se usaron en un reporte; alinear con M13 y M14.
- **Costes**: lifecycle y clases de almacenamiento (Standard, Glacier) según uso y normativa.
- **Seguridad**: acceso solo mediante roles de servicio (Lambdas, API); sin acceso público; logs de acceso (S3 Access Logs) para auditoría si se requiere.

## Referencias cruzadas

- [M0. Principios del sistema](M00-principios-sistema.md): separación raw / operational / evidence.
- [M3. Event Ingestion Gateway](M03-event-ingestion-gateway.md): eventos que acaban persistiéndose en raw.
- [M7. ETL / Normalization Workers](M07-etl-normalization-workers.md): leen raw (o evento) y escriben curated.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): escriben evidence y exports.
- [M14. ONDA / Notary Connector](M14-onda-notary-connector.md): puede referenciar objetos en evidence.
