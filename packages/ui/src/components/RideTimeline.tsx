import { CloudRain } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useFormat } from "../format";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";
import { WET_MM } from "./DayWeather";
import type { RideWind } from "./WeatherTimeline";

export type RideStop = {
  km: number;
  /** Hour of the day, 9.5 = 9:30. */
  hour: number;
  name: string;
  /** Where the ride starts or ends, a town, or the highest point. */
  kind: "end" | "town" | "top";
  /** Second line, e.g. the way to the next stop. */
  detail?: string;
  /** °C */
  feelsLike?: number;
  /** Mostly on the way to the next stop. */
  wind?: { kind: RideWind["kind"]; speed: number };
  /** mm per hour, the most on the way to the next stop. */
  rain?: number;
};

export type RideTimelineProps = {
  stops: RideStop[];
  /** Stop to show stronger, e.g. the last one before the chart crosshair. */
  active?: number;
  /** The stop under the pointer or in focus. */
  onHover?: (index: number | undefined) => void;
  onSelect?: (index: number) => void;
  "aria-label": string;
};

const railColor: Record<RideWind["kind"], string> = {
  tail: "bg-wind-tail",
  cross: "bg-wind-cross",
  head: "bg-wind-head",
  calm: "bg-border",
};

const tagColor: Record<RideWind["kind"], string> = {
  tail: "bg-wind-tail/20",
  cross: "bg-wind-cross/20",
  head: "bg-wind-head/20",
  calm: "bg-hover",
};

const dots: Record<RideStop["kind"], string> = {
  end: "size-4 border-4 border-accent bg-marker",
  town: "size-3.5 border-2 border-marker bg-surface",
  top: "size-2.5 border-2 border-text-muted bg-surface",
};

/**
 * A ride from top to bottom: when you are where, with the weather on the way
 * to the next stop. The line between two stops has the color of the wind.
 */
export function RideTimeline({
  stops,
  active,
  onHover,
  onSelect,
  "aria-label": label,
}: RideTimelineProps) {
  const { t } = useTranslation("ui");
  const format = useFormat();
  const wet = (stop: RideStop) => (stop.rain ?? 0) >= WET_MM;
  return (
    <ol aria-label={label} className="-mx-2 flex flex-col">
      {stops.map((stop, i) => (
        <li key={stop.km}>
          <button
            type="button"
            onClick={() => onSelect?.(i)}
            onMouseEnter={() => onHover?.(i)}
            onMouseLeave={() => onHover?.(undefined)}
            onFocus={() => onHover?.(i)}
            onBlur={() => onHover?.(undefined)}
            className={cn(
              "flex w-full gap-2.5 rounded-md px-2 text-left tabular-nums hover:bg-hover",
              i === active && "bg-hover",
              focusRing,
            )}
          >
            <time className="w-9 shrink-0 pt-1 text-sm font-semibold">
              {format.clock(stop.hour)}
            </time>
            <span
              aria-hidden
              className="relative flex w-4 shrink-0 justify-center"
            >
              {i < stops.length - 1 && (
                <span
                  className={cn(
                    "absolute top-3.5 -bottom-3.5 w-1",
                    stop.wind ? railColor[stop.wind.kind] : railColor.calm,
                  )}
                />
              )}
              <span className="absolute top-1.5 z-10 flex size-4 items-center justify-center">
                <span className={cn("rounded-full", dots[stop.kind])} />
              </span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1 pb-3">
              <span className="truncate text-sm font-semibold">
                {stop.name}
              </span>
              {stop.detail && (
                <span className="text-xs text-text-muted">{stop.detail}</span>
              )}
              {(wet(stop) || stop.wind) && (
                <span className="flex flex-wrap gap-1 pt-0.5">
                  {stop.rain !== undefined && wet(stop) && (
                    <Tag className="bg-rain/20">
                      <CloudRain className="size-3.5" aria-hidden />
                      {t("rideTimeline.rain", {
                        amount: format.rain(stop.rain),
                      })}
                    </Tag>
                  )}
                  {stop.wind && (
                    <Tag className={tagColor[stop.wind.kind]}>
                      {stop.wind.kind === "calm"
                        ? t("rideTimeline.wind.calm")
                        : t(`rideTimeline.wind.${stop.wind.kind}`, {
                            speed: format.speed(stop.wind.speed),
                          })}
                    </Tag>
                  )}
                </span>
              )}
            </span>
            <span className="flex shrink-0 flex-col items-end pt-1">
              {stop.feelsLike !== undefined && (
                <span className="text-sm font-semibold">
                  <span className="sr-only">{t("timeline.feelsLike")} </span>
                  {format.temperature(stop.feelsLike)}
                </span>
              )}
              <span className="text-xs text-text-muted">
                {t("rideTimeline.km", { km: Math.round(stop.km) })}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Tag({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-2xs font-semibold",
        className,
      )}
    >
      {children}
    </span>
  );
}
