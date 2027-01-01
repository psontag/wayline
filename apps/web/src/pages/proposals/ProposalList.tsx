import {
  type Discarded,
  type GenerateRequest,
  headwindShare,
  type Proposal,
  ridingHours,
  type RouteTag,
  type StageWeather,
  type WindDay,
  windDays as toWindDays,
} from "@wayline/domain";
import {
  Button,
  DayWeather,
  InlineError,
  MessagePanel,
  PanelSection,
  ProgressBar,
  ProposalCard,
  ProposalCardSkeleton,
  Suggestion,
  useFormat,
} from "@wayline/ui";
import {
  ArrowLeft,
  ArrowRight,
  Mountain,
  RefreshCw,
  RotateCcw,
  SearchX,
} from "lucide-react";
import {
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useTripsWeather } from "../../data/queries";
import { stageWind } from "../tripEditor/stageWeather";
import { useWindStart } from "../tripEditor/useWindStart";
import { bedsNear, useTripPlaces } from "../tripEditor/stopChoices";
import { DiscardedRoutes } from "./DiscardedRoutes";
import { proposalLetter, routeColorAt } from "./routeColor";
import {
  type ComparisonTag,
  comparisonTags,
  progressValue,
  proposalStats,
  type RainTag,
  rainTag,
  longRequest,
  relaxOptions,
  shortRequest,
  shownRouteTags,
  titleRoutes,
  titleTowns,
  tripRidingHours,
  type Relaxed,
  windTag,
  withDays,
} from "./proposalView";
import { type Generation, requestOf } from "./useGeneration";

export type CardTag = { label: string; hint: string };

export type ProposalListProps = {
  request: GenerateRequest;
  generation: Generation & { cancel: () => void; retry: () => void };
  selected?: string;
  /** The user picked the selected card: it stays in place as others come in. */
  picked?: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | undefined) => void;
  onHoverDay: (day: number | undefined) => void;
  onOpen: (proposal: Proposal) => void;
  /** Id of the proposal being saved. */
  opening?: string;
  /** Why saving the selected proposal failed. */
  openError?: string;
  onRelax: (request: GenerateRequest) => void;
  /** Searches for other routes than all shown so far. */
  onShowOthers: () => void;
  /** Back to the list before "Show others". */
  onBack?: () => void;
  /** name: title of the card. */
  onDiscard: (proposal: Proposal, name: string) => void;
  /** A search for others in place of discarded ones runs. */
  replacing: boolean;
  /** All discarded routes, also from other searches. */
  discarded: Discarded[];
  onBringBack: (route: Discarded) => void;
  /** With several starts: where a proposal starts, and the train there. */
  startOf?: (proposal: Proposal) => string | undefined;
  /** First tag of a card: how the train comes in on a day trip. */
  wayOf?: (proposal: Proposal) => CardTag;
  /** More requests, run after request. */
  also?: GenerateRequest[];
  /** Header and search inputs. */
  settings: ReactNode;
};

/** Side panel: settings, progress or result line, then the proposal cards. */
export function ProposalList({
  request,
  generation,
  selected,
  picked = false,
  onSelect,
  onHover,
  onHoverDay,
  onOpen,
  opening,
  openError,
  onRelax,
  onShowOthers,
  onBack,
  onDiscard,
  replacing,
  discarded,
  onBringBack,
  startOf,
  wayOf,
  also,
  settings,
}: ProposalListProps) {
  const { t } = useTranslation("proposals");
  const { status, proposals } = generation;
  const weather = useTripsWeather(proposals.map((p) => p.trip));
  const windDays = proposals.map((p, i) => {
    const days = weather[i];
    return days ? toWindDays(days, p.trip.stages) : undefined;
  });
  const headwind = new Map(
    proposals.flatMap((p, i) => {
      const days = windDays[i];
      return days ? [[p.id, headwindShare(days)] as const] : [];
    }),
  );
  const tags = comparisonTags(proposals, headwind);
  const routeTags = shownRouteTags(proposals);
  const towns = titleTowns(proposals);
  const titled = titleRoutes(proposals);
  const rain = proposals.map((_, i) => rainTag(weather[i] ?? undefined));
  // Dry on every route says nothing about the route.
  const allDry = rain.every((r) => r?.kind === "dry");
  const [kept, setKept] = useState(false);
  const shortTrip = kept
    ? undefined
    : shortRequest(request, generation.directKm);
  const longTrip =
    kept || status !== "done" ? undefined : longRequest(request, proposals);
  const daysHint = shortTrip
    ? { ...shortTrip, text: "short.text" as const }
    : longTrip && { ...longTrip, text: "long.text" as const };

  const list = useKeepSelectedInPlace(
    proposals.map((p) => p.id).join(),
    picked ? selected : undefined,
  );

  const back = onBack && (
    <Button variant="ghost" onClick={onBack}>
      <ArrowLeft aria-hidden />
      {t("others.back")}
    </Button>
  );
  const discardedRoutes = (open: boolean) => (
    <DiscardedRoutes
      routes={discarded}
      defaultOpen={open}
      onBringBack={onBringBack}
    />
  );
  const limit = status === "failed" ? generation.failedLimit : undefined;
  const nothingLeft =
    limit === "avoid" ||
    (status === "done" && proposals.length === 0 && !replacing);
  const message = nothingLeft ? (
    <MessagePanel
      icon={<SearchX aria-hidden />}
      title={t("others.none")}
      text={t("others.noneText", { start: request.startStation?.name ?? "" })}
      actions={
        <>
          {relaxOptions(request, "avoid").map((o) => (
            <Button key={o.change} onClick={() => onRelax(o.request)}>
              {t("failed.relax.anyDirection")}
            </Button>
          ))}
          {back}
        </>
      }
    />
  ) : limit ? (
    <NoResult request={request} onRelax={onRelax} limit={limit} />
  ) : status === "error" ? (
    <Failure retry={generation.retry} />
  ) : status === "cancelled" && proposals.length === 0 ? (
    <Cancelled retry={generation.retry} />
  ) : undefined;
  if (message) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {settings}
        {message}
        {nothingLeft && discardedRoutes(true)}
      </div>
    );
  }

  return (
    <div ref={list} className="flex min-h-0 flex-1 flex-col overflow-auto">
      {settings}
      <PanelSection
        icon="days"
        title={t("title")}
        summary={
          proposals.length === 0
            ? undefined
            : status === "cancelled"
              ? t("cancelled.count", { count: proposals.length })
              : t("done.count", { count: proposals.length })
        }
        notice={
          status === "running" || status === "cancelled" || daysHint ? (
            <div className="flex flex-col gap-3">
              {status === "running" ? (
                <Progress generation={generation} />
              ) : status === "cancelled" ? (
                <CancelledNotice retry={generation.retry} />
              ) : null}
              {daysHint && (
                <DaysNotice
                  request={request}
                  hint={daysHint}
                  onRelax={onRelax}
                  onKeep={() => setKept(true)}
                />
              )}
            </div>
          ) : undefined
        }
      >
        {proposals.map((p, i) => (
          <ProposalItem
            key={p.id}
            proposal={p}
            index={i}
            windDays={windDays[i]}
            rideWeather={
              p.trip.stages.length === 1 ? weather[i]?.[0] : undefined
            }
            toEnd={opensEnd(requestOf(p, request, also))}
            town={towns.get(p.id)}
            route={titled.get(p.id)}
            tags={tags.get(p.id) ?? []}
            routeTags={routeTags.get(p.id) ?? []}
            rain={allDry ? undefined : rain[i]}
            selected={p.id === selected}
            onSelect={() => onSelect(p.id)}
            onHover={(hover) => onHover(hover ? p.id : undefined)}
            onHoverDay={onHoverDay}
            onDiscard={(name) => onDiscard(p, name)}
            onOpen={() => onOpen(p)}
            opening={opening === p.id}
            openError={p.id === selected ? openError : undefined}
            start={startOf?.(p)}
            way={wayOf?.(p)}
          />
        ))}
        {(status === "running" || replacing) && <ProposalCardSkeleton />}
        {(status === "done" || back) && (
          <div className="flex flex-col gap-1">
            {status === "done" && (
              <Button onClick={onShowOthers}>
                <RefreshCw aria-hidden />
                {t("others.show")}
              </Button>
            )}
            {back}
          </div>
        )}
      </PanelSection>
      {discardedRoutes(false)}
    </div>
  );
}

/** One way without a chosen end. */
function opensEnd(request: GenerateRequest) {
  return request.kind === "one-way" && !request.endStation;
}

/**
 * Proposals that come in above the card the user picked push it down. This
 * scrolls the list by as much, so the card stays where the user saw it.
 * Without a pick, the selection follows the top card and nothing scrolls.
 */
function useKeepSelectedInPlace(order: string, selected?: string) {
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<{ selected?: string; top: number }>(undefined);
  useLayoutEffect(() => {
    const el = list.current;
    const card = el?.querySelector('[aria-pressed="true"]')?.closest("article");
    if (!el || !card || !selected) {
      last.current = undefined;
      return;
    }
    // Place in the list content, so the user's own scrolling doesn't count.
    const top = () =>
      card.getBoundingClientRect().top -
      el.getBoundingClientRect().top +
      el.scrollTop;
    const prev = last.current;
    if (prev && prev.selected === selected) el.scrollTop += top() - prev.top;
    last.current = { selected, top: top() };
  }, [order, selected]);
  return list;
}

function Progress({
  generation,
}: {
  generation: Generation & { cancel: () => void };
}) {
  const { t } = useTranslation("proposals");
  const { progress, loaded, searched } = generation;
  const phase = progress?.phase ?? "loading";
  const title =
    phase === "routing" && progress
      ? t("progress.routing", {
          current: Math.min(progress.done + 1, progress.total),
          total: progress.total,
        })
      : t(`progress.${phase}`);
  const steps = [
    generation.run &&
      generation.run.count > 1 &&
      t("progress.start", {
        current: generation.run.index + 1,
        total: generation.run.count,
      }),
    loaded && t("progress.loaded"),
    searched > 0 && t("progress.searched", { count: searched }),
    (phase === "cutting" || phase === "routing") && t("progress.cut"),
  ].filter(Boolean);

  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="font-bold">{title}</span>
        <Button variant="ghost" size="sm" onClick={generation.cancel}>
          {t("progress.cancel")}
        </Button>
      </div>
      <ProgressBar
        value={progressValue(progress)}
        aria-label={t("progress.label")}
      />
      <span className="min-h-5 text-xs text-text-muted">
        {steps.join(" · ")}
      </span>
    </div>
  );
}

/** A to B is much shorter or longer than planned: offer the days that fit. */
function DaysNotice({
  request,
  hint,
  onRelax,
  onKeep,
}: {
  request: GenerateRequest;
  hint: {
    km: number;
    plannedKm: number;
    days: number;
    text: "short.text" | "long.text";
  };
  onRelax: (request: GenerateRequest) => void;
  onKeep: () => void;
}) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  return (
    <Suggestion
      text={t(hint.text, {
        from: request.startStation?.name ?? "",
        to: request.endStation?.name ?? "",
        distance: format.distance(hint.km * 1000),
        total: format.distance(hint.plannedKm * 1000),
      })}
    >
      <Button size="sm" onClick={() => onRelax(withDays(request, hint.days))}>
        {t("short.fewer", { count: hint.days })}
      </Button>
      <Button size="sm" variant="ghost" onClick={onKeep}>
        {t("short.keep", { count: request.days })}
      </Button>
    </Suggestion>
  );
}

function CancelledNotice({ retry }: { retry: () => void }) {
  const { t } = useTranslation("proposals");
  return (
    <div role="status" className="flex items-center justify-between gap-3">
      <span className="text-sm text-text-muted">{t("cancelled.title")}</span>
      <Button variant="ghost" size="sm" onClick={retry}>
        <RotateCcw aria-hidden />
        {t("cancelled.again")}
      </Button>
    </div>
  );
}

/** A stop with this many places to sleep or fewer is flagged. */
const WEAK_STOP_BEDS = 2;

function ProposalItem({
  proposal,
  index,
  windDays,
  rideWeather,
  toEnd,
  town,
  route,
  tags,
  routeTags,
  rain,
  selected,
  onSelect,
  onHover,
  onHoverDay,
  onDiscard,
  onOpen,
  opening,
  openError,
  start,
  way,
}: {
  proposal: Proposal;
  /** Place in the list. */
  index: number;
  /** Where it starts, e.g. "From Neustadt · 1 h 05 by train". */
  start: string | undefined;
  way: CardTag | undefined;
  /** Undefined while loading or without a forecast. */
  windDays: WindDay[] | undefined;
  /** Of a one-day trip with a forecast. */
  rideWeather: StageWeather | undefined;
  /** The trip has no chosen end: named after where it goes. */
  toEnd: boolean;
  /** Town to name the proposal after. */
  town: string | undefined;
  /** Signed route to name the proposal after. Goes before the town. */
  route: string | undefined;
  tags: ComparisonTag[];
  routeTags: RouteTag[];
  rain: RainTag | undefined;
  selected: boolean;
  onSelect: () => void;
  onHover: (hover: boolean) => void;
  onHoverDay: (day: number | undefined) => void;
  onDiscard: (name: string) => void;
  onOpen: () => void;
  opening: boolean;
  openError: string | undefined;
}) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  const { trip, routeNames } = proposal;
  const stats = proposalStats(trip);
  const letter = proposalLetter(index);
  const dayKm = trip.stages.map((stage, i) => ({
    km: stage.stats.distance / 1000,
    target: trip.settings.kmPerDay * (trip.settings.dayShares?.[i] ?? 1),
  }));
  const via = proposal.via.length
    ? proposal.via
    : trip.stages.slice(0, -1).map((s) => s.end.name);
  const wind = windDays && windTag(windDays);
  const windStart = useWindStart(selected ? trip : undefined);
  const places = useTripPlaces(trip);
  // All beds, not only in budget: budgets guess from OSM stars.
  const beds = useMemo(
    () =>
      places
        ? trip.stages
            .slice(0, -1)
            .map((stage) => bedsNear(places.hotels, stage.end.coord).total)
        : [],
    [places, trip],
  );
  const firstWeak = beds.findIndex((count) => count <= WEAK_STOP_BEDS);
  const first = trip.stages[0];
  const last = trip.stages.at(-1);
  const name =
    proposal.homeward && first
      ? t("card.homeward", { place: first.start.name })
      : proposal.character === "direct"
        ? t("card.character.direct")
        : route
          ? toEnd && last
            ? t("card.routeTo", { route, place: last.end.name })
            : route
          : toEnd && last
            ? t("card.destination", { place: last.end.name })
            : proposal.character
              ? t(`card.character.${proposal.character}`)
              : town
                ? t("card.via", { stops: town })
                : t("card.option", { letter });
  // One day: the wind speed says more than the day number.
  const speed =
    trip.stages.length === 1 && windDays?.[0]
      ? format.speed(windDays[0].wind.avgSpeed)
      : undefined;
  const isOffInput = (tag: RouteTag) =>
    tag === "outAndBack" ||
    tag === "longer" ||
    tag === "shorter" ||
    tag === "moreClimbing";
  const tagOf = (
    key: RouteTag | ComparisonTag | "rain" | "dry" | "tailwind",
  ) => ({
    label: t(`card.tag.${key}`),
    hint: t(`card.tagHint.${key}`),
  });
  // Most useful first: a closed card shows only the first few.
  const cardTags = [
    ...(way ? [way] : []),
    ...(firstWeak >= 0
      ? [
          {
            label: t("card.tag.fewBeds", { day: firstWeak + 1 }),
            hint: t("card.tagHint.fewBeds", { day: firstWeak + 1 }),
          },
        ]
      : []),
    ...(proposal.followedRoute && !route
      ? [
          {
            label: proposal.followedRoute,
            hint: t("card.tagHint.followedRoute"),
          },
        ]
      : []),
    ...routeTags.filter(isOffInput).map(tagOf),
    ...(rain?.kind === "rain"
      ? [
          rain.day
            ? {
                label: t("card.tag.rainDay", { day: rain.day }),
                hint: t("card.tagHint.rainDay", { day: rain.day }),
              }
            : tagOf("rain"),
        ]
      : []),
    ...(rain?.kind === "dry" ? [tagOf("dry")] : []),
    ...(wind?.kind === "tail"
      ? [
          speed
            ? {
                label: t("card.tag.tailwindSpeed", { speed }),
                hint: t("card.tagHint.tailwindSpeed", { speed }),
              }
            : tagOf("tailwind"),
        ]
      : []),
    ...(wind?.kind === "head"
      ? [
          speed
            ? {
                label: t("card.tag.headwindSpeed", { speed }),
                hint: t("card.tagHint.headwindSpeed", { speed }),
              }
            : {
                label: t("card.tag.headwind", { day: wind.day }),
                hint: t("card.tagHint.headwind", { day: wind.day }),
              },
        ]
      : []),
    // Shorter than asked already says shortest.
    ...tags
      .filter((tag) => tag !== "shortest" || !routeTags.includes("shorter"))
      .map(tagOf),
    ...routeTags.filter((tag) => !isOffInput(tag)).map(tagOf),
    ...routeNames
      .slice(0, 2)
      .filter((r) => r !== route && r !== proposal.followedRoute)
      .map((r) => ({ label: r, hint: t("card.tagHint.mainRoute") })),
  ];

  return (
    <ProposalCard
      letter={letter}
      color={routeColorAt(index)}
      title={name}
      subtitle={[
        start,
        via.length
          ? proposal.homeward && !way
            ? t("card.trainOutVia", { stops: format.list(via) })
            : t("card.through", { towns: format.list(via) })
          : "",
      ]
        .filter(Boolean)
        .join(" · ")}
      tags={cardTags}
      stats={[
        {
          icon: "distance",
          value: format.distance(stats.distance),
          label: t("card.distance"),
        },
        {
          icon: "ascent",
          value: format.elevation(stats.ascent),
          label: t("card.ascent"),
        },
        {
          icon: "ridingTime",
          value: format.duration(tripRidingHours(trip)),
          label: t("card.ridingTime"),
        },
      ]}
      surface={stats.surface}
      dayKm={dayKm}
      dayKmLabel={t("card.dayKm", {
        days: format.list(dayKm.map((d) => format.distance(d.km * 1000))),
        target: format.distance(trip.settings.kmPerDay * 1000),
      })}
      // One day would only repeat the stats above.
      days={(trip.stages.length > 1 ? trip.stages : []).map((stage, i) => {
        const share = trip.settings.dayShares?.[i] ?? 1;
        const count = beds[i];
        return {
          label: String(i + 1),
          place: stage.end.name,
          distance: format.distance(stage.stats.distance),
          ascent: format.elevation(stage.stats.ascent),
          ridingTime: format.duration(
            ridingHours(stage.stats, trip.settings.avgSpeed),
          ),
          ...(share < 1
            ? { tag: t(share <= 0.5 ? "card.halfDay" : "card.shortDay") }
            : {}),
          ...(count !== undefined && count <= WEAK_STOP_BEDS
            ? { warning: t("card.beds", { count }) }
            : {}),
        };
      })}
      selected={selected}
      onSelect={onSelect}
      onDiscard={() => onDiscard(name)}
      onHover={onHover}
      onHoverDay={onHoverDay}
    >
      {rideWeather && (
        <DayWeather
          temperature={rideWeather.temperature}
          rain={rideWeather.maxPrecipitation}
          wind={stageWind(rideWeather)}
        />
      )}
      {windStart && (
        <p className="text-sm text-text-muted">
          {t("card.windStart", {
            time: windStart.start,
            after: format.percent(windStart.after),
            before: format.percent(windStart.before),
          })}
        </p>
      )}
      {openError && <InlineError>{openError}</InlineError>}
      <Button variant="primary" onClick={onOpen} disabled={opening}>
        {opening ? t("card.opening") : t("card.open")}
        <ArrowRight aria-hidden />
      </Button>
    </ProposalCard>
  );
}

function NoResult({
  request,
  limit,
  onRelax,
}: {
  request: GenerateRequest;
  limit: Exclude<NonNullable<Generation["failedLimit"]>, "avoid">;
  onRelax: (request: GenerateRequest) => void;
}) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  const options = relaxOptions(request, limit);
  const label = (o: Relaxed) => {
    switch (o.change) {
      case "maxAscentPerDay":
        return t("failed.relax.maxAscentPerDay", {
          ascent: format.elevation(o.value),
        });
      case "kmPerDay":
        return t("failed.relax.kmPerDay", {
          distance: format.distance(o.value * 1000),
        });
      case "days":
        return t("failed.relax.days", { count: o.value });
      case "anyBudget":
        return t("failed.relax.anyBudget");
      case "anyDirection":
        return t("failed.relax.anyDirection");
    }
  };

  return (
    <MessagePanel
      icon={
        limit === "maxAscentPerDay" ? (
          <Mountain aria-hidden />
        ) : (
          <SearchX aria-hidden />
        )
      }
      title={t("failed.title")}
      text={t(`failed.text.${limit}`, {
        ascent: format.elevation(request.maxAscentPerDay),
        start: request.startStation?.name ?? "",
        days: t("request.days", { count: request.days }),
        distance: format.distance(request.kmPerDay * 1000),
      })}
      actions={
        options.length > 0 &&
        options.map((o, i) => (
          <Button
            key={o.change}
            variant={i === 0 ? "primary" : "secondary"}
            onClick={() => onRelax(o.request)}
          >
            {label(o)}
          </Button>
        ))
      }
    />
  );
}

function Cancelled({ retry }: { retry: () => void }) {
  const { t } = useTranslation("proposals");
  return (
    <MessagePanel
      icon={<SearchX aria-hidden />}
      title={t("cancelled.title")}
      text={t("cancelled.text")}
      actions={
        <Button variant="primary" onClick={retry}>
          {t("cancelled.again")}
        </Button>
      }
    />
  );
}

function Failure({ retry }: { retry: () => void }) {
  const { t } = useTranslation("proposals");
  return (
    <MessagePanel
      icon={<SearchX aria-hidden />}
      title={t("error.title")}
      text={t("error.text")}
      actions={
        <Button variant="primary" onClick={retry}>
          {t("error.retry")}
        </Button>
      }
    />
  );
}
