import {
  decodeLine,
  distanceKm,
  type Leg,
  type LonLat,
  type Stage,
} from "@wayline/domain";
import { legPoints, type RouteFn } from "./edits";

/** Moves a point onto the route network, if it is close to it. */
export type SnapFn = (coord: LonLat) => Promise<LonLat>;

export type RouteTools = { route: RouteFn; snap: SnapFn };

/** Legs `from` up to `to` of a stage, routed again through a via point. */
export type Rerouted = {
  from: number;
  to: number;
  via: LonLat;
  legs: Leg[];
  /** Meters more that are ridden twice. */
  twice: number;
};

export type ThroughOptions = {
  /** Stops between two spots. The running routes stop on their own. */
  signal?: AbortSignal | undefined;
  /** Called with the way through the exact spot while others are tried. */
  onFirst?: ((first: Rerouted) => void) | undefined;
};

/** Joins this close to the edit may go, or further for a long drag. */
const REACH_KM = 3;
/** How far joins may go, per km the point is off the old route. */
const REACH_PER_KM = 2.5;
/** The via point may move this far to a road that is not ridden twice. */
const TOLERANCE_KM = [0.3, 0.6];
/** But not closer than this to the old route. */
const MIN_OFF_KM = 0.2;
const DIRECTIONS = 6;
/** What a km costs on top of its length. */
const TWICE_COST = 2;
const OFF_POINT_COST = 2;
/** Less than this ridden twice is no reason to move the via point. */
const TWICE_M = 100;
/** Two stretches this close are the same road. */
const SAME_ROAD_KM = 0.02;
/** Stretches this close along the route are not compared, e.g. in a bend. */
const NEXT_KM = 0.1;

const lineOf = (legs: Leg[]) => legs.flatMap((l) => decodeLine(l.geometry));

const lengthKm = (legs: Leg[]) =>
  legs.reduce((total, leg) => total + leg.distance, 0) / 1000;

/** Km of a line on roads it was on before. */
export function riddenTwice(line: LonLat[]): number {
  // Cells are larger than SAME_ROAD_KM up to 70° north.
  const key = (x: number, y: number) => `${x},${y}`;
  const cells = new Map<string, { middle: LonLat; km: number }[]>();
  let twice = 0;
  let km = 0;
  for (const [i, b] of line.entries()) {
    const a = line[i - 1];
    const length = a ? distanceKm(a, b) : 0;
    if (!a || !length) continue;
    km += length;
    const middle: LonLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const x = Math.round(middle[0] * 1800);
    const y = Math.round(middle[1] * 3000);
    const near = [-1, 0, 1].flatMap((dx) =>
      [-1, 0, 1].flatMap((dy) => cells.get(key(x + dx, y + dy)) ?? []),
    );
    if (
      near.some(
        (p) =>
          p.km < km - NEXT_KM && distanceKm(p.middle, middle) < SAME_ROAD_KM,
      )
    )
      twice += length;
    const cell = cells.get(key(x, y));
    if (cell) cell.push({ middle, km });
    else cells.set(key(x, y), [{ middle, km }]);
  }
  return twice;
}

/** Joins an edit may route from, up to the first one out of reach. */
function freeJoins(
  stage: Stage,
  start: number,
  step: 1 | -1,
  reach: number,
): number[] {
  const points = legPoints(stage);
  const joins = [start];
  let km = 0;
  for (let i = start; ; i += step) {
    const point = points[i];
    // Via points, the start and the stop stay.
    const fixed =
      !point ||
      i === 0 ||
      i === points.length - 1 ||
      stage.via.some((v) => distanceKm(v.coord, point) < 0.001);
    if (fixed || km >= reach) return joins;
    km += (stage.legs[step > 0 ? i : i - 1]?.distance ?? 0) / 1000;
    joins.push(i + step);
  }
}

/**
 * Routes the points `first` to `last` of a stage again through `at`.
 * Generated stages have a join every few km that is not a real stop, so
 * the ones near the edit may go. Takes the shortest way, where riding a
 * road twice counts extra. If a road is ridden twice then, the via point
 * may also move a little to a road beside it.
 */
export async function routeThrough(
  stage: Stage,
  first: number,
  last: number,
  at: LonLat,
  { route, snap }: RouteTools,
  { signal, onFirst }: ThroughOptions = {},
): Promise<Rerouted | undefined> {
  const points = legPoints(stage);
  const exact = await snap(at);
  const old = lineOf(stage.legs);
  const offRoute = (p: LonLat) => Math.min(...old.map((q) => distanceKm(p, q)));
  const offKm = offRoute(exact);
  const reach = Math.max(REACH_KM, REACH_PER_KM * offKm);
  const starts = freeJoins(stage, first, -1, reach);
  const ends = freeJoins(stage, last, 1, reach);
  // Roads next to the edit, to see what the new route rides again.
  const lo = Math.max(0, Math.min(...starts) - 2);
  const hi = Math.max(...ends) + 2;
  const before = riddenTwice(lineOf(stage.legs.slice(lo, hi))) * 1000;

  let best: (Rerouted & { cost: number }) | undefined;
  let failure: unknown;
  const routed = async (a: LonLat | undefined, b: LonLat | undefined) => {
    try {
      return a && b ? await route([a, b]) : [];
    } catch (error) {
      failure ??= error;
      return [];
    }
  };
  const tryVia = async (via: LonLat) => {
    const [heads, tails] = await Promise.all([
      Promise.all(starts.map((i) => routed(points[i], via))),
      Promise.all(ends.map((i) => routed(via, points[i]))),
    ]);
    for (const [s, from] of starts.entries())
      for (const [e, to] of ends.entries()) {
        const head = heads[s] ?? [];
        const tail = tails[e] ?? [];
        if (!head.length || !tail.length) continue;
        const legs = [...head, ...tail];
        const around = [
          ...stage.legs.slice(lo, from),
          ...legs,
          ...stage.legs.slice(to, hi),
        ];
        const plain =
          lengthKm(around) + OFF_POINT_COST * distanceKm(via, exact);
        if (best && plain >= best.cost) continue;
        const km = riddenTwice(lineOf(around));
        const cost = plain + TWICE_COST * km;
        const twice = km * 1000 - before;
        if (!best || cost < best.cost)
          best = { from, to, via, legs, cost, twice };
      }
  };

  await tryVia(exact);
  if (!best || best.twice > TWICE_M) {
    if (best && !signal?.aborted) onFirst?.(best);
    const tried = [exact];
    for (const spot of spotsAround(at)) {
      if (signal?.aborted) return undefined;
      const via = await snap(spot);
      // Not on a road, the same spot as another one, or back on the old
      // route, which would undo the drag.
      if (
        via === spot ||
        tried.some((p) => distanceKm(p, via) < 0.05) ||
        offRoute(via) < Math.min(offKm, MIN_OFF_KM)
      )
        continue;
      tried.push(via);
      await tryVia(via);
    }
  }
  if (!best && failure) throw failure;
  return best;
}

/** Spots in rings around a point. */
function spotsAround([lon, lat]: LonLat): LonLat[] {
  const kmPerLon = 111.2 * Math.cos((lat * Math.PI) / 180);
  return TOLERANCE_KM.flatMap((km) =>
    Array.from({ length: DIRECTIONS }, (_, i): LonLat => {
      const angle = (i / DIRECTIONS) * 2 * Math.PI;
      return [
        lon + (km * Math.cos(angle)) / kmPerLon,
        lat + (km * Math.sin(angle)) / 111.2,
      ];
    }),
  );
}
