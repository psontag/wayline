import type {
  GeoTown,
  LonLat,
  RoutePoint,
  StageWeather,
  WeatherSample,
} from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { wayStops, wayWeather } from "./wayStops";

// 90 km due north, a point per km, 1 km = 0.009°.
const north = (km: number): LonLat => [10, 50 + km * 0.009];
const route = (ele: (km: number) => number = () => 200): RoutePoint[] =>
  Array.from({ length: 91 }, (_, km) => ({
    coord: north(km),
    ele: ele(km),
    km,
  }));

function town(
  name: string,
  km: number,
  place: GeoTown["place"] = "town",
  east = 0,
): GeoTown {
  const [lon, lat] = north(km);
  return {
    id: name,
    name,
    place,
    lon: lon + east,
    lat,
    hotelCount: 0,
    nodeId: null,
  };
}

const names = (stops: ReturnType<typeof wayStops>) =>
  stops.map((s) => (s.kind === "top" ? "top" : s.name));

describe("wayStops", () => {
  it("lists the towns the route goes through, in order", () => {
    const towns = [
      town("B", 60),
      town("A", 30),
      // About 7 km off the route.
      town("Far", 45, "city", 0.1),
    ];
    expect(names(wayStops(route(), towns))).toEqual(["A", "B"]);
  });

  it("prefers bigger towns where stops are close together", () => {
    const towns = [town("Village", 30, "village"), town("City", 33, "city")];
    expect(names(wayStops(route(), towns))).toEqual(["City"]);
  });

  it("leaves out towns next to the start and the end", () => {
    const towns = [town("Start", 1), town("End", 88)];
    expect(wayStops(route(), towns)).toEqual([]);
  });

  it("has the highest point of a hilly ride", () => {
    const hill = (km: number) => 200 + (km === 40 ? 120 : 0);
    expect(wayStops(route(hill), [])).toEqual([
      { km: 40, kind: "top", ele: 320 },
    ]);
  });
});

describe("wayWeather", () => {
  const sample = (values: Partial<WeatherSample>): WeatherSample => ({
    time: "2026-06-14T10:00",
    temperature: 15,
    apparentTemperature: 14,
    precipitation: 0,
    precipitationProbability: 0,
    windSpeed: 20,
    windDirection: 180,
    windGusts: 30,
    cloudCover: 0.5,
    ...values,
  });
  // 20 km an hour from 9:00, a headwind and rain on the second hour.
  const weather = {
    points: [0, 20, 40, 60].map((km, i) => ({
      km,
      coord: north(km),
      time: `2026-06-14T${String(9 + i).padStart(2, "0")}:00`,
      sample: sample(
        i === 1
          ? { windDirection: 0, precipitation: 1, apparentTemperature: 9 }
          : {},
      ),
    })),
  } as StageWeather;

  it("says the main wind and the strongest rain", () => {
    expect(wayWeather(weather, 10, 20)).toEqual({
      feelsLike: 14,
      wind: { kind: "tail", speed: 20 },
      rain: 0,
    });
    expect(wayWeather(weather, 20, 50)).toEqual({
      feelsLike: 9,
      wind: { kind: "head", speed: 20 },
      rain: 1,
    });
  });

  it("skips rain on less than a km", () => {
    expect(wayWeather(weather, 39.5, 60)?.rain).toBe(0);
  });
});
