import type { Place, Places } from "@wayline/domain";
import { searchIndex } from "@wayline/providers";
import { describe, expect, it } from "vitest";
import placesJson from "../../../apps/web/public/data/mock/oberfranken/places.json";
import {
  nearbyStation,
  nearestPlace,
  placeOptions,
  searchPlaces,
} from "./places";

const places = placeOptions(searchIndex(placesJson as Places));

describe("searchPlaces", () => {
  it("puts names that start with the query first, towns before stations", () => {
    const names = searchPlaces(places, "coburg").map((p) => p.name);
    expect(names[0]).toBe("Coburg");
    expect(searchPlaces(places, "coburg")[0]!.kind).toBe("town");
    expect(names).toContain("Coburg Nord");
  });

  it("shows big towns for an empty search", () => {
    const shown = searchPlaces(places, "");
    expect(shown.every((p) => p.kind === "town")).toBe(true);
    expect(shown.map((p) => p.name)).toContain("Bamberg");
  });

  it("finds the station next to a town", () => {
    const bamberg = places.find(
      (p) => p.kind === "town" && p.name === "Bamberg",
    )!;
    const near = nearbyStation(bamberg, places);
    expect(near?.station.kind).toBe("station");
    expect(near!.km).toBeLessThan(2);
  });

  it("shows a town name once, and the main station before villages", () => {
    const shown = searchPlaces(places, "bamberg");
    expect(shown.map((p) => `${p.kind} ${p.name}`).slice(0, 2)).toEqual([
      "town Bamberg",
      "station Bamberg",
    ]);
    const towns = shown.filter(
      (p) => p.kind === "town" && p.name === "Bamberg",
    );
    expect(towns).toHaveLength(1);
  });

  it("ignores case and accents", () => {
    expect(searchPlaces(places, "BAMBERG")[0]!.name).toBe("Bamberg");
    expect(searchPlaces(places, "goßweinstein")[0]!.name).toBe("Gößweinstein");
  });

  it("limits the results", () => {
    expect(searchPlaces(places, "a", 5)).toHaveLength(5);
  });
});

const town = (name: string, lon: number, lat: number): Place => ({
  name,
  kind: "town",
  coord: [lon, lat],
});

describe("nearestPlace", () => {
  const list = [town("Würzburg", 9.93, 49.79), town("Bamberg", 10.89, 49.89)];

  it("picks the nearest place", () => {
    expect(nearestPlace(list, [9.95, 49.8])?.name).toBe("Würzburg");
    expect(nearestPlace(list, [10.8, 49.9])?.name).toBe("Bamberg");
  });

  it("prefers the more important place close by", () => {
    const withVillage = [...list, town("Randersacker", 9.98, 49.76)];
    const at: [number, number] = [9.98, 49.765];
    expect(nearestPlace(withVillage, at)?.name).toBe("Randersacker");
    expect(nearestPlace(withVillage, at, 8)?.name).toBe("Würzburg");
  });

  it("picks nothing far from any place", () => {
    expect(nearestPlace(list, [10.4, 49.85])).toBeUndefined();
  });
});
