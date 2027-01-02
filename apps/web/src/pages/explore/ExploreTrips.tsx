import type { GenerateRequest, Place, Proposal } from "@wayline/domain";
import { type Budget, budgets } from "@wayline/trips";
import {
  Button,
  FormField,
  PanelHeader,
  PanelSection,
  SegmentedControl,
  Select,
  useFormat,
} from "@wayline/ui";
import { ChevronLeft } from "lucide-react";
import { useCallback, useId } from "react";
import { useTranslation } from "react-i18next";
import {
  ascentChoices,
  kmChoices as dayKmChoices,
  kmOptions,
  withCurrent,
} from "../dayTrip/dayTrip";
import { kmChoices } from "../multiTrip/multiTrip";
import type { AreaReach } from "../newTrip/areas";
import { backByTimes, startTimes } from "../newTrip/choices";
import { DaysSection } from "../newTrip/DaysSection";
import type { ShelfRoute } from "../newTrip/routeShelf";
import { ProposalsView } from "../proposals/ProposalsView";
import { requestOf } from "../proposals/useGeneration";
import { useTrainTime } from "../proposals/useTrainTime";
import { useWayHome } from "../proposals/useWayHome";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  type AreaFinish,
  areaFinishes,
  areaRequests,
  type ExploreTrip,
} from "./areaTrips";
import type { ExploreSearch } from "./search";
import type { useExplore } from "./useExplore";

const ANY = "any";
const stationId = (p: Place) => p.osmId ?? p.name;

/** Trips in an area or on a signed route, with the settings on top. */
export function ExploreTrips({
  places,
  now,
  trip,
  data,
  area,
  route,
  request: routeRequest,
  onChange,
}: {
  places: Place[];
  now: string;
  trip: ExploreTrip;
  data: ReturnType<typeof useExplore>;
  area?: AreaReach;
  route?: ShelfRoute | undefined;
  /** The search for the stretch of the route. */
  request?: GenerateRequest | undefined;
  onChange: (next: ExploreSearch) => void;
}) {
  const { t } = useTranslation("explore");
  const { t: tProposals } = useTranslation("proposals");
  const format = useFormat();
  const id = useId();
  const { selected, start } = useSearch({ from: "/explore" });
  const navigate = useNavigate({ from: "/explore" });
  const trainTime = useTrainTime(trip.date);
  const wayHome = useWayHome(trip.date);
  const onSelected = useCallback(
    (id: string) =>
      void navigate({ search: (s) => ({ ...s, selected: id }), replace: true }),
    [navigate],
  );

  const stations = area ? areaStations(area, data.stations, places) : [];
  const [request, ...also] = area
    ? areaRequests(trip, stations, start, area.area.bbox)
    : routeRequest
      ? [routeRequest]
      : [];
  if (!request) return null;

  const oneDay = trip.days === 1;
  const timeOptions = (values: string[]) =>
    values.map((v) => ({
      value: v,
      label: format.time(new Date(`2000-01-01T${v}`)),
    }));
  const withTime = (place: Place) => {
    const minutes = trainTime(place);
    return minutes === undefined
      ? place.name
      : t("station", {
          place: place.name,
          time: format.duration(minutes / 60),
        });
  };
  const fastest = stations[0];
  const facts = area
    ? [
        area.days && t(`rain.${area.rain ?? "unknown"}`),
        fastest && withTime(fastest),
      ]
    : [
        t("stretch", {
          from: request.startStation?.name,
          to: request.endStation?.name,
        }),
      ];

  const settings = (
    <>
      <PanelHeader
        nav={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              void navigate({
                search: (s) => ({
                  ...s,
                  area: undefined,
                  trips: undefined,
                  start: undefined,
                  selected: undefined,
                }),
              })
            }
          >
            <ChevronLeft aria-hidden />
            {t("title")}
          </Button>
        }
        title={area?.area.name ?? route?.name}
        notice={
          <p className="text-sm text-text-muted">
            {facts.filter(Boolean).join(" · ")}
          </p>
        }
      />
      <DaysSection
        collapsible
        now={now}
        startDate={trip.date}
        days={trip.days}
        onStartDate={(date) => onChange({ date })}
        onDays={(days) => onChange({ days })}
        rain={area?.days}
        loading={data.loading}
        failed={data.failed}
      />
      <PanelSection icon="ride" title={t("ride")}>
        {area && (
          <FormField label={t("finish.label")} labelId={`${id}-finish`}>
            <SegmentedControl
              stretch
              aria-labelledby={`${id}-finish`}
              value={trip.finish}
              onValueChange={(v) => onChange({ finish: v as AreaFinish })}
              options={areaFinishes.map((v) => ({
                value: v,
                label: t(`finish.${v}`),
              }))}
            />
          </FormField>
        )}
        <FormField label={t(oneDay ? "distance" : "km")} labelId={`${id}-km`}>
          <SegmentedControl
            stretch
            aria-labelledby={`${id}-km`}
            value={String(trip.km)}
            onValueChange={(v) => onChange({ km: Number(v) })}
            options={kmOptions(trip.km, oneDay ? dayKmChoices : kmChoices).map(
              (v) => ({ value: String(v), label: format.distance(v * 1000) }),
            )}
          />
        </FormField>
      </PanelSection>
      <PanelSection
        icon="more"
        title={t("more")}
        collapsible
        defaultOpen={false}
        summary={[
          area && (start?.name ?? t("anyStation")),
          t("maxAscent", { ascent: format.elevation(trip.ascent) }),
          !oneDay && t(`budget.${trip.budget}`),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {area && (
          <FormField label={t("start")} htmlFor={`${id}-start`}>
            <Select
              id={`${id}-start`}
              value={start ? stationId(start) : ANY}
              onValueChange={(v) =>
                onChange({ start: stations.find((s) => stationId(s) === v) })
              }
              options={[
                { value: ANY, label: t("anyStation") },
                ...stations.map((s) => ({
                  value: stationId(s),
                  label: withTime(s),
                })),
              ]}
            />
          </FormField>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("startAt")} htmlFor={`${id}-time`}>
            <Select
              id={`${id}-time`}
              value={trip.time}
              onValueChange={(v) => onChange({ time: v })}
              options={timeOptions(startTimes)}
            />
          </FormField>
          {!oneDay && (
            <FormField label={t("backBy")} htmlFor={`${id}-back`}>
              <Select
                id={`${id}-back`}
                value={trip.backBy}
                onValueChange={(v) => onChange({ backBy: v })}
                options={timeOptions(backByTimes)}
              />
            </FormField>
          )}
          <FormField
            label={t(oneDay ? "ascent" : "ascentPerDay")}
            htmlFor={`${id}-ascent`}
          >
            <Select
              id={`${id}-ascent`}
              value={String(trip.ascent)}
              onValueChange={(v) => onChange({ ascent: Number(v) })}
              options={withCurrent(ascentChoices, trip.ascent).map((v) => ({
                value: String(v),
                label: format.elevation(v),
              }))}
            />
          </FormField>
          {!oneDay && (
            <FormField label={t("hotelBudget")} htmlFor={`${id}-budget`}>
              <Select
                id={`${id}-budget`}
                value={trip.budget}
                onValueChange={(v) => onChange({ budget: v as Budget })}
                options={budgets.map((v) => ({
                  value: v,
                  label: t(`budget.${v}`),
                }))}
              />
            </FormField>
          )}
        </div>
      </PanelSection>
    </>
  );

  const startOf = (p: Proposal) => {
    const place = requestOf(p, request, also).startStation;
    if (!place) return undefined;
    const minutes = trainTime(place);
    return minutes === undefined
      ? tProposals("card.from", { place: place.name })
      : tProposals("card.fromTrain", {
          place: place.name,
          time: format.duration(minutes / 60),
        });
  };

  return (
    <ProposalsView
      request={request}
      also={also}
      area={area?.area.id}
      selected={selected}
      onSelected={onSelected}
      onRelax={(next) =>
        onChange({
          km: next.kmPerDay,
          ascent: next.maxAscentPerDay,
          days: next.days,
          ...(next.days > 1 && { budget: next.hotelBudget ?? "any" }),
        })
      }
      {...(area && {
        startOf,
        wayOf: (p: Proposal) => wayHome(p, requestOf(p, request, also)),
      })}
      settings={settings}
    />
  );
}

/** Stations of an area with a train from home, fastest first. Else all. */
function areaStations(
  { area }: AreaReach,
  reach: ReturnType<typeof useExplore>["stations"],
  places: Place[],
): Place[] {
  const ids = new Set(area.stations);
  const here = (p: Place) => !!p.osmId && ids.has(p.osmId);
  const byTrain = (reach ?? [])
    .filter((s) => here(s.place))
    .sort((a, b) => a.reach.minutes - b.reach.minutes)
    .map((s) => s.place);
  return byTrain.length
    ? byTrain
    : places.filter((p) => p.kind === "station" && here(p));
}
