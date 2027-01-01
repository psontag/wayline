import { useNavigate, useSearch } from "@tanstack/react-router";
import { addDays, localTimeToDate, type Proposal } from "@wayline/domain";
import {
  FormField,
  PanelHeader,
  PanelSection,
  SegmentedControl,
  Select,
  Switch,
  useFormat,
} from "@wayline/ui";
import { useCallback, useId } from "react";
import { useTranslation } from "react-i18next";
import { ErrorScreen } from "../../components/ErrorPanel";
import { useIsPhone } from "../../components/useIsPhone";
import { useNow } from "../../components/useNow";
import { PlaceField } from "../newTrip/PlaceField";
import { usePlaces } from "../newTrip/usePlaces";
import { directions } from "../proposals/direction";
import { ProposalsView } from "../proposals/ProposalsView";
import { requestOf } from "../proposals/useGeneration";
import { useTrainTime } from "../proposals/useTrainTime";
import {
  ascentChoices,
  dayDefaults,
  dayRequests,
  kmOptions,
  leaveAt,
  leaveTimes,
  type TrainChoice,
  trainChoices,
  withCurrent,
} from "./dayTrip";
import { RideDays } from "./RideDays";
import type { DayTripSearch } from "./search";

/** No direction. A select needs a value. */
const ANY = "any";

/** Day trips from home: the settings on top, the proposals right below. */
export function DayTripPage() {
  const { t } = useTranslation("dayTrip");
  const { t: tp } = useTranslation("proposals");
  const format = useFormat();
  const id = useId();
  const search = useSearch({ from: "/day" });
  const navigate = useNavigate({ from: "/day" });
  const { places, home, error, refetch } = usePlaces();
  const now = useNow();
  const isPhone = useIsPhone();

  // An old link, or too late for today: tomorrow.
  const tomorrow = addDays(now.date, 1);
  const asked = search.date ?? tomorrow;
  const date =
    asked < now.date || !leaveTimes(asked, now).length ? tomorrow : asked;
  const time = leaveAt(date, now, search.time) ?? "09:00";
  const km = search.km ?? dayDefaults.km;
  const ascent = search.ascent ?? dayDefaults.ascent;
  const train = search.train ?? dayDefaults.train;
  const wind = search.wind ?? dayDefaults.wind;
  const start = search.start ?? home;
  // A ride back to the start is a loop.
  const end =
    search.end?.coord.join() === start?.coord.join() ? undefined : search.end;
  const toward = end ? undefined : search.toward;

  const change = (next: DayTripSearch) =>
    void navigate({
      search: (s) => ({ ...s, selected: undefined, ...next }),
      replace: true,
    });
  const onSelected = useCallback(
    (selected: string) =>
      void navigate({ search: (s) => ({ ...s, selected }), replace: true }),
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

  const startField = (
    <FormField label={t("start")} htmlFor={`${id}-start`}>
      <PlaceField
        id={`${id}-start`}
        places={places}
        home={home}
        value={start ?? null}
        onChange={(place) =>
          place && change({ start: place === home ? undefined : place })
        }
      />
    </FormField>
  );
  const timeLabel = (v: string) => format.time(new Date(`2000-01-01T${v}`));

  const settings = (
    <>
      <PanelHeader title={t("title")} />
      <PanelSection
        // Folded on phones, so the proposals are in view.
        key={String(isPhone)}
        collapsible={isPhone}
        defaultOpen={!isPhone}
        icon="ride"
        title={t("ride")}
        summary={[
          format.date(localTimeToDate(date)),
          format.distance(km * 1000),
          !end && t(`train.summary.${train}`),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <RideDays
          start={start}
          now={now}
          date={date}
          onPick={(d) => change({ date: d, time: leaveAt(d, now) })}
        />
        <FormField label={t("distance")} labelId={`${id}-km`}>
          <SegmentedControl
            stretch
            aria-labelledby={`${id}-km`}
            value={String(km)}
            onValueChange={(v) => change({ km: Number(v) })}
            options={kmOptions(km).map((v) => ({
              value: String(v),
              label: format.distance(v * 1000),
            }))}
          />
        </FormField>
        <div className="flex gap-3">
          {!end && (
            <FormField
              label={t("train.label")}
              labelId={`${id}-train`}
              className="min-w-0 flex-1"
            >
              <SegmentedControl
                stretch
                aria-labelledby={`${id}-train`}
                value={train}
                onValueChange={(v) => change({ train: v as TrainChoice })}
                options={trainChoices.map((v) => ({
                  value: v,
                  label: t(`train.${v}`),
                }))}
              />
            </FormField>
          )}
          <FormField
            label={t("leave")}
            htmlFor={`${id}-leave`}
            className="w-24 shrink-0"
          >
            <Select
              id={`${id}-leave`}
              value={time}
              onValueChange={(v) => change({ time: v })}
              options={leaveTimes(date, now).map((v) => ({
                value: v,
                label: timeLabel(v),
              }))}
            />
          </FormField>
        </div>
      </PanelSection>
      <PanelSection
        icon="more"
        title={t("more")}
        collapsible
        defaultOpen={!start}
        summary={[
          end
            ? t("places", { start: start?.name, end: end.name })
            : start?.name,
          toward && tp(`direction.name.${toward}`),
          t("maxAscent", { ascent: format.elevation(ascent) }),
          wind && !end && t("withWind"),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <div className="grid grid-cols-2 gap-3">
          {startField}
          <FormField label={t("end")} htmlFor={`${id}-end`}>
            <PlaceField
              id={`${id}-end`}
              places={places}
              value={end ?? null}
              onChange={(place) => change({ end: place ?? undefined })}
              optional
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
          {!end && (
            <FormField label={t("direction.label")} htmlFor={`${id}-toward`}>
              <Select
                id={`${id}-toward`}
                value={toward ?? ANY}
                onValueChange={(v) =>
                  change({ toward: directions.find((d) => d === v) })
                }
                options={[
                  { value: ANY, label: t("direction.any") },
                  ...directions.map((d) => ({
                    value: d,
                    label: tp(`direction.name.${d}`),
                  })),
                ]}
              />
            </FormField>
          )}
        </div>
        {!end && (
          <Switch
            checked={wind}
            onCheckedChange={(v) => change({ wind: v })}
            label={t("wind.label")}
            hint={t("wind.hint")}
          />
        )}
      </PanelSection>
    </>
  );

  const [request, ...also] = start
    ? dayRequests({ start, end, date, time, km, ascent, train, wind, toward })
    : [];
  if (!request) {
    // The home station is not in the map data.
    return (
      <div className="mx-auto flex w-full max-w-sm flex-col gap-4 p-5">
        <h1 className="text-xl font-extrabold tracking-tight">{t("title")}</h1>
        <p className="text-text-muted">{t("noHome")}</p>
        {startField}
      </div>
    );
  }

  /** How the train comes in, e.g. "Train back 45 min". */
  const wayOf = (p: Proposal) => {
    if (requestOf(p, request, also).kind === "day-loop") {
      return { label: t("way.loop"), hint: t("way.loopHint") };
    }
    const way = p.homeward ? "out" : "back";
    const station = p.homeward
      ? p.trip.stages[0]?.start
      : p.trip.stages.at(-1)?.end;
    // Train times are from home, not from another start.
    const minutes = station && !search.start && trainTime(station);
    return {
      label: minutes
        ? t(`way.${way}Time`, { time: format.duration(minutes / 60) })
        : t(`way.${way}`),
      hint: t(`way.${way}Hint`),
    };
  };

  return (
    <ProposalsView
      request={request}
      {...(also.length && { also })}
      selected={search.selected}
      onSelected={onSelected}
      onRelax={(next) =>
        change({
          km: next.kmPerDay,
          ascent: next.maxAscentPerDay,
          ...(next.heading === undefined && { toward: undefined }),
        })
      }
      {...(!end && {
        wayOf,
        direction: { value: toward, onChange: (d) => change({ toward: d }) },
      })}
      settings={settings}
    />
  );
}
