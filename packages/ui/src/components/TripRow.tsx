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
    /** Always shows the box. Else it shows on hover. */
    active: boolean;
    onToggle: (event: MouseEvent) => void;
  };
  /** The row is open and shows its children. */
  open?: boolean;
  /** Its line on the map is under the pointer. */
  highlighted?: boolean;
  onClick: (event: MouseEvent) => void;
  onHover?: (on: boolean) => void;
  /** Question with an action. Shows also when closed. */
  notice?: ReactNode;
  /** Actions of the open row. */
  children?: ReactNode;
  ref?: Ref<HTMLLIElement>;
};

/** One trip in the trip list. Opens in place. */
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
  notice,
  children,
  ref,
}: TripRowProps) {
  const showBox = selection && (selection.active || selection.checked);
  return (
    <li
      ref={ref}
      className={cn(
        "group flex flex-col rounded-md border",
        open || selection?.checked
          ? "border-selected-border outline-1 -outline-offset-2 outline-selected-border"
          : "border-transparent hover:bg-hover",
        highlighted && "bg-hover",
      )}
      onPointerEnter={onHover && (() => onHover(true))}
      onPointerLeave={onHover && (() => onHover(false))}
    >
      <div className="flex items-start">
        <span className="relative flex size-10 shrink-0 items-center justify-center">
          <span
            className={cn(
              "size-3 rounded-full",
              color ? routeColorClasses[color] : "bg-text-muted",
              selection && "group-focus-within:opacity-0 group-hover:opacity-0",
              showBox && "opacity-0",
            )}
          />
          {selection && (
            <Checkbox
              checked={selection.checked}
              aria-label={selection.label}
              onToggle={selection.onToggle}
              className={cn(
                "absolute",
                !showBox &&
                  "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100",
              )}
            />
          )}
        </span>
        <button
          type="button"
          aria-expanded={selection?.active ? undefined : open}
          onClick={onClick}
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-0.5 rounded-md py-2 pr-3 text-left",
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
