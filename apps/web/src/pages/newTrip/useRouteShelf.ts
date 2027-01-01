import { useQuery } from "@tanstack/react-query";
import {
  dayShares,
  type LonLat,
  type Place,
  type ReachFile,
} from "@wayline/domain";
import { useMemo } from "react";
import { useServices } from "../../data/ServicesProvider";
import type { ReachFilter } from "./reach";
import { type ShelfRoute, shelfRoutes } from "./routeShelf";

type ShelfTrip = {
  date: string;
  days: number;
  time: string;
  backBy: string;
  /** Per day. */
  km: number;
};

/** Km of the whole trip: km per day times the days, short days in part. */
function tripKm({ days, time, backBy, km }: ShelfTrip): number {
  const shares = days === 1 ? [1] : dayShares(days, time, backBy);
  return shares.reduce((a, b) => a + b, 0) * km;
}

/**
 * Signed routes with stations in reach, and the best stretch for the trip.
 * Null: the data has no route stations or no train times.
 */
export function useRouteShelf(
  places: Place[],
  reach: ReachFile | null | undefined,
  filter: ReachFilter,
  trip: ShelfTrip,
  /** Wind effort of riding a line. Breaks near ties in train time. */
  wind?: (line: LonLat[]) => number,
): ShelfRoute[] | null | undefined {
  const services = useServices();
  const file = useQuery({
    queryKey: ["routeStations"],
    queryFn: () => services.routeStations(),
    staleTime: Infinity,
  });
  const stations = useMemo(() => {
    const out = new Map<string, Place>();
    for (const p of places) {
      if (p.kind === "station" && p.osmId) out.set(p.osmId, p);
    }
    return out;
  }, [places]);
  const km = tripKm(trip);
  const { date: startDate, days } = trip;
  return useMemo(() => {
    if (file.data === null || reach === null) return null;
    if (!file.data || !reach) return undefined;
    return shelfRoutes({
      file: file.data,
      reach,
      stations,
      filter,
      startDate,
      days,
      km,
      ...(wind && { wind }),
    });
  }, [file.data, reach, stations, filter, startDate, days, km, wind]);
}
