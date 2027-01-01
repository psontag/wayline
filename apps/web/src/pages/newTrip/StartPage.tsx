import { Link, useNavigate } from "@tanstack/react-router";
import { Dialog, TextLink, TripKindCard } from "@wayline/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServices } from "../../data/ServicesProvider";
import { dayRequests, dayDefaults, leaveAt } from "../dayTrip/dayTrip";
import { RideDays } from "../dayTrip/RideDays";
import { timeNow, today } from "../../today";
import { TripListPage } from "../tripList/TripListPage";
import { usePlaces } from "./usePlaces";

/** New trip: what to ride, in a dialog over the trip list. */
export function StartPage() {
  const { t } = useTranslation("newTrip");
  const navigate = useNavigate();
  const { generator } = useServices();
  const { home } = usePlaces();
  const [now] = useState(() => ({ date: today(), time: timeNow() }));

  // A day trip is one click away, so its routes load while the user decides.
  useEffect(() => {
    if (!home) return;
    const [request] = dayRequests({
      ...dayDefaults,
      start: home,
      date: now.date,
      time: "09:00",
    });
    if (request) generator.prepare(request);
  }, [generator, home, now.date]);

  return (
    <>
      <TripListPage />
      <Dialog
        size="lg"
        open
        onOpenChange={(open) => !open && void navigate({ to: "/" })}
        title={t("startWith.title")}
      >
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <TripKindCard
            kind="day"
            title={t("startWith.day.title")}
            text={t("startWith.day.text")}
            className="md:col-span-2"
          >
            <RideDays
              start={home}
              now={now}
              onPick={(date) =>
                void navigate({
                  to: "/day",
                  search: { date, time: leaveAt(date, now) },
                })
              }
            />
          </TripKindCard>
          <TripKindCard
            kind="multi"
            title={
              <Link to="/plan" search={{ step: "trip" }}>
                {t("startWith.multi.title")}
              </Link>
            }
            text={t("startWith.multi.text")}
          />
          <TripKindCard
            kind="explore"
            title={<Link to="/plan">{t("startWith.explore.title")}</Link>}
            text={t("startWith.explore.text")}
          />
        </div>
        <p className="text-center text-sm text-text-muted">
          {t("startWith.import")}{" "}
          <TextLink asChild className="font-semibold">
            <Link to="/import">{t("startWith.importAction")}</Link>
          </TextLink>
        </p>
      </Dialog>
    </>
  );
}
