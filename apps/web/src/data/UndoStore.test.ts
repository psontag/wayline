import { parseTrip, type Trip } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import sample from "../../public/data/mock/oberfranken/sample-trip.json";
import { memoryStorage } from "./LocalTripStore";
import { UndoStore } from "./UndoStore";

const trip = parseTrip(sample);
const named = (name: string): Trip => ({ ...trip, name });
const history = { past: [named("One"), named("Two")], future: [named("Four")] };

describe("UndoStore", () => {
  it("gives the history back to a new session", async () => {
    const storage = memoryStorage();
    await new UndoStore(storage).set(trip, history);
    expect(await new UndoStore(storage).get(trip)).toEqual(history);
  });

  it("has none once the trip was changed somewhere else", async () => {
    const store = new UndoStore(memoryStorage());
    await store.set(trip, history);
    const changed = { ...trip, updatedAt: "2030-01-01T00:00:00.000Z" };
    expect(await store.get(changed)).toBeUndefined();
  });

  it("keeps the last steps", async () => {
    const store = new UndoStore(memoryStorage());
    const past = Array.from({ length: 30 }, (_, i) => named(`Edit ${i}`));
    await store.set(trip, { past, future: [] });
    const kept = await store.get(trip);
    expect(kept?.past).toHaveLength(20);
    expect(kept?.past.at(-1)?.name).toBe("Edit 29");
  });

  it("drops the trip edited longest ago", async () => {
    const store = new UndoStore(memoryStorage());
    const trips = Array.from({ length: 11 }, (_, i) => ({
      ...trip,
      id: `trip-${i}`,
    }));
    for (const t of trips) await store.set(t, history);
    expect(await store.get(trips[0]!)).toBeUndefined();
    expect(await store.get(trips[1]!)).toEqual(history);
  });

  it("forgets a deleted trip", async () => {
    const store = new UndoStore(memoryStorage());
    await store.set(trip, history);
    await store.delete(trip.id);
    expect(await store.get(trip)).toBeUndefined();
  });
});
