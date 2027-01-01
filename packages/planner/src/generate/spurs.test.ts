import {
  decodeLine,
  encodeLine,
  type Leg,
  type LonLat,
  type Trip,
} from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { routeTrip } from "./route";
import { cutSpurs } from "./spurs";

const KM = 1 / 111.195;

/** A leg along points on a grid, with x and y in km near the equator. */
function leg(...points: [number, number, number?][]): Leg {
  const coords = points.map(([x, y]): LonLat => [x * KM, y * KM]);
  let distance = 0;
  for (const [i, [x, y]] of points.entries()) {
    const [px, py] = points[i - 1] ?? [x, y];
    distance += 1000 * Math.hypot(x - px, y - py);
  }
  const elevation = points.map((p) => p[2] ?? 0);
  const rises = elevation.map((e, i) => e - (elevation[i - 1] ?? e));
  const sum = (xs: number[]) => xs.reduce((a, b) => a + Math.max(0, b), 0);
  return {
    from: coords[0]!,
    to: coords.at(-1)!,
    geometry: encodeLine(coords),
    elevation,
    distance,
    ascent: sum(rises),
    descent: sum(rises.map((r) => -r)),
    surface: { paved: 1, gravel: 0, unpaved: 0 },
    provider: "test",
    profileHash: "x",
  };
}

/** The points of each leg, in km. */
const shape = (legs: Leg[]) =>
  legs.map((l) =>
    decodeLine(l.geometry).map((c) => c.map((x) => Math.round(x / KM)).join()),
  );

const km = (legs: Leg[]) =>
  Math.round(legs.reduce((sum, l) => sum + l.distance, 0) / 1000);

describe("cutSpurs", () => {
  it("cuts the way to a waypoint and back on the same road", () => {
    const legs = cutSpurs([
      leg([0, 0], [4, 0], [4, 1, 20], [4, 2, 50]),
      leg([4, 2, 50], [4, 1, 20], [4, 0], [9, 0, 10]),
    ]);
    expect(shape(legs)).toEqual([
      ["0,0", "4,0"],
      ["4,0", "9,0"],
    ]);
    expect(km(legs)).toBe(9);
    expect(legs.map((l) => Math.round(l.ascent))).toEqual([0, 10]);
    expect(legs[0]!.to).toEqual(legs[1]!.from);
  });

  it("cuts a dead end that spans several legs", () => {
    const legs = cutSpurs([
      leg([0, 0], [4, 0], [4, 1]),
      leg([4, 1], [4, 2], [4, 3]),
      // Two waypoints on the same spot.
      leg([4, 3], [4, 3]),
      leg([4, 3], [4, 2]),
      leg([4, 2], [4, 1], [4, 0], [9, 0]),
    ]);
    expect(shape(legs)).toEqual([
      ["0,0", "4,0"],
      ["4,0", "9,0"],
    ]);
  });

  it("cuts a dead end with a small loop at its end", () => {
    const legs = cutSpurs([
      leg([0, 0], [4, 0], [4, 3], [5, 3]),
      leg([5, 3], [5, 4], [4, 3], [4, 0], [9, 0]),
    ]);
    expect(km(legs)).toBe(9);
  });

  it("keeps a real loop that crosses itself", () => {
    const legs = [
      leg([0, 0], [4, 0], [4, 3], [8, 3]),
      leg([8, 3], [8, -3], [4, -3], [4, 0], [0, 1]),
    ];
    expect(cutSpurs(legs)).toBe(legs);
  });
});

describe("routeTrip", () => {
  const out = leg([0, 0], [4, 0], [4, 2]);
  const back = leg([4, 2], [4, 0], [9, 0]);
  const routing = { route: () => Promise.resolve([out, back]) };
  const trip = (stages: number) =>
    ({ stages: Array.from({ length: stages }, () => ({})) }) as unknown as Trip;
  const points = (n: number) => Array.from({ length: n }, (): LonLat => [0, 0]);
  const length = (t: Trip) => km(t.stages.flatMap((s) => s.legs));

  it("cuts dead ends within a stage", async () => {
    const routed = await routeTrip(trip(1), [points(3)], routing);
    expect(length(routed)).toBe(9);
    expect(routed.stages[0]!.stats.distance / 1000).toBeCloseTo(9, 1);
  });

  it("keeps the way to a stop and back", async () => {
    const stages = [points(2), points(2)];
    expect(length(await routeTrip(trip(2), stages, routing))).toBe(13);
  });

  it("keeps the turn of an out and back ride", async () => {
    const turns = { turns: true };
    const routed = await routeTrip(trip(1), [points(3)], routing, turns);
    expect(length(routed)).toBe(13);
  });
});
