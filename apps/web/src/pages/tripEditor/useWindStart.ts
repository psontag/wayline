import { stageStartTime, type Trip, windStart } from "@wayline/domain";
import { useMemo } from "react";
import { useWeather } from "../../data/queries";
import { timeNow, today } from "../../today";
import { rideFrom } from "./stageWeather";

/** A better start time for the wind on a one-day trip, if one helps a lot. */
export function useWindStart(trip: Trip | undefined) {
  const oneDay = trip?.stages.length === 1 ? trip : undefined;
  const weather = useWeather(oneDay, 0).data;
  return useMemo(() => {
    const stats = oneDay?.stages[0]?.stats;
    // Old weather stays while new weather loads.
    if (!oneDay || !stats || !weather || weather.date !== oneDay.startDate) {
      return undefined;
    }
    return windStart((start) => rideFrom(weather, start), {
      stats,
      avgSpeed: oneDay.settings.avgSpeed,
      start: stageStartTime(oneDay.settings, 0),
      ...(weather.date === today() && { earliest: timeNow() }),
      daylight: weather.daylight,
    });
  }, [oneDay, weather]);
}
