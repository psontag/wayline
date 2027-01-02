import { useQuery } from "@tanstack/react-query";
import type { Place } from "@wayline/domain";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useHomeAddress } from "../../data/homeAddress";
import { sameStation, useHomeStation } from "../../data/homeStation";
import { useServices } from "../../data/ServicesProvider";
import { placeOptions } from "@wayline/trips";

/** Towns and stations to start from, and home: the address, else the station. */
export function usePlaces() {
  const { t } = useTranslation("newTrip");
  const { network } = useServices();
  const [address] = useHomeAddress();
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
      address
        ? { name: t("home"), kind: "custom", coord: address.coord }
        : places?.find(
            (p) => p.kind === "station" && sameStation(p.name, station),
          ),
    [address, places, station, t],
  );
  return { places, home, error: query.error, refetch: query.refetch };
}
