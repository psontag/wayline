import {
  bahnUrl,
  type Connection,
  connectionNeedsReservation,
  fromNow,
  isSoon,
  localTimeToDate,
  preferFewChanges,
  stationOf,
  trainQueries,
  type Trip,
} from "@wayline/domain";
import { Button, statIcons, TextLink, TrainRow } from "@wayline/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { sameStation, useHomeStation } from "../../data/homeStation";
import { useTrainOptions } from "../../data/queries";
import { timeNow, today } from "../../today";
import { sameTrain } from "@wayline/trips";
import type { TripEditorState } from "./useTripEditor";

/**
 * Trains from home to the start, or from the end back home: a bahn.de
 * link, the saved connections and, on request, a few more. Only at
 * stations.
 */
export function TrainOptions({
  trip,
  direction,
  editor,
  defaultOpen = false,
}: {
  trip: Trip;
  direction: Connection["direction"];
  editor: TripEditorState;
  /** Looks up the trains right away. */
  defaultOpen?: boolean;
}) {
  const { t } = useTranslation("tripEditor");
  const [home] = useHomeStation();
  const now = localNow();
  const planned = trainQueries(trip, home)[direction];
  const query = planned && fromNow(planned, now);
  const [open, setOpen] = useState(defaultOpen);
  const found = useTrainOptions(open ? query : undefined);
  const station = tripStation(trip, direction);
  if (!query || station?.kind !== "station") return null;

  const saved = trip.trains.filter((train) => train.direction === direction);
  const rows = [
    ...saved,
    ...(open ? preferFewChanges(found.data ?? []) : [])
      .map((option) => ({ ...option, direction }))
      .filter(
        (option) =>
          option.departure >= now && !saved.some((s) => sameTrain(s, option)),
      ),
  ].sort((a, b) => a.departure.localeCompare(b.departure));
  const reservation = rows.some(connectionNeedsReservation);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <TextLink href={bahnUrl(query)} target="_blank" rel="noreferrer">
          <statIcons.train aria-hidden />
          {t(direction === "there" ? "summary.trainTo" : "summary.trainFrom", {
            station: station.name,
          })}
        </TextLink>
        {query.time && (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {t(open ? "trains.hide" : "trains.show")}
            {open ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
          </Button>
        )}
      </div>
      {found.isLoading && (
        <p className="text-xs text-text-muted">{t("trains.loading")}</p>
      )}
      {found.isError && (
        <p className="text-xs text-text-muted">{t("trains.unavailable")}</p>
      )}
      {open && found.isSuccess && rows.length === 0 && (
        <p className="text-xs text-text-muted">{t("trains.none")}</p>
      )}
      {rows.length > 0 && (
        <div className="-mx-2 flex flex-col">
          {rows.map((train) => (
            <TrainRow
              key={`${train.departure}|${train.lines.join()}`}
              departure={localTimeToDate(train.departure)}
              arrival={localTimeToDate(train.arrival)}
              changes={train.changes}
              lines={train.lines}
              href={bahnUrl({
                from: query.from,
                to: query.to,
                time: train.departure,
              })}
              reservation={connectionNeedsReservation(train)}
              saved={saved.includes(train)}
              {...(editor.canEdit && {
                onToggleSave: () => editor.toggleTrain(train),
              })}
            />
          ))}
        </div>
      )}
      {open && found.isSuccess && (
        <p className="text-xs text-text-muted">
          <TextLink
            href="https://transitous.org/sources/"
            target="_blank"
            rel="noreferrer"
          >
            {t("trains.source")}
          </TextLink>
        </p>
      )}
      {reservation && (
        <p className="text-xs text-text-muted">
          {t("trains.reservation")}{" "}
          <TextLink href={bahnUrl(query)} target="_blank" rel="noreferrer">
            {t("trains.book")}
          </TextLink>
        </p>
      )}
    </div>
  );
}

/**
 * Whether TrainOptions has something to show for this direction, and
 * whether the train runs soon. A trip that starts or ends at home needs no
 * train there.
 */
export function useTrains(trip: Trip, direction: Connection["direction"]) {
  const [home] = useHomeStation();
  const station = tripStation(trip, direction);
  const query = trainQueries(trip, home)[direction];
  const shown =
    !!query && station?.kind === "station" && !sameStation(station.name, home);
  return { shown, soon: shown && isSoon(query, localNow()) };
}

/** Local time "YYYY-MM-DDTHH:MM". */
function localNow(): string {
  return `${today()}T${timeNow()}`;
}

/** Station at the trip start ("there") or end ("back"). */
function tripStation(trip: Trip, direction: Connection["direction"]) {
  const place =
    direction === "there" ? trip.stages[0]?.start : trip.stages.at(-1)?.end;
  return place && stationOf(place);
}
