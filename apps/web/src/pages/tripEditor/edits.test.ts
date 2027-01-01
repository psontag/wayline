import {
  decodeLine,
  type LonLat,
  parseTrip,
  type Stage,
  type Trip,
} from "@wayline/domain";
import { straightLeg } from "@wayline/planner";
import { describe, expect, it } from "vitest";
import sample from "../../../public/data/mock/oberfranken/sample-trip.json";
import {
  ascentAlong,
  moveStop,
  routedStageIfEnding,
  stageIfEndingAt,
  toggleSavedHotel,
  toggleTrain,
} from "./edits";

const trip = parseTrip(sample);
const meta = { provider: "test", profileHash: "touring" };
const route = async (points: LonLat[]) =>
  points.slice(1).map((to, i) => straightLeg(points[i]!, to, meta));
const hotel = {
  osmId: "n1",
  name: "Hotel Test",
  coord: [11.5, 49.9] as LonLat,
};

describe("moveStop", () => {
  it("ends the last stage at the new place and drops saved trains home", async () => {
    const train = {
      from: "Home",
      to: "Away",
      departure: "2026-06-03T17:00",
      arrival: "2026-06-03T19:00",
      changes: 0,
      lines: ["RE 1"],
    };
    const withTrains: Trip = {
      ...trip,
      trains: [
        { ...train, direction: "there" },
        { ...train, direction: "back" },
      ],
    };
    const last = trip.stages.length - 1;
    const place = {
      name: "Other Station",
      kind: "station" as const,
      coord: [11.6, 50.0] as LonLat,
    };
    const next = await moveStop(withTrains, last, place, {
      route,
      nearestHotel: async () => hotel,
    });
    expect(next.stages).toHaveLength(trip.stages.length);
    expect(next.stages[last]!.end.name).toBe("Other Station");
    expect(next.stages[last]!.end.kind).toBe("station");
    expect(next.stages[last]!.legs.at(-1)!.to).toEqual(place.coord);
    expect(next.trains.map((t) => t.direction)).toEqual(["there"]);
  });

  it("moves the stop and routes the stages around it", async () => {
    const place = trip.stages[0]!.end.alternatives[0]!;
    const next = await moveStop(trip, 0, place, {
      route,
      nearestHotel: async () => hotel,
    });
    const [first, second] = next.stages;
    expect(first!.end.name).toBe(place.name);
    expect(first!.end.alternatives.map((a) => a.name)).toContain("Bayreuth");
    expect(first!.end.alternatives.map((a) => a.name)).not.toContain(
      place.name,
    );
    expect(first!.hotel).toEqual(hotel);
    expect(first!.legs[0]!.provider).toBe("test");
    expect(second!.start.coord).toEqual(place.coord);
    expect(second!.stats.distance).toBeCloseTo(
      second!.legs.reduce((km, l) => km + l.distance, 0),
    );
    expect(next.stages[2]).toBe(trip.stages[2]);
  });
});

describe("routedStageIfEnding", () => {
  it("gives the km and lines the stages have after picking the place", async () => {
    const place = trip.stages[0]!.end.alternatives[0]!;
    const choice = await routedStageIfEnding(trip, 0, place, route);
    const next = await moveStop(trip, 0, place, {
      route,
      nearestHotel: async () => hotel,
    });
    const lineOf = (i: number) =>
      next.stages[i]!.legs.flatMap((leg) => decodeLine(leg.geometry));
    expect(choice).toMatchObject({
      distance: next.stages[0]!.stats.distance,
      ascent: next.stages[0]!.stats.ascent,
      nextDistance: next.stages[1]!.stats.distance,
      line: lineOf(0),
      nextLine: lineOf(1),
    });
    // The same stages as moving the stop, without the hotel.
    expect(choice.stages.stage.legs).toEqual(next.stages[0]!.legs);
    expect(choice.stages.next).toEqual(next.stages[1]);
    expect(choice.line.at(-1)).toEqual(place.coord);
  });
});

describe("moveStop on a planned route", () => {
  // Two days east along the 49th parallel, three legs each.
  const at = (lon: number): LonLat => [lon, 49];
  const stage = (id: string, lons: number[], end: string): Stage => ({
    id,
    start: { name: "S", kind: "town" as const, coord: at(lons[0]!) },
    end: {
      name: end,
      kind: "town" as const,
      coord: at(lons.at(-1)!),
      locked: false,
      alternatives: [],
    },
    via: [],
    legs: lons
      .slice(1)
      .map((lon, i) => straightLeg(at(lons[i]!), at(lon), meta)),
    stats: trip.stages[0]!.stats,
  });
  const planned: Trip = {
    ...trip,
    stages: [
      stage("a", [10, 10.2, 10.4, 10.6], "Mitte"),
      stage("b", [10.6, 10.8, 11, 11.2], "Ende"),
    ],
  };

  it("keeps the route and routes only the leg at the new stop", async () => {
    const calls: LonLat[][] = [];
    const place = { name: "Neu", kind: "town" as const, coord: at(10.5) };
    const next = await moveStop(planned, 0, place, {
      route: async (points) => {
        calls.push(points);
        return route(points);
      },
      nearestHotel: async () => hotel,
    });
    expect(calls).toEqual([[at(10.4), at(10.5), at(10.6)]]);
    const [first, second] = next.stages;
    expect(first!.legs.slice(0, 2)).toEqual(
      planned.stages[0]!.legs.slice(0, 2),
    );
    expect(first!.legs.at(-1)!.to).toEqual(at(10.5));
    expect(second!.start.name).toBe("Neu");
    expect(second!.legs.slice(1)).toEqual(planned.stages[1]!.legs);
    // The whole trip is as long as before.
    const km = (t: Trip) =>
      t.stages.reduce(
        (sum, s) => sum + s.legs.reduce((a, l) => a + l.distance, 0),
        0,
      );
    expect(Math.abs(km(next) - km(planned))).toBeLessThan(10);
  });

  describe("after the stop moved before", () => {
    const proposed: Trip = { ...planned, proposed: planned.stages };
    const town = (name: string, coord: LonLat) => ({
      name,
      kind: "town" as const,
      coord,
    });
    const middle = town("Mitte", at(10.6));
    // Off the route, so a ride there and back would show in the km.
    const north = town("Nord", [10.5, 49.2]);
    const south = town("Süd", [10.9, 48.8]);
    const move = (from: Trip, day: number, place: typeof north) =>
      moveStop(from, day, place, { route, nearestHotel: async () => hotel });
    const legsOf = (t: Trip) => t.stages.map((s) => s.legs);

    it("gives the proposed route back at the proposed stop", async () => {
      const back = await move(await move(proposed, 0, north), 0, middle);
      expect(legsOf(back)).toEqual(legsOf(proposed));
    });

    it("gives a place the same route whatever the stop was", async () => {
      const direct = await move(proposed, 0, south);
      const after = await move(await move(proposed, 0, north), 0, south);
      expect(legsOf(after)).toEqual(legsOf(direct));
      const shown = await routedStageIfEnding(
        await move(proposed, 0, north),
        0,
        south,
        route,
      );
      expect(shown.distance).toBe(direct.stages[0]!.stats.distance);
      expect(shown.nextDistance).toBe(direct.stages[1]!.stats.distance);
    });

    it("does the same on the last day", async () => {
      const end = town("Ende", at(11.2));
      const moved = await move(proposed, 1, south);
      expect(legsOf(await move(moved, 1, end))).toEqual(legsOf(proposed));
    });
  });
});

describe("stageIfEndingAt", () => {
  const [stage, next] = trip.stages;

  it("matches the stage for the current stop", () => {
    const at = stageIfEndingAt(stage!, next, stage!.end.coord);
    expect(Math.abs(at.distance - stage!.stats.distance)).toBeLessThan(2000);
    expect(Math.abs(at.ascent - stage!.stats.ascent)).toBeLessThan(30);
    expect(Math.abs(at.nextDistance! - next!.stats.distance)).toBeLessThan(
      2000,
    );
  });

  it("moves km and ascent between today and tomorrow", () => {
    const place = stage!.end.alternatives[0]!;
    const at = stageIfEndingAt(stage!, next, place.coord);
    const both = stage!.stats.distance + next!.stats.distance;
    // The way off the route counts twice.
    expect(at.distance + at.nextDistance!).toBeGreaterThanOrEqual(both - 2000);
    expect(at.ascent).toBeLessThanOrEqual(
      stage!.stats.ascent + next!.stats.ascent,
    );
    expect(at.distance > stage!.stats.distance).toBe(
      at.ascent >= stage!.stats.ascent,
    );
  });

  it("has no next stage on the last day", () => {
    const last = trip.stages.at(-1)!;
    expect(stageIfEndingAt(last, undefined, last.end.coord).nextDistance).toBe(
      undefined,
    );
  });
});

describe("ascentAlong", () => {
  const point = (km: number, ele: number) => ({
    coord: [0, 0] as LonLat,
    km,
    ele,
  });

  it("ignores small ups and downs and ends at the stage ascent", () => {
    const points = [
      point(0, 100),
      point(1, 102),
      point(2, 100),
      point(3, 150),
      point(4, 140),
      point(5, 190),
    ];
    expect(ascentAlong(points, 50)).toEqual([0, 0, 0, 25, 25, 50]);
  });

  it("spreads the ascent over the km on a flat profile", () => {
    expect(ascentAlong([point(0, 100), point(2, 100)], 10)).toEqual([0, 10]);
  });
});

describe("toggleTrain", () => {
  const train = (departure: string) => ({
    direction: "there" as const,
    from: "Karlsruhe Hbf",
    to: "Bamberg",
    departure,
    arrival: "2026-11-07T09:28",
    changes: 1,
    lines: ["ICE 591", "RE 10"],
  });

  it("saves trains in time order and removes them again", () => {
    const one = toggleTrain(trip, train("2026-11-07T07:12"));
    const two = toggleTrain(one, train("2026-11-07T06:12"));
    expect(two.trains.map((t) => t.departure)).toEqual([
      "2026-11-07T06:12",
      "2026-11-07T07:12",
    ]);
    expect(toggleTrain(two, train("2026-11-07T07:12")).trains).toHaveLength(1);
  });
});

describe("toggleSavedHotel", () => {
  it("saves a hotel and removes it again", () => {
    const one = toggleSavedHotel(trip, hotel);
    expect(one.savedHotels).toEqual([hotel]);
    expect(toggleSavedHotel(one, hotel).savedHotels).toEqual([]);
  });
});
