import type { TripGroup } from "@wayline/domain";

export const statusFilters = ["planned", "wanted", "completed"] as const;
export const lengthFilters = ["one", "several"] as const;

export type TripListSearch = {
  status?: Exclude<TripGroup, "draft">;
  length?: (typeof lengthFilters)[number];
  /** Part of a trip name or a town. */
  q?: string;
  /** Id of the open trip. */
  trip?: string;
};

/** Search params of the trip list. Owned by this screen. */
export function validateTripListSearch(
  search: Record<string, unknown>,
): TripListSearch {
  const status = statusFilters.find((s) => s === search.status);
  const length = lengthFilters.find((l) => l === search.length);
  const text = (value: unknown) =>
    typeof value === "string" && value ? value : undefined;
  const q = text(search.q);
  const trip = text(search.trip);
  return {
    ...(status && { status }),
    ...(length && { length }),
    ...(q && { q }),
    ...(trip && { trip }),
  };
}
