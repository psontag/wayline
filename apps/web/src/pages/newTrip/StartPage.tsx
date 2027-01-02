import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { dayRequests } from "@wayline/trips";
import { TextLink, TripKindCard } from "@wayline/ui";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useServices } from "../../data/ServicesProvider";
import { dayDefaults, leaveAt } from "../dayTrip/dayTrip";
import { RideDays } from "../dayTrip/RideDays";
import { useNow } from "../../components/useNow";
import { NextTrip } from "./NextTrip";
import { usePlaces } from "./usePlaces";

/** Lets this screen load its own data, such as the weather, first. */
const PRELOAD_DELAY_MS = 1000;

/** Start page: what to ride. */
export function StartPage() {
  const { t } = useTranslation("newTrip");
  const navigate = useNavigate();
  const router = useRouter();
  const { generator } = useServices();
  const { home } = usePlaces();
  const now = useNow();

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

  // The next screens need the map, which is large. Load it ahead of the click.
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const to of ["/day", "/multi", "/explore"] as const) {
        void router.preloadRoute({ to });
      }
    }, PRELOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="mx-auto flex w-full max-w-choice flex-col gap-4 p-4 md:my-auto md:gap-5 md:p-6">
      <NextTrip today={now.date} />
      <h1 className="text-xl font-extrabold tracking-tight md:text-2xl">
        {t("startWith.title")}
      </h1>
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
          title={<Link to="/multi">{t("startWith.multi.title")}</Link>}
          text={t("startWith.multi.text")}
        />
        <TripKindCard
          kind="explore"
          title={<Link to="/explore">{t("startWith.explore.title")}</Link>}
          text={t("startWith.explore.text")}
        />
      </div>
      <p className="text-center text-sm text-text-muted">
        {t("startWith.import")}{" "}
        <TextLink asChild className="font-semibold">
          <Link to="/import">{t("startWith.importAction")}</Link>
        </TextLink>
      </p>
    </div>
  );
}
