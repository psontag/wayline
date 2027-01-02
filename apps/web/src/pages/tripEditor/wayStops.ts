import {
  distanceKm,
  type GeoTown,
  type LonLat,
  type RoutePoint,
  type StageWeather,
  CALM_KMH,
  bearing,
  relativeWind,
} from "@wayline/domain";
import type { RideWind } from "@wayline/ui";

export type WayStop =
  | { km: number; kind: "town"; name: string }
  | { km: number; kind: "top"; ele: number };

/** How close the route comes to the middle of a town it rides through. */
const NEAR_KM: Record<GeoTown["place"], number> = {
  city: 2,
  town: 1.5,
  village: 0.7,
};
const RANK: Record<GeoTown["place"], number> = { city: 0, town: 1, village: 3 };
/** The highest point beats villages. */
const TOP_RANK = 2;
/** A flat ride has no highest point worth a stop. */
const MIN_RISE_M = 50;
/** Stops keep this share of the ride between them, and at least some km. */
const GAP = 1 / 9;
const MIN_GAP_KM = 3;
/** Route points this far apart are enough to find towns. */
const STEP_KM = 0.2;
/** Degrees of latitude in a km, roughly. */
const DEGREES = 1 / 111;

/**
 * What a ride passes between its start and end, in order: the bigger towns
 * first, then the highest point, then villages, as many as fit.
 */
export function wayStops(points: RoutePoint[], towns: GeoTown[]): WayStop[] {
  const length = points.at(-1)?.km ?? 0;
  let last = -Infinity;
  const way = points.filter((p) => {
    if (p.km - last < STEP_KM) return false;
    last = p.km;
    return true;
  });
  const found: { stop: WayStop; rank: number; away: number }[] = [];
  for (const town of towns) {
    const coord: LonLat = [town.lon, town.lat];
    const reach = NEAR_KM[town.place];
    let best: { km: number; away: number } | undefined;
    for (const p of way) {
      if (Math.abs(p.coord[1] - town.lat) > reach * DEGREES) continue;
      const away = distanceKm(p.coord, coord);
      if (away <= reach && (!best || away < best.away))
        best = { km: p.km, away };
    }
    if (best) {
      found.push({
        stop: { km: best.km, kind: "town", name: town.name },
        rank: RANK[town.place],
        away: best.away,
      });
    }
  }
  const eles = points.map((p) => p.ele);
  const top = points[eles.indexOf(eles.reduce((a, b) => Math.max(a, b), 0))];
  const low = eles.reduce((a, b) => Math.min(a, b), Infinity);
  if (top && top.ele - low >= MIN_RISE_M) {
    found.push({
      stop: { km: top.km, kind: "top", ele: top.ele },
      rank: TOP_RANK,
      away: 0,
    });
  }
  const gap = Math.max(MIN_GAP_KM, length * GAP);
  const taken = [0, length];
  return found
    .sort((a, b) => a.rank - b.rank || a.away - b.away)
    .filter(({ stop }) => {
      if (taken.some((km) => Math.abs(km - stop.km) < gap)) return false;
      taken.push(stop.km);
      return true;
    })
    .map((f) => f.stop)
    .sort((a, b) => a.km - b.km);
}

export type WayWeather = {
  /** °C where the stretch starts. */
  feelsLike: number;
  wind: { kind: RideWind["kind"]; speed: number };
  /** mm per hour, the most on the stretch. */
  rain: number;
};

/** Rain on fewer km than this is not worth a line. */
const SHORT_RAIN_KM = 1;

/** The weather on the way from one km to another. */
export function wayWeather(
  { points }: StageWeather,
  from: number,
  to: number,
): WayWeather | undefined {
  const first = points[0];
  if (!first) return undefined;
  const km = { head: 0, cross: 0, tail: 0, calm: 0 };
  let speed = 0;
  let total = 0;
  let feelsLike = first.sample.apparentTemperature;
  let rain = 0;
  points.forEach((p, i) => {
    const next = points[i + 1];
    if (p.km <= from) feelsLike = p.sample.apparentTemperature;
    if (!next) return;
    const a = Math.max(from, p.km);
    const b = Math.min(to, next.km);
    if (b <= a) return;
    const { windSpeed, windDirection, precipitation } = p.sample;
    const kind =
      windSpeed < CALM_KMH
        ? "calm"
        : relativeWind(bearing(p.coord, next.coord), windDirection);
    km[kind] += b - a;
    speed += windSpeed * (b - a);
    total += b - a;
    if (b - a >= SHORT_RAIN_KM) rain = Math.max(rain, precipitation);
  });
  const kinds = ["tail", "cross", "head", "calm"] as const;
  return {
    feelsLike,
    wind: {
      kind: kinds.reduce((a, b) => (km[b] > km[a] ? b : a)),
      speed: total ? speed / total : first.sample.windSpeed,
    },
    rain,
  };
}
