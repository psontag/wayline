import {
  bearing,
  distanceKm,
  type Flavour,
  type GenerateRequest,
  type NetworkEdge,
  type Profile,
} from "@wayline/domain";
import {
  type DijkstraResult,
  dijkstra,
  type EdgeWeights,
  pathTo,
  shortestPath,
} from "../graph/dijkstra";
import type { Graph, PathStep } from "../graph/Graph";
import { flavourShare, sceneryBoost } from "./theme";

/** Every proposal searches and routes with this profile. */
export const PLAN_PROFILE: Profile = "touring";
/** k in cost = length / score^k. A higher k prefers nicer edges more. */
const SCORE_POWER = 2;

/** Edges already used in this proposal. */
const REUSE_PENALTY = 5;
/** Edges used by earlier proposals. */
export const VARIETY_PENALTY = 2;
/** Max length deviation of a path from the target. */
const LENGTH_TOLERANCE = 0.12;
/** Max share of a path on edges used twice. */
const MAX_REUSED = 0.1;
/** Loop turning points: min straight distance from the start, share of length. */
const LOOP_REACH = 0.12;
/** Loop turning points: angle between them, seen from the start, in degrees. */
const LOOP_MIN_ANGLE = 40;
const LOOP_MAX_ANGLE = 120;
/** Chained loop paths come out longer than the estimate: legs avoid each other and the start. */
const LOOP_STRETCH = 1.15;
/**
 * One-way ends: each costs a search over the whole area. When ends times
 * area nodes pass END_WORK, keep one end per sector around the start and
 * band of straight distance. A 200 km area has about 70,000 nodes.
 */
const END_WORK = 5_000_000;
const END_SECTORS = 16;
const END_BANDS = 3;

/**
 * Climbing over the daily average allowed raises the cost: an edge that
 * climbs twice as steeply costs twice as much.
 */
export function climbFactor(
  ascent: number,
  lengthKm: number,
  allowedPerKm: number,
): number {
  if (lengthKm <= 0) return 1;
  return Math.max(1, ascent / lengthKm / allowedPerKm);
}

/**
 * Share of the daily average climb an edge may have before it costs more.
 * A low limit means the rider wants to avoid hills, so the share is small. From
 * ROOMY_CLIMB m/km on, the rider is fine with climbing, so the average is free.
 */
const CLIMB_FREE = 0.4;
const ROOMY_CLIMB = 12;
/** Flat flavour: cost grows by this per unit of climb over the average allowed. */
const FLAT_PENALTY = 1;
/** Hilly flavour: an edge climbing at the average allowed costs 1 / (1 + this) as much. */
const HILLY_REWARD = 30;

/** A rider with this much room wants to climb. */
export function seeksClimbs(
  request: Pick<GenerateRequest, "kmPerDay" | "maxAscentPerDay">,
): boolean {
  return request.maxAscentPerDay / request.kmPerDay >= ROOMY_CLIMB;
}

/**
 * Climb part of the edge cost for a flavour. allowedPerKm is the daily
 * average: max ascent per day / km per day. seek: every flavour but flat
 * looks for climbs like hilly.
 */
export function flavourClimb(
  ascent: number,
  lengthKm: number,
  allowedPerKm: number,
  flavour?: Flavour,
  seek = false,
): number {
  const free = Math.min(1, Math.max(CLIMB_FREE, allowedPerKm / ROOMY_CLIMB));
  const base = climbFactor(ascent, lengthKm, free * allowedPerKm);
  if (lengthKm <= 0) return base;
  const steep = ascent / lengthKm / allowedPerKm;
  if (flavour === "flat") return base * (1 + FLAT_PENALTY * steep);
  // Hilly seeks climbs. Over the daily average the cost grows with the
  // square, so very steep edges cost more than flat ground.
  if (flavour === "hilly" || seek) {
    const over = Math.max(1, steep);
    return (over * over) / (1 + HILLY_REWARD * Math.min(steep, 1));
  }
  return base;
}

/** Score factor for scenery. */
function boost(edge: NetworkEdge, flavour?: Flavour) {
  return flavour === "nature" || flavour === "sights"
    ? sceneryBoost(edge, flavourShare(edge, flavour))
    : 1;
}

/**
 * Ordered candidate: nodes to chain with shortest paths. Lower quality is
 * better. homeward: an open ride from a station back to the start.
 */
export type Candidate = {
  quality: number;
  nodes: number[];
  homeward?: boolean;
};

/** Base edge costs plus a penalty factor per edge. */
export class Costs {
  readonly base: Float64Array;
  readonly penalty: Float64Array;

  constructor(
    graph: Graph,
    request: Pick<GenerateRequest, "region" | "kmPerDay" | "maxAscentPerDay">,
    readonly flavour?: Flavour,
    seek = false,
  ) {
    const { region } = request;
    const allowed = request.maxAscentPerDay / request.kmPerDay;
    const inside = (n: number) => {
      if (!region) return true;
      const { lon, lat } = graph.node(n);
      return (
        lon >= region[0] &&
        lat >= region[1] &&
        lon <= region[2] &&
        lat <= region[3]
      );
    };
    this.base = Float64Array.from(graph.edges, (e) =>
      inside(e.from) || inside(e.to)
        ? (e.lengthKm *
            flavourClimb(
              Math.max(e.ascent, e.descent),
              e.lengthKm,
              allowed,
              flavour,
              seek,
            )) /
          Math.pow(Math.max(e.score, 0.05) * boost(e, flavour), SCORE_POWER)
        : Infinity,
    );
    this.penalty = new Float64Array(graph.edges.length).fill(1);
  }

  /** Edge costs with the given penalties. */
  cost(penalty = this.penalty): EdgeWeights {
    return { base: this.base, factor: penalty };
  }

  /**
   * Cheapest costs and km from a node, with the current penalties. With
   * targets, only those are final: the search stops once it reached them.
   */
  from(graph: Graph, node: number, targets?: Iterable<number>) {
    const result = dijkstra(graph, node, {
      cost: this.cost(),
      ...(targets ? { targets } : {}),
    });
    if (!targets) {
      this.tree = { node, result, penalty: this.penalty.slice() };
    }
    return result;
  }

  /**
   * Cheapest path from the node of the last full search, read from that
   * search. Undefined if it was from another node or the penalties changed
   * since. Null if b is not reachable.
   */
  pathFrom(graph: Graph, a: number, b: number): PathStep[] | null | undefined {
    const tree = this.tree;
    if (tree?.node !== a) return undefined;
    const { penalty } = this;
    for (let i = 0; i < penalty.length; i++) {
      if (penalty[i] !== tree.penalty[i]) return undefined;
    }
    return pathTo(graph, tree.result, b);
  }

  private tree?: {
    node: number;
    result: DijkstraResult;
    penalty: Float64Array;
  };
}

/** Cheapest cost and km from one node to every node. */
export type Tree = { cost: Float32Array; km: Float32Array };

/** Memory for the trees of one cost profile, in bytes. */
const TREES_BYTES = 64e6;

/**
 * Trees from nodes, each searched once and kept, also for later searches
 * with the same base costs. All candidate lists share them, so they use the
 * costs as asked, without flavour or penalties. Float32 halves the memory:
 * a one-way trip keeps up to about 50 trees, an open ride a few hundred on a
 * small area. Over the memory limit, the least recently used tree goes.
 */
export class Trees {
  private trees = new Map<number, Tree>();
  private limit: number;

  constructor(
    private graph: Graph,
    private base: Float64Array,
  ) {
    this.limit = Math.max(
      50,
      Math.floor(TREES_BYTES / (8 * Math.max(1, graph.nodes.length))),
    );
  }

  from(node: number): Tree {
    let tree = this.trees.get(node);
    if (tree) {
      this.trees.delete(node);
    } else {
      const r = dijkstra(this.graph, node, {
        cost: { base: this.base },
        reuse: true,
      });
      tree = { cost: Float32Array.from(r.cost), km: Float32Array.from(r.km) };
      if (this.trees.size >= this.limit) {
        const oldest = this.trees.keys().next().value;
        if (oldest !== undefined) this.trees.delete(oldest);
      }
    }
    this.trees.set(node, tree);
    return tree;
  }
}

/** Legs of a chain with an extra cost factor per edge id. */
export type Avoid = { legs: number[]; factor: Float64Array };

/**
 * Chains shortest paths through the nodes. Each leg avoids the edges of
 * earlier legs. Returns null if a leg is not connected.
 */
export function chainPath(
  graph: Graph,
  nodes: number[],
  costs: Costs,
  avoid?: Avoid,
): PathStep[] | null {
  const local = costs.penalty.slice();
  const cost = costs.cost(local);
  const avoiding = { ...cost, extra: avoid?.factor };
  const steps: PathStep[] = [];
  for (const [i, b] of nodes.entries()) {
    const a = nodes[i - 1];
    if (a === undefined || a === b) continue;
    const avoids = avoid?.legs.includes(i - 1);
    // The first leg uses the penalties as they are, like Costs.from.
    const reused = i === 1 && !avoids ? costs.pathFrom(graph, a, b) : undefined;
    const path =
      reused === undefined
        ? shortestPath(graph, a, b, avoids ? avoiding : cost)
        : reused;
    if (!path) return null;
    for (const s of path) local[s.edge] = (local[s.edge] ?? 1) * REUSE_PENALTY;
    steps.push(...path);
  }
  return removeSpurs(steps);
}

/** Drops out-and-back parts: a step right after the same edge backwards. */
export function removeSpurs(steps: PathStep[]): PathStep[] {
  const out: PathStep[] = [];
  for (const s of steps) {
    const top = out.at(-1);
    if (top && top.edge === s.edge && top.forward !== s.forward) out.pop();
    else out.push(s);
  }
  return out;
}

export function pathKm(graph: Graph, steps: PathStep[]): number {
  let km = 0;
  for (const s of steps) km += graph.edge(s.edge).lengthKm;
  return km;
}

/** km on edges used more than once. */
export function reusedKm(graph: Graph, steps: PathStep[]): number {
  const seen = new Set<number>();
  let km = 0;
  for (const s of steps) {
    if (seen.has(s.edge)) km += graph.edge(s.edge).lengthKm;
    seen.add(s.edge);
  }
  return km;
}

/** Is the path length close to the target and free of much back and forth? */
export function acceptable(graph: Graph, steps: PathStep[], totalKm: number) {
  const km = pathKm(graph, steps);
  return (
    Math.abs(km - totalKm) <= LENGTH_TOLERANCE * totalKm &&
    reusedKm(graph, steps) < MAX_REUSED * km
  );
}

/**
 * One-way: start → via town → end station. The via town stretches the
 * trip to the target length. Best candidates first. Ends closer than
 * minKm in a straight line are skipped. endCost: cost factor per end.
 */
export function oneWayCandidates(
  graph: Graph,
  costs: Costs,
  trees: Trees,
  start: number,
  ends: number[],
  vias: number[],
  totalKm: number,
  minKm = Math.min(40, totalKm / 4),
  endCost: (end: number) => number = () => 1,
): Candidate[] {
  // The start with the costs of this search. The ends come from the shared
  // trees, so every search picks the same ends and reuses their trees.
  const fromStart = costs.from(graph, start);
  const shared = trees.from(start);
  const startCoord = graph.coord(start);
  let picked: End[] = [];
  for (const end of ends) {
    const straight = distanceKm(startCoord, graph.coord(end));
    if (straight < minKm || straight > totalKm) continue;
    const cost = shared.cost[end] ?? Infinity;
    if (cost === Infinity) continue;
    const turn = bearing(startCoord, graph.coord(end));
    picked.push({
      end,
      straight,
      bearing: turn,
      rate: (cost / straight) * endCost(end),
    });
  }
  if (picked.length * graph.nodes.length > END_WORK) {
    picked = spreadEnds(picked, totalKm);
  }
  const out: Candidate[] = [];
  for (const { end, straight } of picked) {
    const fromEnd = trees.from(end);
    // Prefer ends far from the start, so the trip goes somewhere.
    const far = Math.min(straight, 100) / 100;
    for (const v of [...vias, end]) {
      const ls = fromStart.km[v] ?? Infinity;
      const le = fromEnd.km[v] ?? Infinity;
      const est = ls + le;
      if (!(Math.abs(est - totalKm) < 0.1 * totalKm)) continue;
      const cost = (fromStart.cost[v] ?? 0) + (fromEnd.cost[v] ?? 0);
      const quality =
        (cost / est) *
        (1 + Math.abs(est - totalKm) / totalKm) *
        (1.5 - 0.5 * far) *
        endCost(end);
      out.push({ quality, nodes: [start, v, end] });
    }
  }
  return out.sort((a, b) => a.quality - b.quality);
}

/**
 * End station, seen from the start: straight km, bearing and path cost per
 * straight km.
 */
export type End = {
  end: number;
  straight: number;
  bearing: number;
  rate: number;
};

/** In each sector and band, the end with the nicest way there. */
export function spreadEnds(ends: End[], totalKm: number): End[] {
  const cells = new Map<number, End>();
  for (const e of ends) {
    const sector = Math.floor((e.bearing / 360) * END_SECTORS);
    const band = Math.min(
      Math.floor((e.straight / totalKm) * END_BANDS),
      END_BANDS - 1,
    );
    const key = sector * END_BANDS + band;
    const best = cells.get(key);
    if (!best || e.rate < best.rate) cells.set(key, e);
  }
  return [...cells.values()];
}

/**
 * Multi-day loop: start → A → B → start, with A and B at about a third of
 * the length, away from the start and in different directions. Best
 * candidates first.
 */
export function loopCandidates(
  graph: Graph,
  costs: Costs,
  start: number,
  vias: number[],
  totalKm: number,
): Candidate[] {
  const fromStart = costs.from(graph, start);
  const home = graph.coord(start);
  const ring = vias.filter((n) => {
    const km = fromStart.km[n] ?? Infinity;
    return (
      km >= 0.25 * totalKm &&
      km <= 0.42 * totalKm &&
      distanceKm(home, graph.coord(n)) >= LOOP_REACH * totalKm
    );
  });
  const bearings = new Map(ring.map((n) => [n, bearing(home, graph.coord(n))]));
  const out: Candidate[] = [];
  for (const [i, a] of ring.entries()) {
    const ka = fromStart.km[a] ?? 0;
    const ca = graph.coord(a);
    for (const b of ring.slice(i + 1)) {
      const turn = Math.abs((bearings.get(a) ?? 0) - (bearings.get(b) ?? 0));
      const angle = Math.min(turn, 360 - turn);
      if (angle < LOOP_MIN_ANGLE || angle > LOOP_MAX_ANGLE) continue;
      const kb = fromStart.km[b] ?? 0;
      const est =
        (ka + kb + 1.3 * distanceKm(ca, graph.coord(b))) * LOOP_STRETCH;
      if (!(Math.abs(est - totalKm) < 0.1 * totalKm)) continue;
      const cost = (fromStart.cost[a] ?? 0) + (fromStart.cost[b] ?? 0);
      const quality =
        (cost / (ka + kb)) * (1 + Math.abs(est - totalKm) / totalKm);
      out.push({ quality, nodes: [start, a, b, start] });
    }
  }
  return out.sort((a, b) => a.quality - b.quality);
}
