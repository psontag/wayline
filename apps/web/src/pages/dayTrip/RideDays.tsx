import { addDays, localTimeToDate, type Place } from "@wayline/domain";
import { cellOf } from "@wayline/providers";
import { type RideDay, RideDayPicker, useFormat } from "@wayline/ui";
import { useTranslation } from "react-i18next";
import { useWeatherGrid } from "../../data/queries";
import { cellDay, rainOf } from "../newTrip/whereWeather";
import { leaveTimes, type Now } from "./dayTrip";

/** Today, tomorrow or another day, each with the weather at the start. */
export function RideDays({
  start,
  now,
  date,
  onPick,
}: {
  start: Place | undefined;
  now: Now;
  /** The picked day. */
  date?: string;
  onPick: (date: string) => void;
}) {
  const { t } = useTranslation("dayTrip");
  const format = useFormat();
  const forecast = useWeatherGrid(start ? [cellOf(start.coord)] : []).data?.[0];
  const tomorrow = addDays(now.date, 1);

  const day = (d: string, label: string): RideDay => {
    const weather =
      forecast &&
      cellDay(
        forecast,
        d,
        d === now.date ? Number(now.time.slice(0, 2)) : undefined,
      );
    const speed = weather && Math.hypot(weather.east, weather.north);
    return {
      label,
      selected: d === date,
      ...(weather &&
        speed !== undefined && {
          rain: rainOf(weather.rain),
          weather: t("days.weather", {
            rain: t(`days.rain.${rainOf(weather.rain)}`),
            temperature: format.temperature(weather.warmest),
          }),
          wind: {
            to: (Math.atan2(weather.east, weather.north) * 180) / Math.PI,
            speed,
            text: format.speed(speed),
          },
        }),
    };
  };
  const other =
    date && date !== now.date && date !== tomorrow ? date : undefined;

  return (
    <RideDayPicker
      aria-label={t("days.label")}
      days={[
        {
          ...day(now.date, t("days.today")),
          disabled: !leaveTimes(now.date, now).length,
          onPick: () => onPick(now.date),
        },
        {
          ...day(tomorrow, t("days.tomorrow")),
          onPick: () => onPick(tomorrow),
        },
      ]}
      other={{
        ...(other
          ? day(other, format.date(localTimeToDate(other)))
          : { label: t("days.other") }),
        hint: t("days.otherHint"),
        value: other ?? "",
        min: now.date,
        onPick,
      }}
    />
  );
}
