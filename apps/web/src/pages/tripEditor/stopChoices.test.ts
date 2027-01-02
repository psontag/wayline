import {
  distanceKm,
  type GeoTown,
  type LonLat,
  parseTrip,
  type Place,
  type Places,
} from "@wayline/domain";
import { fitsBudget } from "@wayline/providers";
import { describe, expect, it } from "vitest";
import places from "../../../public/data/mock/oberfranken/places.json";
import type { RoutedStageIfEnding } from "@wayline/trips";
import sample from "../../../public/data/mock/oberfranken/sample-trip.json";
import {
  awayFromStart,
  bedsNear,
  destinationStations,
  hasMovableDestination,
  hotelTowns,
  nearestTown,
  placeIndex,
  routeNear,
  stopChoices,
  withRouted,
  stopHotels,
  townSize,
} from "./stopChoices";

const trip = parseTrip(sample);
const index = placeIndex(places as Places);
const [stage, next] = trip.stages;

describe("destinationStations", () => {
  const last = trip.stages.at(-1)!;
  const found = destinationStations(last, index);

  it("lists train stops near the end, apart from each other", () => {
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThanOrEqual(6);
    for (const [i, place] of found.entries()) {
      expect(place.kind).toBe("station");
      expect(distanceKm(place.coord, last.end.coord)).toBeLessThanOrEqual(20);
      expect(distanceKm(place.coord, last.end.coord)).toBeGreaterThan(2);
      for (const other of found.slice(i + 1)) {
        expect(distanceKm(place.coord, other.coord)).toBeGreaterThan(2);
      }
    }
  });

  it("works only on trips that need not end at the start", () => {
    expect(hasMovableDestination({ ...trip, kind: "one-way" })).toBe(true);
    expect(hasMovableDestination({ ...trip, kind: "multi-day-loop" })).toBe(
      false,
    );
  });
});

describe("stopChoices", () => {
  it("lists the stop and its alternatives with context, shortest first", () => {
    const choices = stopChoices(trip, 0, index);
    expect(choices).toHaveLength(3);
    expect(choices.map((c) => c.distance)).toEqual(
      choices.map((c) => c.distance).sort((a, b) => a - b),
    );
    const current = choices.find((c) => c.current)!;
    expect(current.place.name).toBe("Bayreuth");
    expect(current.ascent).toBe(stage!.stats.ascent);
    expect(current.nextDistance).toBe(next!.stats.distance);
    expect(current.size).toBe("town");
    expect(current.beds!.total).toBeGreaterThan(10);
    expect(current.beds!.inBudget).toBeLessThanOrEqual(current.beds!.total);
    for (const c of choices) expect(c.nextDistance).toBeGreaterThan(0);
  });

  it("leaves out beds and size while places load", () => {
    const [choice] = stopChoices(trip, 0);
    expect(choice!.beds).toBeUndefined();
    expect(choice!.size).toBeUndefined();
  });
});

describe("awayFromStart", () => {
  it("drops alternatives close to where the day starts", () => {
    const s = stage!;
    const [lon, lat] = s.start.coord;
    const near: Place = {
      name: "Near",
      kind: "town",
      coord: [lon + 0.01, lat],
    };
    const far: Place = { name: "Far", kind: "town", coord: [lon + 0.5, lat] };
    expect(awayFromStart(s, [near, far]).map((p) => p.name)).toEqual(["Far"]);
  });
});

describe("withRouted", () => {
  it("uses routed km and lines for alternatives and keeps the current stop", () => {
    const choices = stopChoices(trip, 0);
    const current = choices.find((c) => c.current)!;
    const other = choices.find((c) => !c.current)!;
    const line: LonLat[] = [stage!.start.coord, other.place.coord];
    const routed = new Map<string, RoutedStageIfEnding>([
      [
        other.place.name,
        {
          distance: 1000,
          ascent: 5,
          nextDistance: 2000,
          line,
          stages: { stage: stage! },
        },
      ],
      [
        current.place.name,
        { distance: 9, ascent: 9, line: [], stages: { stage: stage! } },
      ],
    ]);
    const [first, ...rest] = withRouted(choices, routed);
    expect(first).toMatchObject({ place: other.place, distance: 1000, line });
    expect(rest.find((c) => c.current)).toEqual(current);
  });
});

describe("bedsNear", () => {
  it("counts in-budget hotels only with a budget", () => {
    const coord = stage!.end.coord;
    expect(bedsNear(index.hotels, coord).inBudget).toBeUndefined();
    const beds = bedsNear(index.hotels, coord, "low");
    expect(beds.inBudget).toBeLessThan(beds.total);
  });
});

describe("townSize", () => {
  it("finds the town by OSM id, else by name nearby", () => {
    expect(townSize(index.towns, stage!.end)).toBe("town");
    const noId = { ...stage!.end, osmId: undefined };
    expect(townSize(index.towns, noId)).toBe("town");
    expect(townSize(index.towns, { ...noId, name: "Nowhere" })).toBeUndefined();
  });
});

describe("stopHotels", () => {
  it("lists in-budget hotels first, each by detour", () => {
    const coord = stage!.end.coord;
    const route = routeNear(stage!, next, coord);
    const hotels = stopHotels(index.hotels, coord, route, "low");
    const fits = hotels.map((h) => fitsBudget(h, "low"));
    expect(fits.slice(fits.indexOf(false))).not.toContain(true);
    const inBudget = hotels.filter((h) => fitsBudget(h, "low"));
    const detours = inBudget.map((h) => h.detourKm);
    expect(detours).toEqual([...detours].sort((a, b) => a - b));
    expect(hotels.every((h) => h.distanceKm <= 5)).toBe(true);
  });
});

describe("nearestTown", () => {
  const town = index.towns[0]!;
  const at: [number, number] = [town.lon + 0.001, town.lat];

  it("finds the closest town as a place", () => {
    const found = nearestTown(index.towns, at, 5);
    expect(found?.km).toBeLessThan(0.5);
    expect(found?.place.kind).toBe("town");
  });

  it("finds nothing beyond the limit", () => {
    expect(nearestTown(index.towns, [0, 0], 5)).toBeUndefined();
  });
});

describe("hotelTowns", () => {
  const found = hotelTowns(index, stage!);

  it("lists towns with more than 8 hotels within 50 km of the stop", () => {
    expect(found.length).toBeGreaterThan(0);
    for (const town of found) {
      expect(town.hotels).toBeGreaterThan(8);
      expect(town.hotels).toBe(bedsNear(index.hotels, town.place.coord).total);
      expect(distanceKm(town.place.coord, stage!.end.coord)).toBeLessThan(50);
      expect(
        distanceKm(town.place.coord, stage!.start.coord),
      ).toBeGreaterThanOrEqual(10);
    }
  });

  it("keeps towns apart, so their hotels don't overlap", () => {
    for (const [i, town] of found.entries()) {
      expect(distanceKm(town.place.coord, stage!.end.coord)).toBeGreaterThan(
        10,
      );
      for (const other of found.slice(i + 1)) {
        expect(distanceKm(town.place.coord, other.place.coord)).toBeGreaterThan(
          10,
        );
      }
    }
  });

  it("prefers a town to a village next to it", () => {
    const town = (id: string, place: GeoTown["place"], lon: number) => ({
      id,
      name: id,
      place,
      lon,
      lat: 50,
      hotelCount: 0,
      nodeId: null,
    });
    // Hotels between both places, so the village counts them too.
    const hotels = Array.from({ length: 12 }, (_, i) => ({
      id: `h${i}`,
      name: `Hotel ${i}`,
      kind: "hotel" as const,
      lon: 11.32,
      lat: 50,
    }));
    const local = placeIndex({
      ...(places as Places),
      hotels,
      towns: [town("village", "village", 11.34), town("town", "town", 11.3)],
    });
    const day = {
      ...stage!,
      start: { ...stage!.start, coord: [10.5, 50] as LonLat },
      end: { ...stage!.end, coord: [11, 50] as LonLat },
    };
    expect(hotelTowns(local, day).map((t) => t.id)).toEqual(["town"]);
  });

  it("leaves out towns at taken places", () => {
    const [first] = found;
    const rest = hotelTowns(index, stage!, [first!.place.coord]);
    expect(rest.some((t) => t.id === first!.id)).toBe(false);
  });
});
