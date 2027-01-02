import { describe, expect, it } from "vitest";
import { decodeLine, encodeLine } from "./line";
import type {
  GenerateRequest,
  LonLat,
  Place,
  Stage,
  Trip,
  WeatherSample,
} from "./schema";
import { weatherAlongStage, type WindShares } from "./weather";
import {
  dayWind,
  headwindShare,
  isOpenRide,
  plansWithWind,
  reverseTrip,
  turnHint,
  windAt,
  windEffort,
  windStart,
} from "./wind";

const wind = (head: number, tail: number, avgSpeed = 20): WindShares => ({
  head,
  tail,
  cross: 1 - head - tail,
  dominant: head > tail ? "head" : "tail",
  avgSpeed,
});

describe("wind over days", () => {
  const days = [
    { wind: wind(0.8, 0.1), distance: 60_000 },
    { wind: wind(0.2, 0.7), distance: 40_000 },
    { wind: wind(1, 0, 5), distance: 50_000 },
  ];

  it("counts headwind share by distance, calm days as none", () => {
    expect(headwindShare(days)).toBeCloseTo((0.8 * 60 + 0.2 * 40) / 150);
  });

  it("weights head against tail by speed", () => {
    expect(windEffort(days)).toBeCloseTo(60 * 20 * 0.7 + 40 * 20 * -0.5);
  });
});

const surface = { paved: 1, gravel: 0, unpaved: 0 };
const place = (name: string, lon: number): Place => ({
  name,
  kind: "town",
  coord: [lon, 50],
});
const stage = (from: Place, to: Place, hotel?: string): Stage => {
  const line: LonLat[] = [from.coord, [from.coord[0] + 0.05, 50.1], to.coord];
  return {
    id: `${from.name}-${to.name}`,
    start: from,
    end: { ...to, locked: false, alternatives: [] },
    via: [],
    ...(hotel && { hotel: { osmId: hotel, name: hotel, coord: to.coord } }),
    legs: [
      {
        from: from.coord,
        to: to.coord,
        geometry: encodeLine(line),
        elevation: [200, 260, 230],
        distance: 20_000,
        ascent: 60,
        descent: 30,
        surface,
        provider: "test",
        profileHash: "touring",
      },
    ],
    stats: { distance: 20_000, ascent: 60, descent: 30, surface },
  };
};
const [a, b, c, d] = [
  place("Bamberg", 10.9),
  place("Haßfurt", 10.5),
  place("Schweinfurt", 10.2),
  place("Würzburg", 9.9),
] as [Place, Place, Place, Place];

describe("reverseTrip", () => {
  const trip = {
    name: "Bamberg – Würzburg",
    stages: [stage(a, b, "h1"), stage(b, c, "h2"), stage(c, d)],
    settings: { dayShares: [1, 0.5, 0.75] },
    trains: [],
  } as unknown as Trip;

  it("rides the stages backwards", () => {
    const back = reverseTrip(trip);
    const first = trip.stages[0]!;
    const last = trip.stages.at(-1)!;
    expect(back.stages[0]?.start.name).toBe(last.end.name);
    expect(back.stages.at(-1)?.end.name).toBe(first.start.name);
    expect(back.stages[0]?.stats.ascent).toBe(last.stats.descent);
    const line = decodeLine(back.stages[0]!.legs[0]!.geometry);
    expect(line[0]).toEqual(decodeLine(last.legs.at(-1)!.geometry).at(-1));
  });

  it("keeps each hotel at its town", () => {
    const back = reverseTrip(trip);
    const n = trip.stages.length;
    for (let i = 0; i < n - 1; i++) {
      expect(back.stages[i]?.end.name).toBe(trip.stages[n - 2 - i]?.end.name);
      expect(back.stages[i]?.hotel).toEqual(trip.stages[n - 2 - i]?.hotel);
    }
  });

  it("comes back to the same trip", () => {
    const twice = reverseTrip(reverseTrip(trip));
    expect(twice.stages.map((s) => s.legs)).toEqual(
      trip.stages.map((s) => s.legs),
    );
    expect(twice.name).toBe(trip.name);
  });

  it("swaps an A to B name and reverses day shares", () => {
    const back = reverseTrip(trip);
    expect(back.name).toBe("Würzburg – Bamberg");
    expect(back.settings.dayShares).toEqual([0.75, 0.5, 1]);
    const short = reverseTrip({ ...trip, name: "Bamberg – Würz" });
    expect(short.name).toBe("Würz – Bamberg");
  });
});

describe("wind of the ride day", () => {
  const sample = (time: string, windDirection: number): WeatherSample => ({
    time,
    temperature: 18,
    precipitation: 0,
    precipitationProbability: 0,
    windSpeed: 15,
    windDirection,
    apparentTemperature: 18,
    windGusts: 25,
    cloudCover: 0.5,
  });
  const samples = [
    sample("2027-06-01T23:00", 0),
    sample("2027-06-02T09:00", 270),
    sample("2027-06-02T13:00", 180),
  ];

  it("keeps the hours of the date", () => {
    expect(dayWind(samples, "2027-06-02")).toEqual([
      { hour: 9, from: 270, speed: 15 },
      { hour: 13, from: 180, speed: 15 },
    ]);
    expect(dayWind(samples, "2027-06-20")).toEqual([]);
  });

  it("takes the nearest hour", () => {
    const wind = dayWind(samples, "2027-06-02");
    expect(windAt(wind, 10)?.from).toBe(270);
    expect(windAt(wind, 12)?.from).toBe(180);
    expect(windAt([], 12)).toBeUndefined();
  });
});

describe("planning with the wind", () => {
  const request: GenerateRequest = {
    kind: "one-way",
    startStation: { name: "Bamberg", kind: "station", coord: [10.9, 49.9] },
    days: 1,
    kmPerDay: 60,
    maxAscentPerDay: 600,
    profile: "touring",
    startTime: "09:00",
    startDate: "2027-06-02",
    withWind: true,
  };

  it("applies to open rides and day loops", () => {
    expect(isOpenRide(request)).toBe(true);
    expect(plansWithWind(request)).toBe(true);
    expect(plansWithWind({ ...request, kind: "day-loop" })).toBe(true);
  });

  it("does not apply to other trips, or without a date or the switch", () => {
    const end: Place = { name: "Coburg", kind: "station", coord: [11, 50.3] };
    expect(isOpenRide({ ...request, endStation: end })).toBe(false);
    expect(plansWithWind({ ...request, endStation: end })).toBe(false);
    expect(plansWithWind({ ...request, days: 2 })).toBe(false);
    expect(plansWithWind({ ...request, kind: "multi-day-loop" })).toBe(false);
    expect(plansWithWind({ ...request, startDate: undefined })).toBe(false);
    expect(plansWithWind({ ...request, withWind: false })).toBe(false);
  });
});

describe("turnHint", () => {
  it("says the wind turned when the headwind grew since planning", () => {
    expect(turnHint({ headwind: 0.1 }, 0.9, 0.1)).toBe("turned");
  });

  it("only offers the better way when the ride was picked like that", () => {
    expect(turnHint({ headwind: 0.9 }, 0.9, 0.1)).toBe("better");
    expect(turnHint(undefined, 0.9, 0.1)).toBe("better");
  });

  it("is quiet when the other way does not help", () => {
    expect(turnHint({ headwind: 0.1 }, 0.5, 0.4)).toBeUndefined();
  });

  it("stays quiet once kept, until the headwind grows again", () => {
    expect(turnHint({ headwind: 0.6, kept: true }, 0.6, 0.1)).toBeUndefined();
    expect(turnHint({ headwind: 0.6, kept: true }, 0.8, 0.1)).toBe("turned");
  });

  it("counts a gain of exactly 20 points", () => {
    expect(turnHint(undefined, 0.6, 0.4)).toBe("better");
  });
});

describe("windStart", () => {
  const date = "2027-06-12";
  // 54 km due east: 3 h riding, 3 h 22 with breaks.
  const route = [
    { coord: [10, 50] as LonLat, km: 0 },
    { coord: [10.755, 50] as LonLat, km: 54 },
  ];
  const stats = { distance: 54_000, ascent: 0 };
  const start = (
    byHour: (hour: number) => { from: number; rain?: number },
    options: Partial<Parameters<typeof windStart>[1]> = {},
  ) =>
    windStart(
      (startTime) =>
        weatherAlongStage(
          route as Parameters<typeof weatherAlongStage>[0],
          { date, startTime, avgSpeed: 18 },
          (_, time) => {
            const { from, rain = 0 } = byHour(Number(time.slice(11, 13)));
            return {
              time,
              temperature: 15,
              apparentTemperature: 15,
              precipitation: rain,
              precipitationProbability: rain ? 1 : 0,
              windSpeed: 20,
              windGusts: 30,
              cloudCover: 0.5,
              windDirection: from,
            };
          },
        ),
      { stats, avgSpeed: 18, start: "09:00", ...options },
    );
  // From the east until noon, then from the west.
  const turnsAtNoon = (hour: number) => ({ from: hour < 12 ? 90 : 270 });

  it("waits for the wind to turn at noon", () => {
    const hint = start(turnsAtNoon);
    expect(hint?.start).toBe("12:00");
    expect(hint?.before).toBeGreaterThan(0.8);
    expect(hint?.after).toBe(0);
  });

  it("is quiet when the wind stays the same", () => {
    expect(start(() => ({ from: 90 }))).toBeUndefined();
  });

  it("does not trade headwind for rain", () => {
    expect(
      start((h) => ({ ...turnsAtNoon(h), rain: h < 12 ? 0 : 2 })),
    ).toBeUndefined();
  });

  it("leaves out starts that are over and rides in the dark", () => {
    const morning = (hour: number) => ({ from: hour < 12 ? 270 : 90 });
    expect(start(morning, { start: "11:00" })?.start).toBeDefined();
    expect(
      start(morning, { start: "11:00", earliest: "10:30" }),
    ).toBeUndefined();
    const daylight = {
      date,
      sunrise: `${date}T07:00`,
      sunset: `${date}T14:00`,
    };
    expect(start(turnsAtNoon, { daylight })?.start).not.toBe("12:00");
  });
});
