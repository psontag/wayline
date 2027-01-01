import { Check } from "lucide-react";
import type { MouseEvent } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";
import {
  type RouteColor,
  routeBorderClasses,
  routeColorClasses,
} from "./RouteLabel";

export type CheckboxProps = {
  checked: boolean;
  /** Gets the click, e.g. to pick a range with Shift. */
  onToggle: (event: MouseEvent) => void;
  "aria-label": string;
  /** Color of the item on the map. Neutral without one. */
  color?: RouteColor;
  className?: string;
};

/** Box to select a row of a list. The area to click is larger than the box. */
export function Checkbox({
  checked,
  onToggle,
  color,
  className,
  ...props
}: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className={cn(
        "group/box flex size-10 shrink-0 items-center justify-center rounded-md",
        focusRing,
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-sm border-2 transition-colors",
          color ? routeBorderClasses[color] : "border-text-muted",
          checked
            ? color
              ? [routeColorClasses[color], "text-on-route"]
              : "bg-text-muted text-surface"
            : "bg-surface group-hover/box:bg-active",
        )}
      >
        {checked && <Check className="size-4" strokeWidth={3} aria-hidden />}
      </span>
    </button>
  );
}
