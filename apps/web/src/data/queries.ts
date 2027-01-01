import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  addDays,
  type BBox,
  type Daylight,
  dayWind,
  headwindShare,
  type LonLat,
  type RoutePoint,
  reverseTrip,
  routePoints,
  sampleAt,
  type Stage,
  stageSpeed,
  stageStartTime,
  type StageWeather,
  type TrainQuery,
  type Trip,
  type WeatherSample,
  weatherAlongStage,
  windDays,
} from "@wayline/domain";
import { cellOf, type Forecast } from "@wayline/providers";
import { useServices } from "./ServicesProvider";

export const queryKeys = {
  me: ["me"] as const,
  trips: ["trips"] as const,
  discarded: ["discarded"] as const,
  shares: (id: string) => ["shares", id] as const,
  trip: (id: string) => ["trip", id] as const,
  forecast: (cell: LonLat) => ["forecast", ...cell] as const,
};

/** Email of the logged-in user. Null without a server. */
export function useMe() {
  const { me } = useServices();
  return useQuery({ queryKey: queryKeys.me, queryFn: me, staleTime: Infinity });
}

export function useShares(id: string, enabled = true) {
  const { trips } = useServices();
  return useQuery({
    queryKey: queryKeys.shares(id),
    queryFn: () => trips.shares(id),
    enabled,
  });
}

export function useSetShares(id: string) {
  const { trips } = useServices();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (emails: string[]) => trips.setShares(id, emails),
    onSuccess: (emails) => {
      client.setQueryData(queryKeys.shares(id), emails);
      client.setQueryData<Trip>(
        queryKeys.trip(id),
        (trip) => trip && { ...trip, sharedWith: emails },
      );
    },
  });
}

export function useTrips() {
  const { trips } = useServices();
  return useQuery({ queryKey: queryKeys.trips, queryFn: () => trips.list() });
}

export function useTrip(id: string, enabled = true) {
  const { trips } = useServices();
  return useQuery({
    queryKey: queryKeys.trip(id),
    queryFn: () => trips.get(id),
    enabled,
  });
}

/** Saves a trip. Fails with WaylineError CONFLICT if it changed meanwhile. */
export function useSaveTrip() {
  const { trips } = useServices();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (trip: Trip) => trips.save(trip),
    onSuccess: (saved) => {
      client.setQueryData(queryKeys.trip(saved.id), saved);
      void client.invalidateQueries({ queryKey: queryKeys.trips });
    },
  });
}

export function useDeleteTrip() {
  const { trips, undo } = useServices();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => trips.delete(id),
    onSuccess: (_, id) => {
      undo.delete(id).catch(console.warn);
      client.removeQueries({ queryKey: queryKeys.trip(id) });
      void client.invalidateQueries({ queryKey: queryKeys.trips });
    },
  });
}

export function useDuplicateTrip() {
  const { trips } = useServices();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      trips.duplicate(id, name),
    onSuccess: (copy) => {
      client.setQueryData(queryKeys.trip(copy.id), copy);
      void client.invalidateQueries({ queryKey: queryKeys.trips });
    },
  });
}

/** The route network, for surface colors in the elevation profile. */
export function useNetwork(bbox: BBox | undefined) {
  const { network } = useServices();
  return useQuery({
    queryKey: ["network", bbox],
    queryFn: () => network.network(bbox),
    enabled: !!bbox,
    staleTime: Infinity,
  }).data;
}

const FORECAST_STALE_MS = 2 * 60 * 60 * 1000;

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
 * Weather along a stage at the expected time at each km.
 * Data is null when the trip has no start date or the stage is beyond the
 * forecast range. Old data stays visible while new data loads.
 */
export function useWeather(trip: Trip | undefined, stageIndex: number) {
  const forecast = useForecast();
  const stage = trip?.stages[stageIndex];
  const date = trip?.startDate && addDays(trip.startDate, stageIndex);
  const startTime = trip && stageStartTime(trip.settings, stageIndex);
  const avgSpeed = trip?.settings.avgSpeed;

  return useQuery<StageForecast | null>({
    queryKey: [
      "weather",
      stage?.id,
      date,
      startTime,
      avgSpeed,
      stage && routeKey(stage),
    ],
    enabled: !!stage,
    placeholderData: keepPreviousData,
    queryFn: () =>
      trip && stage ? stageWeather(trip, stageIndex, forecast) : null,
  });
}

/**
 * Weather of every day of a trip. Data is null when any day has no
 * forecast. "reversed" gives the weather of the trip ridden the other way
 * round, with its days in that order.
 */
export function useTripWeather(
  trip: Trip | undefined,
  enabled = true,
  variant: "" | "reversed" = "",
) {
  const forecast = useForecast();
  return useQuery(tripWeatherQuery(trip, forecast, enabled, variant));
}

/** useTripWeather for many trips at once, e.g. all proposals. */
export function useTripsWeather(trips: Trip[]) {
  const forecast = useForecast();
  return useQueries({
    queries: trips.map((trip) => tripWeatherQuery(trip, forecast, true, "")),
  }).map((q) => q.data);
}

/** Headwind share of a trip, if its weather is already loaded. */
export function useLoadedHeadwind() {
  const client = useQueryClient();
  return (trip: Trip): number | undefined => {
    const days = client.getQueryData<StageWeather[] | null>(
      tripWeatherKey(trip, ""),
    );
    return days ? headwindShare(windDays(days, trip.stages)) : undefined;
  };
}

/** Changes with the length and the direction of the stage. */
function routeKey({ legs }: Stage) {
  const way = legs[0]?.geometry.slice(0, 24) ?? "";
  return way + legs.map((l) => `${l.geometry.length}:${l.distance}`).join();
}

function tripWeatherKey(trip: Trip | undefined, variant: "" | "reversed") {
  return [
    "tripWeather",
    trip?.id,
    variant,
    trip?.startDate,
    trip?.settings.avgSpeed,
    trip?.stages
      .map(
        (s, i) => `${s.id}:${routeKey(s)}:${stageStartTime(trip.settings, i)}`,
      )
      .join(","),
  ];
}

function tripWeatherQuery(
  trip: Trip | undefined,
  forecast: (cell: LonLat) => Promise<Forecast>,
  enabled: boolean,
  variant: "" | "reversed",
) {
  return {
    queryKey: tripWeatherKey(trip, variant),
    enabled: enabled && !!trip?.startDate,
    queryFn: async () => {
      if (!trip) return null;
      const ridden = variant === "reversed" ? reverseTrip(trip) : trip;
      const days = await Promise.all(
        ridden.stages.map((_, i) => stageWeather(ridden, i, forecast)),
      );
      return days.some((d) => !d) ? null : (days as StageWeather[]);
    },
  };
}

/** Forecasts of many cells, e.g. for the weather map. Off when empty. */
export function useWeatherGrid(cells: LonLat[]) {
  const forecast = useForecast();
  return useQuery({
    queryKey: ["weatherGrid", cells.map((c) => c.join()).join(";")],
    enabled: cells.length > 0,
    placeholderData: keepPreviousData,
    staleTime: FORECAST_STALE_MS,
    queryFn: () => Promise.all(cells.map(forecast)),
  });
}

/**
 * Hourly wind at a place on a date. Empty beyond the forecast. Off
 * without a place or date.
 */
export function useDayWind(
  coord: LonLat | undefined,
  date: string | undefined,
) {
  const forecast = useForecast();
  return useQuery({
    queryKey: ["dayWind", coord?.join(), date],
    enabled: !!coord && !!date,
    staleTime: FORECAST_STALE_MS,
    queryFn: async () =>
      coord && date
        ? dayWind((await forecast(cellOf(coord))).samples, date)
        : [],
  });
}

/** Fetches the forecast of a cell, cached. */
function useForecast() {
  const { weather } = useServices();
  const client = useQueryClient();
  return (cell: LonLat) =>
    client.fetchQuery({
      queryKey: queryKeys.forecast(cell),
      queryFn: () => weather.forecast(cell),
      staleTime: FORECAST_STALE_MS,
    });
}

async function stageWeather(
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

/** A few trains for a search with a time. Off without a time. */
export function useTrainOptions(query: TrainQuery | undefined) {
  const { trains } = useServices();
  const time = query?.time;
  return useQuery({
    queryKey: ["trains", query?.from, query?.to, time, query?.arrival],
    enabled: !!query?.from && !!query.to && !!time,
    staleTime: 30 * 60 * 1000,
    retry: 1,
    queryFn: ({ signal }) =>
      query && time ? trains.connections({ ...query, time }, { signal }) : [],
  });
}

/**
 * Whether a hotel website works, and its preview image. Undefined while
 * loading, without a server or when the check fails.
 */
export function useSiteInfo(url: string | undefined) {
  const { site } = useServices();
  const query = useQuery({
    queryKey: ["site", url],
    enabled: !!url,
    staleTime: Infinity,
    retry: false,
    queryFn: () => (url ? site(url) : null),
  });
  return query.data ?? undefined;
}
