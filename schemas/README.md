# Blue Resilience — Data Contracts & Schemas (M4)

This folder contains the **formal data contracts** for all event payloads in the system. Schemas are the single source of truth for validation in M3 (Event Ingestion Gateway) and in workers (M7, etc.). CI ensures that invalid or incompatible schemas cannot be merged.

## Structure

```
schemas/
├── README.md           # This file
├── CHANGELOG.md        # Version history and compatibility notes
├── COMPATIBILITY.md    # Compatibility policy and process for v2
├── envelope.json       # Standard envelope wrapping every message
├── common.json         # Shared definitions (geolocation, etc.) for $ref
├── events/             # One directory per event type
│   ├── cleanup_logged/
│   │   └── v1.json
│   ├── iot_signal/
│   │   └── v1.json
│   ├── lab_result/
│   │   └── v1.json
│   ├── pmds_dataset_ingested/
│   │   └── v1.json
│   ├── intervention_created/
│   │   └── v1.json
│   └── intervention_updated/
│       └── v1.json
├── examples/           # Valid sample payloads and full envelopes
├── scripts/            # Validation and code generation
└── package.json        # Dependencies for validation (ajv) and scripts
```

- **events/**: One directory per event type; inside each, one JSON Schema file per version (v1.json, v2.json, …).
- **envelope.json**: Schema for the common envelope (event_id, event_type, source, timestamp, schema_version, payload).
- **Payload validation**: The `payload` field in the envelope is **not** validated by envelope.json itself. M3 and workers must validate it separately against the schema for the given `event_type` and `schema_version`, i.e. `events/<event_type>/v<schema_version>.json`.

## Adding a new event type

1. Create `events/<event_type>/v1.json` with a valid JSON Schema (draft-07 or 2020-12).
2. Add a payload example in `examples/<event_type>-v1.json`.
3. Update `envelope.json` if you use an enum for `event_type`: add the new type to the enum.
4. Update `CHANGELOG.md` with the new type and version.
5. Run `npm run validate-schemas` and ensure CI passes.

## Adding a new version (v2) of an existing event

See [COMPATIBILITY.md](COMPATIBILITY.md) for the compatibility policy and the step-by-step process (create v2.json, update CHANGELOG, how M3 and workers handle schema_version).

## Local validation

From the `schemas/` directory:

```bash
npm install
npm run validate-schemas
```

This validates all JSON files under `events/` and `envelope.json` (and `common.json` if present) as valid JSON and valid JSON Schema.

## Usage in M3 and M7

- **M3 (Event Ingestion Gateway)**: Validate incoming request body against the envelope schema, then validate `payload` against `events/<event_type>/v<schema_version>.json`. Reject with 400 if validation fails.
- **M7 (ETL workers)**: Optionally validate again on consumption; use generated TypeScript types or Python models (see below) for type-safe parsing.

## Generating TypeScript types (M4.6)

From the `schemas/` directory:

```bash
npm run generate-types
```

This generates TypeScript declaration files in `schemas/generated/ts/` (envelope and one file per event payload v1). Consuming projects (e.g. API, M3) can:

- **Path reference**: Point TypeScript to `"schemas/generated/ts"` or copy the output into their repo.
- **Monorepo**: Use a workspace dependency on `@blue-resilience/schemas` and import from the generated path.

Python models can be generated separately (e.g. with `datamodel-code-generator`) from the same JSON Schema files if needed for workers.

## References

- [M04 Data Contracts & Schemas](../../docs/modulos/M04-data-contracts-schemas.md)
- [M04 Entregables](../../docs/plan-desarrollo/entregables/M04-entregables.md)
