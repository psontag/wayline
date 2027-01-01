import type { MouseEvent, ReactNode, Ref } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";
import { Checkbox } from "./Checkbox";
import { type RouteColor, routeColorClasses } from "./RouteLabel";

export type TripRowProps = {
  title: string;
  /** Color of the line on the map. Muted without one. */
  color?: RouteColor;
  /** Next to the title, e.g. a Draft badge. */
  badge?: ReactNode;
  /** Towns on the way or who shared the trip. */
  subtitle?: ReactNode;
  /** Date and key stats, in one line. */
  stats: ReactNode;
  /** The row can be selected with others. */
  selection?: {
    checked: boolean;
    label: string;
    onToggle: (event: MouseEvent) => void;
  };
  /** The row is open and shows its children. */
  open?: boolean;
  /** Its line on the map is under the pointer. */
  highlighted?: boolean;
  onClick: (event: MouseEvent) => void;
  onHover?: (on: boolean) => void;
  /** At the end of the row, e.g. a link to the trip. */
  end?: ReactNode;
  /** Question with an action. Shows also when closed. */
  notice?: ReactNode;
  /** Actions of the open row. */
  children?: ReactNode;
  ref?: Ref<HTMLLIElement>;
};

/** One trip in the trip list. A click opens it in place, the box selects it. */
export function TripRow({
  title,
  color,
  badge,
  subtitle,
  stats,
  selection,
  open = false,
  highlighted = false,
  onClick,
  onHover,
  end,
  notice,
  children,
  ref,
}: TripRowProps) {
  return (
    <li
      ref={ref}
      className={cn(
        "flex flex-col rounded-md border",
        open
          ? "border-selected-border outline-1 -outline-offset-2 outline-selected-border"
          : "border-transparent",
        selection?.checked
          ? "bg-selected"
          : highlighted
            ? "bg-hover"
            : !open && "hover:bg-hover",
      )}
      onPointerEnter={onHover && (() => onHover(true))}
      onPointerLeave={onHover && (() => onHover(false))}
    >
      <div className="flex items-start">
        {selection ? (
          <Checkbox
            checked={selection.checked}
            aria-label={selection.label}
            onToggle={selection.onToggle}
            {...(color && { color })}
          />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center">
            <span
              className={cn(
                "size-3 rounded-full",
                color ? routeColorClasses[color] : "bg-text-muted",
              )}
            />
          </span>
        )}
        <button
          type="button"
          aria-expanded={open}
          onClick={onClick}
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-0.5 rounded-md py-2 pr-1 text-left select-none",
            focusRing,
          )}
        >
          <span className="flex w-full items-center gap-2">
            <span className="truncate text-sm font-bold">{title}</span>
            {badge}
          </span>
          {subtitle && (
            <span className="w-full truncate text-xs text-text-muted">
              {subtitle}
            </span>
          )}
          <span className="flex flex-wrap items-center gap-x-3 text-xs text-text-muted tabular-nums">
            {stats}
          </span>
        </button>
        {end && (
          <span className="flex h-10 shrink-0 items-center pr-1">{end}</span>
        )}
      </div>
      {notice && <div className="px-2.5 pb-2.5">{notice}</div>}
      {open && children && (
        <div className="flex flex-wrap items-center gap-2 px-2.5 pb-2.5">
          {children}
        </div>
      )}
    </li>
  );
}
