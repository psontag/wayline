import { WaylineError } from "@wayline/domain";
import { z } from "zod";
import type { Address, AddressProvider, HttpFetch } from "../types";

const RESULTS = 6;

const Match = z.object({
  type: z.string(),
  name: z.string(),
  lat: z.number(),
  lon: z.number(),
  street: z.string().optional(),
  houseNumber: z.string().optional(),
  zip: z.string().optional(),
  areas: z
    .array(z.object({ name: z.string(), default: z.boolean().optional() }))
    .default([]),
});

export function addressUrl(text: string): string {
  return `https://api.transitous.org/api/v1/geocode?text=${encodeURIComponent(text)}&type=ADDRESS&numResults=${RESULTS}`;
}

/** Addresses of a geocode search, best match first. */
export function parseAddresses(raw: unknown): Address[] {
  return z
    .array(Match)
    .parse(raw)
    .filter((m) => m.type === "ADDRESS")
    .map((m) => ({
      name: m.street && m.houseNumber ? `${m.street} ${m.houseNumber}` : m.name,
      town: [m.zip, m.areas.find((a) => a.default)?.name]
        .filter(Boolean)
        .join(" "),
      coord: [m.lon, m.lat],
    }));
}

/** Address search of Transitous, on OpenStreetMap data. */
export class TransitousAddresses implements AddressProvider {
  constructor(private options: { fetch: HttpFetch }) {}

  async search(text: string): Promise<Address[]> {
    let res: Awaited<ReturnType<HttpFetch>>;
    try {
      res = await this.options.fetch(addressUrl(text));
    } catch (error) {
      // Offline has its own code.
      if (error instanceof WaylineError) throw error;
      throw new WaylineError(
        "PROVIDER_UNAVAILABLE",
        `Transitous: ${String(error)}`,
      );
    }
    if (!res.ok) {
      throw new WaylineError(
        "PROVIDER_UNAVAILABLE",
        `Transitous: ${res.status}`,
      );
    }
    return parseAddresses(JSON.parse(await res.text()));
  }
}
