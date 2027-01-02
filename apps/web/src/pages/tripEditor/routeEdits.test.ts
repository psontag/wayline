import {
  distanceKm,
  encodeLine,
  type Leg,
  type LonLat,
  parseTrip,
  type Stage,
  type Trip,
} from "@wayline/domain";
import { straightLeg } from "@wayline/planner";
import { describe, expect, it } from "vitest";
import sample from "../../../public/data/mock/oberfranken/sample-trip.json";
import { moveStop } from "@wayline/trips";
import {
  insertVia,
  isChanged,
  legNow,
  moveVia,
  nearestLeg,
  type PreviewOptions,
  previewVia,
  removeVia,
  revertStage,
  viaDistances,
  viaNow,
  type ViaPreview,
} from "./routeEdits";

const meta = { provider: "test", profileHash: "touring" };
const at = (lon: number, lat = 49): LonLat => [lon, lat];

/** A leg along a line through the points. */
function legAlong(line: LonLat[]): Leg {
  const km = line
    .slice(1)
    .reduce((sum, p, i) => sum + distanceKm(line[i]!, p), 0);
  return {
    ...straightLeg(line[0]!, line.at(-1)!, meta),
    geometry: encodeLine(line),
    distance: Math.round(km * 1000),
  };
}

const same = (a: LonLat, b: LonLat) => a[0] === b[0] && a[1] === b[1];

/** Points every 0.01°, as on a real route. */
const dense = (line: LonLat[]): LonLat[] =>
  line.flatMap((b, i) => {
    const a = line[i - 1];
    if (!a) return [b];
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.01) || 1;
    return Array.from({ length: n }, (_, k): LonLat => {
      if (k === n - 1) return b;
      const part = (k + 1) / n;
      return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    });
  });

/**
 * Records calls. Routes are straight, or follow one of `lines` that
 * starts and ends at the same points.
 */
function recorder(lines: LonLat[][] = []) {
  const calls: LonLat[][] = [];
  const route = async (points: LonLat[]) => {
    calls.push(points);
    return points.slice(1).map((to, i) => {
      const from = points[i]!;
      const line = lines.find((l) => same(l[0]!, from) && same(l.at(-1)!, to));
      return legAlong(line ?? [from, to]);
    });
  };
  return { calls, route, snap: async (c: LonLat) => c };
}

const stage = (id: string, lons: number[], end: string): Stage => ({
  id,
  start: { name: "S", kind: "town", coord: at(lons[0]!) },
  end: {
    name: end,
    kind: "town",
    coord: at(lons.at(-1)!),
    locked: false,
    alternatives: [],
  },
  via: [],
  legs: lons.slice(1).map((lon, i) => legAlong(dense([at(lons[i]!), at(lon)]))),
  stats: parseTrip(sample).stages[0]!.stats,
});

const stages = [
  stage("a", [10, 10.2, 10.4, 10.6], "Mitte"),
  stage("b", [10.6, 10.8, 11, 11.2], "Ende"),
];
const trip: Trip = { ...parseTrip(sample), stages, proposed: stages };

describe("insertVia", () => {
  it("routes only around the point", async () => {
    const lons = [10, 10.2, 10.4, 10.6, 10.8, 11, 11.2, 11.4];
    const long = { ...trip, stages: [stage("a", lons, "E"), stages[1]!] };
    const next = await insertVia(long, 0, 3, at(10.7, 49.05), recorder());
    const [old, first] = [long.stages[0]!, next.stages[0]!];
    // One join on each side goes. The ones after it are out of reach.
    expect(first.legs.map((l) => l.to[0])).toEqual([
      10.2, 10.4, 10.7, 11, 11.2, 11.4,
    ]);
    expect(first.legs.slice(0, 2)).toEqual(old.legs.slice(0, 2));
    expect(first.legs.slice(-2)).toEqual(old.legs.slice(-2));
    expect(first.via.map((v) => v.coord)).toEqual([at(10.7, 49.05)]);
    const km = (legs: Leg[]) => legs.reduce((sum, l) => sum + l.distance, 0);
    expect(first.stats.distance).toBeCloseTo(km(first.legs));
    expect(km(first.legs)).toBeGreaterThan(km(old.legs));
    expect(next.stages[1]).toBe(long.stages[1]);
  });

  // The old route rides S → J → W → E, with W north of E. A via point V
  // south of J → W makes the new route reach W from E, so the old leg
  // W → E rides back the same way.
  const [s, j, w, m, e, v] = [
    at(10),
    at(10.2),
    at(10.4, 49.1),
    at(10.4, 49.05),
    at(10.4),
    at(10.3, 48.95),
  ];
  const loopStage: Stage = {
    ...stage("a", [10, 10.4], "E"),
    legs: [
      [s, j],
      [j, w],
      [w, m, e],
    ].map((l) => legAlong(dense(l))),
  };
  const loop: Trip = { ...trip, stages: [loopStage] };
  const viaE = dense([v, e, m, w]);

  it("drops a join the route would ride out to and back", async () => {
    const tools = recorder([viaE]);
    const next = await insertVia(loop, 0, 1, v, tools);
    const ends = next.stages[0]!.legs.map((l) => l.to);
    expect(ends.slice(-2)).toEqual([v, e]);
    expect(ends).not.toContain(w);
  });

  it("keeps a via point the route rides out to and back", async () => {
    const tools = recorder([viaE]);
    const kept: Trip = {
      ...loop,
      stages: [{ ...loopStage, via: [{ name: "", kind: "custom", coord: w }] }],
    };
    const next = await insertVia(kept, 0, 1, v, tools);
    const ends = next.stages[0]!.legs.map((l) => l.to);
    expect(ends.slice(-3)).toEqual([v, w, e]);
    const preview = await previewVia(
      kept.stages[0]!,
      { leg: 1, from: j },
      v,
      tools,
    );
    expect(preview!.twice).toBeGreaterThan(10_000);
  });

  // The point is at the end of a dead end. A road passes 400 m before it.
  const deadEnd = at(10.3, 49.05);
  const road = at(10.3, 49.0464);
  const rideBack = {
    ...recorder(),
    route: async (points: LonLat[]) => {
      const [a, b] = [points[0]!, points[1]!];
      const viaRoad = same(a, deadEnd) || same(b, deadEnd);
      return [legAlong(dense(viaRoad ? [a, road, b] : [a, b]))];
    },
    snap: async (c: LonLat) => (distanceKm(c, deadEnd) < 0.1 ? deadEnd : road),
  };

  it("takes a road close by instead of riding out and back", async () => {
    const next = await insertVia(trip, 0, 1, deadEnd, rideBack);
    expect(next.stages[0]!.via.map((v) => v.coord)).toEqual([road]);
  });

  it("does not give up when one way has no route", async () => {
    const tools = recorder();
    const route = async (points: LonLat[]) => {
      if (same(points[0]!, at(10.2))) throw new Error("No route");
      return tools.route(points);
    };
    // Close to a join, so the joins next to it may go.
    const next = await insertVia(trip, 0, 1, at(10.21, 49.1), {
      ...tools,
      route,
    });
    expect(next.stages[0]!.via).toHaveLength(1);
    await expect(
      insertVia(trip, 0, 1, at(10.3, 49.05), {
        ...tools,
        route: () => Promise.reject(new Error("No route")),
      }),
    ).rejects.toThrow("No route");
  });

  it("snaps the via point to the network", async () => {
    const tools = { ...recorder(), snap: async () => at(10.3, 49.01) };
    const next = await insertVia(trip, 0, 1, at(10.3, 49.05), tools);
    expect(next.stages[0]!.via[0]!.coord).toEqual(at(10.3, 49.01));
  });
});

describe("moveVia and removeVia", () => {
  it("move the via point or take it out again", async () => {
    const tools = recorder();
    const added = await insertVia(trip, 0, 1, at(10.3, 49.05), tools);
    const moved = await moveVia(
      added,
      0,
      at(10.3, 49.05),
      at(10.3, 49.02),
      tools,
    );
    expect(moved.stages[0]!.via.map((v) => v.coord)).toEqual([at(10.3, 49.02)]);
    expect(moved.stages[0]!.legs).toHaveLength(2);
    const removed = await removeVia(moved, 0, at(10.3, 49.02), tools);
    expect(removed.stages[0]!.via).toEqual([]);
    expect(removed.stages[0]!.legs).toHaveLength(1);
    expect(tools.calls.at(-1)).toEqual([at(10), at(10.6)]);
  });
});

describe("revertStage", () => {
  it("puts a changed route back as proposed", async () => {
    const tools = recorder();
    const changed = await insertVia(trip, 0, 1, at(10.3, 49.05), tools);
    expect(isChanged(changed, 0)).toBe(true);
    expect(isChanged(changed, 1)).toBe(false);
    const reverted = await revertStage(changed, 0, tools);
    expect(reverted.stages[0]!.legs).toEqual(stages[0]!.legs);
    expect(isChanged(reverted, 0)).toBe(false);
  });

  it("moves the stop back and the next day follows", async () => {
    const tools = recorder();
    const place = { name: "Neu", kind: "town" as const, coord: at(10.5) };
    const moved = await moveStop(trip, 0, place, {
      route: tools.route,
      nearestHotel: async () => undefined,
    });
    expect(isChanged(moved, 0)).toBe(true);
    const reverted = await revertStage(moved, 0, tools);
    expect(reverted.stages[0]!.end.name).toBe("Mitte");
    expect(reverted.stages[1]!.start.coord).toEqual(at(10.6));
    expect(reverted.stages[1]!.legs).toEqual(stages[1]!.legs);
    expect(isChanged(reverted, 1)).toBe(false);
  });

  it("does nothing without a proposal", async () => {
    const old = { ...trip, proposed: undefined };
    expect(await revertStage(old, 0, recorder())).toBe(old);
    expect(isChanged(old, 0)).toBe(false);
  });
});

describe("previewVia", () => {
  it("routes a new point on its leg and gives the extra distance", async () => {
    const tools = recorder();
    const preview = await previewVia(
      stages[0]!,
      { leg: 1, from: at(10.3) },
      at(10.3, 49.05),
      tools,
    );
    expect(tools.calls).toContainEqual([at(10.2), at(10.3, 49.05)]);
    expect(preview?.twice).toBe(0);
    expect(preview?.line[0]).toEqual(at(10));
    expect(preview?.line.at(-1)).toEqual(at(10.6));
    expect(preview?.distance).toBeGreaterThan(0);
  });

  it("routes a moved point between its neighbours", async () => {
    const tools = recorder();
    const withVia = await insertVia(trip, 0, 1, at(10.3, 49.05), tools);
    tools.calls.length = 0;
    const preview = await previewVia(
      withVia.stages[0]!,
      { via: at(10.3, 49.05) },
      at(10.3, 49),
      tools,
    );
    expect(tools.calls).toEqual([
      [at(10), at(10.3, 49)],
      [at(10.3, 49), at(10.6)],
    ]);
    // Back on the straight line: shorter than the detour it replaces.
    expect(preview?.distance).toBeLessThan(0);
  });

  // Out to a point and back on the same road, so other spots are tried.
  const outAndBack = async (options: PreviewOptions) => {
    const tools = recorder([
      [at(10), at(10.3), at(10.3, 49.05)],
      [at(10.3, 49.05), at(10.3), at(10.6)],
    ]);
    // A new array: a spot that snaps to itself is on no road.
    const snap = async ([lon, lat]: LonLat): Promise<LonLat> => [lon, lat];
    const preview = await previewVia(
      { ...stages[0]!, legs: [legAlong(dense([at(10), at(10.6)]))] },
      { leg: 0, from: at(10.3) },
      at(10.3, 49.05),
      { ...tools, snap },
      options,
    );
    return { preview, routes: tools.calls.length };
  };

  it("gives a first route before it looks for a better one", async () => {
    const first: ViaPreview[] = [];
    const { preview } = await outAndBack({ onFirst: (p) => first.push(p) });
    expect(first).toHaveLength(1);
    expect(first[0]!.twice).toBeGreaterThan(1000);
    expect(preview!.twice).toBeLessThan(first[0]!.twice);
  });

  it("tries no other spots once aborted", async () => {
    const controller = new AbortController();
    const { preview, routes } = await outAndBack({
      signal: controller.signal,
      onFirst: () => controller.abort(),
    });
    expect(preview).toBeUndefined();
    expect(routes).toBe(2);
  });

  it("gives nothing for a point that is not on the stage", async () => {
    const preview = await previewVia(
      stages[0]!,
      { via: at(12) },
      at(10.3),
      recorder(),
    );
    expect(preview).toBeUndefined();
  });
});

describe("nearestLeg", () => {
  it("picks the leg that passes closest and how far off it is", () => {
    const lines = [
      [at(10), at(10.2)],
      [at(10.2), at(10.4)],
    ];
    const near = nearestLeg(lines, at(10.4, 49.01));
    expect(near?.leg).toBe(1);
    expect(near?.km).toBeCloseTo(1.11, 1);
  });

  it("gives nothing without lines", () => {
    expect(nearestLeg([], at(10))).toBeUndefined();
  });
});

describe("viaDistances", () => {
  it("counts all legs up to a via point, not one per via point", async () => {
    const added = await insertVia(trip, 0, 2, at(10.5, 49.05), recorder());
    const s = added.stages[0]!;
    expect(s.via).toHaveLength(1);
    const [first, second] = s.legs;
    expect(viaDistances(s)).toEqual([first!.distance + second!.distance]);
  });
});

describe("edits behind another edit", () => {
  const tools = recorder();

  it("find the leg that was dragged", async () => {
    const one = await insertVia(trip, 0, 0, at(10.1, 49.05), tools);
    const two = await insertVia(one, 0, 0, at(10.05, 49.05), tools);
    const [before, now] = [one.stages[0]!, two.stages[0]!];
    // Leg 0 became two, so leg 2 is leg 3 now.
    expect(now.legs).toHaveLength(4);
    expect(legNow(before, now, { leg: 2, from: at(10.5) })).toBe(3);
    expect(legNow(before, now, { leg: 0, from: at(10.01) })).toBe(0);
    expect(legNow(before, now, { leg: 0, from: at(10.09, 49.05) })).toBe(1);
    expect(legNow(before, before, { leg: 1, from: at(10.3) })).toBe(1);
  });

  it("find a via point that moved", async () => {
    const one = await insertVia(trip, 0, 1, at(10.3, 49.05), tools);
    const two = await moveVia(one, 0, at(10.3, 49.05), at(10.3, 48.95), tools);
    const [a, b] = [one.stages[0]!, two.stages[0]!];
    expect(viaNow(a, b, at(10.3, 49.05))).toEqual(at(10.3, 48.95));
    expect(viaNow(a, a, at(10.3, 49.05))).toEqual(at(10.3, 49.05));
  });
});
