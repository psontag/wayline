import { cn } from "../lib/cn";
import type { RouteColor } from "./RouteLabel";

const strokes: Record<RouteColor, string> = {
  route1: "stroke-route-1",
  route2: "stroke-route-2",
  route3: "stroke-route-3",
  route4: "stroke-route-4",
  route5: "stroke-route-5",
  route6: "stroke-route-6",
  route7: "stroke-route-7",
  route8: "stroke-route-8",
};

const SIZE = 100;
/** More points than this don't show at this size. */
const MAX_POINTS = 150;

/** The shape of a route without a map, north up. */
export function RouteShape({
  line,
  color,
  className,
}: {
  /** Points as [lon, lat]. */
  line: [number, number][];
  color: RouteColor;
  className?: string;
}) {
  const step = Math.max(1, Math.floor(line.length / MAX_POINTS));
  const points = line.filter((_, i) => i % step === 0 || i === line.length - 1);
  const first = points[0];
  if (!first) return null;
  // A degree of longitude is shorter than one of latitude.
  const squeeze = Math.cos((first[1] * Math.PI) / 180);
  const xy = points.map(([lon, lat]) => [lon * squeeze, -lat] as const);
  const xs = xy.map(([x]) => x);
  const ys = xy.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const scale = SIZE / (Math.max(width, height) || 1);
  const d = xy
    .map(
      ([x, y]) =>
        `${((x - left) * scale).toFixed(1)} ${((y - top) * scale).toFixed(1)}`,
    )
    .join(" L");
  return (
    <svg
      viewBox={`-4 -4 ${width * scale + 8} ${height * scale + 8}`}
      className={cn("block w-full", className)}
      aria-hidden
    >
      <path
        d={`M${d}`}
        fill="none"
        strokeWidth={3}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className={strokes[color]}
      />
    </svg>
  );
}
