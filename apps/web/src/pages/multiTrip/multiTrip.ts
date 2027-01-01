import {
  addDays,
  dayShares,
  GenerateRequest,
  type HotelBudget,
  type Place,
} from "@wayline/domain";
import type { Forecast } from "@wayline/providers";
import {
  cellDay,
  FORECAST_DAYS,
  type Rain,
  rainOf,
  ROUGH_AFTER_DAYS,
} from "../newTrip/whereWeather";

/** Where the trip ends. any: at the start or at a station with a train home. */
export const finishes = ["any", "start", "train", "place"] as const;
export type Finish = (typeof finishes)[number];

export const budgets = ["low", "mid", "high", "any"] as const;
export type Budget = (typeof budgets)[number];

export const kmChoices = [50, 60, 70, 80, 100];

export const multiDefaults = {
  days: 3,
  km: 70,
  finish: "any" as Finish,
  time: "09:00",
  backBy: "17:00",
  ascent: 900,
  budget: "mid" as Budget,
};

/** With "any", proposals per search: a few of each. */
const MIX = 3;

/** Without a forecast, the trip starts this many days from today. */
const DEFAULT_START = 7;

const sameCoord = (a: Place, b: Place) =>
  a.coord[0] === b.coord[0] && a.coord[1] === b.coord[1];

/** What keeps the trips from showing. */
export function missing(trip: {
  start: Place | undefined;
  end: Place | undefined;
  finish: Finish;
}): "start" | "end" | "sameEnd" | undefined {
  if (!trip.start) return "start";
  if (trip.finish !== "place") return undefined;
  if (!trip.end) return "end";
  return sameCoord(trip.start, trip.end) ? "sameEnd" : undefined;
}

/** The searches for a trip over several days. Loops first. */
export function multiRequests(trip: {
  start: Place;
  end?: Place | undefined;
  finish: Finish;
  date: string;
  days: number;
  time: string;
  backBy: string;
  km: number;
  ascent: number;
  budget: Budget;
}): GenerateRequest[] {
  const any = trip.finish === "any";
  const budget: HotelBudget | undefined =
    trip.budget === "any" ? undefined : trip.budget;
  const request = (kind: "multi-day-loop" | "one-way") =>
    GenerateRequest.parse({
      kind,
      startStation: trip.start,
      endStation: trip.finish === "place" ? trip.end : undefined,
      days: trip.days,
      kmPerDay: trip.km,
      maxAscentPerDay: trip.ascent,
      hotelBudget: budget,
      startDate: trip.date,
      startTime: trip.time,
      backBy: trip.backBy,
      dayShares: dayShares(trip.days, trip.time, trip.backBy),
      ...(any && { maxProposals: MIX }),
    });
  return [
    ...(any || trip.finish === "start" ? [request("multi-day-loop")] : []),
    ...(trip.finish !== "start" ? [request("one-way")] : []),
  ];
}

/** Rain on each forecast day from today. */
export function forecastRain(
  forecast: Forecast,
  today: string,
): (Rain | undefined)[] {
  return Array.from({ length: FORECAST_DAYS }, (_, i) => {
    const day = cellDay(forecast, addDays(today, i));
    return day && rainOf(day.rain);
  });
}

const WEIGHT: Record<Rain, number> = { dry: 0, showers: 1, wet: 3 };

/**
 * First day of the trip until the user picks one: the driest days from
 * tomorrow, without the rough end of the forecast. The earliest of equals.
 */
export function defaultDate(
  today: string,
  days: number,
  rain: (Rain | undefined)[] | undefined,
): string {
  let best: { start: number; score: number } | undefined;
  for (let start = 1; start + days - 1 <= ROUGH_AFTER_DAYS; start++) {
    let score = 0;
    for (const r of rain?.slice(start, start + days) ?? []) {
      score += r ? WEIGHT[r] : Infinity;
    }
    if (rain && score < (best?.score ?? Infinity)) best = { start, score };
  }
  return addDays(today, best?.start ?? DEFAULT_START);
}
