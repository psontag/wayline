import type { LonLat, Place } from "@wayline/domain";
import { useMemo } from "react";
import { type AreaReach, areasInReach } from "../newTrip/areas";
import type { ReachFilter } from "../newTrip/reach";
import { partLine, type ShelfRoute } from "../newTrip/routeShelf";
import { tripWindows } from "../newTrip/tripWindows";
import { useAreas } from "../newTrip/useAreas";
import { useReach } from "../newTrip/useReach";
import { useRouteShelf } from "../newTrip/useRouteShelf";
import { useWhereWeather } from "../newTrip/useWhereWeather";
import {
  dayCounts,
  dryFirst,
  lineWind,
  wetDays,
  withAreaRain,
} from "../newTrip/whereWeather";
import type { ExploreTrip } from "./areaTrips";

/** Areas and signed routes by train from home, with the weather of the trip. */
export function useExplore(
  places: Place[],
  now: string,
  trip: ExploreTrip,
  filter: ReachFilter,
) {
  const { date, days } = trip;
  const reach = useReach(places, date, filter);
  const areaData = useAreas(reach.file, date, filter);
  const points = useMemo(() => areaCorners(areaData.areas), [areaData.areas]);
  const weather = useWhereWeather(points, now, date, days);
  const routes = useRouteShelf(places, reach.file, filter, trip, weather.wind);

  const areas = useMemo(
    () =>
      areaData.areas &&
      withAreaRain(areaData.areas, weather.weather, now, date, days),
    [areaData.areas, weather.weather, now, date, days],
  );
  const list = useMemo(() => areas && dryFirst(areasInReach(areas)), [areas]);
  const forecast = weather.weather && list;
  const counts = useMemo(() => forecast && dayCounts(forecast), [forecast]);
  const windows = useMemo(
    () => forecast && tripWindows(forecast, days),
    [forecast, days],
  );

  const wx = weather.trip;
  const onStretch = <T>(route: ShelfRoute, fn: (line: LonLat[]) => T) => {
    const line = stretchLine(route);
    return line && fn(line);
  };
  return {
    home: reach.home,
    /** Stations with a train from home. Null: no train times from there. */
    stations: reach.stations,
    /** All areas. Null: no areas or train times in the data. */
    areas,
    /** Areas within the max time, dry first, then fastest. */
    list,
    attribution: [areaData.attribution, reach.attribution]
      .filter(Boolean)
      .join(" | "),
    routes,
    counts,
    windows,
    loading: weather.loading,
    failed: weather.failed,
    ...(wx && {
      rain: (r: ShelfRoute) => onStretch(r, (line) => wetDays(wx, line)) ?? [],
      wind: (r: ShelfRoute) => onStretch(r, (line) => lineWind(wx, line)),
    }),
  };
}

/** Where to fetch the forecast: the areas within the max time. */
function areaCorners(
  areas: AreaReach[] | null | undefined,
): LonLat[] | undefined {
  const points = areas
    ?.filter((a) => !a.over)
    .flatMap(({ area: { bbox } }): LonLat[] => {
      const [w, s, e, n] = bbox;
      return [
        [w, s],
        [e, n],
      ];
    });
  return points?.length ? points : undefined;
}

/** The line of a route's stretch, from its start to its end. */
function stretchLine(route: ShelfRoute) {
  const s = route.stretch;
  const part = s && route.parts[s.part];
  return part && partLine(part, s.from.km, s.to.km);
}
