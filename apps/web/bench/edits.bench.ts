// Edits real proposals on the built route data and checks the results. Real
// days have a join every few km and ends beside the town. The mock has neither.
// Run: pnpm bench:edits. See docs/09-development.md.
import { readFile } from "node:fs/promises";
import {
  decodeLine,
  distanceKm,
  type LonLat,
  type Stage,
  type Trip,
  WaylineError,
} from "@wayline/domain";
import { Planners } from "@wayline/planner";
import { TiledNetworkSource } from "@wayline/providers";
import { readDataBytes, readDataFile } from "@wayline/providers/testing";
import { routeCounts } from "@wayline/router";
import { afterAll, describe, expect, it } from "vitest";
import { TRIPS } from "../../../packages/planner/bench/trips";
import { LocalRouting } from "../src/data/LocalRouting";
import { moveStop } from "../src/pages/tripEditor/edits";
import { insertVia } from "../src/pages/tripEditor/routeEdits";
import {
  riddenTwice,
  type RouteTools,
} from "../src/pages/tripEditor/routeThrough";

// BENCH_ONLY=Bamberg runs only the trips whose name contains it.
const only = process.env.BENCH_ONLY ?? "";
const NAMES = [
  "Loop Bamberg 3×60",
  "Würzburg to Bamberg 3×70",
  "Köln to Bonn 45",
].filter((name) => name.includes(only));
const PROPOSALS = 3;
const SPOTS = 5;
/** As in services.ts. */
const SNAP_KM = 0.5;
/** A route further from the dropped point did not follow it. */
const FAR_KM = 0.8;
const TWICE_KM = 0.5;
/** Share of drags that may ride more than TWICE_KM twice. */
const MAX_TWICE = 0.15;
/** A point this close to the route is on it, so dragging there is no edit. */
const ON_ROUTE_KM = 0.03;

type Row = {
  name: string;
  spots: number;
  /** Spots off the old route. */
  drags: number;
  ignored: number;
  far: number;
  twice: number;
  noRoute: number;
  stops: number;
  notBack: number;
  /** Nodes settled by the router per drag. */
  work: number[];
};
const rows: Row[] = [];

const lineOf = (stage: Stage) =>
  stage.legs.flatMap((leg) => decodeLine(leg.geometry));
const legsOf = (trip: Trip) =>
  trip.stages.map((s) => s.legs.map((leg) => leg.geometry));
const offKm = (line: LonLat[], at: LonLat) =>
  Math.min(...line.map((p) => distanceKm(p, at)));

/** A point some km from another one, in a direction that differs per n. */
function beside([lon, lat]: LonLat, km: number, n: number): LonLat {
  const angle = n * 2.4;
  const kmPerLon = 111.2 * Math.cos((lat * Math.PI) / 180);
  return [
    lon + (km * Math.cos(angle)) / kmPerLon,
    lat + (km * Math.sin(angle)) / 111.2,
  ];
}

/** Evenly spread spots of a day, each with its leg. */
function spotsOn(stage: Stage): { leg: number; at: LonLat }[] {
  const points = stage.legs.flatMap((l, leg) =>
    decodeLine(l.geometry).map((at) => ({ leg, at })),
  );
  return Array.from({ length: SPOTS }, (_, i) => {
    const spot = points[Math.floor(((i + 0.5) / SPOTS) * points.length)];
    if (!spot) throw new Error("A day without a line");
    return spot;
  });
}

async function setup() {
  const root = new URL("../public/data/", import.meta.url);
  const version =
    process.env.BENCH_DATA ||
    (JSON.parse(await readFile(new URL("latest.json", root), "utf8"))
      .version as string);
  const readUrl = async (url: string | URL | Request) => {
    try {
      return new Response(await readFile(new URL(String(url))));
    } catch {
      return new Response(null, { status: 404 });
    }
  };
  const routing = new LocalRouting(
    Promise.resolve(new URL(version, root).href),
    readUrl,
  );
  const tools: RouteTools = {
    route: (points) => routing.route(points, { profile: "touring" }),
    snap: async (at) => (await routing.snap(at, SNAP_KM)) ?? at,
  };
  const planners = new Planners(
    new TiledNetworkSource(readDataFile, `/data/${version}`, readDataBytes),
  );
  return { version, routing, tools, planners };
}

async function drag(trip: Trip, tools: RouteTools, row: Row) {
  for (const [day, stage] of trip.stages.entries())
    for (const [i, { leg, at }] of spotsOn(stage).entries()) {
      const to = beside(at, 1 + (i % 4), row.spots++);
      if (offKm(lineOf(stage), await tools.snap(to)) < ON_ROUTE_KM) continue;
      row.drags++;
      routeCounts.settled = 0;
      let next: Trip;
      try {
        next = await insertVia(trip, day, leg, to, tools);
      } catch (error) {
        if (!(error instanceof WaylineError) || error.code !== "NO_ROUTE")
          throw error;
        row.noRoute++;
        continue;
      } finally {
        row.work.push(routeCounts.settled);
      }
      const now = next.stages[day];
      if (next === trip || !now) {
        row.ignored++;
        continue;
      }
      if (offKm(lineOf(now), to) > FAR_KM) row.far++;
      if (riddenTwice(lineOf(now)) - riddenTwice(lineOf(stage)) > TWICE_KM)
        row.twice++;
    }
}

/** Moves each stop away and back. The trip must be as proposed again. */
async function moveStops(trip: Trip, { route, snap }: RouteTools, row: Row) {
  for (const [day, { end }] of trip.stages.slice(0, -1).entries()) {
    const n = row.stops++;
    const coord = await snap(beside(end.coord, 2, n));
    const edit = { route, nearestHotel: async () => undefined };
    const away = await moveStop(
      trip,
      day,
      { name: "Away", kind: "custom", coord },
      edit,
    );
    expect(legsOf(away), "the stop moved").not.toEqual(legsOf(trip));
    const back = await moveStop(away, day, end, edit);
    if (JSON.stringify(legsOf(back)) !== JSON.stringify(legsOf(trip)))
      row.notBack++;
  }
}

describe("edits", async () => {
  const { version, routing, tools, planners } = await setup();

  for (const name of NAMES)
    it(name, async () => {
      const request = TRIPS.find((t) => t.name === name)?.request;
      if (!request) throw new Error(`No trip "${name}" in trips.ts`);
      const planner = await planners.for(request);
      const result = await planner.generate(request, {
        routing,
        timeLimits: false,
      });
      if (!result.ok) throw new Error(`No proposals for ${name}`);
      const row: Row = {
        name,
        spots: 0,
        drags: 0,
        ignored: 0,
        far: 0,
        twice: 0,
        noRoute: 0,
        stops: 0,
        notBack: 0,
        work: [],
      };
      rows.push(row);
      for (const proposal of result.proposals.slice(0, PROPOSALS)) {
        const trip = { ...proposal.trip, proposed: proposal.trip.stages };
        await drag(trip, tools, row);
        await moveStops(trip, tools, row);
      }
      expect(row.drags).toBeGreaterThan(0);
      expect.soft(row.ignored, "drags ignored").toBe(0);
      expect.soft(row.far, "routes far from the point").toBe(0);
      expect.soft(row.noRoute, "drags without a route").toBe(0);
      expect
        .soft(row.twice / row.drags, "share with roads ridden twice")
        .toBeLessThanOrEqual(MAX_TWICE);
      expect.soft(row.notBack, "stops that don't go back").toBe(0);
    });

  afterAll(() => {
    const head = [
      "Trip",
      "Drags",
      "Ignored",
      `Over ${FAR_KM * 1000} m off`,
      `Over ${TWICE_KM * 1000} m twice`,
      "No route",
      "Stops moved",
      "Not back",
      "Routed k, median",
      "Routed k, most",
    ];
    const line = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
    const table = rows.map((r) => {
      const work = [...r.work].sort((a, b) => a - b);
      const k = (n = 0) => (n / 1000).toFixed(0);
      return line([
        r.name,
        r.drags,
        r.ignored,
        r.far,
        r.twice,
        r.noRoute,
        r.stops,
        r.notBack,
        k(work[Math.floor(work.length / 2)]),
        k(work.at(-1)),
      ]);
    });
    console.log(
      [
        `\nData ${version}\n`,
        line(head),
        line(head.map(() => "---")),
        ...table,
      ].join("\n"),
    );
  });
});
