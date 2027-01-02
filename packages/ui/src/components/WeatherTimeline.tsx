import {
  ArrowUp,
  Check,
  CloudRain,
  Sparkles,
  Sunset,
  Thermometer,
  Wind,
} from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useFormat } from "../format";
import { cn } from "../lib/cn";
import { Button } from "./Button";
import { WET_MM } from "./DayWeather";
import { ChartBody, ChartInfo, ChartToolbar } from "./ChartPanel";
import { windSpeedColor } from "./MapLayerMenu";

export type WindKind = "head" | "tail" | "cross";

export type TimelineHour = {
  /** Start of the hour, 0 to 23. */
  hour: number;
  /** mm in this hour. */
  rain: number;
  /** 0 to 1 */
  rainChance: number;
  /** °C */
  feelsLike: number;
  /** 0 to 1 */
  clouds: number;
  wind: {
    /** Degrees the wind blows to. 0 = north. */
    to: number;
    /** km/h */
    speed: number;
    gusts: number;
  };
};

/** A stretch of the ride with one kind of wind, in hours. */
export type RideWind = { from: number; to: number; kind: WindKind | "calm" };

export type WeatherTimelineProps = {
  hours: TimelineHour[];
  /** First and last hour on the axis. */
  from?: number;
  to?: number;
  /** Hours as decimals, e.g. 16.75 for 16:45. */
  sunrise?: number;
  sunset?: number;
  /** Start of the ride window, in hours. */
  start: number;
  /** Riding time in hours. */
  duration: number;
  /** Called when a drag ends. Without it, the window can't be moved. */
  onStartChange?: (start: number) => void;
  /** Short text about the ride from a start, e.g. "Rain until 09:00". */
  describe?: (start: number) => string | undefined;
  /** The wind on the way for a start. Colors the strip under the sky. */
  windOf?: (start: number) => RideWind[];
  /** Suggested start. `reason` says why, e.g. "dry, mostly tailwind". Shown on hover. */
  best?: { start: number; reason: string };
  /** Before the ride time in the toolbar, e.g. a play button. */
  leading?: ReactNode;
  /** Hour the map shows, as a decimal. Without it, there is no marker. */
  time?: number;
  onTimeChange?: (time: number) => void;
  className?: string;
};

const STEP = 0.5;
const TIME_STEP = 0.25;
/** Top of the wind axis, unless gusts are stronger. */
/** A press that moves less than this, in pixels, is a click. */
const CLICK_PX = 4;

const W = 1000;
const H = 100;
/** The feels-like line runs in this part of the sky, in percent. */
const TEMP_TOP = 46;
const TEMP_BOTTOM = 74;
const CLOUD_Y = 20;
/** Hours from night to sunrise, and from sunrise to full day. */
const DAWN = 0.75;
/** Clouds thinner than this don't show. */
const MIN_CLOUDS = 0.25;

const windFill: Record<RideWind["kind"], string> = {
  tail: "bg-wind-tail",
  cross: "bg-wind-cross",
  head: "bg-wind-head",
  calm: "bg-border",
};

/**
 * One day as a sky: daylight, clouds, rain and feels-like temperature, with
 * the wind below. The ride window can be dragged in half-hour steps. A click
 * sets the time on the map.
 */
export function WeatherTimeline({
  hours,
  from = 7,
  to = 19,
  sunrise,
  sunset,
  start,
  duration,
  onStartChange,
  describe,
  windOf,
  best,
  leading,
  time,
  onTimeChange,
  className,
}: WeatherTimelineProps) {
  const { t } = useTranslation("ui");
  const format = useFormat();
  const id = useId();
  const drag = useRef<{ x: number; start: number } | undefined>(undefined);
  const [dragStart, setDragStart] = useState<number>();
  const [hovered, setHovered] = useState<number>();

  const span = to - from;
  const latest = Math.max(from, to - duration);
  const clamp = (v: number) =>
    Math.min(latest, Math.max(from, Math.round(v / STEP) * STEP));
  const current = dragStart ?? clamp(start);
  const end = current + duration;
  const pct = (h: number) => `${((h - from) / span) * 100}%`;
  const x = (h: number) => ((h - from) / span) * W;
  // Points at hour centers, held flat to both edges.
  const edgeToEdge = (list: TimelineHour[], y: (h: TimelineHour) => number) => {
    const first = list[0];
    const last = list.at(-1);
    if (!first || !last) return [];
    return [
      [0, y(first)],
      ...list.map((h) => [x(h.hour + 0.5), y(h)]),
      [W, y(last)],
    ] as [number, number][];
  };

  const shown = hours.filter((h) => h.hour >= from && h.hour < to);
  const maxRain = Math.max(2, ...shown.map((h) => h.rain));
  const temps = shown.map((h) => h.feelsLike);
  const tMin = Math.min(...temps);
  // A few degrees fill the height only on days that change a lot.
  const tRange = Math.max(6, Math.max(...temps) - tMin);
  const ty = (c: number) =>
    TEMP_BOTTOM - ((c - tMin) / tRange) * (TEMP_BOTTOM - TEMP_TOP);
  const line = edgeToEdge(shown, (h) => ty(h.feelsLike))
    .map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`)
    .join(" L");
  // The wettest hour of each shower.
  const peaks = shown.filter((h, i) => {
    const before = shown[i - 1]?.rain ?? 0;
    const after = shown[i + 1]?.rain ?? 0;
    return h.rain >= WET_MM && h.rain > before && h.rain >= after;
  });

  const clampTime = (v: number) =>
    Math.min(to, Math.max(from, Math.round(v / TIME_STEP) * TIME_STEP));
  const areaRef = useRef<HTMLDivElement>(null);
  const timeDrag = useRef(false);
  const timeAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = areaRef.current?.getBoundingClientRect();
    if (!box) return from;
    return clampTime(from + ((e.clientX - box.left) / (box.width || 1)) * span);
  };
  const onAreaPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!onTimeChange) return;
    // The ride window has its own drag.
    if (e.target instanceof Element && e.target.closest("[data-window]"))
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    timeDrag.current = true;
    onTimeChange(timeAt(e));
  };
  const onAreaPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (timeDrag.current) onTimeChange?.(timeAt(e));
    if (e.pointerType === "mouse") {
      setHovered(Math.min(to - 1, Math.floor(timeAt(e))));
    }
  };
  const onAreaPointerUp = () => {
    timeDrag.current = false;
  };
  const onTimeKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (time === undefined || !onTimeChange) return;
    const step = e.shiftKey ? 1 : TIME_STEP;
    const keys: Record<string, number> = {
      ArrowLeft: time - step,
      ArrowRight: time + step,
      Home: from,
      End: to,
    };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onTimeChange(clampTime(next));
  };

  const move = (value: number, done: boolean) => {
    const next = clamp(value);
    if (done) {
      setDragStart(undefined);
      if (next !== clamp(start)) onStartChange?.(next);
    } else {
      setDragStart(next);
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!onStartChange && !onTimeChange) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, start: current };
  };
  const deltaHours = (e: PointerEvent<HTMLDivElement>) => {
    const width = areaRef.current?.getBoundingClientRect().width || 1;
    return ((e.clientX - (drag.current?.x ?? 0)) / width) * span;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !onStartChange) return;
    if (dragStart === undefined && !moved(e)) return;
    move(drag.current.start + deltaHours(e), false);
  };
  const moved = (e: PointerEvent<HTMLDivElement>) =>
    Math.abs(e.clientX - (drag.current?.x ?? 0)) >= CLICK_PX;
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    if (dragStart !== undefined) move(drag.current.start + deltaHours(e), true);
    else if (!moved(e)) onTimeChange?.(timeAt(e));
    drag.current = undefined;
  };
  // The browser took the touch to scroll the page.
  const onPointerCancel = () => {
    drag.current = undefined;
    setDragStart(undefined);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = {
      ArrowLeft: current - STEP,
      ArrowRight: current + STEP,
      Home: from,
      End: latest,
    };
    const next = keys[e.key];
    if (next === undefined || !onStartChange) return;
    e.preventDefault();
    move(next, true);
  };

  // The info line shows the hovered hour, else the marker hour.
  const infoHour =
    hovered ??
    (time === undefined ? undefined : Math.min(to - 1, Math.floor(time)));
  const info = hours.find((h) => h.hour === infoHour);
  const summary = describe?.(current);
  const afterSunset = sunset !== undefined && end > sunset;
  const beforeSunrise = sunrise !== undefined && current < sunrise;
  const atBest = best !== undefined && best.start === current;
  const winds = windOf?.(current) ?? [];
  const infoTime = hovered === undefined ? time : hovered + 0.5;
  const infoKind =
    infoTime === undefined
      ? undefined
      : winds.find((w) => infoTime >= w.from && infoTime < w.to)?.kind;
  // The sun stands at the time on the map.
  const sunHour = time ?? current + duration / 2;
  const sun =
    sunrise !== undefined &&
    sunset !== undefined &&
    sunHour > sunrise &&
    sunHour < sunset
      ? {
          left: pct(sunHour),
          top: `${30 - 18 * Math.sin(((sunHour - sunrise) / (sunset - sunrise)) * Math.PI)}%`,
        }
      : undefined;
  const skyFrom = (sunrise ?? from) - DAWN;
  const skyTo = (sunset ?? to) + DAWN;
  const skyTones = [
    [skyFrom, "night"],
    [skyFrom + DAWN, "dusk"],
    [skyFrom + 3 * DAWN, "day"],
    [skyTo - 3 * DAWN, "day"],
    [skyTo - DAWN, "dusk"],
    [skyTo, "night"],
  ] as const;
  const skyAt = (h: number) => (h - skyFrom) / (skyTo - skyFrom);
  // Every second hour, away from the edges, so the labels never touch.
  const labelHours: number[] = [];
  for (let h = from + 1; h <= to; h += 2) labelHours.push(h);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <ChartToolbar
        start={
          <>
            {leading}
            <p className="flex min-w-0 items-baseline gap-x-2 tabular-nums">
              <span className="shrink-0 font-semibold">
                {t("timeline.ride", {
                  start: format.clock(current),
                  end: format.clock(end),
                })}
              </span>
              {afterSunset || beforeSunrise ? (
                <span className="flex min-w-0 items-center gap-1.5 self-center text-warning">
                  <Sunset className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {afterSunset
                      ? t("timeline.afterSunset", {
                          time: format.clock(sunset ?? 0),
                        })
                      : t("timeline.beforeSunrise", {
                          time: format.clock(sunrise ?? 0),
                        })}
                  </span>
                </span>
              ) : (
                summary && (
                  <span className="truncate text-text-muted">{summary}</span>
                )
              )}
            </p>
          </>
        }
        end={
          best &&
          (atBest ? (
            <span
              className="flex items-center gap-1.5 text-xs text-text-muted"
              title={best.reason}
            >
              <Check className="size-3.5" aria-hidden />
              {t("timeline.atBest")}
            </span>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              title={best.reason}
              disabled={!onStartChange}
              onClick={() => onStartChange?.(best.start)}
            >
              <Sparkles aria-hidden />
              {t("timeline.best", { time: format.clock(best.start) })}
            </Button>
          ))
        }
      />

      <ChartBody>
        <div
          ref={areaRef}
          className={cn(
            // Up and down still scrolls the page.
            "relative flex min-h-0 flex-1 touch-pan-y flex-col select-none",
            onTimeChange && "cursor-pointer",
          )}
          onPointerDown={onAreaPointerDown}
          onPointerMove={onAreaPointerMove}
          onPointerUp={onAreaPointerUp}
          onPointerCancel={onAreaPointerUp}
          onPointerLeave={() => setHovered(undefined)}
        >
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-t-md bg-sky-day">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 block size-full"
              aria-hidden
            >
              <defs>
                <linearGradient
                  id={`${id}sky`}
                  gradientUnits="userSpaceOnUse"
                  x1={x(skyFrom)}
                  x2={x(skyTo)}
                >
                  {skyTones.map(([h, tone]) => (
                    <stop
                      key={h}
                      offset={skyAt(h)}
                      className={skyStops[tone]}
                      stopColor="currentColor"
                    />
                  ))}
                </linearGradient>
              </defs>
              {sunrise !== undefined && sunset !== undefined && (
                <rect width={W} height={H} fill={`url(#${id}sky)`} />
              )}
            </svg>
            {sun && (
              <span
                aria-hidden
                className="absolute size-5 -translate-1/2 rounded-full bg-sky-sun ring-4 ring-sky-sun/30"
                style={sun}
              />
            )}
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 block size-full"
              role="img"
              aria-label={t("timeline.skyLabel")}
            >
              <defs>
                <linearGradient id={`${id}warm`} x2="0" y2="1">
                  <stop
                    className="text-accent"
                    stopColor="currentColor"
                    stopOpacity={0.7}
                  />
                  <stop
                    offset="1"
                    className="text-accent"
                    stopColor="currentColor"
                    stopOpacity={0.1}
                  />
                </linearGradient>
              </defs>
              {shown.map((h) =>
                h.rain >= WET_MM || h.clouds >= MIN_CLOUDS ? (
                  <Cloud
                    key={h.hour}
                    x={x(h.hour + 0.5)}
                    // Not all in one row.
                    y={
                      h.rain >= WET_MM
                        ? CLOUD_Y
                        : CLOUD_Y - 5 + (h.hour % 3) * 4
                    }
                    width={(W / span) * (h.rain >= WET_MM ? 1.3 : h.clouds)}
                    size={h.rain >= WET_MM ? 1 : 0.4 + h.clouds * 0.6}
                    className={
                      h.rain >= WET_MM ? "fill-cloud-rain" : "fill-cloud"
                    }
                  />
                ) : null,
              )}
              {shown.length > 1 && (
                <>
                  <path
                    d={`M${line} L${W} ${H} L0 ${H} Z`}
                    fill={`url(#${id}warm)`}
                  />
                  <path
                    d={`M${line}`}
                    fill="none"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    className="stroke-selected-border"
                  />
                </>
              )}
              {shown.map((h) =>
                h.rain >= WET_MM ? (
                  <Rain
                    key={h.hour}
                    x={x(h.hour)}
                    width={W / span}
                    share={h.rain / maxRain}
                    chance={h.rainChance}
                  />
                ) : null,
              )}
            </svg>
            {/* Even hours, so the labels never touch. */}
            {shown
              .filter((h) => h.hour % 2 === 0)
              .map((h) => (
                <span
                  key={h.hour}
                  className="absolute -translate-x-1/2 -translate-y-full pb-1 text-xs leading-none font-bold tabular-nums"
                  style={{
                    left: pct(h.hour + 0.5),
                    top: `${ty(h.feelsLike)}%`,
                  }}
                >
                  {t("timeline.degrees", {
                    value: format.degrees(h.feelsLike),
                  })}
                </span>
              ))}
            {peaks.map((h) => (
              <span
                key={h.hour}
                className="absolute -translate-1/2 text-2xs leading-none font-bold whitespace-nowrap tabular-nums"
                style={{ left: pct(h.hour + 0.5), top: `${CLOUD_Y}%` }}
              >
                {format.rain(h.rain)}
              </span>
            ))}
            {hovered !== undefined && (
              <div
                className="absolute inset-y-0 bg-text/5"
                style={{ left: pct(hovered), width: `${(1 / span) * 100}%` }}
              />
            )}
          </div>

          <div className="relative h-6 shrink-0 overflow-hidden rounded-b-md bg-hover">
            {winds.map((w) => (
              <div
                key={w.from}
                className={cn("absolute top-0 h-1.5", windFill[w.kind])}
                style={{
                  left: pct(w.from),
                  width: `${((w.to - w.from) / span) * 100}%`,
                }}
              />
            ))}
            <ul aria-label={t("timeline.windLabel")}>
              {shown
                .filter((h) => h.hour % 2 === 0)
                .map((h) => (
                  <li
                    key={h.hour}
                    className="absolute bottom-0.5 flex -translate-x-1/2 items-center gap-0.5 text-2xs leading-none font-semibold tabular-nums"
                    style={{ left: pct(h.hour + 0.5) }}
                  >
                    <ArrowUp
                      aria-hidden
                      className={cn("size-3.5", windSpeedColor(h.wind.speed))}
                      style={{ transform: `rotate(${h.wind.to}deg)` }}
                    />
                    {Math.round(h.wind.speed)}
                  </li>
                ))}
            </ul>
          </div>

          {/* Outside the ride, the day steps back. */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 bg-surface/50"
            style={{ width: pct(current) }}
          />
          <div
            className="pointer-events-none absolute inset-y-0 right-0 bg-surface/50"
            style={{ left: pct(Math.min(end, to)) }}
          />
          <div
            data-window
            role="slider"
            tabIndex={onStartChange ? 0 : -1}
            aria-label={t("timeline.window")}
            aria-valuemin={from}
            aria-valuemax={latest}
            aria-valuenow={current}
            aria-valuetext={t("timeline.ride", {
              start: format.clock(current),
              end: format.clock(end),
            })}
            aria-readonly={!onStartChange}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onKeyDown={onKeyDown}
            className={cn(
              "absolute inset-y-0 touch-pan-y rounded-md border-2 border-selected-border",
              "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
              onStartChange &&
                (dragStart === undefined ? "cursor-grab" : "cursor-grabbing"),
            )}
            style={{
              left: pct(current),
              width: `${(Math.min(duration, span) / span) * 100}%`,
            }}
          >
            {onStartChange && (
              <>
                <Grip className="-left-1" />
                <Grip className="-right-1" />
              </>
            )}
          </div>
          {time !== undefined && (
            <div
              role="slider"
              tabIndex={onTimeChange ? 0 : -1}
              aria-label={t("timeline.time")}
              aria-valuemin={from}
              aria-valuemax={to}
              aria-valuenow={time}
              aria-valuetext={format.clock(time)}
              aria-readonly={!onTimeChange}
              onKeyDown={onTimeKeyDown}
              className={cn(
                "group absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 touch-none flex-col items-center outline-none",
                onTimeChange && "cursor-ew-resize",
              )}
              style={{ left: pct(time) }}
            >
              <span className="w-0.5 flex-1 bg-text" />
              <span className="rounded-sm bg-text px-1.5 py-0.5 text-2xs leading-none font-semibold text-surface tabular-nums ring-2 ring-surface group-focus-visible:ring-focus-ring">
                {format.clock(time)}
              </span>
            </div>
          )}
        </div>

        <div className="relative h-4 shrink-0 pt-0.5 text-2xs text-text-muted tabular-nums">
          {labelHours.map((h) => (
            <span
              key={h}
              // Keep the last label inside the chart.
              className={cn(
                "absolute",
                h === to ? "-translate-x-full" : "-translate-x-1/2",
              )}
              style={{ left: pct(h) }}
            >
              {format.clock(h)}
            </span>
          ))}
        </div>
      </ChartBody>

      <ChartInfo>
        <dl className="flex items-center gap-x-4 [&_dd]:text-text [&_svg]:size-3.5 [&>div]:flex [&>div]:items-center [&>div]:gap-1.5">
          {info && (
            <>
              {hovered !== undefined && (
                <div>
                  <dt className="sr-only">{t("timeline.hour")}</dt>
                  <dd className="font-semibold">{format.clock(info.hour)}</dd>
                </div>
              )}
              <div>
                <dt>
                  <Thermometer aria-label={t("timeline.feelsLike")} />
                </dt>
                <dd>{format.temperature(info.feelsLike)}</dd>
              </div>
              <div>
                <dt>
                  <CloudRain aria-label={t("timeline.rain")} />
                </dt>
                <dd>
                  {t("timeline.rainAt", {
                    rain: format.rain(info.rain),
                    chance: format.percent(info.rainChance),
                  })}
                </dd>
              </div>
              <div>
                <dt>
                  <Wind
                    className={windSpeedColor(info.wind.speed)}
                    aria-label={t("timeline.wind")}
                  />
                </dt>
                <dd>
                  {format.speed(info.wind.speed)}
                  {infoKind && infoKind !== "calm" && (
                    <> {t(`timeline.kind.${infoKind}`)}</>
                  )}
                  <span className="max-sm:hidden">
                    {" · "}
                    {t("timeline.gustsAt", {
                      gusts: format.speed(info.wind.gusts),
                    })}
                  </span>
                </dd>
              </div>
            </>
          )}
        </dl>
      </ChartInfo>
    </div>
  );
}

const skyStops = {
  night: "text-sky-night",
  dusk: "text-sky-dusk",
  day: "text-sky-day",
};

function Cloud({
  x,
  y,
  width,
  size,
  className,
}: {
  x: number;
  y: number;
  width: number;
  /** Height, 1 = full. */
  size: number;
  className: string;
}) {
  const puff = (dx: number, dy: number, rx: number, ry: number) => (
    <ellipse
      cx={x + dx * width}
      cy={y + dy * size}
      rx={rx * width}
      ry={ry * size}
    />
  );
  return (
    <g className={className}>
      {puff(0, 0, 0.5, 10)}
      {puff(-0.28, 2, 0.36, 7)}
      {puff(0.32, 2, 0.38, 7)}
    </g>
  );
}

/** More and longer streaks for more rain. Likely rain is drawn stronger. */
function Rain({
  x,
  width,
  share,
  chance,
}: {
  x: number;
  width: number;
  share: number;
  chance: number;
}) {
  const n = 2 + Math.round(share * 5);
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const at = x + ((i + 0.5) * width) / n;
        const top = 32 + (i % 3) * 3;
        return (
          <path
            key={i}
            d={`M${at} ${top} L${at - 8} ${top + 18 + share * 42}`}
            strokeWidth={2}
            strokeDasharray="7 7"
            strokeOpacity={0.35 + 0.45 * chance}
            vectorEffect="non-scaling-stroke"
            className="animate-rain stroke-rain"
          />
        );
      })}
    </>
  );
}

function Grip({ className }: { className: string }) {
  return (
    <span
      className={cn(
        "absolute top-1/2 h-5 w-1.5 -translate-y-1/2 rounded-full bg-selected-border",
        className,
      )}
    />
  );
}

/**
 * Names the chart row below it, in its top left corner. Takes no height,
 * so the charts keep their size. divided draws a line between the rows.
 */
export function BandLabel({
  icon,
  divided = false,
  children,
}: {
  icon: ReactNode;
  divided?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none relative z-panel -my-0.5 h-0",
        divided && "border-t border-border",
      )}
    >
      <span className="absolute top-1 left-1 flex items-center gap-1 rounded-sm bg-surface/85 px-1 py-0.5 text-2xs leading-none font-semibold text-text-muted [&_svg]:size-3">
        {icon}
        {children}
      </span>
    </div>
  );
}

/** A value on the scale beside a chart row. top is in percent. */
export function Tick({
  side,
  top,
  children,
}: {
  side: "left" | "right";
  top: number;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute text-2xs leading-none whitespace-nowrap text-text-muted tabular-nums",
        side === "left" && "right-full -translate-y-1/2 pr-1.5 text-right",
        side === "right" && "left-full -translate-y-1/2 pl-1.5",
      )}
      style={{ top: `${top}%` }}
    >
      {children}
    </span>
  );
}
