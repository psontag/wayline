import { bearing, type LonLat } from "@wayline/domain";
import type { Graph } from "../graph/Graph";

/** Degrees a ride may be off the asked direction, to each side. */
export const AIM_DEG = 45;

/** The direction the user wants to ride, as seen from the start. */
export class Aim {
  /** Something was left out because it goes another way. */
  hit = false;
  private home: LonLat;

  /** heading: 0 = north, 90 = east. Undefined lets every ride pass. */
  constructor(
    private graph: Graph,
    private start: number,
    private heading: number | undefined,
  ) {
    this.home = graph.coord(start);
  }

  /** The middle of these nodes, without the start, lies that way. */
  fits(nodes: number[]): boolean {
    if (this.heading === undefined) return true;
    const away = nodes.filter((n) => n !== this.start);
    if (!away.length) return true;
    let lon = 0;
    let lat = 0;
    for (const n of away) {
      const c = this.graph.coord(n);
      lon += c[0] / away.length;
      lat += c[1] / away.length;
    }
    const off = Math.abs(bearing(this.home, [lon, lat]) - this.heading) % 360;
    const fits = Math.min(off, 360 - off) <= AIM_DEG;
    if (!fits) this.hit = true;
    return fits;
  }
}
