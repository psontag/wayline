import { describe, expect, it } from "vitest";
import {
  addressUrl,
  parseAddresses,
  TransitousAddresses,
} from "./TransitousAddresses";

const matches = [
  {
    type: "ADDRESS",
    name: "Lange Straße 12",
    street: "Lange Straße",
    houseNumber: "12",
    zip: "96047",
    lat: 49.8917,
    lon: 10.8869,
    areas: [
      { name: "Bayern", adminLevel: 4, matched: false },
      { name: "Bamberg", adminLevel: 6, matched: true, default: true },
    ],
  },
  { type: "STOP", name: "Lange Straße", lat: 49.9, lon: 10.9, areas: [] },
  { type: "ADDRESS", name: "Lange Gasse", lat: 49.8, lon: 10.8, areas: [] },
];

describe("TransitousAddresses", () => {
  it("reads the street, the town and the point", () => {
    expect(parseAddresses(matches)).toEqual([
      {
        name: "Lange Straße 12",
        town: "96047 Bamberg",
        coord: [10.8869, 49.8917],
      },
      { name: "Lange Gasse", town: "", coord: [10.8, 49.8] },
    ]);
  });

  it("asks for addresses only", () => {
    const url = new URL(addressUrl("Lange Straße 12"));
    expect(url.searchParams.get("text")).toBe("Lange Straße 12");
    expect(url.searchParams.get("type")).toBe("ADDRESS");
  });

  it("reports a failed search", async () => {
    const addresses = new TransitousAddresses({
      fetch: () =>
        Promise.resolve({
          ok: false,
          status: 503,
          text: () => Promise.resolve(""),
        }),
    });
    await expect(addresses.search("Lange Straße")).rejects.toMatchObject({
      code: "PROVIDER_UNAVAILABLE",
    });
  });
});
