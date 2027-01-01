import { distanceKm, type LonLat } from "@wayline/domain";
import { useTranslation } from "react-i18next";
import { nearestPlace } from "../newTrip/places";
import { usePlaces } from "../newTrip/usePlaces";

/** Prefers the most important town this close to the farthest point. */
const NEAR_KM = 4;

/** Where a loop leads, for day trips without towns on the way. */
export function FarTown({ line }: { line: LonLat[] }) {
  const { t } = useTranslation("tripList");
  const { places } = usePlaces();
  const [start] = line;
  if (!places || !start) return null;
  const farthest = line.reduce((best, at) =>
    distanceKm(start, at) > distanceKm(start, best) ? at : best,
  );
  const towns = places.filter((place) => place.kind === "town");
  const town = nearestPlace(towns, farthest, NEAR_KM);
  return town && t("towards", { town: town.name });
}
