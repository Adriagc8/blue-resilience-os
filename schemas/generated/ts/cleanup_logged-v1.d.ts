/**
 * App-reported cleanup event: coordinates, date, weight, material type
 */
export interface CleanupLoggedPayloadV1 {
  /**
   * When the cleanup was observed
   */
  observation_date: string;
  location: {
    lat: number;
    lon: number;
  };
  /**
   * Weight of collected material in kg
   */
  weight_kg: number;
  /**
   * Type of material (e.g. plastic, metal, organic)
   */
  material_type: string;
  /**
   * Optional user identifier
   */
  user_id?: string;
  /**
   * Optional device identifier
   */
  device_id?: string;
  /**
   * Optional reference to photo/evidence
   */
  photo_ref?: string;
}
