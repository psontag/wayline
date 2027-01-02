import {
  type Area,
  type AreaRiding,
  encodeLine,
  type ReachRow,
} from "@wayline/domain";
import { describe, expect, it } from "vitest";
import {
  type AreaReach,
  areaReach,
  areaShape,
  areasInReach,
  areaThemes,
  bestAreas,
  ridingScore,
} from "./areas";
import { defaultReachFilter } from "./reach";

const ring = encodeLine([
  [8, 49],
  [9, 49],
  [9, 50],
]);

function area(id: string, name: string, stations: string[]): Area {
  return {
    id,
    name,
    officialName: name,
    label: [8.5, 49.5],
    bbox: [8, 49, 9, 50],
    outline: [[ring]],
    stations,
    routes: [],
  };
}

// Regional only: direct, 1 change, 2 changes. IC/ICE the same, no reservation.
const row = (direct: number | null, one: number | null): ReachRow => [
  direct,
  one,
  one,
  direct,
  one,
  one,
  0,
];

describe("areas", () => {
  const rows: Record<string, ReachRow> = {
    a: row(90, 80),
    b: row(null, 50),
    c: row(300, 300),
  };
  const areas = [
    area("1", "Pfalz", ["a", "b"]),
    area("2", "Allgäu", ["c"]),
    area("3", "Nordsee", ["x"]),
  ];

  it("takes the fastest station of an area", () => {
    const [pfalz, allgaeu, nordsee] = areaReach(
      areas,
      rows,
      defaultReachFilter,
    );
    expect(pfalz?.reach?.minutes).toBe(50);
    expect(pfalz?.over).toBe(false);
    expect(allgaeu?.reach?.minutes).toBe(300);
    expect(allgaeu?.over).toBe(true);
    expect(nordsee?.reach).toBeUndefined();
    expect(nordsee?.over).toBe(true);
  });

  it("lists areas within the max time, fastest first", () => {
    const all = areaReach(areas, rows, { ...defaultReachFilter, maxHours: 6 });
    expect(areasInReach(all).map((a) => a.area.name)).toEqual([
      "Pfalz",
      "Allgäu",
    ]);
  });

  it("closes the rings of the outline", () => {
    const [polygon] = areaShape(areas[0] as Area).coordinates;
    expect(polygon?.[0]).toEqual([
      [8, 49],
      [9, 49],
      [9, 50],
      [8, 49],
    ]);
  });
});

function riding(id: string, values: Partial<AreaRiding>): Area {
  return {
    ...area(id, id, []),
    riding: {
      km: 500,
      nature: 0.2,
      forest: 0.3,
      water: 0.1,
      vineyard: 0,
      urban: 0.1,
      paved: 0.8,
      climb: 11,
      hotels: 50,
      ...values,
    },
  };
}

describe("riding", () => {
  const score = (values: Partial<AreaRiding>) =>
    ridingScore(riding("a", values)) ?? 0;

  it("counts scenery most and surface least", () => {
    const plain = score({});
    const forest = score({ forest: 0.6 });
    const open = score({ urban: 0 });
    const paved = score({ paved: 1 });
    expect(forest).toBeGreaterThan(open);
    expect(open).toBeGreaterThan(paved);
    expect(paved).toBeGreaterThan(plain);
  });

  it("names at most two themes", () => {
    expect(areaThemes(riding("a", {}))).toEqual([]);
    expect(areaThemes(riding("a", { climb: 5 }))).toEqual(["flat"]);
    expect(
      areaThemes(riding("a", { water: 0.5, forest: 0.6, climb: 20 })),
    ).toEqual(["water", "forest"]);
    expect(areaThemes(area("a", "a", []))).toEqual([]);
  });

  const reached = (area: Area, minutes: number): AreaReach => ({
    area,
    reach: { minutes, changes: 0, reservation: false },
    over: false,
  });
  const best = (areas: AreaReach[]) => bestAreas(areas).map((a) => a.area.id);

  it("suggests nicer areas over slightly faster ones, and no cities", () => {
    const green = { forest: 0.6, nature: 0.6 };
    expect(
      best([
        reached(riding("city", { ...green, urban: 0.6 }), 10),
        reached(riding("dull", {}), 30),
        reached(riding("nice", green), 60),
        reached(riding("far", green), 230),
      ]),
    ).toEqual(["nice", "dull", "far"]);
  });

  it("suggests the fastest without riding data", () => {
    const areas = ["a", "b", "c", "d"].map((id, i) =>
      reached(area(id, id, []), 100 - i * 10),
    );
    expect(best(areas)).toEqual(["d", "c", "b"]);
  });
});
