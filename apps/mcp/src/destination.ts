import { distanceKm, type LonLat } from "@wayline/domain";
import { z } from "zod";

export type Destination = { name: string; area: string; coord: LonLat };

const Match = z.object({
  type: z.string(),
  name: z.string(),
  lat: z.number(),
  lon: z.number(),
  category: z.string().optional(),
  areas: z
    .array(z.object({ name: z.string(), default: z.boolean().optional() }))
    .default([]),
});

export const USER_AGENT = { "User-Agent": "Wayline (bike trip planner)" };
const TIMEOUT_MS = 10_000;

/** Summits, castles, lakes and other places by name, best match first. */
export function parsePlaces(raw: unknown): Destination[] {
  return z
    .array(Match)
    .parse(raw)
    .filter((m) => m.type === "PLACE" && !m.category?.startsWith("guidepost"))
    .map((m) => ({
      name: m.name,
      area: m.areas.find((a) => a.default)?.name ?? "",
      coord: [m.lon, m.lat],
    }));
}

/**
 * The best match. Many places share a name, so of those the one nearest to
 * the start is meant.
 */
export function pickPlace(
  places: Destination[],
  start: LonLat,
): Destination | undefined {
  const name = places[0]?.name.toLowerCase();
  return places
    .filter((p) => p.name.toLowerCase() === name)
    .sort((a, b) => distanceKm(a.coord, start) - distanceKm(b.coord, start))[0];
}

/** Searches OpenStreetMap places at Transitous, as the web app does for addresses. */
export async function searchDestinations(text: string): Promise<Destination[]> {
  const url = new URL("https://api.transitous.org/api/v1/geocode");
  url.search = new URLSearchParams({ text, type: "PLACE" }).toString();
  const res = await fetch(url, {
    headers: USER_AGENT,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Transitous: ${res.status}`);
  return parsePlaces(await res.json());
}
