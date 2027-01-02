import { parseTrip, type Trip } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { tripFromLink, tripLink } from "./tripLink";

const place = (name: string, lon: number) => ({
  name,
  kind: "town" as const,
  coord: [lon, 49.9] as [number, number],
});
const stats = {
  distance: 1000,
  ascent: 10,
  descent: 10,
  surface: { paved: 1, gravel: 0, unpaved: 0, unknown: 0 },
};
const trip = (website: string): Trip =>
  parseTrip({
    schemaVersion: 1,
    id: "from-the-chat",
    name: "Bamberg – Würzburg",
    owner: "someone",
    createdAt: "2027-01-02T10:00:00.000Z",
    updatedAt: "2027-01-02T10:00:00.000Z",
    kind: "one-way",
    startDate: "2027-05-08",
    settings: { profile: "touring", kmPerDay: 60, maxAscentPerDay: 900 },
    stages: [
      {
        id: "1",
        start: place("Bamberg", 10.9),
        end: { ...place("Würzburg", 9.9), locked: true },
        hotel: { osmId: "x", name: "Hôtel Test", coord: [9.9, 49.9], website },
        legs: [],
        stats,
      },
    ],
    sharedWith: ["a@example.com"],
  });

const APP = "https://wayline.example";
const packed = async (t: Trip) => new URL(await tripLink(APP, t)).hash.slice(1);

describe("tripLink", () => {
  it("brings the trip over as a draft", async () => {
    const link = await tripLink(APP, trip("https://example.com/"));
    expect(link).toMatch(/^https:\/\/wayline\.example\/open#[\w-]+$/);
    const opened = await tripFromLink(new URL(link).hash.slice(1));
    expect(opened).toMatchObject({
      name: "Bamberg – Würzburg",
      startDate: "2027-05-08",
      status: "draft",
      owner: "",
      sharedWith: [],
    });
    expect(opened.stages[0]?.hotel).toMatchObject({
      name: "Hôtel Test",
      website: "https://example.com/",
    });
    expect(opened.proposed).toEqual(opened.stages);
  });

  it("gives the same link the same id and a changed trip another", async () => {
    const text = await packed(trip("https://example.com/"));
    const first = await tripFromLink(text);
    expect((await tripFromLink(text)).id).toBe(first.id);
    const other = await tripFromLink(await packed(trip("https://a.example/")));
    expect(other.id).not.toBe(first.id);
  });

  it("drops websites that are not https", async () => {
    const opened = await tripFromLink(
      await packed(trip("javascript:alert(1)")),
    );
    expect(opened.stages[0]?.hotel).toBeDefined();
    expect(opened.stages[0]?.hotel?.website).toBeUndefined();
  });

  it("rejects a link without a trip", async () => {
    for (const text of ["", "abc", "%%%"]) {
      await expect(tripFromLink(text)).rejects.toMatchObject({
        code: "INVALID",
      });
    }
  });
});
