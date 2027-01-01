import { useMemo } from "react";
import { useTheme } from "./ThemeProvider";

const colorTokens = {
  bg: "bg",
  surface: "surface",
  surfaceRaised: "surface-raised",
  text: "text",
  textMuted: "text-muted",
  border: "border",
  accent: "accent",
  selectedBorder: "selected-border",
  route: "route",
  routeCasing: "route-casing",
  routeDimmed: "route-dimmed",
  routeSelected: "route-selected",
  stageA: "stage-a",
  stageB: "stage-b",
  route1: "route-1",
  route2: "route-2",
  route3: "route-3",
  route4: "route-4",
  route5: "route-5",
  route6: "route-6",
  route7: "route-7",
  route8: "route-8",
  routeOutline: "route-outline",
  hillshadeShadow: "hillshade-shadow",
  hillshadeHighlight: "hillshade-highlight",
  marker: "marker",
  viaPoint: "via-point",
  routeHighlight: "route-highlight",
  network: "network",
  terrainPaved: "terrain-paved",
  terrainGravel: "terrain-gravel",
  terrainUnpaved: "terrain-unpaved",
  proposed: "proposed",
  rain: "rain",
  weatherDry: "weather-dry",
  weatherShowers: "weather-showers",
  weatherWet: "weather-wet",
  windSpeed1: "wind-speed-1",
  windSpeed2: "wind-speed-2",
  windSpeed3: "wind-speed-3",
  windSpeed4: "wind-speed-4",
  reach1: "reach-1",
  reach2: "reach-2",
  reach3: "reach-3",
  reach4: "reach-4",
  reach5: "reach-5",
} as const;

export type ThemeTokens = Record<keyof typeof colorTokens, string>;

// A probe element resolves each token to rgb() for the current theme.
function readTokens(): ThemeTokens {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const tokens = {} as ThemeTokens;
  for (const [key, name] of Object.entries(colorTokens)) {
    probe.style.color = `var(--color-${name})`;
    tokens[key as keyof ThemeTokens] = style.color;
  }
  probe.remove();
  return tokens;
}

/** Resolved color tokens for the map and charts. Updates on theme change. */
export function useThemeTokens(): ThemeTokens {
  const { resolvedTheme } = useTheme();
  // resolvedTheme is only the trigger to read the variables again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => readTokens(), [resolvedTheme]);
}
