import type { Place } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import {
  areaRegion,
  areaRequests,
  type ExploreTrip,
  routeRequest,
  spreadStarts,
} from "./areaTrips";

const station = (name: string, lon: number): Place => ({
  name,
  kind: "station",
  coord: [lon, 49],
  osmId: name,
});
const stations = [station("A", 8), station("B", 8.1), station("C", 8.2)];
const bbox: [number, number, number, number] = [8, 48, 9, 49];
const trip: ExploreTrip = {
  finish: "any",
  date: "2026-11-14",
  days: 3,
  time: "09:00",
  backBy: "17:00",
  km: 70,
  ascent: 900,
  budget: "mid",
};
const kinds = (trip: ExploreTrip, picked?: Place) =>
  areaRequests(trip, stations, picked, bbox).map((r) => [
    r.startStation?.name,
    r.kind,
  ]);

describe("areaRequests", () => {
  it("tries the three fastest stations with one finish", () => {
    expect(kinds({ ...trip, finish: "start" })).toEqual([
      ["A", "multi-day-loop"],
      ["B", "multi-day-loop"],
      ["C", "multi-day-loop"],
    ]);
  });

  it("tries a loop and a one way trip from two stations with any", () => {
    expect(kinds(trip)).toEqual([
      ["A", "multi-day-loop"],
      ["A", "one-way"],
      ["B", "multi-day-loop"],
      ["B", "one-way"],
    ]);
  });

  it("uses only the picked station", () => {
    expect(kinds({ ...trip, finish: "train" }, stations[2])).toEqual([
      ["C", "one-way"],
    ]);
  });

  it("makes day rides for one day", () => {
    expect(kinds({ ...trip, days: 1 }, stations[0])).toEqual([
      ["A", "one-way"],
      ["A", "day-loop"],
    ]);
  });

  it("keeps the routes near the area", () => {
    const requests = areaRequests(trip, stations, undefined, bbox);
    expect(requests.every((r) => r.region)).toBe(true);
  });
});

describe("routeRequest", () => {
  const reach = { minutes: 30, changes: 0, reservation: false };
  const stretch = {
    part: 0,
    from: { place: stations[0]!, km: 0, reach },
    to: { place: stations[2]!, km: 70, reach },
    km: 70,
    trainMinutes: 60,
  };

  it.each([1, 3])("rides the stretch in %i days", (days) => {
    const request = routeRequest({ ...trip, days }, "Main-Radweg", stretch);
    expect(request).toMatchObject({
      kind: "one-way",
      days,
      route: "Main-Radweg",
      startStation: { name: "A" },
      endStation: { name: "C" },
    });
  });
});

describe("spreadStarts", () => {
  it("skips stations close to one already taken", () => {
    const near = [
      station("Hbf", 8.4),
      station("West", 8.45),
      station("Far", 8.8),
      station("Farther", 9.2),
    ];
    expect(spreadStarts(near, 3).map((s) => s.name)).toEqual([
      "Hbf",
      "Far",
      "Farther",
    ]);
  });

  it("falls back to close stations when too few are apart", () => {
    const near = [station("Hbf", 8.4), station("West", 8.45)];
    expect(spreadStarts(near, 2).map((s) => s.name)).toEqual(["Hbf", "West"]);
  });
});

describe("areaRegion", () => {
  const [request] = areaRequests(
    { ...trip, finish: "start" },
    stations,
    stations[0],
    bbox,
  );

  it("adds a margin around an area big enough for the trip", () => {
    const [w, s, e, n] = areaRegion([8, 48, 9.5, 49.2], request!);
    expect((8 - w) * 111.2 * Math.cos((48.6 * Math.PI) / 180)).toBeCloseTo(
      10,
      0,
    );
    expect((48 - s) * 111.2).toBeCloseTo(10, 0);
    expect((n - 49.2) * 111.2).toBeCloseTo(10, 0);
    expect(e).toBeGreaterThan(9.5);
  });

  it("grows a small area to fit the trip", () => {
    const [w, s, e, n] = areaRegion([8.4, 48.9, 8.5, 49], request!);
    // A loop of 210 km needs about 70 km across.
    expect((n - s) * 111.2).toBeGreaterThanOrEqual(70);
    expect((e - w) * 111.2 * Math.cos((49 * Math.PI) / 180)).toBeGreaterThan(
      70,
    );
  });
});
