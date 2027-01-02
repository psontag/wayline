import { distanceKm, type Hotel, type LonLat } from "@wayline/domain";

/** A hotel as Claude found it on Booking.com. */
export type FoundHotel = {
  name: string;
  town?: string | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
  url?: string | undefined;
};

/** How the position was found. town: only the middle of the town is known. */
export type Precision = "exact" | "map" | "town";

const GENERIC = new Set(
  "hotel gasthof gasthaus pension garni landhotel restaurant haus am an der die das im in zum zur und and the by".split(
    " ",
  ),
);

function words(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !GENERIC.has(w));
}

/**
 * The hotel with the same name. Town names and words like "Hotel" don't
 * count: "Hotel Krone Kehl" is not "Hotel Rose Kehl". Undefined when two fit
 * equally well.
 */
export function sameHotel<T extends Pick<Hotel, "name">>(
  hotels: T[],
  name: string,
  town = "",
): T | undefined {
  const ignore = new Set(words(town));
  const own = (text: string) =>
    new Set(words(text).filter((w) => !ignore.has(w)));
  const wanted = own(name);
  const scored = hotels
    .map((hotel) => {
      const has = own(hotel.name);
      const shared = [...has].filter((w) => wanted.has(w)).length;
      const smaller = Math.min(has.size, wanted.size);
      return {
        hotel,
        fits: smaller > 0 && shared === smaller,
        score: shared / Math.max(has.size, wanted.size, 1),
      };
    })
    .filter((s) => s.fits)
    .sort((a, b) => b.score - a.score);
  const [first, second] = scored;
  return first && first.score !== second?.score ? first.hotel : undefined;
}

/** Straight km from a place to the nearest point of a line. */
export function kmToLine(at: LonLat, line: LonLat[]): number {
  return line.reduce((km, p) => Math.min(km, distanceKm(at, p)), Infinity);
}
