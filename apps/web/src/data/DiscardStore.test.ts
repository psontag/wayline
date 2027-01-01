import type { Discarded } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { LocalDiscardStore } from "./DiscardStore";
import { LocalTripStore, memoryStorage } from "./LocalTripStore";

const route = (id: string, day: number): Discarded => ({
  id,
  name: id,
  via: [],
  distance: 60_000,
  line: "_p~iF~ps|U_ulLnnqC",
  createdAt: `2027-01-0${day}T10:00:00.000Z`,
});

describe("LocalDiscardStore", () => {
  it("lists the last discarded first and brings routes back", async () => {
    const store = new LocalDiscardStore(memoryStorage());
    await store.add(route("a", 1));
    await store.add(route("b", 2));
    expect((await store.list()).map((r) => r.id)).toEqual(["b", "a"]);
    await store.remove("b");
    expect(await store.list()).toEqual([route("a", 1)]);
  });

  it("shares the storage with the trips", async () => {
    const storage = memoryStorage();
    await new LocalDiscardStore(storage).add(route("a", 1));
    expect(await new LocalTripStore({ storage }).list()).toEqual([]);
  });
});
