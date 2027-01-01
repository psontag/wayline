import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import type { RainKind } from "./RainStrip";

type Kind = "day" | "multi" | "explore";

export type TripKindCardProps = {
  kind: Kind;
  /** A link here makes the whole card clickable. */
  title: ReactNode;
  text: string;
  /** Choices inside the card, e.g. the day. Then the title is plain text. */
  children?: ReactNode;
  className?: string;
};

/** One way to start a trip: a small picture, title and text. */
export function TripKindCard({
  kind,
  title,
  text,
  children,
  className,
}: TripKindCardProps) {
  return (
    <section
      className={cn(
        "relative flex overflow-hidden rounded-lg border border-border bg-surface",
        "has-[a]:transition-colors has-[a]:hover:bg-hover",
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus-ring",
        className,
      )}
    >
      <div
        className={cn(
          "w-24 shrink-0 border-r border-border",
          children ? "max-md:hidden md:w-popover" : "md:w-chart",
        )}
      >
        <Picture kind={kind} />
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col justify-center gap-3",
          children ? "p-3.5 md:p-5" : "px-4 py-3.5 md:py-6",
        )}
      >
        <div className="flex flex-col gap-0.5">
          <h3
            className={cn(
              "font-extrabold [&_a]:outline-none [&_a]:after:absolute [&_a]:after:inset-0",
              children ? "text-lg" : "text-md",
            )}
          >
            {title}
          </h3>
          <p className="text-sm text-text-muted">{text}</p>
        </div>
        {children}
      </div>
    </section>
  );
}

const DAY =
  "M118 118C96 112 74 122 58 106S44 66 62 52s40 4 58-8 44-8 56 10 2 34-10 46-22 24-48 18Z";
const LEGS = [
  "M38 124C52 104 48 84 72 76s30 8 46-4",
  "M118 72c14-12 20-34 42-34s26 16 38 22",
  "M198 60c16 8 10 30-4 42s-30 8-44 24",
];
const STOPS = [
  [118, 72],
  [198, 60],
  [150, 126],
];

/** Corners of the area patchwork, 5 × 4, moved off a plain grid. */
const COLS = 5;
const CORNERS = [
  [-10, -10],
  [54, -10],
  [118, -10],
  [176, -10],
  [250, -10],
  [-10, 44],
  [66, 36],
  [112, 54],
  [184, 40],
  [250, 56],
  [-10, 104],
  [48, 98],
  [126, 108],
  [172, 96],
  [250, 112],
  [-10, 170],
  [62, 170],
  [110, 170],
  [188, 170],
  [250, 170],
] as const;
const AREAS: RainKind[] = [
  "wet",
  "showers",
  "showers",
  "dry",
  "showers",
  "dry",
  "dry",
  "dry",
  "wet",
  "showers",
  "dry",
  "showers",
];
const areaFill: Record<RainKind, string> = {
  dry: "fill-weather-dry",
  showers: "fill-weather-showers",
  wet: "fill-weather-wet",
};

/** A drawn map: a loop from home, a trip with stops, or areas by weather. */
function Picture({ kind }: { kind: Kind }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 240 160"
      preserveAspectRatio="xMidYMid slice"
      className="size-full bg-bg"
    >
      {kind === "explore" ? (
        AREAS.map((rain, i) => {
          const at = i + Math.floor(i / (COLS - 1));
          const ring = [at, at + 1, at + COLS + 1, at + COLS];
          return (
            <polygon
              key={i}
              points={ring.map((c) => CORNERS[c]?.join()).join(" ")}
              className={cn(areaFill[rain], "stroke-surface")}
              strokeWidth="3"
              strokeLinejoin="round"
            />
          );
        })
      ) : (
        <>
          <g className="fill-network" fillOpacity="0.18">
            <path d="M-10-10h92c8 26-14 34-20 52S20 74-10 70Z" />
            <path d="M250 170h-96c-4-22 16-28 24-44s38-26 72-20Z" />
          </g>
          <path
            d="M250 20c-34 4-46 26-78 24s-50 22-76 40-60 30-106 34"
            className="stroke-weather-showers"
            strokeOpacity="0.6"
            strokeWidth="5"
            fill="none"
          />
          {kind === "day" ? (
            <>
              <Line d={DAY} className="stroke-route" />
              <rect
                x="106"
                y="106"
                width="24"
                height="24"
                rx="6"
                className="fill-marker stroke-surface"
                strokeWidth="3"
              />
              <circle cx="118" cy="118" r="4" className="fill-surface" />
            </>
          ) : (
            <>
              {LEGS.map((d, i) => (
                <Line
                  key={d}
                  d={d}
                  className={i % 2 ? "stroke-stage-b" : "stroke-stage-a"}
                />
              ))}
              {STOPS.map(([x, y], i) => (
                <g key={i}>
                  <circle
                    cx={x}
                    cy={y}
                    r="12"
                    className="fill-marker stroke-surface"
                    strokeWidth="3"
                  />
                  <text
                    x={x}
                    y={(y ?? 0) + 5}
                    textAnchor="middle"
                    className="fill-surface text-base font-extrabold"
                  >
                    {i + 1}
                  </text>
                </g>
              ))}
            </>
          )}
        </>
      )}
    </svg>
  );
}

function Line({ d, className }: { d: string; className: string }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} className="stroke-route-casing" strokeWidth="9" />
      <path d={d} className={className} strokeWidth="5.5" />
    </g>
  );
}
