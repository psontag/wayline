import {
  addDays,
  draftEnds,
  localTimeToDate,
  ridingHours,
  tripStats,
  type Trip,
} from "@wayline/domain";
import {
  Button,
  ChangeNotice,
  DayCard,
  DayWeather,
  InlineEdit,
  PanelHeader,
  PanelSection,
  StatTile,
  SurfaceBar,
  useFormat,
} from "@wayline/ui";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useWeather } from "../../data/queries";
import { DatesSection } from "./DatesSection";
import { isChanged } from "./routeEdits";
import { dayWarnings, stageWind } from "./stageWeather";
import { TripMenu } from "./TripHeader";
import { TrainOptions, useTrains } from "./TrainOptions";
import type { TripEditorState } from "./useTripEditor";
import { TurnNotice, useTurn } from "./WindAdvice";

/** Trip level of the side panel: dates, totals, days and trains. */
export function TripPanel({
  trip,
  editor,
  hovered,
  onHover,
  onOpenDay,
  onProposals,
}: {
  trip: Trip;
  editor: TripEditorState;
  hovered?: number;
  onHover: (index: number | undefined) => void;
  onOpenDay: (index: number) => void;
  /** Back to the proposals the trip was opened from. */
  onProposals?: (() => void) | undefined;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const [renaming, setRenaming] = useState(false);
  const { share, backShare, turn } = useTurn(trip);
  const stats = tripStats(trip.stages);
  const hours = trip.stages.reduce(
    (sum, s) => sum + ridingHours(s.stats, trip.settings.avgSpeed),
    0,
  );
  const there = useTrains(trip, "there");
  const home = useTrains(trip, "back");
  // The timetable is free and shared, so trips far ahead ask only on request.
  const soon = there.soon || home.soon;
  const start = trip.stages[0]?.start.name ?? "";
  const end = trip.stages.at(-1)?.end.name ?? "";

  return (
    <>
      <PanelHeader
        nav={
          onProposals && (
            <Button variant="ghost" size="sm" onClick={onProposals}>
              <ChevronLeft aria-hidden />
              {t("panel.proposals")}
            </Button>
          )
        }
        title={
          renaming ? (
            <InlineEdit
              value={trip.name}
              aria-label={t("header.renameLabel")}
              onCommit={(name) => {
                editor.rename(name);
                setRenaming(false);
              }}
              onCancel={() => setRenaming(false)}
            />
          ) : (
            trip.name
          )
        }
        actions={
          <TripMenu
            trip={trip}
            editor={editor}
            onRename={() => setRenaming(true)}
          />
        }
        notice={
          // Both answers keep a draft, so one notice is enough.
          editor.readOnly ? undefined : turn === "turned" &&
            share !== undefined &&
            backShare !== undefined ? (
            <TurnNotice
              trip={trip}
              share={share}
              backShare={backShare}
              editor={editor}
            />
          ) : trip.status === "draft" ? (
            <ChangeNotice
              title={t("draft.title")}
              detail={t("draft.detail", {
                date: format.date(
                  localTimeToDate(
                    draftEnds({ ...trip, stageCount: trip.stages.length }),
                  ),
                ),
              })}
              actionLabel={t("draft.keep")}
              onAction={editor.keep}
              disabled={!editor.canEdit}
            />
          ) : undefined
        }
      />
      <DatesSection trip={trip} editor={editor} />
      <PanelSection
        icon="trip"
        title={t("section.trip")}
        summary={t("trip.summary", {
          kind: t(`kind.${trip.kind}`),
          days: t("summary.stageCount", { count: trip.stages.length }),
        })}
      >
        <div className="grid grid-cols-3 gap-2">
          <StatTile
            icon="distance"
            label={t("summary.distance")}
            value={format.distance(stats.distance)}
          />
          <StatTile
            icon="ascent"
            label={t("summary.ascent")}
            value={format.elevation(stats.ascent)}
          />
          <StatTile
            icon="ridingTime"
            label={t("summary.ridingTime")}
            value={format.duration(hours)}
          />
        </div>
        <SurfaceBar shares={stats.surface} caption />
      </PanelSection>
      <PanelSection
        icon="days"
        title={t("section.days")}
        summary={t("days.hint")}
      >
        {trip.stages.map((stage, index) => (
          <DayItem
            key={stage.id}
            trip={trip}
            index={index}
            highlighted={hovered === index}
            onHover={(on) => onHover(on ? index : undefined)}
            onOpen={() => onOpenDay(index)}
          />
        ))}
      </PanelSection>
      {(there.shown || home.shown) && (
        <PanelSection
          key={String(soon)}
          icon="trains"
          title={t("section.trains")}
          summary={
            !there.shown
              ? t("trains.from", { station: end })
              : !home.shown
                ? t("trains.to", { station: start })
                : start === end
                  ? t("trains.summaryLoop", { station: start })
                  : t("trains.summary", { from: start, to: end })
          }
          collapsible
          defaultOpen={soon}
        >
          {there.shown && (
            <TrainOptions
              trip={trip}
              direction="there"
              editor={editor}
              defaultOpen={there.soon || !soon}
            />
          )}
          {home.shown && (
            <TrainOptions
              trip={trip}
              direction="back"
              editor={editor}
              defaultOpen={home.soon || !soon}
            />
          )}
        </PanelSection>
      )}
    </>
  );
}

function DayItem({
  trip,
  index,
  highlighted,
  onHover,
  onOpen,
}: {
  trip: Trip;
  index: number;
  highlighted: boolean;
  onHover: (on: boolean) => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const weather = useWeather(trip, index).data;
  const stage = trip.stages[index];
  if (!stage) return null;
  const isLast = index === trip.stages.length - 1;

  return (
    <DayCard
      label={String(index + 1)}
      date={
        trip.startDate
          ? format.date(localTimeToDate(addDays(trip.startDate, index)))
          : undefined
      }
      place={stage.end.name}
      color={index % 2 ? "stage-b" : "stage-a"}
      distance={format.distance(stage.stats.distance)}
      ascent={format.elevation(stage.stats.ascent)}
      ridingTime={format.duration(
        ridingHours(stage.stats, trip.settings.avgSpeed),
      )}
      weather={
        weather && (
          <DayWeather
            compact
            temperature={weather.temperature}
            rain={weather.maxPrecipitation}
            wind={stageWind(weather)}
            warnings={dayWarnings(t, format, trip, index, weather)}
          />
        )
      }
      dated={!!trip.startDate}
      hotel={isLast ? undefined : stage.hotel?.name}
      changed={isChanged(trip, index)}
      highlighted={highlighted}
      onClick={onOpen}
      onHoverChange={onHover}
    />
  );
}
