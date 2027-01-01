import {
  addDays,
  localTimeToDate,
  stageStartTime,
  type Trip,
} from "@wayline/domain";
import {
  ChoiceList,
  DateButton,
  PanelSection,
  Stat,
  useFormat,
} from "@wayline/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { asksNow, RiddenNotice } from "./TripHeader";
import type { TripEditorState } from "./useTripEditor";
import { SHIFTS, useWindOptions, useWindTips } from "./WindAdvice";

/**
 * Start date of a trip over several days with the headwind on nearby dates,
 * and wind tips.
 */
export function DatesSection({
  trip,
  editor,
}: {
  trip: Trip;
  editor: TripEditorState;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  // The dates to pick from stay put when one of them is picked. Only a
  // start date outside the list moves it.
  const [center, setCenter] = useState(trip.startDate);
  const inList =
    !!trip.startDate &&
    !!center &&
    SHIFTS.some((d) => addDays(center, d) === trip.startDate);
  if (!inList && center !== trip.startDate) setCenter(trip.startDate);
  const wind = useWindOptions(trip, inList ? center : trip.startDate);
  const tips = useWindTips(trip, editor, wind);
  const days = trip.stages.length;
  const dateLabel = (date: string) => format.date(localTimeToDate(date));
  const range = (start: string) =>
    t("dates.range", {
      from: dateLabel(start),
      to: dateLabel(addDays(start, days - 1)),
    });
  const moveTo = (date: string) =>
    editor.setStartDate(date, t("note.dateMoved", { date: dateLabel(date) }));

  const asks = asksNow(trip, editor);

  return (
    <PanelSection
      icon="dates"
      title={t("section.dates")}
      summary={
        trip.startDate
          ? t("dates.summary", {
              range: range(trip.startDate),
              time: stageStartTime(trip.settings, 0),
            })
          : t("header.setStartDate")
      }
      collapsible
      defaultOpen={!trip.startDate}
      notice={asks ? <RiddenNotice editor={editor} /> : tips.length > 0 && tips}
    >
      {trip.startDate && wind.options.length > 0 && (
        <ChoiceList
          aria-label={t("header.startDate")}
          value={trip.startDate}
          onValueChange={editor.readOnly ? undefined : moveTo}
          disabled={!editor.canEdit}
          options={wind.options.map((o) => ({
            id: o.date,
            title: range(o.date),
            detail: (
              <Stat
                size="sm"
                icon="wind"
                muted
                label={t("wind.title")}
                value={
                  o.headwind === undefined
                    ? t("dates.noForecast")
                    : t("dates.headwind", { share: format.percent(o.headwind) })
                }
              />
            ),
            ...(o === wind.best &&
              wind.options.length > 1 && { tag: t("dates.leastHeadwind") }),
          }))}
        />
      )}
      <DateButton
        value={trip.startDate}
        onChange={editor.setStartDate}
        disabled={!editor.canEdit}
        aria-label={t("header.startDate")}
      >
        {trip.startDate ? t("dates.other") : t("header.setStartDate")}
      </DateButton>
    </PanelSection>
  );
}
