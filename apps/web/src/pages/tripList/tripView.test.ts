import type { TripSummary } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { validateTripListSearch } from "./search";
import { filterTrips, idRange, tripColor, tripSections } from "./tripView";

const today = "2027-01-01";

function trip(id: string, more: Partial<TripSummary> = {}): TripSummary {
  return {
    id,
    name: id,
    kind: "day-loop",
    owner: "me",
    updatedAt: "2026-12-01T08:00:00.000Z",
    stageCount: 1,
    stats: {
      distance: 50_000,
      ascent: 400,
      descent: 400,
      surface: { paved: 1, gravel: 0, unpaved: 0 },
    },
    via: [],
    preview: [],
    ...more,
  };
}

const ids = (trips: TripSummary[]) => trips.map((t) => t.id);

describe("filterTrips", () => {
  const trips = [
    trip("Loop from Würzburg", { via: ["Kitzingen"] }),
    trip("Bamberg – Coburg", { stageCount: 3, via: ["Kronach"] }),
  ];

  it("finds names and towns without accents", () => {
    expect(ids(filterTrips(trips, { q: "wurz" }))).toEqual([
      "Loop from Würzburg",
    ]);
    expect(ids(filterTrips(trips, { q: "kronach bam" }))).toEqual([
      "Bamberg – Coburg",
    ]);
  });

  it("filters by length", () => {
    expect(filterTrips(trips, { length: "one" })).toEqual([trips[0]]);
    expect(filterTrips(trips, { length: "several" })).toEqual([trips[1]]);
  });
});

describe("tripSections", () => {
  it("sorts trips into sections", () => {
    const sections = tripSections(
      [
        trip("later", { startDate: "2027-06-01" }),
        trip("next", { startDate: "2027-02-01" }),
        trip("idea"),
        trip("old", { startDate: "2025-05-01", status: "completed" }),
        trip("a", { startDate: "2026-05-01", status: "completed" }),
        trip("b", {
          startDate: "2026-07-01",
          status: "completed",
          stageCount: 2,
        }),
        trip("undated", { status: "completed" }),
        trip("draft", { status: "draft" }),
        trip("friend", { shared: true, startDate: "2027-02-01" }),
      ],
      today,
    );
    expect(ids(sections.planned)).toEqual(["next", "later"]);
    expect(ids(sections.wanted)).toEqual(["idea"]);
    expect(ids(sections.drafts)).toEqual(["draft"]);
    expect(ids(sections.shared)).toEqual(["friend"]);
    expect(sections.completed.map((y) => [y.year, ids(y.trips)])).toEqual([
      ["2026", ["b", "a"]],
      ["2025", ["old"]],
      [undefined, ["undated"]],
    ]);
    expect(sections.completed[0]!.totals).toEqual({
      trips: 2,
      distance: 100_000,
      ascent: 800,
      days: 3,
    });
  });
});

describe("idRange", () => {
  it("works in both directions", () => {
    const list = ["a", "b", "c", "d"];
    expect(idRange(list, "b", "d")).toEqual(["b", "c", "d"]);
    expect(idRange(list, "c", "a")).toEqual(["a", "b", "c"]);
    expect(idRange(list, "gone", "a")).toEqual(["a"]);
  });
});

it("keeps the color of a trip", () => {
  expect(tripColor("abc")).toBe(tripColor("abc"));
});

it("drops search params it does not know", () => {
  expect(
    validateTripListSearch({ status: "draft", length: "one", q: "", x: 1 }),
  ).toEqual({ length: "one" });
});
