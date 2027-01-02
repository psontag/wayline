import { addDays, type Place } from "@wayline/domain";
import type { Forecast } from "@wayline/providers";
import type { Budget, Finish } from "@wayline/trips";
import {
  cellDay,
  FORECAST_DAYS,
  type Rain,
  rainOf,
  ROUGH_AFTER_DAYS,
} from "../newTrip/whereWeather";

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
