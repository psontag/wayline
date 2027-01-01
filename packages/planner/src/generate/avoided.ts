import { decodeLine, type LonLat } from "@wayline/domain";
import type { Graph } from "../graph/Graph";
import { Corridor } from "./corridor";
import { type Costs, VARIETY_PENALTY } from "./search";

/** Routes a search stays away from: shown before or discarded. */
export class Avoided {
  private corridors: Corridor[];
  private edges: number[];
  /** Something was left out because it is close to one of the routes. */
  hit = false;

  /** limit: share of a route that may run near one of the routes. */
  constructor(
    private graph: Graph,
    lines: string[],
    cellKm: number,
    private limit: number,
  ) {
    this.corridors = lines.map((l) => new Corridor(decodeLine(l), cellKm));
    const near = graph.nodes.map((n) =>
      this.corridors.some((c) => c.has([n.lon, n.lat])),
    );
    this.edges = this.corridors.length
      ? graph.edges.filter((e) => near[e.from] && near[e.to]).map((e) => e.id)
      : [];
  }

  /** All nodes of a candidate lie along one of the routes. */
  covers(nodes: number[]): boolean {
    const covered = this.corridors.some((c) =>
      nodes.every((n) => c.has(this.graph.coord(n))),
    );
    if (covered) this.hit = true;
    return covered;
  }

  /** A path runs mostly along one of the routes, not counting its ends. */
  matches(line: LonLat[], endsKm: number): boolean {
    if (!this.corridors.length) return false;
    const ends = [line[0], line.at(-1)].filter((c) => c !== undefined);
    const near = this.corridors.some(
      (c) => c.share(line, ends, endsKm) > this.limit,
    );
    if (near) this.hit = true;
    return near;
  }

  /** Raises the cost of edges along the routes, so paths leave them. */
  penalize(costs: Costs) {
    for (const e of this.edges) costs.penalty[e] = VARIETY_PENALTY;
  }
}
