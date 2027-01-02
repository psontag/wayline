import { type Area, decodeLine, type ReachRow } from "@wayline/domain";
import type { MultiPolygon } from "geojson";
import { bestReach, type Reach, type ReachFilter } from "./reach";
import type { Rain } from "./whereWeather";

export type AreaReach = {
  area: Area;
  /** Train to the fastest station of the area. Undefined: none within the changes. */
  reach?: Reach;
  /** Over the max train time, or no train. Shown faded. */
  over: boolean;
  /** Rain on each forecast day from today. Missing without a forecast. */
  days?: (Rain | undefined)[];
  /** The worst rain on the trip days. */
  rain?: Rain;
};

/** Each area with the train time to its fastest station. */
export function areaReach(
  areas: Area[],
  rows: Record<string, ReachRow>,
  filter: ReachFilter,
): AreaReach[] {
  return areas.map((area) => {
    let reach: Reach | undefined;
    for (const id of area.stations) {
      const row = rows[id];
      const r = row && bestReach(row, filter);
      if (r && (!reach || r.minutes < reach.minutes)) reach = r;
    }
    const over = !reach || reach.minutes > filter.maxHours * 60;
    return reach ? { area, reach, over } : { area, over };
  });
}

/** Areas within the max train time, fastest first. */
export function areasInReach(areas: AreaReach[]): AreaReach[] {
  return areas
    .filter((a) => !a.over)
    .sort(
      (a, b) =>
        (a.reach?.minutes ?? 0) - (b.reach?.minutes ?? 0) ||
        a.area.name.localeCompare(b.area.name),
    );
}

/** Shares of km that count as full marks, and the weight of each. */
const SCENERY = {
  forest: { full: 0.6, weight: 0.4 },
  nature: { full: 0.6, weight: 0.35 },
  water: { full: 0.35, weight: 0.15 },
  vineyard: { full: 0.15, weight: 0.1 },
} as const;
/** Scenery first, then little built-up land. Surface counts least. */
const WEIGHT = { scenery: 0.75, open: 0.2, paved: 0.05 };
/** Built-up share of km from which an area counts as a city. */
const CITY_URBAN = 0.4;
/** Points of the riding score that an hour by train costs. */
const HOUR_COST = 10;
/** Areas to suggest. */
const BEST = 3;

/** How nice the riding is, 0 to 100. Undefined without riding data. */
export function ridingScore({ riding }: Area): number | undefined {
  if (!riding) return undefined;
  let scenery = 0;
  for (const key of ["forest", "nature", "water", "vineyard"] as const) {
    const { full, weight } = SCENERY[key];
    scenery += weight * Math.min(riding[key] / full, 1);
  }
  return (
    100 *
    (WEIGHT.scenery * scenery +
      WEIGHT.open * (1 - Math.min(riding.urban / CITY_URBAN, 1)) +
      WEIGHT.paved * riding.paved)
  );
}

const isCity = ({ riding }: Area) => !!riding && riding.urban >= CITY_URBAN;

/**
 * The areas to suggest: nice riding, not far by train, no cities. Without
 * riding data, the fastest.
 */
export function bestAreas(areas: AreaReach[]): AreaReach[] {
  const rank = (a: AreaReach) =>
    (ridingScore(a.area) ?? 0) - (HOUR_COST * (a.reach?.minutes ?? 0)) / 60;
  return areas
    .filter((a) => !isCity(a.area))
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, BEST);
}

export type AreaTheme =
  "forest" | "water" | "wine" | "nature" | "flat" | "hilly";

/** Shares of km, and meters climbed per km, from which an area has a theme. */
const THEME_MIN = { wine: 0.05, water: 0.25, forest: 0.5, nature: 0.5 };
const FLAT_MAX = 8;
const HILLY_MIN = 15;
const MAX_THEMES = 2;

/**
 * What to expect in an area, the most special first. At most two. Nature
 * comes last: it says the least.
 */
export function areaThemes({ riding }: Area): AreaTheme[] {
  if (!riding) return [];
  const themes: AreaTheme[] = [];
  if (riding.vineyard >= THEME_MIN.wine) themes.push("wine");
  if (riding.water >= THEME_MIN.water) themes.push("water");
  if (riding.forest >= THEME_MIN.forest) themes.push("forest");
  if (riding.climb <= FLAT_MAX) themes.push("flat");
  if (riding.climb >= HILLY_MIN) themes.push("hilly");
  if (riding.nature >= THEME_MIN.nature) themes.push("nature");
  return themes.slice(0, MAX_THEMES);
}

/** The outline of an area for the map. */
export function areaShape(area: Area): MultiPolygon {
  return {
    type: "MultiPolygon",
    coordinates: area.outline.map((polygon) =>
      polygon.map((ring) => {
        const points = decodeLine(ring);
        const [first, last] = [points[0], points.at(-1)];
        // GeoJSON rings end where they start.
        return first && last && first.join() !== last.join()
          ? [...points, first]
          : points;
      }),
    ),
  };
}
