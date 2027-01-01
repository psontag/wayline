import { ArrowUp, CalendarDays } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";
import { windSpeedColor } from "./MapLayerMenu";
import { RainDot, type RainKind } from "./RainStrip";

export type RideDay = {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  /** Missing without a forecast. */
  rain?: RainKind;
  /** E.g. "Dry · 5 °C". */
  weather?: string;
  /** to: degrees the wind blows to. speed in km/h. */
  wind?: { to: number; speed: number; text: string };
};

export type RideDayPickerProps = {
  days: (RideDay & { onPick: () => void })[];
  /** The last tile opens the date picker of the browser. */
  other: RideDay & {
    hint: string;
    /** "YYYY-MM-DD", or "" when another tile is picked. */
    value: string;
    min: string;
    onPick: (date: string) => void;
  };
  "aria-label": string;
};

const tile =
  "flex min-w-0 items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors sm:flex-col sm:items-start sm:gap-0.5";
const look = (selected = false) =>
  selected
    ? "border-selected-border bg-selected"
    : "border-border bg-surface hover:bg-hover";

/** A few days to ride, each with its weather. One per line on phones. */
export function RideDayPicker({
  days,
  other,
  "aria-label": label,
}: RideDayPickerProps) {
  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-3">
      {days.map(({ onPick, ...day }) => (
        <button
          key={day.label}
          type="button"
          aria-pressed={!!day.selected}
          disabled={day.disabled}
          onClick={onPick}
          className={cn(
            tile,
            look(day.selected),
            "disabled:pointer-events-none disabled:opacity-50",
            focusRing,
          )}
        >
          <Tile day={day} />
        </button>
      ))}
      <div
        className={cn(
          tile,
          look(other.selected),
          "relative has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring",
        )}
      >
        <Tile
          day={other}
          fallback={
            <CalendarDays className="size-4 text-text-muted" aria-hidden />
          }
        />
        <input
          type="date"
          aria-label={other.hint}
          value={other.value}
          min={other.min}
          onChange={(e) =>
            e.target.value >= other.min && other.onPick(e.target.value)
          }
          onClick={(e) => {
            try {
              e.currentTarget.showPicker();
            } catch {
              // Not supported or not allowed. The input still takes typing.
            }
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
}

function Tile({ day, fallback }: { day: RideDay; fallback?: ReactNode }) {
  return (
    <>
      <span className="flex max-w-full items-center gap-1.5 text-base font-bold text-text">
        {day.rain && <RainDot rain={day.rain} />}
        <span className="truncate">{day.label}</span>
      </span>
      {/* Keeps its height while the forecast loads. */}
      <span className="h-5 max-w-full truncate text-xs text-text-muted max-sm:ml-auto">
        {day.weather ?? fallback}
      </span>
      <span className="flex h-5 max-w-full items-center gap-1 text-xs text-text-muted tabular-nums max-sm:w-16 max-sm:empty:hidden">
        {day.wind && (
          <>
            <ArrowUp
              aria-hidden
              className={cn(
                "size-3.5 shrink-0",
                windSpeedColor(day.wind.speed),
              )}
              style={{ transform: `rotate(${Math.round(day.wind.to)}deg)` }}
            />
            <span className="truncate">{day.wind.text}</span>
          </>
        )}
      </span>
    </>
  );
}
