import {
  dayHours,
  routePoints,
  stageStartTime,
  timeToHours,
  type Trip,
} from "@wayline/domain";
import {
  PanelSection,
  type RideStop,
  RideTimeline,
  useFormat,
} from "@wayline/ui";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useWeather } from "../../data/queries";
import { wayStops, wayWeather } from "./wayStops";
import { hoursOf } from "./stageWeather";
import { useTripPlaces } from "./stopChoices";

/** What the panel, the map and the chart share about the place on the way. */
export type WayState = {
  /** Km under the pointer or at the marker of the chart. */
  km?: number;
  onHover: (km: number | undefined) => void;
  onSelect: (km: number) => void;
};

/** The ride as a timeline: towns on the way, with the weather in between. */
export function OnTheWay({
  trip,
  index,
  way,
}: {
  trip: Trip;
  index: number;
  way: WayState;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const weather = useWeather(trip, index).data;
  const places = useTripPlaces(trip);
  const stage = trip.stages[index];
  const legs = stage?.legs;
  const between = useMemo(
    () => (legs && places ? wayStops(routePoints(legs), places.towns) : []),
    [legs, places],
  );
  if (!stage) return null;

  const length = stage.stats.distance / 1000;
  const start = timeToHours(stageStartTime(trip.settings, index));
  const hours = dayHours(stage.stats, trip.settings.avgSpeed);
  const hourAt = (km: number) => start + (km / length) * hours;
  const end = start + hours;
  const sunset = weather?.daylight && hoursOf(weather.daylight.sunset);

  const all = [
    { km: 0, kind: "end" as const, name: stage.start.name },
    ...between,
    { km: length, kind: "end" as const, name: stage.end.name },
  ];
  const stops = all.map((stop, i): RideStop => {
    const next = all[i + 1];
    const on = next && format.distance((next.km - stop.km) * 1000);
    const here = weather && wayWeather(weather, stop.km, next?.km ?? stop.km);
    return {
      km: stop.km,
      kind: stop.kind,
      hour: hourAt(stop.km),
      name: stop.kind === "top" ? t("way.top") : stop.name,
      ...(on
        ? {
            detail:
              stop.kind === "top"
                ? t("way.topDetail", {
                    elevation: format.elevation(stop.ele),
                    distance: on,
                  })
                : on,
          }
        : sunset !== undefined &&
          sunset > end && {
            detail: t("way.beforeSunset", {
              duration: format.duration(sunset - end),
            }),
          }),
      ...(here && {
        feelsLike: here.feelsLike,
        ...(next && { wind: here.wind, rain: here.rain }),
      }),
    };
  });
  const active =
    way.km === undefined
      ? undefined
      : stops.findLastIndex((s) => s.km <= (way.km ?? 0) + 0.01);
  const kmOf = (i: number | undefined) =>
    i === undefined ? undefined : stops[i]?.km;

  return (
    <PanelSection
      icon="way"
      title={t("section.way")}
      summary={t("way.summary", { time: format.clock(end) })}
      collapsible
      defaultOpen={trip.stages.length === 1}
    >
      <RideTimeline
        aria-label={t("section.way")}
        stops={stops}
        {...(active !== undefined && { active })}
        onHover={(i) => way.onHover(kmOf(i))}
        onSelect={(i) => {
          const km = kmOf(i);
          if (km !== undefined) way.onSelect(km);
        }}
      />
    </PanelSection>
  );
}
