import { encodeLine, type Leg, type LonLat } from "@wayline/domain";
import { expect, test } from "vitest";
import { parsePlaces, pickPlace } from "./destination";
import { pairRides } from "./rides";

const match = (name: string, lat: number, category = "castle_14") => ({
  type: "PLACE",
  name,
  category,
  lat,
  lon: 9,
  areas: [{ name: "Town", default: true }],
});

test("leaves out signposts", () => {
  const places = parsePlaces([
    match("Peak", 48, "guidepost_14"),
    match("Peak", 48.1, "peak_8"),
  ]);
  expect(places).toEqual([{ name: "Peak", area: "Town", coord: [9, 48.1] }]);
});

test("takes the nearest of places with the best matching name", () => {
  const places = parsePlaces([
    match("Castle", 53),
    match("Castle", 48.4),
    match("Castle Inn", 49),
  ]);
  expect(pickPlace(places, [9, 49])?.coord).toEqual([9, 48.4]);
});

const way = (...points: LonLat[]): Leg[] => [
  {
    from: points[0]!,
    to: points.at(-1)!,
    geometry: encodeLine(points),
    elevation: points.map(() => 0),
    distance: 10_000,
    ascent: 0,
    descent: 0,
    surface: { paved: 1, gravel: 0, unpaved: 0 },
    provider: "test",
    profileHash: "test",
  },
];

test("comes back another way when it is not much longer", () => {
  const out = way([9, 49], [9, 49.1]);
  const same = way([9, 49.1], [9, 49]);
  const other = way([9, 49.1], [9.05, 49.05], [9, 49]);
  const rides = pairRides([out], [same, other], 3);
  expect(rides).toHaveLength(1);
  expect(rides[0]?.back).toBe(other);
});
