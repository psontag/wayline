import { localTimeToDate, stageStartTime, type Trip } from "@wayline/domain";
import {
  Button,
  DateButton,
  PanelHeader,
  Select,
  useFormat,
} from "@wayline/ui";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { times } from "../newTrip/choices";
import { StageChange } from "./StageChange";
import { asksNow, DraftNotice, RiddenNotice, useTripTitle } from "./TripHeader";
import type { TripEditorState } from "./useTripEditor";
import { TurnNotice, useWindOptions, useWindTips } from "./WindAdvice";

const startTimes = times(5, 20);

/** Header of a one-day trip: the trip and its only day in one. */
export function DayTripHeader({
  trip,
  editor,
  stats,
  onHighlightProposed,
  onProposals,
}: {
  trip: Trip;
  editor: TripEditorState;
  stats: ReactNode;
  /** Called with true while the change notice is under the pointer. */
  onHighlightProposed?: (on: boolean) => void;
  /** Back to the proposals the trip was opened from. */
  onProposals?: (() => void) | undefined;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const title = useTripTitle(trip, editor);
  const wind = useWindOptions(trip);
  // One tip at a time, so the header stays short.
  const [tip] = useWindTips(trip, editor, wind);
  const { share, backShare, turn } = wind;

  const date = trip.startDate && format.date(localTimeToDate(trip.startDate));
  const start = stageStartTime(trip.settings, 0);
  // The weather timeline sets times in between.
  const options = startTimes.includes(start)
    ? startTimes
    : [...startTimes, start].sort();

  return (
    <PanelHeader
      nav={
        onProposals && (
          <Button variant="ghost" size="sm" onClick={onProposals}>
            <ChevronLeft aria-hidden />
            {t("panel.proposals")}
          </Button>
        )
      }
      eyebrow={
        editor.readOnly && date
          ? t("dates.summary", { range: date, time: start })
          : undefined
      }
      {...title}
      stats={stats}
      controls={
        !editor.readOnly && (
          <>
            <DateButton
              value={trip.startDate}
              onChange={editor.setStartDate}
              disabled={!editor.canEdit}
              aria-label={
                date ? t("dates.change", { date }) : t("header.setStartDate")
              }
            >
              {date ?? t("header.setStartDate")}
            </DateButton>
            <span className="text-xs text-text-muted" aria-hidden>
              {t("dates.start")}
            </span>
            <div>
              <Select
                size="sm"
                aria-label={t("dates.startTime")}
                value={start}
                onValueChange={editor.setStartTime}
                disabled={!editor.canEdit}
                options={options.map((time) => ({ value: time, label: time }))}
              />
            </div>
          </>
        )
      }
      notice={
        !editor.readOnly && (
          <>
            {turn === "turned" &&
            share !== undefined &&
            backShare !== undefined ? (
              // Both answers keep a draft, so one notice is enough.
              <TurnNotice
                trip={trip}
                share={share}
                backShare={backShare}
                editor={editor}
              />
            ) : (
              trip.status === "draft" && (
                <DraftNotice trip={trip} editor={editor} />
              )
            )}
            <StageChange
              trip={trip}
              index={0}
              editor={editor}
              onHighlight={onHighlightProposed}
            />
            {asksNow(trip, editor) ? <RiddenNotice editor={editor} /> : tip}
          </>
        )
      }
    />
  );
}
