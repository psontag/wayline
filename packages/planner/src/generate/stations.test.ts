import {
  distanceKm,
  type GenerateRequest,
  type GeoStation,
  type LonLat,
} from "@wayline/domain";
import { TiledNetworkSource } from "@wayline/providers";
import { readDataFile } from "@wayline/providers/testing";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Planners } from "./generate";

// Frozen, so results do not depend on the speed of the machine.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

const home: LonLat = [8.67542, 49.40347];
const open: GenerateRequest = {
  kind: "one-way",
  startStation: {
    name: "Heidelberg Hauptbahnhof",
    kind: "station",
    coord: home,
  },
  days: 1,
  kmPerDay: 60,
  maxAscentPerDay: 900,
  profile: "touring",
  startTime: "09:00",
};

/** Ends of the open day rides, with this many trains a day per station. */
async function ends(trains: (s: GeoStation) => number): Promise<LonLat[]> {
  const source = new TiledNetworkSource(readDataFile, "/data/mock/heidelberg");
  const load = source.places.bind(source);
  source.places = async (...args) => {
    const places = await load(...args);
    return {
      ...places,
      stations: places.stations.map((s) => ({ ...s, trains: trains(s) })),
    };
  };
  const planner = await new Planners(source).for(open);
  const result = await planner.generate(open);
  if (!result.ok) throw new Error(result.failedLimit);
  return result.proposals.map((p) => p.trip.stages.at(-1)!.end.coord);
}

describe("stations of open day rides", () => {
  it("prefers the ones with more trains", async () => {
    const same = await ends(() => 60);
    const at = (s: GeoStation, coords: LonLat[]) =>
      coords.some((c) => distanceKm(c, [s.lon, s.lat]) < 0.1);
    // The same ends, now without trains.
    const other = await ends((s) => (at(s, same) ? 0 : 60));
    const kept = other.filter((c) =>
      same.some((d) => distanceKm(c, d) < 0.1),
    ).length;
    expect(other.length).toBeGreaterThan(0);
    expect(kept).toBeLessThan(same.length / 2);
  });
});
