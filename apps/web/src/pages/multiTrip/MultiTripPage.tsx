import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  dayShares,
  type GenerateRequest,
  type Proposal,
} from "@wayline/domain";
import { cellOf } from "@wayline/providers";
import {
  Button,
  FormField,
  PanelHeader,
  PanelSection,
  SegmentedControl,
  Select,
  TextLink,
  useFormat,
} from "@wayline/ui";
import { ArrowRight } from "lucide-react";
import { useCallback, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorScreen } from "../../components/ErrorPanel";
import { useWeatherGrid } from "../../data/queries";
import { today } from "../../today";
import { ascentChoices, kmOptions, withCurrent } from "../dayTrip/dayTrip";
import { DaysSection } from "../newTrip/DaysSection";
import { backByTimes, startTimes } from "../newTrip/form";
import { NewTripMap } from "../newTrip/NewTripMap";
import { PlaceField } from "../newTrip/PlaceField";
import { nearestPlace } from "../newTrip/places";
import { usePlaces } from "../newTrip/usePlaces";
import { usePrepareRequest } from "../newTrip/usePrepare";
import { ProposalsView } from "../proposals/ProposalsPage";
import { requestOf } from "../proposals/useGeneration";
import { useTrainTime } from "../proposals/useTrainTime";
import {
  type Budget,
  budgets,
  defaultDate,
  type Finish,
  finishes,
  forecastRain,
  kmChoices,
  missing,
  multiDefaults,
  multiRequests,
} from "./multiTrip";
import type { MultiTripSearch } from "./search";

/**
 * A trip over several days: a few settings, then the trips. With the trips,
 * the settings stay on top of them.
 */
export function MultiTripPage() {
  const { t } = useTranslation("multiTrip");
  const format = useFormat();
  const id = useId();
  const search = useSearch({ from: "/multi" });
  const navigate = useNavigate({ from: "/multi" });
  const { places, home, error, refetch } = usePlaces();
  const [now] = useState(today);

  const { selected, ...asked } = search;
  const { days, km, finish, time, backBy, ascent, budget } = {
    ...multiDefaults,
    // Missing ones are undefined and would hide the defaults.
    ...(Object.fromEntries(
      Object.entries(asked).filter(([, v]) => v !== undefined),
    ) as Partial<typeof multiDefaults>),
  };
  const start = search.start ?? home;
  const end = finish === "place" ? search.end : undefined;

  const weather = useWeatherGrid(start ? [cellOf(start.coord)] : []);
  const forecast = weather.data?.[0];
  const rain = useMemo(
    () => forecast && forecastRain(forecast, now),
    [forecast, now],
  );
  const date =
    search.date && search.date >= now
      ? search.date
      : defaultDate(now, days, rain);

  const lacks = missing({ start, end, finish });
  const [request, ...also] =
    start && !lacks
      ? multiRequests({
          start,
          end,
          finish,
          date,
          days,
          time,
          backBy,
          km,
          ascent,
          budget,
        })
      : [];
  usePrepareRequest(request);
  const trips = !!search.trips && !!request;

  const change = (next: MultiTripSearch) =>
    void navigate({
      // With the trips on screen, the shown date stays when days change.
      search: (s) => ({
        ...s,
        ...(s.trips && { date }),
        selected: undefined,
        ...next,
      }),
      replace: true,
    });
  const onSelected = useCallback(
    (id: string) =>
      void navigate({ search: (s) => ({ ...s, selected: id }), replace: true }),
    [navigate],
  );
  const trainTime = useTrainTime(date);

  if (error) {
    return (
      <ErrorScreen
        error={error}
        title={t("loadFailed")}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!places) {
    return (
      <p className="p-6 text-text-muted" role="status">
        {t("loading")}
      </p>
    );
  }

  const timeLabel = (v: string) => format.time(new Date(`2000-01-01T${v}`));
  const timeOptions = (values: string[]) =>
    values.map((v) => ({ value: v, label: timeLabel(v) }));

  const startField = (
    <FormField
      label={trips ? t("start") : t("startLabel")}
      htmlFor={`${id}-start`}
    >
      <PlaceField
        id={`${id}-start`}
        places={places}
        value={start ?? null}
        onChange={(place) => place && change({ start: place })}
      />
    </FormField>
  );

  const settings = (
    <>
      <PanelHeader title={t("title")} />
      {!trips && (
        <PanelSection icon="stop" title={t("start")}>
          {startField}
          <p className="text-xs text-text-muted">
            {t("startHint")}{" "}
            <TextLink asChild className="font-semibold">
              <Link to="/plan">{t("explore")}</Link>
            </TextLink>
          </p>
        </PanelSection>
      )}
      <DaysSection
        // Folds once the trips show.
        key={trips ? "trips" : "setup"}
        collapsible={trips}
        now={now}
        startDate={date}
        days={days}
        minDays={2}
        onStartDate={(d) => change({ date: d })}
        onDays={(n) => change({ days: n })}
        rain={rain}
        loading={!!start && weather.isPending}
        failed={weather.isError}
      />
      <PanelSection icon="ride" title={t("ride")}>
        <FormField label={t("finish.label")} labelId={`${id}-finish`}>
          <SegmentedControl
            stretch
            aria-labelledby={`${id}-finish`}
            value={finish}
            onValueChange={(v) => change({ finish: v as Finish })}
            options={finishes.map((v) => ({
              value: v,
              label: t(`finish.${v}`),
            }))}
          />
        </FormField>
        {finish === "place" && (
          <FormField
            label={t("end")}
            htmlFor={`${id}-end`}
            {...(lacks === "sameEnd" && { error: t("missing.sameEnd") })}
          >
            <PlaceField
              id={`${id}-end`}
              places={places}
              value={end ?? null}
              onChange={(place) => place && change({ end: place })}
              invalid={lacks === "sameEnd"}
              {...(lacks === "sameEnd" && { describedBy: `${id}-end-error` })}
            />
          </FormField>
        )}
        <FormField label={t("km")} labelId={`${id}-km`}>
          <SegmentedControl
            stretch
            aria-labelledby={`${id}-km`}
            value={String(km)}
            onValueChange={(v) => change({ km: Number(v) })}
            options={kmOptions(km, kmChoices).map((v) => ({
              value: String(v),
              label: format.distance(v * 1000),
            }))}
          />
        </FormField>
      </PanelSection>
      <PanelSection
        icon="more"
        title={t("more")}
        collapsible
        defaultOpen={false}
        summary={[
          trips && start?.name,
          t("maxAscent", { ascent: format.elevation(ascent) }),
          t(`budget.${budget}`),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {trips && startField}
        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("startAt")} htmlFor={`${id}-time`}>
            <Select
              id={`${id}-time`}
              value={time}
              onValueChange={(v) => change({ time: v })}
              options={timeOptions(startTimes)}
            />
          </FormField>
          <FormField label={t("backBy")} htmlFor={`${id}-back`}>
            <Select
              id={`${id}-back`}
              value={backBy}
              onValueChange={(v) => change({ backBy: v })}
              options={timeOptions(backByTimes)}
            />
          </FormField>
          <FormField label={t("ascent")} htmlFor={`${id}-ascent`}>
            <Select
              id={`${id}-ascent`}
              value={String(ascent)}
              onValueChange={(v) => change({ ascent: Number(v) })}
              options={withCurrent(ascentChoices, ascent).map((v) => ({
                value: String(v),
                label: format.elevation(v),
              }))}
            />
          </FormField>
          <FormField label={t("hotelBudget")} htmlFor={`${id}-budget`}>
            <Select
              id={`${id}-budget`}
              value={budget}
              onValueChange={(v) => change({ budget: v as Budget })}
              options={budgets.map((v) => ({
                value: v,
                label: t(`budget.${v}`),
              }))}
            />
          </FormField>
        </div>
      </PanelSection>
    </>
  );

  if (trips) {
    /** Where a trip ends, and the train home from there. */
    const wayOf = (p: Proposal) => {
      if (requestOf(p, request, also).kind === "multi-day-loop") {
        return { label: t("way.loop"), hint: t("way.loopHint") };
      }
      const station = p.trip.stages.at(-1)?.end;
      // Train times are from home, not from another start.
      const minutes = station && !search.start && trainTime(station);
      return {
        label: minutes
          ? t("way.trainTime", { time: format.duration(minutes / 60) })
          : t("way.train"),
        hint: t("way.trainHint"),
      };
    };
    const onRelax = (next: GenerateRequest) =>
      next.days < 2
        ? void navigate({ to: "/proposals", search: { request: next } })
        : change({
            km: next.kmPerDay,
            ascent: next.maxAscentPerDay,
            days: next.days,
            budget: next.hotelBudget ?? "any",
          });
    return (
      <ProposalsView
        request={request}
        {...(also.length && { also })}
        selected={selected}
        onSelected={onSelected}
        onRelax={onRelax}
        {...(finish !== "place" && { wayOf })}
        settings={settings}
      />
    );
  }

  const next = finish === "place" && start ? "end" : "start";
  const share = dayShares(days, time, backBy).reduce((a, b) => a + b, 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="relative h-1/4 shrink-0 lg:h-auto lg:min-h-0 lg:min-w-0 lg:flex-1">
        <NewTripMap
          start={start ?? null}
          end={end ?? null}
          {...((lacks === "start" || lacks === "end") && { next })}
          onPick={(at, nearKm) => {
            const place = nearestPlace(places, at, nearKm);
            if (place) change({ [next]: place });
            return place;
          }}
        />
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          // A new history entry: back returns to the settings.
          if (request) {
            void navigate({ search: (s) => ({ ...s, date, trips: true }) });
          }
        }}
        className="flex min-h-0 flex-1 flex-col border-t border-border bg-surface lg:w-panel lg:flex-none lg:border-t-0 lg:border-l"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {settings}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border p-4">
          <span
            id={`${id}-state`}
            className="text-xs text-text-muted tabular-nums"
          >
            {lacks
              ? t(`missing.${lacks}`)
              : t("total", {
                  count: days,
                  distance: format.distance(share * km * 1000),
                })}
          </span>
          <Button
            type="submit"
            variant="primary"
            disabled={!request}
            aria-describedby={`${id}-state`}
          >
            {t("showTrips")}
            <ArrowRight aria-hidden />
          </Button>
        </div>
      </form>
    </div>
  );
}
