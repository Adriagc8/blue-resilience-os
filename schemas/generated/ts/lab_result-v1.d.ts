/**
 * Lab analysis result: sample_id, lab_id, analysis_type, results
 */
export interface LabResultPayloadV1 {
  /**
   * Unique identifier of the sample
   */
  sample_id: string;
  /**
   * Identifier of the lab
   */
  lab_id: string;
  /**
   * Type of analysis performed
   */
  analysis_type: string;
  /**
   * Key-value map of result parameters
   */
  results: {
    [k: string]: number;
  };
  /**
   * When the analysis was completed
   */
  timestamp: string;
  location?: {
    lat: number;
    lon: number;
  };
  /**
   * Optional additional metadata
   */
  metadata?: {
    [k: string]: unknown;
  };
}
