import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FakeRouting, loadGraph, Planners } from "@wayline/planner";
import { MockNetworkSource, OsmLodging } from "@wayline/providers";
import { readMockFile } from "@wayline/providers/testing";
import { placeOptions } from "@wayline/trips";
import { beforeAll, describe, expect, it } from "vitest";
import { Planning } from "./planning";
import { createServer } from "./server";
import type { TripView } from "./view/types";

const client = new Client({ name: "test", version: "0" });

beforeAll(async () => {
  const source = new MockNetworkSource(readMockFile);
  const graph = loadGraph(source);
  const planning = new Planning(async () => ({
    places: placeOptions(await source.search()),
    planners: new Planners(source),
    lodging: new OsmLodging(source),
    routing: new FakeRouting(() => graph),
  }));
  const [here, there] = InMemoryTransport.createLinkedPair();
  await createServer(planning).connect(there);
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
    const night = await call("other_stops", { tripId: ride.tripId, day: 1 });
    expect(night).toMatchObject({
      isError: true,
      data: "A one-day ride has no nights.",
    });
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
