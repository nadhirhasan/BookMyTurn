import type { SalonPoint } from '@customer/lib/salon-location';
export type { SalonPoint };

/** Where the map opens when there is no pin and no device location yet (Colombo). Never saved by itself. */
export const DEFAULT_CENTER: SalonPoint = { latitude: 6.9271, longitude: 79.8612 };

export type PinMapProps = {
  /** Where the map starts. */
  start: SalonPoint;
  /** Move the map here (a new object each time). */
  focus: SalonPoint | null;
  /** The point under the centre pin, after the map stops moving. */
  onCenter: (p: SalonPoint) => void;
};
