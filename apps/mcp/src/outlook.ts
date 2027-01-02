import {
  addDays,
  bahnUrl,
  CALM_KMH,
  connectionNeedsReservation,
  fromNow,
  pointAtKm,
  preferFewChanges,
  RAIN_MM,
  type TrainQuery,
  trainQueries,
  type Trip,
} from "@wayline/domain";
import type {
  TrainOption,
  TrainProvider,
  WeatherProvider,
} from "@wayline/providers";
import { type StageForecast, stageForecast } from "@wayline/trips";
import type { DayWeather, TrainView } from "./view/types";

/** Days the forecast looks ahead, with today. */
const FORECAST_DAYS = 16;
/** The map does not wait longer for weather and trains. */
const MAX_WAIT_MS = 8000;

export type Outlook = {
  /** Per stage. Null without a forecast. */
  weather: (DayWeather | null)[];
  /** Why days have no weather. */
  noWeather?: { from: string } | "failed";
  trains: (TrainView & { others: TrainOption[] })[];
};

/** Undefined if it fails or takes too long. The trip shows without it. */
async function optional<T>(work: Promise<T>): Promise<T | undefined> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Took too long")), MAX_WAIT_MS);
  });
  try {
    return await Promise.race([work, late]);
  } catch (error) {
    console.error(error);
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function dayWeather(f: StageForecast, share: number): DayWeather {
  const clouds =
    f.points.reduce((sum, p) => sum + p.sample.cloudCover, 0) / f.points.length;
  const dry = f.maxPrecipitation < RAIN_MM;
  const { wind, temperature } = f;
  return {
    at: pointAtKm(f.route, (f.route.at(-1)?.km ?? 0) * share).coord,
    sky: !dry
      ? "rain"
      : clouds < 0.3
        ? "sun"
        : clouds < 0.7
          ? "partly"
          : "clouds",
    min: Math.round(temperature.min),
    max: Math.round(temperature.max),
    rain: dry ? 0 : Math.round(f.maxPrecipitation * 10) / 10,
    wind: wind.avgSpeed < CALM_KMH ? "calm" : wind.dominant,
    windKmh: Math.round(wind.avgSpeed),
  };
}

const sameStation = (a: string, b: string) => {
  const plain = (s: string) =>
    s.toLowerCase().replace(/hauptbahnhof|hbf|[^\p{L}\p{N}]/gu, "");
  return plain(a) === plain(b);
};

/** Weather on the way, and trains between home and the trip's ends. */
export async function outlook(
  trip: Trip,
  home: string,
  providers: { weather: WeatherProvider; trains: TrainProvider },
  /** Local time "YYYY-MM-DDTHH:MM" */
  now: string,
): Promise<Outlook> {
  const { startDate } = trip;
  if (!startDate || startDate < now.slice(0, 10)) {
    return { weather: trip.stages.map(() => null), trains: [] };
  }
  const { there, back } = trainQueries(trip, home);
  const ends = [trip.stages[0]?.start.name, trip.stages.at(-1)?.end.name];
  const atHome = ends.map((name) => !name || sameStation(name, home));
  const train = async (
    direction: TrainView["direction"],
    planned: TrainQuery | undefined,
  ): Promise<Outlook["trains"]> => {
    if (!planned?.time) return [];
    const query = { time: planned.time, ...fromNow(planned, now) };
    const found = await optional(providers.trains.connections(query));
    const options = preferFewChanges(found ?? []);
    // The last one that makes it to the start, the first one home.
    const best = direction === "there" ? options.at(-1) : options[0];
    return [
      {
        direction,
        from: query.from,
        to: query.to,
        url: bahnUrl(query),
        ...(!found && { failed: true }),
        ...(best && {
          best: { ...best, reservation: connectionNeedsReservation(best) },
        }),
        others: options.filter((o) => o !== best),
      },
    ];
  };
  const [days, toStart, toHome] = await Promise.all([
    optional(
      Promise.all(
        trip.stages.map((_, i) =>
          stageForecast(trip, i, (cell) => providers.weather.forecast(cell)),
        ),
      ),
    ),
    atHome[0] ? [] : train("there", there),
    atHome[1] ? [] : train("back", back),
  ]);
  const weather = trip.stages.map((_, i) => {
    const day = days?.[i];
    // The middle of a loop is often its destination, which has a pin.
    const loop = trip.kind === "day-loop";
    return day ? dayWeather(day, loop ? 1 / 4 : 1 / 2) : null;
  });
  return {
    weather,
    ...(!days
      ? { noWeather: "failed" }
      : !weather[0] && {
          noWeather: { from: addDays(startDate, 1 - FORECAST_DAYS) },
        }),
    trains: [...toStart, ...toHome],
  };
}
