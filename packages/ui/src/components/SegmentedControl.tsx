import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { cn } from "../lib/cn";
import { focusRing } from "./Button";

export type SegmentedOption = { value: string; label: string };

export type SegmentedControlProps = {
  options: SegmentedOption[];
  value: string;
  onValueChange: (value: string) => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  /** Fill the width with equal segments. */
  stretch?: boolean;
};

/** One choice out of a few, e.g. the routing profile. */
export function SegmentedControl({
  options,
  value,
  onValueChange,
  stretch = false,
  ...aria
}: SegmentedControlProps) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Radix sends "" when the active item is clicked again. Keep the choice.
      onValueChange={(next) => next && onValueChange(next)}
      className={cn(
        "gap-0.5 rounded-sm border border-border bg-hover p-0.5",
        stretch ? "grid auto-cols-fr grid-flow-col" : "inline-flex",
      )}
      {...aria}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            "h-8 rounded-sm text-sm font-medium whitespace-nowrap text-text-muted transition-colors",
            stretch ? "px-1" : "px-3",
            "hover:text-text",
            "data-[state=on]:bg-surface data-[state=on]:font-semibold data-[state=on]:text-text data-[state=on]:shadow-sm",
            focusRing,
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
