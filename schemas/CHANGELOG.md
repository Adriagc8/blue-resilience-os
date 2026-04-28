# Changelog — Data Contracts & Schemas

All notable changes to event schemas and the envelope are documented here.

## [Unreleased]

- Initial release of M4 schemas.

## v1 (initial)

### Envelope

- **envelope.json**: Standard envelope with `event_id`, `event_type`, `source`, `timestamp`, `schema_version`, `payload`.

### Event types (v1)

- **cleanup_logged**: App-reported cleanup events (coordinates, date, weight, material type, optional user/device/photo).
- **iot_signal**: Sensor readings (sensor_id, readings, timestamp, optional location).
- **lab_result**: Lab analysis results (sample_id, lab_id, analysis_type, results, timestamp, optional location/metadata).
- **pmds_dataset_ingested**: Federated/ODIS-like dataset ingestion (dataset_id, source_uri, ingestion_timestamp, summary).
- **intervention_created**: Fired when an intervention is created (intervention_id, campaign_id, h3_ids, type, status, tenant_id, timestamp).
- **intervention_updated**: Fired when an intervention is updated (same payload shape as intervention_created).

See [COMPATIBILITY.md](COMPATIBILITY.md) for rules when introducing v2 of any event type.
