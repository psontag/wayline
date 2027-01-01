import { distanceKm, routePoints } from "./line";
import {
  type LonLat,
  type Stats,
  Trip,
  type TripKind,
  type TripStatus,
} from "./schema";
import { tripStats } from "./stats";
import { addDays } from "./time";

/**
 * Validate stored trip JSON. Older schema versions are migrated here
 * once they exist.
 */
export function parseTrip(data: unknown): Trip {
  return Trip.parse(data);
}

/** What the trip list shows. */
export type TripSummary = {
  id: string;
  name: string;
  kind: TripKind;
  owner: string;
  /** Someone else's trip, shared with the current user. */
  shared?: boolean;
  status?: TripStatus;
  startDate?: string;
  updatedAt: string;
  stageCount: number;
  stats: Stats;
  /** Towns on the way, to tell trips with the same name apart. */
  via: string[];
  /** Coarse line of the whole trip, for the overview map. */
  preview: LonLat[];
};

/** Where a trip shows in the trip list. */
export type TripGroup = "planned" | "wanted" | "completed" | "draft";

type Dated = Pick<TripSummary, "status" | "startDate" | "stageCount">;

/** Date of the last day. Undefined without a start date. */
export function lastDay({ startDate, stageCount }: Omit<Dated, "status">) {
  return startDate && addDays(startDate, Math.max(0, stageCount - 1));
}

/** Group of a trip. */
export function tripGroup({ status, startDate }: Dated): TripGroup {
  return status ?? (startDate ? "planned" : "wanted");
}

/** The dates of a kept trip are over and nobody said whether it was ridden. */
export function asksIfRidden(trip: Dated, today: string): boolean {
  const last = lastDay(trip);
  return !trip.status && !!last && last < today;
}

/**
 * The trip to show first: under way or starting by tomorrow. Kept trips go
 * before drafts, then the next one, then the one changed last.
 */
export function nextTrip(
  trips: TripSummary[],
  today: string,
): TripSummary | undefined {
  const tomorrow = addDays(today, 1);
  const order = (trip: TripSummary) =>
    `${trip.status === "draft" ? 1 : 0}${trip.startDate}`;
  return trips
    .filter((trip) => {
      const last = lastDay(trip);
      return (
        !trip.shared &&
        trip.status !== "completed" &&
        !!trip.startDate &&
        trip.startDate <= tomorrow &&
        !!last &&
        last >= today
      );
    })
    .sort(
      (a, b) =>
        order(a).localeCompare(order(b)) ||
        b.updatedAt.localeCompare(a.updatedAt),
    )[0];
}

/** Days a draft stays after the last change. */
const DRAFT_DAYS = 30;
/** Days a dated draft stays after its last day, in case it was ridden. */
const DATED_DRAFT_DAYS = 7;

/** Last date a draft stays, if nobody keeps it. */
export function draftEnds(
  trip: Omit<Dated, "status"> & Pick<TripSummary, "updatedAt">,
): string {
  const changed = trip.updatedAt.slice(0, 10);
  const last = lastDay(trip);
  if (!last) return addDays(changed, DRAFT_DAYS);
  return addDays(last > changed ? last : changed, DATED_DRAFT_DAYS);
}

export function isExpiredDraft(
  trip: Dated & Pick<TripSummary, "updatedAt">,
  now: Date,
): boolean {
  return (
    trip.status === "draft" && draftEnds(trip) < now.toISOString().slice(0, 10)
  );
}

/** A draft becomes a normal trip. */
export function keepTrip(trip: Trip): Trip {
  if (trip.status !== "draft") return trip;
  const kept = { ...trip };
  delete kept.status;
  return kept;
}

/**
 * Sets or clears the start date. A trip that was over before `today` is
 * completed, others are planned or wanted again.
 */
export function withStartDate(
  trip: Trip,
  startDate: string | undefined,
  today: string,
): Trip {
  const next = { ...trip };
  delete next.status;
  delete next.startDate;
  // Was for the old date.
  delete next.plannedWind;
  if (!startDate) return next;
  const last = lastDay({ startDate, stageCount: trip.stages.length });
  return last && last < today
    ? { ...next, startDate, status: "completed" }
    : { ...next, startDate };
}

/**
 * Trip name: "Start – End" one way, "Loop from Start" when it ends where it
 * starts, "Loop from Start via Town" to tell day loops apart. `reverseTrip`
 * relies on the " – ". Stations go by their town.
 */
export function tripTitle(from: string, to?: string, via?: string): string {
  const [a, b] = [townOf(from), to && townOf(to)];
  if (b && b !== a) return `${a} – ${b}`;
  return via ? `Loop from ${a} via ${via}` : `Loop from ${a}`;
}

/** Name of a day ride that turns at a town and comes back the same way. */
export function outAndBackTitle(from: string, turn: string): string {
  return `${townOf(from)} to ${turn} and back`;
}

const STATION_WORDS = /\s+(Hauptbahnhof|Hbf\.?|Bahnhof|Bf\.?)$/i;

/**
 * The town of a station name, without station words and notes in brackets:
 * "Frankfurt (Main) Hbf" is Frankfurt.
 */
export function townOf(name: string): string {
  const town = name
    .replace(/\s*\([^)]*\)/g, "")
    .replace(STATION_WORDS, "")
    .trim();
  return town || name;
}

/** Bike routes are about this much longer than the straight line. */
const ROUTE_FACTOR = 1.3;
/** Below this share of the planned km, A to B needs detours to fill the days. */
const SHORT_SHARE = 0.7;

export type ShortTrip = {
  /** About this far by bike, rounded to 5 km. */
  km: number;
  /** Whole days that fit at the planned km per day. */
  days: number;
  /** km per day that fit the planned days, rounded to 5 km. */
  kmPerDay: number;
};

/**
 * A to B when it is much shorter than planned, else undefined. days
 * counts short days as parts of a day.
 */
export function shortTrip(
  from: LonLat,
  to: LonLat,
  days: number,
  kmPerDay: number,
  minKmPerDay = 20,
): ShortTrip | undefined {
  const km = distanceKm(from, to) * ROUTE_FACTOR;
  return shortTripKm(km, days, kmPerDay, minKmPerDay);
}

/** The same from the km by bike, when known. */
export function shortTripKm(
  km: number,
  days: number,
  kmPerDay: number,
  minKmPerDay = 20,
): ShortTrip | undefined {
  if (!(km < SHORT_SHARE * days * kmPerDay)) return undefined;
  const round = (v: number) => Math.round(v / 5) * 5;
  return {
    km: round(km),
    days: Math.max(1, Math.ceil(km / kmPerDay)),
    kmPerDay: Math.max(minKmPerDay, round(km / days)),
  };
}

/** Stops between the days, or the via points of a one-day trip. */
function townsOnTheWay({ stages }: Trip): string[] {
  const places =
    stages.length > 1
      ? stages.slice(0, -1).map((s) => s.end)
      : (stages[0]?.via ?? []).filter((p) => p.kind !== "custom");
  return [...new Set(places.map((p) => townOf(p.name)))];
}

export function summarizeTrip(trip: Trip, previewPoints = 64): TripSummary {
  const points = routePoints(trip.stages.flatMap((s) => s.legs));
  const step = Math.max(1, Math.ceil(points.length / previewPoints));
  const preview = points
    .filter((_, i) => i % step === 0 || i === points.length - 1)
    .map((p) => p.coord);
  return {
    id: trip.id,
    name: trip.name,
    kind: trip.kind,
    owner: trip.owner,
    ...(trip.status && { status: trip.status }),
    startDate: trip.startDate,
    updatedAt: trip.updatedAt,
    stageCount: trip.stages.length,
    stats: tripStats(trip.stages),
    via: townsOnTheWay(trip),
    preview,
  };
}
