# M14. ONDA / Notary Connector

## Resumen

Conector que **registra la evidencia** de acciones y resultados en el sistema **ONDA/blockchain** (cuando exista). Crea “notary jobs” por evento de cleanup verificado, cierre de campaña o emisión de report/evidence pack; persiste onda_id, tx_hash, timestamp y evidence_hash para trazabilidad y cumplimiento.

## Alcance

- Crear **notary job** cuando ocurra: evento de cleanup verificado; cierre de campaña; emisión de report/evidence pack.
- **Persistir**: onda_id, tx_hash, timestamp, evidence_hash (y metadatos que requiera ONDA) en RDS para trazabilidad.
- Consumir cola SQS `notary-jobs`; enviar evidencia al sistema ONDA (API o blockchain); guardar la referencia devuelta.
- Si ONDA aún no existe, el módulo puede quedar preparado (esquema de BD, cola, Lambda) y activarse cuando el sistema externo esté disponible.

## Organización del proyecto

Puede vivir en `workers/notary/` o repo `blue-resilience-notary`.

```
workers/
├── notary/
│   ├── src/
│   │   ├── handler.py           # Consume SQS notary-jobs
│   │   ├── clients/
│   │   │   └── onda_client.py   # Llamadas a API ONDA o transacción blockchain
│   │   ├── evidence_hash.py    # Calcular hash del evidence pack
│   │   └── writers/
│   │       └── traceability_db.py  # Persistir onda_id, tx_hash, etc.
│   ├── config/
│   │   └── onda_config.py      # URLs, credenciales (secrets)
│   ├── tests/
│   ├── requirements.txt
│   └── template.yaml
└── ...
```

Tablas en RDS: notary_records (event_id o report_id, onda_id, tx_hash, timestamp, evidence_hash, tipo: cleanup|campaign|report).

## Stack técnico

- **Cola**: SQS `notary-jobs`; mensajes publicados por M7 (cleanup verificado), M12 (cierre campaña) o M13 (evidence pack generado).
- **Runtime**: Lambda Python que consume la cola, prepara payload, llama a ONDA y persiste resultado.
- **Persistencia**: RDS (tabla de trazabilidad); S3 para evidence si se envía el pack completo o solo su hash según contrato ONDA.

## Componentes

| Componente | Responsabilidad |
|------------|-----------------|
| **Job consumer** | Leer mensajes de notary-jobs (tipo: cleanup_verified, campaign_closed, report_emitted); extraer referencia a evidence (report_id, event_id, ruta S3). |
| **Evidence hasher** | Calcular hash (SHA-256 o el que requiera ONDA) del evidence pack o del payload que se notariza. |
| **ONDA client** | Llamar a la API ONDA o enviar transacción a blockchain; recibir onda_id, tx_hash, timestamp; manejar errores y reintentos. |
| **Traceability writer** | Guardar en RDS: onda_id, tx_hash, timestamp, evidence_hash, tipo de evento, referencia interna (report_id, campaign_id, event_id). |
| **Publishers (en otros módulos)** | M7, M12 o M13 publican a notary-jobs cuando se verifica un cleanup, se cierra una campaña o se genera un evidence pack. |

## Desarrollo

### Flujo de trabajo

1. Origen (M7, M12, M13) publica mensaje a notary-jobs con tipo y referencia (event_id, report_id, campaign_id, ruta S3 del pack si aplica).
2. Lambda consume el mensaje; opcionalmente lee el evidence pack desde S3 y calcula evidence_hash; prepara payload según contrato ONDA.
3. Llama a ONDA (API o blockchain); recibe onda_id, tx_hash, timestamp (o equivalente).
4. Persiste en RDS la trazabilidad (onda_id, tx_hash, timestamp, evidence_hash, referencia interna).
5. Si ONDA no está disponible: configurar reintentos y DLQ; guardar estado “pending” y reintentar en otro job o manualmente.

### Puntos de extensión

- Soporte para varios tipos de notarización (cleanup, campaign, report) con payloads distintos; documentar contrato con ONDA por tipo.
- Auditoría: exponer en API (M1) las referencias ONDA por campaña/report para que usuarios e inversores verifiquen.

## Inputs y outputs

- **Input**: mensajes SQS con tipo de notary job y referencia (event_id, report_id, campaign_id, ruta S3); opcional: contenido del pack para hashear.
- **Output**: filas en tabla de trazabilidad (onda_id, tx_hash, timestamp, evidence_hash); respuestas de ONDA almacenadas para auditoría.

## Consideraciones

- **Disponibilidad ONDA**: si el sistema externo no existe aún, diseñar con mocks o “dry run” y activar en producción cuando ONDA esté listo.
- **Seguridad**: credenciales y URLs de ONDA en secrets (Secrets Manager); no hardcodear.
- **Idempotencia**: el mismo report_id o event_id no debe notarizarse dos veces; comprobar en BD antes de llamar a ONDA o usar idempotency key.

## Referencias cruzadas

- [M5. Raw Data Lake](M05-raw-data-lake.md): evidence packs en S3.
- [M12. Operations Module](M12-operations-module.md): cierre de campaña dispara notary job.
- [M13. Reporting & Evidence Packs](M13-reporting-evidence-packs.md): emisión de evidence pack dispara notary job; contenido y hashes del pack.
