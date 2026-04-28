/**
 * Standard envelope wrapping every message (M3 → SQS → workers)
 */
export interface EventEnvelope {
  /**
   * Unique identifier for the event
   */
  event_id: string;
  /**
   * Type of event; payload is validated against events/<event_type>/v<schema_version>.json
   */
  event_type:
    | "cleanup_logged"
    | "iot_signal"
    | "lab_result"
    | "pmds_dataset_ingested"
    | "intervention_created"
    | "intervention_updated";
  /**
   * Origin of the event (app, sensor, lab, api, etc.)
   */
  source: string;
  /**
   * ISO 8601 date-time
   */
  timestamp: string;
  /**
   * Version of the payload schema (e.g. "1", "2")
   */
  schema_version: string;
  /**
   * Event-specific payload; validated against events/<event_type>/v<schema_version>.json
   */
  payload: {
    [k: string]: unknown;
  };
}
