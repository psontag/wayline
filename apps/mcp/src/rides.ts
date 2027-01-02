import {
  decodeLine,
  encodeLine,
  type Leg,
  type LonLat,
  routePoints,
  statsFromLegs,
} from "@wayline/domain";
import { riddenTwice } from "@wayline/trips";

/** What a km ridden twice costs on top of its length. */
const TWICE_COST = 1;

const line = (legs: Leg[]): LonLat[] =>
  legs.flatMap((leg) => decodeLine(leg.geometry));
const km = (legs: Leg[]) =>
  legs.reduce((sum, leg) => sum + leg.distance, 0) / 1000;

/** One leg for the whole way. */
export function joinLegs(legs: Leg[]): Leg {
  const [first] = legs;
  const last = legs.at(-1);
  if (!first || !last) throw new Error("A way without legs");
  const points = routePoints(legs);
  return {
    ...first,
    ...statsFromLegs(legs),
    to: last.to,
    geometry: encodeLine(points.map((p) => p.coord)),
    elevation: points.map((p) => p.ele),
  };
}

export type Ride = {
  out: Leg[];
  back: Leg[];
  /** Km on roads the ride was on before. */
  twiceKm: number;
};

/**
 * Pairs ways out with ways back: short ones that don't ride the same road
 * twice. Each way is used once, so the rides differ.
 */
export function pairRides(outs: Leg[][], backs: Leg[][], max: number): Ride[] {
  const pairs = outs
    .flatMap((out) =>
      backs.map((back) => {
        const twiceKm = riddenTwice([...line(out), ...line(back)]);
        const cost = km(out) + km(back) + TWICE_COST * twiceKm;
        return { out, back, twiceKm, cost };
      }),
    )
    .sort((a, b) => a.cost - b.cost);
  const rides: Ride[] = [];
  for (const { out, back, twiceKm } of pairs) {
    if (rides.length === max) break;
    if (rides.some((r) => r.out === out || r.back === back)) continue;
    rides.push({ out, back, twiceKm });
  }
  return rides;
}
