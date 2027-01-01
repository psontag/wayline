import {
  distanceKm,
  type LonLat,
  statsFromLegs,
  type Trip,
} from "@wayline/domain";
import type { AbortSignalLike, RoutingProvider } from "@wayline/providers";
import type { Graph, PathStep } from "../graph/Graph";
import { PLAN_PROFILE } from "./search";
import { cutSpurs } from "./spurs";

/** Max gap between router waypoints on graph nodes. */
const WAYPOINT_KM = 10;
/**
 * A piece this much longer than the straight line gets cut. Otherwise
 * the router takes a shortcut and leaves the planned path.
 */
const MAX_DETOUR = 1.1;
const MIN_KM = 1;

/**
 * Steps of a stage cut into pieces. Each piece becomes one leg,
 * so an edit routes only the pieces it touches and keeps the rest.
 */
export function legSteps(graph: Graph, steps: PathStep[]): PathStep[][] {
  const total = steps.reduce((km, s) => km + graph.edge(s.edge).lengthKm, 0);
  const out: PathStep[][] = [[]];
  const first = steps[0] && graph.edge(steps[0].edge);
  if (!first || !steps[0]) return out;
  let start = graph.coord(steps[0].forward ? first.from : first.to);
  let km = 0;
  let sinceLast = 0;
  for (const step of steps) {
    const e = graph.edge(step.edge);
    const end = graph.coord(step.forward ? e.to : e.from);
    km += e.lengthKm;
    sinceLast += e.lengthKm;
    out.at(-1)?.push(step);
    const winding = sinceLast > MAX_DETOUR * distanceKm(start, end);
    if (
      total - km >= MIN_KM &&
      ((sinceLast >= WAYPOINT_KM && total - km >= WAYPOINT_KM / 2) ||
        (winding && sinceLast >= MIN_KM))
    ) {
      out.push([]);
      sinceLast = 0;
      start = end;
    }
  }
  return out;
}

/** Node at the end of the steps. */
export function endNode(graph: Graph, steps: PathStep[]): number | undefined {
  const last = steps.at(-1);
  if (!last) return undefined;
  const e = graph.edge(last.edge);
  return last.forward ? e.to : e.from;
}

/**
 * Router waypoints of each stage: the stage ends and the graph nodes
 * between its legs, so the router follows the graph path.
 */
export function stageWaypoints(
  graph: Graph,
  trip: Trip,
  stageSteps: PathStep[][],
): LonLat[][] {
  return trip.stages.map((stage, i) => {
    const pieces = legSteps(graph, stageSteps[i] ?? []);
    const inner = pieces
      .slice(0, -1)
      .map((p) => endNode(graph, p))
      .filter((n): n is number => n !== undefined)
      .map((n) => graph.coord(n));
    return [stage.start.coord, ...inner, stage.end.coord];
  });
}

/**
 * Step 8: routes all stages of a trip with the router, in one call. turns:
 * the ride turns around on purpose, so dead ends stay.
 */
export async function routeTrip(
  trip: Trip,
  waypoints: LonLat[][],
  routing: RoutingProvider,
  { signal, turns }: { signal?: AbortSignalLike; turns?: boolean } = {},
): Promise<Trip> {
  // Stage ends are shared, so the stage lists join into one.
  const points = waypoints.flatMap((w, i) => (i === 0 ? w : w.slice(1)));
  const legs = await routing.route(points, {
    profile: PLAN_PROFILE,
    ...(signal ? { signal } : {}),
  });
  let next = 0;
  return {
    ...trip,
    stages: trip.stages.map((stage, i) => {
      const count = (waypoints[i]?.length ?? 1) - 1;
      const routed = legs.slice(next, (next += count));
      const own = turns ? routed : cutSpurs(routed);
      return { ...stage, legs: own, stats: statsFromLegs(own) };
    }),
  };
}
