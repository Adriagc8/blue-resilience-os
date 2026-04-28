# M13. Reporting & Evidence Packs

## Resumen

Genera **reportes** y **bundles auditable/finance-ready** para gobiernos e inversores: estado nacional/regional, before/after por campaña, trazabilidad por intervención. Los evidence packs incluyen referencias a datasets usados (S3), outputs (tablas/mapas), hashes y versiones de modelos, y referencias ONDA cuando aplique. Flujo: API solicita → job a SQS → Lambda genera → resultado en S3 → API ofrece descarga (URL firmada).

## Alcance

- **Reportes**: estado nacional/regional; before/after por campaña; trazabilidad por intervención.
- **Evidence pack**: conjunto que incluye datasets usados (refs S3), outputs (tablas, mapas), hashes y versiones de modelos, referencias ONDA (si aplica).
- **Flujo asíncrono**: la API no genera en línea; publica job a SQS; una Lambda (o job) genera el reporte/pack y lo escribe en S3 (evidence/exports); la API permite listar reportes y ofrecer descarga vía URL firmada o stream.

## Organización del proyecto

Puede vivir en `workers/reporting/` o repo `blue-resilience-reporting`.

```
workers/
├── reporting/
│   ├── src/
│   │   ├── handler.py           # Consume SQS report-jobs
│   │   ├── report_types/
│   │   │   ├── national_regional.py
│   │   │   ├── campaign_before_after.py
│   │   │   └── intervention_traceability.py
│   │   ├── evidence_pack.py    # Construir pack: refs S3, hashes, versiones
│   │   ├── writers/
│   │   │   ├── s3_evidence.py    # evidence/ y exports/
│   │   │   └── metadata_db.py   # Índice de reportes en RDS/PostGIS
│   │   └── templates/           # Plantillas de reporte (PDF, etc.) si aplica
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml
└── ...
```

La API (M1) tiene rutas: solicitar generación (POST → publica a SQS), listar reportes (GET → lee de BD o de índice S3), descargar (GET → URL firmada a S3 exports/evidence).

## Stack técnico

- **Runtime**: AWS Lambda Python para generación; si el reporte es muy pesado (muchas páginas, muchos datos), considerar job en ECS o Step Functions.
- **Almacenamiento**: S3 evidence/ y exports/ (M5); PostGIS/RDS para índice y metadatos de reportes (id, tenant, tipo, estado, ruta S3, fecha).
- **Formato**: PDF, Excel o bundles ZIP con datos + manifest (hashes, versiones) según estándar acordado para evidencia auditable.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Report types** | Lógica por tipo: nacional/regional (agregados por región), before/after (comparativa por campaña), trazabilidad por intervención (datos y evidencias por intervención). |
| **Evidence pack builder** | Recopilar referencias a datasets (rutas S3), outputs (tablas, mapas), calcular hashes de archivos y versiones de modelos usados; generar manifest (JSON o similar) y opcionalmente referencias ONDA. |
| **S3 writer** | Escribir en evidence/ (packs completos) y en exports/ (copias para descarga con TTL); nombres deterministas o por report_id/request_id. |
| **Metadata/Index** | Guardar en BD: report_id, tenant, tipo, estado (pending/completed/failed), ruta S3, fecha, parámetros; la API consulta para listar y ofrecer descarga. |
| **Job consumer** | Leer mensajes de SQS (report-jobs), generar reporte y pack, escribir en S3 y actualizar estado en BD; opcionalmente publicar a cola notary (M14). |

## Desarrollo

### Flujo de trabajo

1. Usuario solicita reporte desde la API (tipo, parámetros: región, campaña, fechas); la API crea registro en BD (pending), publica mensaje a SQS report-jobs y devuelve report_id.
2. Lambda (o job) consume el mensaje; lee parámetros y datos desde PostGIS/S3 según el tipo de reporte; genera documentos y evidence pack (datasets usados, hashes, versiones de modelos).
3. Escribe en S3 evidence/ y exports/; actualiza registro en BD (completed, ruta S3).
4. Usuario lista reportes (API lee BD) y solicita descarga; API genera URL firmada a S3 exports/ o evidence/ y la devuelve.
5. Opcional: al completar, publicar mensaje a notary-jobs (M14) para registrar el evidence pack en ONDA.

### Puntos de extensión

- Nuevo tipo de reporte: nuevo módulo en report_types/, parámetros en el job y en la API; documentar en evidence pack el tipo y versión.
- Plantillas: si los reportes son PDF/HTML, mantener plantillas versionadas y referenciarlas en el pack.

## Inputs y outputs

- **Input**: mensajes SQS con report_id, tipo de reporte, parámetros (tenant, región, campaña, fechas); datos leídos desde PostGIS (M6, M12) y S3 (M5).
- **Output**: archivos en S3 evidence/ y exports/ (reporte + manifest con hashes y versiones); actualización de metadatos en BD; opcional mensaje a M14 para notarización.

## Consideraciones

- **Auditoría**: hashes y versiones de modelos en el pack permiten reproducibilidad y cumplimiento; alinear con requisitos de financiadores y ONDA (M14).
- **Rendimiento**: generación puede ser lenta; siempre asíncrona; timeouts y límites de tamaño según tipo de reporte.
- **Seguridad**: URLs firmadas con expiración corta; acceso a evidence/exports restringido por IAM y por tenant en la API.

## Referencias cruzadas

- [M1. API Service](M01-api-service.md): solicita generación, lista reportes, ofrece descarga.
- [M5. Raw Data Lake](M05-raw-data-lake.md): estructura evidence/ y exports/.
- [M12. Operations Module](M12-operations-module.md): datos de campañas e intervenciones para reportes.
- [M14. ONDA / Notary Connector](M14-onda-notary-connector.md): notarización del evidence pack tras generación.
- [M15. Observability & Audit](M15-observability-audit.md): logs y métricas de jobs de reporting.
