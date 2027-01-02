import {
  addDays,
  type Daylight,
  type LonLat,
  type RoutePoint,
  routePoints,
  sampleAt,
  stageSpeed,
  stageStartTime,
  type StageWeather,
  type Trip,
  type WeatherSample,
  weatherAlongStage,
} from "@wayline/domain";
import { cellOf, type Forecast } from "@wayline/providers";

/**
 * Weather along a stage, plus what is needed to try other start times
 * without loading the forecasts again.
 */
export type StageForecast = StageWeather & {
  route: RoutePoint[];
  date: string;
  /** km/h over the stage, with time for climbing. */
  speed: number;
  forecastAt: (coord: LonLat, time: string) => WeatherSample | undefined;
  daylight?: Daylight;
};

/**
 * Weather along a stage at the expected time at each km. Null without a
 * start date or beyond the forecast range.
 */
export async function stageForecast(
  trip: Trip,
  stageIndex: number,
  forecast: (cell: LonLat) => Promise<Forecast>,
): Promise<StageForecast | null> {
  const stage = trip.stages[stageIndex];
  const date = trip.startDate && addDays(trip.startDate, stageIndex);
  const startTime = stageStartTime(trip.settings, stageIndex);
  const avgSpeed = trip.settings.avgSpeed;
  if (!stage || !date || !startTime || !avgSpeed) return null;
  const speed = stageSpeed(stage.stats, avgSpeed);
  const points = routePoints(stage.legs);
  const cells = new Map<string, LonLat>();
  for (const p of points) {
    const cell = cellOf(p.coord);
    cells.set(cell.join(), cell);
  }
  const forecasts = new Map<string, Forecast>();
  await Promise.all(
    [...cells.values()].map(async (cell) => {
      forecasts.set(cell.join(), await forecast(cell));
    }),
  );
  const forecastAt = (coord: LonLat, time: string) => {
    const f = forecasts.get(cellOf(coord).join());
    return f && sampleAt(f.samples, time);
  };
  const weather = weatherAlongStage(
    points,
    { date, startTime, avgSpeed: speed },
    forecastAt,
  );
  if (!weather) return null;
  const first = points[0] && forecasts.get(cellOf(points[0].coord).join());
  return {
    ...weather,
    route: points,
    date,
    speed,
    forecastAt,
    daylight: first?.daylight.find((d) => d.date === date),
  };
}
