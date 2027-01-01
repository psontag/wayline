import {
  addDays,
  headwindShare,
  type Trip,
  turnHint,
  windDays,
  windGains,
} from "@wayline/domain";
import { Button, Suggestion, useFormat } from "@wayline/ui";
import { useTranslation } from "react-i18next";
import { sameStation, useHomeStation } from "../../data/homeStation";
import { useTripsWeather, useTripWeather } from "../../data/queries";
import { today as localToday } from "../../today";
import type { TripEditorState } from "./useTripEditor";

/** Start dates to compare, in days from the planned one. */
export const SHIFTS = [-2, -1, 0, 1, 2];

/** Headwind now and the other way round. */
export function useTurn(trip: Trip) {
  const now = useTripWeather(trip);
  const back = useTripWeather(trip, !!now.data, "reversed");
  const share = now.data
    ? headwindShare(windDays(now.data, trip.stages))
    : undefined;
  const backShare = back.data
    ? headwindShare(windDays(back.data, [...trip.stages].reverse()))
    : undefined;
  const turn =
    share !== undefined && backShare !== undefined
      ? turnHint(trip.plannedWind, share, backShare)
      : undefined;
  return { share, backShare, turn };
}

/**
 * Headwind now, the other way round and on start dates near `center`
 * (default: the start date).
 */
export function useWindOptions(trip: Trip, center = trip.startDate) {
  const { share, backShare, turn } = useTurn(trip);

  const today = localToday();
  const dates = center
    ? SHIFTS.map((d) => addDays(center, d)).filter((date) => date >= today)
    : [];
  const shifted = dates.map((startDate) => ({ ...trip, startDate }));
  const dateWeather = useTripsWeather(share === undefined ? [] : shifted);

  const options = dates.map((date, i) => {
    const days = dateWeather[i];
    return {
      date,
      headwind: days ? headwindShare(windDays(days, trip.stages)) : undefined,
    };
  });
  const best = options.reduce<(typeof options)[number] | undefined>(
    (a, o) =>
      o.headwind !== undefined && (!a || o.headwind < (a.headwind ?? 1))
        ? o
        : a,
    undefined,
  );
  const dateHelps =
    share !== undefined &&
    !!best &&
    best.date !== trip.startDate &&
    windGains(share, best.headwind ?? 1);

  return { share, backShare, turn, options, best, dateHelps };
}

/** The wind turned since the ride was picked: turn it around or keep it. */
export function TurnNotice({
  trip,
  share,
  backShare,
  editor,
}: {
  trip: Trip;
  share: number;
  backShare: number;
  editor: TripEditorState;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  const [home] = useHomeStation();
  const first = trip.stages[0]?.start.name ?? "";
  const last = trip.stages.at(-1)?.end.name ?? "";
  const way =
    first === last
      ? t("wind.turnLoop")
      : sameStation(last, home)
        ? t("wind.turnBack", { place: first })
        : sameStation(first, home)
          ? t("wind.turnOut", { place: last })
          : t("wind.turnTrip", { from: last, to: first });

  return (
    <Suggestion
      text={t("wind.turned", {
        way,
        after: format.percent(backShare),
        before: format.percent(share),
      })}
    >
      <Button
        size="sm"
        onClick={() => editor.reverse(backShare)}
        disabled={!editor.canEdit}
      >
        {t("wind.turnAround")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => editor.keepDirection(share)}
        disabled={!editor.canEdit}
      >
        {t("wind.keep")}
      </Button>
    </Suggestion>
  );
}
