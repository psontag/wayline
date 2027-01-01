import { useQuery } from "@tanstack/react-query";
import type { Place } from "@wayline/domain";
import { useMemo } from "react";
import { sameStation, useHomeStation } from "../../data/homeStation";
import { useServices } from "../../data/ServicesProvider";
import { placeOptions } from "./places";

/** Towns and stations to start from, and the home station among them. */
export function usePlaces() {
  const { network } = useServices();
  const [station] = useHomeStation();
  const query = useQuery({
    queryKey: ["search"],
    queryFn: () => network.search(),
    staleTime: Infinity,
  });
  const places = useMemo(
    () => (query.data ? placeOptions(query.data) : undefined),
    [query.data],
  );
  const home = useMemo(
    (): Place | undefined =>
      places?.find((p) => p.kind === "station" && sameStation(p.name, station)),
    [places, station],
  );
  return { places, home, error: query.error, refetch: query.refetch };
}
