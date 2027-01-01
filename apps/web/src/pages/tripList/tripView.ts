import { type TripGroup, tripGroup, type TripSummary } from "@wayline/domain";
import { type RouteColor, routeColors } from "@wayline/ui";
import type { TripListSearch } from "./search";

/** Color of a trip, the same in the list, on the map and on every visit. */
export function tripColor(id: string): RouteColor {
  let hash = 0;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return routeColors[hash % routeColors.length] ?? "route1";
}

/** Small letters without accents, so "wurzburg" finds Würzburg. */
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export type TripFilter = {
  length?: TripListSearch["length"];
  q?: string;
};

/** Trips that fit the length and the search text. */
export function filterTrips(
  trips: TripSummary[],
  { length, q = "" }: TripFilter,
): TripSummary[] {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return trips.filter((trip) => {
    if (length && (trip.stageCount > 1 ? "several" : "one") !== length)
      return false;
    const text = plain([trip.name, ...trip.via].join(" "));
    return words.every((word) => text.includes(word));
  });
}

export type Totals = {
  trips: number;
  distance: number;
  ascent: number;
  days: number;
};

export type CompletedYear = {
  /** Undefined for trips without a date. */
  year: string | undefined;
  trips: TripSummary[];
  totals: Totals;
};

export type TripSections = {
  planned: TripSummary[];
  wanted: TripSummary[];
  completed: CompletedYear[];
  drafts: TripSummary[];
  shared: TripSummary[];
};

const byDate = (a: TripSummary, b: TripSummary) =>
  (a.startDate ?? "").localeCompare(b.startDate ?? "");

/** Trips by group. Planned: next first. Completed: latest first, per year. */
export function tripSections(
  trips: TripSummary[],
  today: string,
): TripSections {
  const own = trips.filter((trip) => !trip.shared);
  const of = (group: TripGroup) =>
    own.filter((trip) => tripGroup(trip, today) === group);
  const years = new Map<string | undefined, TripSummary[]>();
  for (const trip of of("completed").sort((a, b) => byDate(b, a))) {
    const year = trip.startDate?.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), trip]);
  }
  return {
    planned: of("planned").sort(byDate),
    wanted: of("wanted"),
    completed: [...years].map(([year, trips]) => ({
      year,
      trips,
      totals: totalsOf(trips),
    })),
    drafts: of("draft"),
    shared: trips.filter((trip) => trip.shared),
  };
}

function totalsOf(trips: TripSummary[]): Totals {
  const sum = (value: (trip: TripSummary) => number) =>
    trips.reduce((total, trip) => total + value(trip), 0);
  return {
    trips: trips.length,
    distance: sum((t) => t.stats.distance),
    ascent: sum((t) => t.stats.ascent),
    days: sum((t) => t.stageCount),
  };
}

/** Ids from one row to another, in list order. For Shift and click. */
export function idRange(ids: string[], from: string, to: string): string[] {
  const a = ids.indexOf(from);
  const b = ids.indexOf(to);
  if (a < 0 || b < 0) return [to];
  return ids.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/** Sections that the status filter leaves. Drafts and shared trips need All. */
export function sectionsFor(
  sections: TripSections,
  status: TripListSearch["status"],
): TripSections {
  if (!status) return sections;
  const none = {
    planned: [],
    wanted: [],
    completed: [],
    drafts: [],
    shared: [],
  };
  return { ...none, [status]: sections[status] };
}

export type MapTrip = { trip: TripSummary; style: TripGroup };

/** Trips on the map, with drafts only while their section is open. */
export function mapTrips(
  { planned, wanted, completed, drafts, shared }: TripSections,
  withDrafts: boolean,
): MapTrip[] {
  const as = (trips: TripSummary[], style: TripGroup) =>
    trips.map((trip) => ({
      trip,
      style: trip.status === "draft" ? "draft" : style,
    }));
  return [
    ...as(planned, "planned"),
    ...as(wanted, "wanted"),
    ...completed.flatMap((year) => as(year.trips, "completed")),
    ...as(shared, "planned"),
    ...(withDrafts ? as(drafts, "draft") : []),
  ];
}
