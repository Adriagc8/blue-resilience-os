/**
 * Federated/ODIS-like dataset ingestion event
 */
export interface PmdsDatasetIngestedPayloadV1 {
  /**
   * Unique identifier of the ingested dataset
   */
  dataset_id: string;
  /**
   * URI or reference to the source dataset
   */
  source_uri: string;
  /**
   * When the dataset was ingested
   */
  ingestion_timestamp: string;
  /**
   * Summary stats: record counts, bbox, etc.
   */
  summary: {
    record_count?: number;
    /**
     * Optional [min_lon, min_lat, max_lon, max_lat]
     *
     * @minItems 4
     * @maxItems 4
     */
    bbox?: [number, number, number, number];
  };
}
