import { bearing, distanceKm, type LonLat } from "@wayline/domain";

/** Clockwise from north. */
export const directions = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export type Direction = (typeof directions)[number];

const STEP = 360 / directions.length;

/** A point closer to the start than this says nothing about a direction. */
const MIN_KM = 1;

/** Degrees, 0 = north. */
export function headingOf(direction: Direction): number {
  return directions.indexOf(direction) * STEP;
}

/** The direction of a point, seen from the start. */
export function directionTo(
  start: LonLat,
  point: LonLat,
): Direction | undefined {
  if (distanceKm(start, point) < MIN_KM) return undefined;
  const step = Math.round(bearing(start, point) / STEP) % directions.length;
  return directions[step];
}
