import {
  decodeLine,
  distanceKm,
  encodeLine,
  type Leg,
  type LonLat,
} from "@wayline/domain";

/** At least this share of a cut must be the same road there and back. */
const SAME_ROAD = 0.6;
/** Longest way to a dead end. */
const MAX_KM = 12;

/** A point of the stage. leg: index of its leg. km: from the stage start. */
type Point = {
  coord: LonLat;
  key: string;
  ele: number;
  leg: number;
  km: number;
};

/**
 * Cuts dead ends out of the legs of one stage: parts that ride to a waypoint
 * and back on the same road. They come up when the router takes another road
 * than the graph path and has to turn off to a waypoint. Stage ends stay.
 */
export function cutSpurs(legs: Leg[]): Leg[] {
  let points = legs.flatMap(pointsOf);
  addKm(points);
  const count = points.length;
  for (let leg = 1; leg < legs.length; leg++) {
    // A cut can leave a shorter dead end behind, so look again.
    for (;;) {
      const tip = points.findIndex((p) => p.leg >= leg);
      const spur = tip > 0 ? findSpur(points, tip) : undefined;
      if (!spur) break;
      points = [...points.slice(0, spur.from + 1), ...points.slice(spur.to)];
      addKm(points);
    }
  }
  if (points.length === count) return legs;
  const kept = legs.flatMap((leg, i) =>
    part(
      leg,
      points.filter((p) => p.leg === i),
    ),
  );
  return kept.length ? kept : legs;
}

/**
 * The longest dead end around a tip: two points at the same spot with mostly
 * the same road between them, there and back.
 */
function findSpur(
  points: Point[],
  tip: number,
): { from: number; to: number } | undefined {
  const tipKm = points[tip]?.km ?? 0;
  const after = new Map<string, number>();
  for (let i = tip; i < points.length; i++) {
    const p = points[i];
    if (!p || p.km - tipKm > MAX_KM) break;
    after.set(p.key, i);
  }
  let found: { from: number; to: number } | undefined;
  let same = 0;
  for (let i = tip - 1; i >= 0; i--) {
    const p = points[i];
    if (!p || tipKm - p.km > MAX_KM) break;
    const to = after.get(p.key);
    if (to === undefined) continue;
    const next = points[i + 1];
    const back = next && after.get(next.key);
    if (next && back !== undefined && Math.abs(to - back) === 1) {
      same += next.km - p.km;
    }
    const km = (points[to]?.km ?? 0) - p.km;
    if (km > 0 && 2 * same >= SAME_ROAD * km) found = { from: i, to };
  }
  return found;
}

function pointsOf(leg: Leg, index: number): Point[] {
  return decodeLine(leg.geometry).map((coord, i) => ({
    coord,
    key: coord.join(),
    ele: leg.elevation[i] ?? 0,
    leg: index,
    km: 0,
  }));
}

function addKm(points: Point[]) {
  let km = 0;
  for (const [i, p] of points.entries()) {
    const prev = points[i - 1];
    if (prev) km += distanceKm(prev.coord, p.coord);
    p.km = km;
  }
}

/** A leg with only the given points. None if nothing of it is left. */
function part(leg: Leg, points: Point[]): Leg[] {
  const coords = decodeLine(leg.geometry);
  if (points.length === coords.length) return [leg];
  const [first, last] = [points[0], points.at(-1)];
  const km = first && last ? last.km - first.km : 0;
  if (!first || !last || km <= 0) return [];
  const all = lengthKm(coords);
  const elevation = points.map((p) => p.ele);
  const before = climb(leg.elevation);
  const now = climb(elevation);
  return [
    {
      ...leg,
      from: first.coord,
      to: last.coord,
      geometry: encodeLine(points.map((p) => p.coord)),
      elevation,
      distance: (leg.distance * km) / all,
      ascent: before.up ? (leg.ascent * now.up) / before.up : 0,
      descent: before.down ? (leg.descent * now.down) / before.down : 0,
    },
  ];
}

function lengthKm(coords: LonLat[]): number {
  return coords.reduce((km, c, i) => km + distanceKm(coords[i - 1] ?? c, c), 0);
}

function climb(elevation: number[]): { up: number; down: number } {
  let up = 0;
  let down = 0;
  for (const [i, e] of elevation.entries()) {
    const d = e - (elevation[i - 1] ?? e);
    if (d > 0) up += d;
    else down -= d;
  }
  return { up, down };
}
