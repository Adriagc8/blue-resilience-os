/**
 * Payload when an intervention is created (ops)
 */
export interface InterventionCreatedPayloadV1 {
  /**
   * Unique intervention identifier
   */
  intervention_id: string;
  /**
   * Parent campaign identifier
   */
  campaign_id: string;
  /**
   * H3 cell identifiers affected
   */
  h3_ids: string[];
  /**
   * Intervention type
   */
  type: string;
  /**
   * Current status
   */
  status: string;
  /**
   * Tenant identifier
   */
  tenant_id: string;
  /**
   * When the intervention was created
   */
  timestamp: string;
  /**
   * Optional provider identifier
   */
  provider_id?: string;
  /**
   * Optional additional metadata
   */
  metadata?: {
    [k: string]: unknown;
  };
}
