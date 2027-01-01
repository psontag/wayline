import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { addDays, type Place } from "@wayline/domain";
import {
  PanelHeader,
  PanelSection,
  SegmentedControl,
  TextLink,
} from "@wayline/ui";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorScreen } from "../../components/ErrorPanel";
import { useNow } from "../../components/useNow";
import { dayDefaults } from "../dayTrip/dayTrip";
import { multiDefaults } from "../multiTrip/multiTrip";
import { AreasSection } from "../newTrip/AreasSection";
import { DaysSection } from "../newTrip/DaysSection";
import { NewTripMap } from "../newTrip/NewTripMap";
import { defaultReachFilter, type ReachFilter } from "../newTrip/reach";
import { RouteSection } from "../newTrip/RouteSection";
import { TrainSection } from "../newTrip/TrainSection";
import { usePlaces } from "../newTrip/usePlaces";
import { type ExploreTrip, routeRequest } from "./areaTrips";
import { ExploreTrips } from "./ExploreTrips";
import { type ExploreSearch, type ExploreTab, exploreTabs } from "./search";
import { useExplore } from "./useExplore";

/** How often the screen moves to the best days by itself. */
const MAX_AUTO_PICKS = 3;

/** Without a forecast, the trip starts this many days from today. */
const DEFAULT_START = 7;

/** Find a trip by area or signed route. */
export function ExplorePage() {
  const { t } = useTranslation("explore");
  const { places, error, refetch } = usePlaces();
  if (error) {
    return (
      <ErrorScreen
        error={error}
        title={t("loadFailed")}
        onRetry={() => void refetch()}
      />
    );
  }
  return places ? <Explore places={places} /> : <Loading />;
}

function Loading() {
  const { t } = useTranslation("explore");
  return (
    <p className="p-6 text-text-muted" role="status">
      {t("loading")}
    </p>
  );
}

function Explore({ places }: { places: Place[] }) {
  const { t } = useTranslation("explore");
  const search = useSearch({ from: "/explore" });
  const navigate = useNavigate({ from: "/explore" });
  const now = useNow().date;

  const filter = useMemo(
    (): ReachFilter => ({
      maxHours: search.hours ?? defaultReachFilter.maxHours,
      maxChanges: search.changes ?? defaultReachFilter.maxChanges,
      fast: search.fast ?? defaultReachFilter.fast,
    }),
    [search.hours, search.changes, search.fast],
  );
  const days = search.days ?? multiDefaults.days;
  const [auto, setAuto] = useState({
    date: addDays(now, DEFAULT_START),
    picks: 0,
  });
  const asked = search.date && search.date >= now ? search.date : undefined;
  const trip: ExploreTrip = {
    finish: search.finish ?? "any",
    date: asked ?? auto.date,
    days,
    time: search.time ?? multiDefaults.time,
    backBy: search.backBy ?? multiDefaults.backBy,
    km: search.km ?? (days === 1 ? dayDefaults.km : multiDefaults.km),
    ascent: search.ascent ?? multiDefaults.ascent,
    budget: search.budget ?? multiDefaults.budget,
  };
  const data = useExplore(places, now, trip, filter);

  // Opens on the best days. Other dates can bring more areas in reach (trains
  // differ by weekday) and so another best, so it follows a few times.
  const best = data.windows?.[0];
  const bestStart = best && !data.loading && addDays(now, best.start);
  if (
    !asked &&
    bestStart &&
    bestStart !== auto.date &&
    auto.picks < MAX_AUTO_PICKS
  ) {
    setAuto({ date: bestStart, picks: auto.picks + 1 });
  }

  const [hoveredArea, setHoveredArea] = useState<string>();
  const [hoveredRoute, setHoveredRoute] = useState<string>();

  const change = (next: ExploreSearch) =>
    void navigate({
      search: (s) => ({ ...s, selected: undefined, ...next }),
      replace: true,
    });
  const onDays = (next: number) => {
    setAuto((a) => ({ ...a, picks: 0 }));
    change({ days: next });
  };

  const tab = search.tab ?? "areas";
  const routesShown = tab === "routes";
  const routeBy = (name: string | undefined) =>
    routesShown ? data.routes?.find((r) => r.name === name) : undefined;
  const picked = routeBy(search.route);
  const shown = routeBy(hoveredRoute ?? search.route);

  const area = data.areas?.find((a) => a.area.id === search.area);
  const stretch = search.trips ? picked?.stretch : undefined;
  if (area || (picked && stretch)) {
    return (
      <ExploreTrips
        places={places}
        now={now}
        trip={trip}
        data={data}
        {...(area
          ? { area }
          : {
              route: picked,
              request:
                picked && stretch && routeRequest(trip, picked.name, stretch),
            })}
        onChange={change}
      />
    );
  }
  const waiting = search.area
    ? data.areas === undefined
    : search.trips && data.routes === undefined;
  if (waiting) return <Loading />;

  // The dates stay when the trips open. A new history entry: back returns.
  const open = (next: ExploreSearch) => {
    setHoveredArea(undefined);
    void navigate({ search: (s) => ({ ...s, date: trip.date, ...next }) });
  };
  const pickArea = (id: string) => open({ area: id });

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="relative h-2/5 shrink-0 lg:h-auto lg:min-h-0 lg:min-w-0 lg:flex-1">
        <NewTripMap
          start={picked?.stretch?.from.place ?? null}
          end={picked?.stretch?.to.place ?? null}
          {...(shown && {
            shelf: {
              route: shown,
              selected: shown === picked,
              wet: !!data.rain?.(shown).length,
            },
          })}
          {...(data.areas && {
            areas: {
              areas: data.areas,
              attribution: data.attribution,
              fitKey: `${filter.maxHours}`,
              ...(hoveredArea && { hovered: hoveredArea }),
              onPick: pickArea,
            },
          })}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto border-t border-border bg-surface lg:w-panel lg:flex-none lg:border-t-0 lg:border-l">
        <PanelHeader
          title={t("title")}
          notice={
            <p className="text-sm text-text-muted">
              {t(routesShown ? "routeHint" : "areaHint")}
            </p>
          }
        />
        <DaysSection
          now={now}
          startDate={trip.date}
          days={days}
          onStartDate={(date) => change({ date })}
          onDays={onDays}
          counts={data.counts ?? undefined}
          best={data.windows && (best ?? null)}
          loading={data.loading}
          failed={data.failed}
        />
        <TrainSection
          home={data.home}
          available={data.stations !== null}
          filter={filter}
          onFilter={(f) =>
            change({ hours: f.maxHours, changes: f.maxChanges, fast: f.fast })
          }
        />
        {data.areas === null ? (
          <PanelSection icon="areas" title={t("noData.title")}>
            <p className="text-sm text-text-muted">
              {t("noData.text")}{" "}
              <TextLink asChild className="font-semibold">
                <Link to="/multi">{t("noData.multi")}</Link>
              </TextLink>
            </p>
          </PanelSection>
        ) : (
          <>
            <div className="px-4 pt-4">
              <SegmentedControl
                stretch
                aria-label={t("tab.label")}
                value={tab}
                onValueChange={(v) => {
                  setHoveredRoute(undefined);
                  change({ tab: v as ExploreTab });
                }}
                options={exploreTabs.map((v) => ({
                  value: v,
                  label: t(`tab.${v}`),
                }))}
              />
            </div>
            {routesShown ? (
              <RouteSection
                routes={data.routes}
                maxHours={filter.maxHours}
                days={days}
                kmPerDay={trip.km}
                selected={search.route}
                onSelect={(route) => change({ route })}
                onHover={setHoveredRoute}
                onRide={(route) => open({ route: route.name, trips: true })}
                {...(data.rain && { rain: data.rain })}
                {...(data.wind && { wind: data.wind })}
              />
            ) : (
              <AreasSection
                areas={data.list ?? undefined}
                maxHours={filter.maxHours}
                onPick={pickArea}
                onHover={setHoveredArea}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
