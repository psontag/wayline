import {
  decodeLine,
  distanceKm,
  type Leg,
  type LonLat,
  type Place,
  type Stage,
  type Trip,
} from "@wayline/domain";
import { legPoints, type RouteFn, setStage, withLegs } from "./edits";

/** Moves a point onto the route network, if it is close to it. */
export type SnapFn = (coord: LonLat) => Promise<LonLat>;

export type RouteTools = { route: RouteFn; snap: SnapFn };

/** Parts of a route back and forth on the same road count from this long. */
const SPUR_KM = 0.05;
/** A route this close in length to the old one is the same route. */
const SAME_ROUTE_M = 50;
/** Two points this close are on the same road. */
const SAME_ROAD_KM = 0.03;

const viaPlace = (coord: LonLat): Place => ({
  name: "",
  kind: "custom",
  coord,
});

const same = (a: LonLat, b: LonLat) => distanceKm(a, b) < 0.001;

/** Index of the point between legs at a coordinate, if any. */
function joinAt(stage: Stage, coord: LonLat): number {
  return legPoints(stage).findIndex(
    (p, i) => i > 0 && i < stage.legs.length && same(p, coord),
  );
}

/** Meters from the start of a stage to each of its via points. */
export function viaDistances(stage: Stage): number[] {
  return stage.via.map((via) =>
    stage.legs
      .slice(0, Math.max(0, joinAt(stage, via.coord)))
      .reduce((total, leg) => total + leg.distance, 0),
  );
}

/** The leg a new via point belongs to after other edits of the stage. */
export function legNow(
  before: Stage | undefined,
  now: Stage | undefined,
  { leg, from }: NewVia,
): number {
  const geometry = before?.legs[leg]?.geometry;
  if (!geometry || !now || now.legs[leg]?.geometry === geometry) return leg;
  const kept = now.legs.findIndex((l) => l.geometry === geometry);
  if (kept >= 0) return kept;
  const lines = now.legs.map((l) => decodeLine(l.geometry));
  return nearestLeg(lines, from)?.leg ?? leg;
}

/** Where a via point of a stage is after other edits of the stage. */
export function viaNow(
  before: Stage | undefined,
  now: Stage | undefined,
  coord: LonLat,
): LonLat {
  if (!before || !now || now.via.some((v) => same(v.coord, coord)))
    return coord;
  const n = before.via.findIndex((v) => same(v.coord, coord));
  return before.via.length === now.via.length
    ? (now.via[n]?.coord ?? coord)
    : coord;
}

/**
 * Where a route through a via point turns back on itself: the via point
 * sits at the end of a spur that the legs ride out and back. Returns the
 * point where the spur starts, or undefined without a spur.
 */
export function spurStart(before: Leg, after: Leg): LonLat | undefined {
  const a = decodeLine(before.geometry).reverse();
  const b = decodeLine(after.geometry);
  let last: LonLat | undefined;
  let km = 0;
  for (const [i, p] of b.entries()) {
    if (!a.some((q) => distanceKm(p, q) < SAME_ROAD_KM)) break;
    const prev = b[i - 1];
    if (prev) km += distanceKm(prev, p);
    last = p;
  }
  return last && km >= SPUR_KM ? last : undefined;
}

/**
 * Joins an edit may drop on each side. Joins between the pieces of a
 * generated stage are not real stops. They keep the route on the
 * generated path.
 */
const DROP_JOINS = 2;

/** The start, the end and via points stay. Other joins may go. */
function isAnchor(stage: Stage, points: LonLat[], i: number): boolean {
  const p = points[i];
  if (i <= 0 || i >= points.length - 1 || !p) return true;
  return stage.via.some((v) => same(v.coord, p));
}

/** Legs `from` up to `to` of a stage, routed again through a via point. */
type Rerouted = { from: number; to: number; via: LonLat; legs: Leg[] };

/**
 * Routes the points `first` to `last` of a stage again through `at`.
 * If the new route rides out to a join and back along the old route, the
 * join goes and the route ends at the next one. Up to DROP_JOINS joins
 * go on each side, never a via point, the start or the stop. If the
 * route rides out and back to the via point, the via point moves to
 * where the spur starts.
 */
async function rerouteAround(
  stage: Stage,
  first: number,
  last: number,
  at: LonLat,
  { route, snap }: RouteTools,
): Promise<Rerouted | undefined> {
  const points = legPoints(stage);
  let from = first;
  let to = last;
  let via = await snap(at);
  const routeSpan = async () => {
    const a = points[from];
    const b = points[to];
    return a && b ? route([a, via, b]) : [];
  };
  let legs = await routeSpan();
  if (!legs.length) return undefined;
  for (;;) {
    const [head, tail] = legs;
    const prev = stage.legs[from - 1];
    const next = stage.legs[to];
    const back =
      first - from < DROP_JOINS &&
      !isAnchor(stage, points, from) &&
      !!prev &&
      !!head &&
      !!spurStart(prev, head);
    const ahead =
      to - last < DROP_JOINS &&
      !isAnchor(stage, points, to) &&
      !!next &&
      !!tail &&
      !!spurStart(tail, next);
    if (!back && !ahead) break;
    if (back) from--;
    if (ahead) to++;
    legs = await routeSpan();
  }
  const [head, tail] = legs;
  const spur = head && tail && spurStart(head, tail);
  if (spur) {
    via = spur;
    legs = await routeSpan();
  }
  return { from, to, via, legs };
}

/** The legs of a stage with legs `from` up to `to` replaced. */
const spliced = (stage: Stage, { from, to, legs }: Rerouted) => [
  ...stage.legs.slice(0, from),
  ...legs,
  ...stage.legs.slice(to),
];

/** Replaces the via point at a join, keeping the order along the stage. */
function withVia(stage: Stage, legs: Leg[], drop?: LonLat, add?: LonLat) {
  const via = stage.via.filter((v) => !drop || !same(v.coord, drop));
  if (add) via.push(viaPlace(add));
  const next = withLegs(stage, legs);
  const points = legPoints(next);
  const order = (v: Place) => points.findIndex((p) => same(p, v.coord));
  return { ...next, via: via.sort((a, b) => order(a) - order(b)) };
}

/** A new via point on a leg, pulled from a spot on or near it. */
export type NewVia = { leg: number; from: LonLat };

/** A new via point, or an existing one at a coordinate. */
export type ViaTarget = NewVia | { via: LonLat };

/** A route through a point, before it is saved. */
export type ViaPreview = {
  line: LonLat[];
  /** All legs of the stage with the edit, e.g. for the elevation profile. */
  legs: Leg[];
  /** Meters more (or less, if negative) than the route it replaces. */
  distance: number;
  ascent: number;
};

/**
 * Routes a via point edit again. A new point splits one leg. A moved one
 * joins the two legs next to it.
 */
function rerouteTarget(
  stage: Stage,
  target: ViaTarget,
  at: LonLat,
  tools: RouteTools,
) {
  const first = "leg" in target ? target.leg : joinAt(stage, target.via) - 1;
  const last = first + ("leg" in target ? 1 : 2);
  if (first < 0 || last > stage.legs.length) return undefined;
  return rerouteAround(stage, first, last, at, tools);
}

const sum = (legs: Leg[], key: "distance" | "ascent") =>
  legs.reduce((total, leg) => total + leg[key], 0);

/** The route through a point while it is placed or dragged. Not saved. */
export async function previewVia(
  stage: Stage,
  target: ViaTarget,
  at: LonLat,
  tools: RouteTools,
): Promise<ViaPreview | undefined> {
  const routed = await rerouteTarget(stage, target, at, tools);
  if (!routed) return undefined;
  const { legs } = routed;
  const old = stage.legs.slice(routed.from, routed.to);
  return {
    line: legs.flatMap((l) => decodeLine(l.geometry)),
    legs: spliced(stage, routed),
    distance: sum(legs, "distance") - sum(old, "distance"),
    ascent: sum(legs, "ascent") - sum(old, "ascent"),
  };
}

/**
 * Adds a via point on a leg of a stage. That leg is routed again, and
 * the legs next to it if the route would ride out and back to their
 * joins. A via point on the old route changes nothing.
 */
export async function insertVia(
  trip: Trip,
  index: number,
  leg: number,
  at: LonLat,
  tools: RouteTools,
): Promise<Trip> {
  const stage = trip.stages[index];
  const routed =
    stage && (await rerouteTarget(stage, { leg, from: at }, at, tools));
  if (!stage || !routed) return trip;
  // The via point ended up on the old route.
  const old = sum(stage.legs.slice(routed.from, routed.to), "distance");
  if (Math.abs(sum(routed.legs, "distance") - old) < SAME_ROUTE_M) return trip;
  const legs = spliced(stage, routed);
  return setStage(trip, index, withVia(stage, legs, undefined, routed.via));
}

/**
 * Moves a via point. The two legs next to it are routed again, and the
 * legs after them if the route would ride out and back to their joins.
 */
export async function moveVia(
  trip: Trip,
  index: number,
  coord: LonLat,
  at: LonLat,
  tools: RouteTools,
): Promise<Trip> {
  const stage = trip.stages[index];
  const routed =
    stage && (await rerouteTarget(stage, { via: coord }, at, tools));
  if (!stage || !routed) return trip;
  const legs = spliced(stage, routed);
  return setStage(trip, index, withVia(stage, legs, coord, routed.via));
}

/** Removes a via point. The two legs next to it become one. */
export async function removeVia(
  trip: Trip,
  index: number,
  coord: LonLat,
  { route }: Pick<RouteTools, "route">,
): Promise<Trip> {
  const stage = trip.stages[index];
  const i = stage ? joinAt(stage, coord) : -1;
  const points = stage && legPoints(stage);
  const from = points?.[i - 1];
  const to = points?.[i + 1];
  if (!stage || i < 0 || !from || !to) return trip;
  const legs = [
    ...stage.legs.slice(0, i - 1),
    ...(await route([from, to])),
    ...stage.legs.slice(i + 1),
  ];
  return setStage(trip, index, withVia(stage, legs, coord));
}

const lineKey = (stage: Stage) =>
  stage.legs.map((leg) => leg.geometry).join("|");

/** Does the stage differ from its proposal: route, stop or hotel? */
export function isChanged(trip: Trip, index: number): boolean {
  const stage = trip.stages[index];
  const proposed = trip.proposed?.[index];
  if (!stage || !proposed) return false;
  return (
    lineKey(stage) !== lineKey(proposed) ||
    !same(stage.end.coord, proposed.end.coord) ||
    stage.hotel?.osmId !== proposed.hotel?.osmId
  );
}

/**
 * Puts a stage back as proposed: route, stop and hotel. If the stage
 * starts elsewhere now, its first leg comes from there. The next stage
 * then starts at the proposed stop: as proposed if it was not changed
 * otherwise, else with its first leg routed again.
 */
export async function revertStage(
  trip: Trip,
  index: number,
  { route }: Pick<RouteTools, "route">,
): Promise<Trip> {
  const stage = trip.stages[index];
  const proposed = trip.proposed?.[index];
  if (!stage || !proposed) return trip;

  let restored: Stage = { ...proposed, id: stage.id };
  if (!same(stage.start.coord, proposed.start.coord)) {
    const to = legPoints(proposed)[1] ?? proposed.end.coord;
    const [first] = await route([stage.start.coord, to]);
    if (first) {
      restored = withLegs({ ...restored, start: stage.start }, [
        first,
        ...proposed.legs.slice(1),
      ]);
    }
  }
  let next = trip.stages[index + 1];
  const proposedNext = trip.proposed?.[index + 1];
  if (next && !same(next.start.coord, restored.end.coord)) {
    const rest = { ...next, start: proposed.end };
    if (
      proposedNext &&
      !next.via.length &&
      same(next.end.coord, proposedNext.end.coord)
    ) {
      next = { ...proposedNext, id: next.id, hotel: next.hotel, end: next.end };
      if (!next.hotel) delete next.hotel;
    } else {
      const to = legPoints(next)[1] ?? next.end.coord;
      const [first] = await route([restored.end.coord, to]);
      next = first ? withLegs(rest, [first, ...next.legs.slice(1)]) : rest;
    }
  }
  const stages = trip.stages.map((s, i) =>
    i === index ? restored : i === index + 1 && next ? next : s,
  );
  return { ...trip, stages };
}

/** The leg whose line passes closest to a point, and how far off it is. */
export function nearestLeg(
  lines: LonLat[][],
  at: LonLat,
): { leg: number; km: number } | undefined {
  let best: { leg: number; km: number } | undefined;
  for (const [leg, line] of lines.entries()) {
    for (const p of line) {
      const km = distanceKm(p, at);
      if (!best || km < best.km) best = { leg, km };
    }
  }
  return best;
}
