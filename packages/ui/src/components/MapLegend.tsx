import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export type MapLegendItem = {
  label: string;
  line: keyof typeof lines;
};

const lines = {
  route: "h-1 bg-route",
  "route-dimmed": "h-1 bg-route-dimmed",
  network: "h-1 bg-network",
  solid: "h-1 bg-text-muted",
  thin: "h-0.5 bg-text-muted",
  dashed: "h-0 rounded-none border-t-2 border-dashed border-text-muted",
  dotted: "h-0 rounded-none border-t-2 border-dotted border-text-muted",
  proposed: "h-1.5 bg-proposed opacity-40",
} as const;

export function MapLegendLine({ item }: { item: MapLegendItem }) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn("w-5 rounded-full", lines[item.line])} />
      {item.label}
    </span>
  );
}

/** Key for the lines or colors on a map. */
export function MapLegend({
  items = [],
  children,
}: {
  items?: MapLegendItem[];
  /** Other keys, e.g. a RainLegend. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-text-muted shadow-sm">
      {items.map((item) => (
        <MapLegendLine key={item.label} item={item} />
      ))}
      {children}
    </div>
  );
}
