# Compatibility policy and process for new versions (M4)

This document describes the **backward compatibility policy** for event payload schemas and the **process** for introducing a new version (e.g. v2) of an event type.

## Compatibility policy

We follow a **backward-compatible** policy:

- **Allowed in a new minor/patch version (e.g. v1 → v2 as additive):**
  - Adding new **optional** properties to the payload.
  - Adding new enum values to a string field (if consumers are expected to ignore unknown values).
- **Not allowed without a new major/breaking version:**
  - **Removing** a previously required or optional property.
  - **Changing** the type of an existing property (e.g. string → number).
  - **Making** a previously optional property required.
  - Renaming properties.

So when creating `v2.json` for an event type, the new schema must not remove or change the meaning of existing fields; it may only add optional fields or new allowed values where safe.

## Process for adding a new version (v2) of an event

1. **Create the new schema file**  
   Add `schemas/events/<event_type>/v2.json` with the updated JSON Schema. New fields must be optional unless you are defining a new event variant and documenting a breaking change.

2. **Update CHANGELOG.md**  
   Add an entry with:
   - The event type and new version (e.g. `cleanup_logged v2`).
   - A short summary of what changed (e.g. “Added optional `photo_ref` and `device_id`”).

3. **M3 (Event Ingestion Gateway)**  
   - Support both `schema_version` values (e.g. `"1"` and `"2"`) for that `event_type`.
   - Load and use the correct schema (`events/<event_type>/v1.json` or `v2.json`) based on `schema_version` when validating the payload.
   - Reject unknown `schema_version` values (e.g. 400 with a clear message).

4. **Workers (M7, etc.)**  
   - When parsing messages, read `schema_version` from the envelope.
   - Use the appropriate parser or validation for that version (e.g. parse with v1 vs v2 payload shape).
   - During transition, support all supported versions; optionally deprecate older versions later with a communicated timeline.

5. **Optional: compatibility check in CI**  
   If you add a script that checks backward compatibility (e.g. “v2 must not remove required fields from v1”), run it in CI so that v2 cannot remove or change existing required fields.

## Summary

- **Policy:** Backward compatible; no removal or type changes of existing fields; new optional fields allowed.
- **Process:** Add `v2.json` → update CHANGELOG → M3 and workers use `schema_version` to select schema and parser.
