/**
 * Sensor readings: sensor_id, readings array, timestamp
 */
export interface IotSignalPayloadV1 {
  /**
   * Unique identifier of the sensor
   */
  sensor_id: string;
  /**
   * @minItems 1
   */
  readings: [
    {
      /**
       * Reading type (e.g. temperature, ph)
       */
      type: string;
      /**
       * Numeric value
       */
      value: number;
      /**
       * Unit of measure
       */
      unit?: string;
    },
    ...{
      /**
       * Reading type (e.g. temperature, ph)
       */
      type: string;
      /**
       * Numeric value
       */
      value: number;
      /**
       * Unit of measure
       */
      unit?: string;
    }[]
  ];
  /**
   * When the readings were taken
   */
  timestamp: string;
  location?: {
    lat: number;
    lon: number;
  };
}
