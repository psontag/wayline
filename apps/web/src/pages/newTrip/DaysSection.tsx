import { addDays, localTimeToDate } from "@wayline/domain";
import {
  Button,
  Chip,
  cn,
  DateField,
  ForecastDays,
  FormField,
  PanelSection,
  Select,
  useFormat,
} from "@wayline/ui";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { dayOptions } from "./choices";
import type { TripWindow } from "./tripWindows";
import { FORECAST_DAYS, type Rain, ROUGH_AFTER_DAYS } from "./whereWeather";

/** Trip lengths as chips next to the forecast. Others are in "Other". */
const lengthChips = [1, 2, 3, 4, 5];

const noCounts: Record<Rain, number> = { dry: 0, showers: 0, wet: 0 };

/**
 * The 16 forecast days, how many areas are dry on each or the rain at one
 * place, and the trip days on them. A click on a day moves the trip there.
 */
export function DaysSection({
  now,
  startDate,
  days,
  onStartDate,
  onDays,
  minDays = 1,
  counts: areaCounts,
  rain,
  best,
  loading,
  failed,
  collapsible = false,
}: {
  now: string;
  startDate: string;
  days: number;
  onStartDate: (date: string) => void;
  onDays: (days: number) => void;
  /** The shortest trip to pick. */
  minDays?: number;
  /** Areas dry, with showers and wet on each forecast day. */
  counts?: Record<Rain, number>[] | undefined;
  /** Instead of counts: the forecast days at the start. */
  rain?: (Rain | undefined)[] | undefined;
  /** The best window of the trip length. Null: no area is dry long enough. */
  best?: TripWindow | null | undefined;
  loading: boolean;
  failed: boolean;
  /** Folds, and starts folded. */
  collapsible?: boolean;
}) {
  const counts =
    areaCounts ?? rain?.map((r) => (r ? { ...noCounts, [r]: 1 } : noCounts));
  const { t } = useTranslation("newTrip");
  const format = useFormat();
  const id = useId();
  const [other, setOther] = useState(false);
  const first = format.date(localTimeToDate(startDate));
  const last = format.date(localTimeToDate(addDays(startDate, days - 1)));
  const lastDay = addDays(startDate, days - 1);
  const inForecast = startDate < addDays(now, FORECAST_DAYS);

  const fields = (
    <div className="grid grid-cols-2 gap-3">
      <FormField label={t("when.firstDay")} htmlFor={`${id}-date`}>
        <DateField
          id={`${id}-date`}
          min={now}
          value={startDate}
          onValueChange={(date) => date && onStartDate(date)}
        />
      </FormField>
      <FormField label={t("where.days")} htmlFor={`${id}-days`}>
        <Select
          id={`${id}-days`}
          value={String(days)}
          onValueChange={(v) => onDays(Number(v))}
          options={dayOptions.slice(minDays - 1).map((n) => ({
            value: String(n),
            label: t("where.dayCount", { count: n }),
          }))}
        />
      </FormField>
    </div>
  );

  return (
    <PanelSection
      icon="dates"
      title={t("where.days")}
      collapsible={collapsible}
      defaultOpen={!collapsible}
      summary={days === 1 ? first : t("where.range", { first, last })}
    >
      {counts ? (
        <ForecastDays
          aria-label={t("where.forecast")}
          onPick={(i) => onStartDate(addDays(now, i))}
          days={counts.map((c, i) => {
            const date = addDays(now, i);
            const d = localTimeToDate(date);
            const weekday = d.getDay();
            return {
              weekday: format.weekday(d).slice(0, 1),
              day: String(d.getDate()),
              label: areaCounts
                ? t("where.dayRain", { date: format.date(d), ...c })
                : t("where.dayAtStart", {
                    date: format.date(d),
                    rain: t(`rain.${rain?.[i] ?? "unknown"}`),
                  }),
              counts: c,
              rough: i > ROUGH_AFTER_DAYS,
              weekend: weekday === 0 || weekday === 6,
              selected: date >= startDate && date <= lastDay,
            };
          })}
        />
      ) : (
        (loading || failed) && (
          <p className="text-sm text-text-muted" role="status">
            {loading ? t("weather.loading") : t("weather.unavailable")}
          </p>
        )
      )}
      {counts && !inForecast && (
        <p className="text-xs text-text-muted">{t("weather.past")}</p>
      )}
      {best === null && (
        <p className="text-xs text-text-muted">{t("best.none")}</p>
      )}
      {best && (
        <BestDays
          now={now}
          best={best}
          days={days}
          startDate={startDate}
          onStartDate={onStartDate}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t("where.length")}
          className="flex flex-wrap gap-1.5"
        >
          {lengthChips.slice(minDays - 1).map((n) => (
            <Chip key={n} selected={days === n} onClick={() => onDays(n)}>
              {t("where.dayCount", { count: n })}
            </Chip>
          ))}
        </div>
        {counts && !other && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setOther(true)}
          >
            {t("where.otherDates")}
          </Button>
        )}
      </div>
      {(other || !counts) && fields}
    </PanelSection>
  );
}

/** The best days for the trip length, and a button to move there. */
function BestDays({
  now,
  best,
  days,
  startDate,
  onStartDate,
}: {
  now: string;
  best: TripWindow;
  days: number;
  startDate: string;
  onStartDate: (date: string) => void;
}) {
  const { t } = useTranslation("newTrip");
  const format = useFormat();
  const start = addDays(now, best.start);
  const picked = start === startDate;
  const dates = format.dateRange(
    localTimeToDate(start),
    localTimeToDate(addDays(start, days - 1)),
  );
  return (
    <div className="flex items-center gap-2">
      <p
        className={cn(
          "min-w-0 flex-1 text-xs",
          picked ? "font-semibold text-text" : "text-text-muted",
        )}
        {...(best.rough && { title: t("best.rough") })}
      >
        {t("best.text", {
          count: days,
          dates,
          dry: t("best.dry", { count: best.dry.length }),
        })}
      </p>
      {!picked && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => onStartDate(start)}
        >
          {t("best.use")}
        </Button>
      )}
    </div>
  );
}
