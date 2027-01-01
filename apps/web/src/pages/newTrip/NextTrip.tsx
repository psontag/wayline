import { useNavigate } from "@tanstack/react-router";
import { localTimeToDate, nextTrip } from "@wayline/domain";
import { LinkRow, useFormat } from "@wayline/ui";
import { Bike } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTrips } from "../../data/queries";
import { useTripActions } from "../tripList/TripActionsProvider";

/** The trip of today or tomorrow, to open it in one click. */
export function NextTrip({ today }: { today: string }) {
  const { t } = useTranslation("newTrip");
  const format = useFormat();
  const navigate = useNavigate();
  const { hidden } = useTripActions();
  const trips = (useTrips().data ?? []).filter((trip) => !hidden.has(trip.id));
  const trip = nextTrip(trips, today);
  if (!trip?.startDate) return null;

  const day =
    (localTimeToDate(today).getTime() -
      localTimeToDate(trip.startDate).getTime()) /
    86_400_000;
  const when =
    day < 0
      ? t("next.tomorrow")
      : day === 0
        ? t("next.today")
        : t("next.day", { day: Math.round(day) + 1, days: trip.stageCount });
  return (
    <LinkRow
      icon={<Bike aria-hidden />}
      title={trip.name}
      subtitle={[
        when,
        format.distance(trip.stats.distance),
        trip.via.length > 0 && t("next.via", { towns: format.list(trip.via) }),
        trip.status === "draft" && t("next.draft"),
      ]
        .filter(Boolean)
        .join(" · ")}
      onClick={() =>
        void navigate({ to: "/trips/$tripId", params: { tripId: trip.id } })
      }
    />
  );
}
