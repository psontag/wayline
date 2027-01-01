import type { TrainQuery } from "./links";
import { addDays } from "./time";

/** Trips this many days ahead show their trains without a click. */
const SOON_DAYS = 7;

/** True when the searched train runs today or in the next days. now: local time. */
export function isSoon(query: TrainQuery, now: string): boolean {
  const date = query.time?.slice(0, 10);
  const today = now.slice(0, 10);
  return !!date && date >= today && date <= addDays(today, SOON_DAYS);
}

/**
 * On the day of the train, a search by departure starts now at the
 * earliest. Steps of 5 minutes, so it does not change all the time.
 */
export function fromNow(query: TrainQuery, now: string): TrainQuery {
  const { time } = query;
  if (!time || query.arrival || time.slice(0, 10) !== now.slice(0, 10)) {
    return query;
  }
  const step = `${now.slice(0, 15)}${Number(now.slice(15)) < 5 ? 0 : 5}`;
  return step > time ? { ...query, time: step } : query;
}

/**
 * Long-distance trains and buses. A bike needs a reservation on them: IC,
 * ICE, EC, Railjet, night trains, TGV, Flixtrain and FlixBus.
 */
const RESERVATION = /^(ICE|ICD|IC|ECE|EC|RJX?|NJ|EN|TGV|FLX|FlixBus)\b/i;

/** A line like "ICE 591" needs a bike reservation. */
export function needsReservation(line: string): boolean {
  return RESERVATION.test(line.trim());
}

/** A connection with an IC, ICE or other long-distance leg. */
export function connectionNeedsReservation(c: { lines: string[] }): boolean {
  return c.lines.some(needsReservation);
}

/** Connections with at most one change, if there are any. Else all. */
export function preferFewChanges<T extends { changes: number }>(
  options: T[],
): T[] {
  const few = options.filter((o) => o.changes <= 1);
  return few.length ? few : options;
}
