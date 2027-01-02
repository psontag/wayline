import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { decodeLine } from "@wayline/domain";
import { FakeRouting, loadGraph, Planners } from "@wayline/planner";
import {
  FakeTrains,
  FakeWeather,
  MockNetworkSource,
  OsmLodging,
} from "@wayline/providers";
import { readMockFile } from "@wayline/providers/testing";
import { placeOptions, tripFromLink } from "@wayline/trips";
import { beforeAll, describe, expect, it } from "vitest";
import { Planning } from "./planning";
import { createServer } from "./server";
import type { TripView } from "./view/types";

// A week before the trips.
const now = () => new Date("2027-05-01T10:00:00");
const client = new Client({ name: "test", version: "0" });

beforeAll(async () => {
  const source = new MockNetworkSource(readMockFile);
  const graph = loadGraph(source);
  const planning = new Planning(
    async () => ({
      places: placeOptions(await source.search()),
      planners: new Planners(source),
      lodging: new OsmLodging(source),
      routing: new FakeRouting(() => graph),
      weather: new FakeWeather({ now }),
      trains: new FakeTrains(),
    }),
    now,
  );
  const [here, there] = InMemoryTransport.createLinkedPair();
  await createServer(planning, "https://wayline.example").connect(there);
  await client.connect(here);
});

async function call(name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { text: string }[];
  return {
    // Each tool answers in its own shape.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: JSON.parse(first?.text ?? "null") as any,
    view: result.structuredContent as TripView | undefined,
    isError: !!result.isError,
  };
}

const openLink = (view: TripView | undefined) =>
  tripFromLink(new URL(view?.link ?? "").hash.slice(1));

const search = { start: "Bamberg", date: "2027-05-08", kmPerDay: 50 };

describe("planning in the chat", () => {
  it("finds trips, draws one and ends a day at a hotel", async () => {
    const { data } = await call("suggest_trips", { ...search, days: 2 });
    const [trip] = data.trips;
    expect(trip.days).toHaveLength(2);

    const { view } = await call("show_trip", { tripId: trip.tripId });
    expect(view?.days.map((d) => d.date)).toEqual(["2027-05-08", "2027-05-09"]);
    expect(view?.days[0]?.line.length).toBeGreaterThan(2);
    expect(view?.days[0]?.hotel).toBeUndefined();

    const [longitude, latitude] = view?.days[0]?.end ?? [0, 0];
    const moved = await call("use_hotel", {
      tripId: trip.tripId,
      day: 1,
      name: "Hotel Test",
      latitude: latitude + 0.005,
      longitude,
      price: "94 €",
    });
    expect(moved.isError).toBe(false);
    const [first, second] = moved.view?.days ?? [];
    expect(first?.hotel).toMatchObject({ name: "Hotel Test", price: "94 €" });
    expect(second?.start).toEqual(first?.end);

    for (const day of moved.view?.days ?? []) {
      expect(day.weather?.max).toBeGreaterThanOrEqual(day.weather?.min ?? 99);
    }

    const kept = await openLink(moved.view);
    expect(kept.stages).toHaveLength(2);
    expect(kept.stages[0]?.hotel?.name).toBe("Hotel Test");
    expect(kept.startDate).toBe("2027-05-08");
  });

  it("plans one day to a town and back", async () => {
    const { data } = await call("ride_to", {
      start: "Bamberg",
      destination: "Coburg",
    });
    const [ride] = data.trips;
    expect(ride.ways.map((w: { to: string }) => w.to)).toEqual([
      "Coburg",
      "Bamberg",
    ]);
    const { view } = await call("show_trip", { tripId: ride.tripId });
    expect(view?.thereAndBack).toBe(true);

    // Wayline has one stage per day, with a via between two legs.
    const [stage, ...more] = (await openLink(view)).stages;
    expect(more).toEqual([]);
    expect(stage?.start.name).toBe("Bamberg");
    expect(stage?.end.name).toBe("Bamberg");
    expect(stage?.via.map((v) => v.name)).toEqual(["Coburg"]);
    expect(stage?.legs).toHaveLength(2);
    const km = view?.days.reduce((sum, d) => sum + d.km, 0) ?? 0;
    expect((stage?.stats.distance ?? 0) / 1000).toBeCloseTo(km);
    for (const leg of stage?.legs ?? []) {
      expect(leg.elevation).toHaveLength(decodeLine(leg.geometry).length);
    }
    const night = await call("other_stops", { tripId: ride.tripId, day: 1 });
    expect(night).toMatchObject({
      isError: true,
      data: "A one-day ride has no nights.",
    });
  });

  it("shows trains from and to another home", async () => {
    const { data } = await call("suggest_trips", { ...search, days: 2 });
    const { tripId } = data.trips[0];
    const { view } = await call("show_trip", { tripId, home: "Nürnberg" });
    const [there, back] = view?.trains ?? [];
    expect(there).toMatchObject({ direction: "there", from: "Nürnberg" });
    expect(there?.best?.arrival.slice(0, 10)).toBe("2027-05-08");
    expect(back).toMatchObject({ direction: "back", to: "Nürnberg" });
    expect(back?.best?.departure.slice(0, 10)).toBe("2027-05-09");
  });

  it("says from when there is a forecast", async () => {
    const date = "2027-07-20";
    const { data } = await call("suggest_trips", { ...search, date, days: 2 });
    const { tripId } = data.trips[0];
    const { view } = await call("show_trip", { tripId });
    expect(view?.noWeather).toEqual({ from: "2027-07-05" });
    expect(view?.days[0]?.weather).toBeUndefined();
  });

  it("says which town it does not know", async () => {
    const result = await call("suggest_trips", {
      ...search,
      start: "Atlantis",
      days: 2,
    });
    expect(result.isError).toBe(true);
    expect(result.data).toContain("Atlantis");
  });
});
