import { Check } from "lucide-react";
import type { MouseEvent } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";

export type CheckboxProps = {
  checked: boolean;
  /** Gets the click, e.g. to pick a range with Shift. */
  onToggle: (event: MouseEvent) => void;
  "aria-label": string;
  className?: string;
};

/** Box to select a row of a list. */
export function Checkbox({
  checked,
  onToggle,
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
        "flex size-5 shrink-0 items-center justify-center rounded-sm border",
        checked
          ? "border-selected-border bg-accent text-on-accent"
          : "border-text-muted bg-surface hover:bg-hover",
        focusRing,
        className,
      )}
      {...props}
    >
      {checked && <Check className="size-4" aria-hidden />}
    </button>
  );
}
