import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useFormat } from "../format";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";
import { RouteShape } from "./RouteShape";
import type { RouteColor } from "./RouteLabel";

export type RouteCard = {
  id: string;
  name: string;
  /** Points as [lon, lat]. */
  line: [number, number][];
  /** The color of the route on the map. */
  color: RouteColor;
  /** Meters */
  distance: number;
  /** Meters */
  ascent: number;
  /** E.g. how it differs from the current route. */
  detail?: string;
};

export type RouteCardsProps = {
  routes: RouteCard[];
  onSelect: (id: string) => void;
  /** The card under the pointer or in focus, e.g. to preview the route. */
  onHover?: (id: string | undefined) => void;
  /** Shows a card as hovered. */
  hoveredId?: string;
  disabled?: boolean;
  /** Under the cards, e.g. that the search still runs. */
  footer?: ReactNode;
  "aria-label": string;
};

/** Routes to pick from by their shape, e.g. loops from the same place. */
export function RouteCards({
  routes,
  onSelect,
  onHover,
  hoveredId,
  disabled = false,
  footer,
  "aria-label": label,
}: RouteCardsProps) {
  const { t } = useTranslation("ui");
  const format = useFormat();
  return (
    <div className="flex flex-col gap-2">
      {routes.length > 0 && (
        <ul aria-label={label} className="grid grid-cols-2 gap-2">
          {routes.map((r) => (
            <li key={r.id} className="flex min-w-0">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelect(r.id)}
                onMouseEnter={() => onHover?.(r.id)}
                onMouseLeave={() => onHover?.(undefined)}
                onFocus={() => onHover?.(r.id)}
                onBlur={() => onHover?.(undefined)}
                aria-label={t("stopChoices.ride", { name: r.name })}
                className={cn(
                  "flex w-full min-w-0 flex-col gap-1.5 rounded-md border border-border p-2.5 text-left tabular-nums transition-colors",
                  !disabled && "cursor-pointer hover:bg-hover",
                  r.id === hoveredId && "bg-hover",
                  focusRing,
                )}
              >
                <RouteShape line={r.line} color={r.color} className="h-20" />
                <span className="truncate text-sm font-semibold">{r.name}</span>
                <span className="text-xs">
                  {t("routeCards.stats", {
                    distance: format.distance(r.distance),
                    ascent: format.elevation(r.ascent),
                  })}
                </span>
                {r.detail && (
                  <span className="text-2xs text-text-muted">{r.detail}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {footer}
    </div>
  );
}
