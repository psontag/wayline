import type { Place } from "@wayline/domain";
import { multiRequests } from "@wayline/trips";
import { describe, expect, it } from "vitest";
import type { Rain } from "../newTrip/whereWeather";
import { defaultDate, missing, multiDefaults } from "./multiTrip";

const place = (name: string, lon: number): Place => ({
  name,
  kind: "station",
  coord: [lon, 49],
});
const start = place("Karlsruhe", 8.4);
const end = place("Stuttgart", 9.2);

describe("multiRequests", () => {
  const trip = { ...multiDefaults, start, date: "2027-01-02" };
  const kinds = (next: Partial<Parameters<typeof multiRequests>[0]>) =>
    multiRequests({ ...trip, ...next }).map((r) => [
      r.kind,
      r.endStation?.name,
      r.maxProposals,
    ]);

  it("turns the finish into searches", () => {
    expect(kinds({})).toEqual([
      ["multi-day-loop", undefined, 3],
      ["one-way", undefined, 3],
    ]);
    expect(kinds({ finish: "start" })).toEqual([
      ["multi-day-loop", undefined, undefined],
    ]);
    expect(kinds({ finish: "train", end })).toEqual([
      ["one-way", undefined, undefined],
    ]);
    expect(kinds({ finish: "place", end })).toEqual([
      ["one-way", "Stuttgart", undefined],
    ]);
  });

  it("shortens the first day and allows any budget", () => {
    const [request] = multiRequests({ ...trip, time: "13:00", budget: "any" });
    expect(request?.dayShares?.[0]).toBeLessThan(1);
    expect(request?.hotelBudget).toBeUndefined();
  });
});

describe("missing", () => {
  it("says what to choose", () => {
    const none = undefined;
    expect(missing({ start: none, end: none, finish: "any" })).toBe("start");
    expect(missing({ start, end: none, finish: "any" })).toBeUndefined();
    expect(missing({ start, end: none, finish: "place" })).toBe("end");
    expect(missing({ start, end: start, finish: "place" })).toBe("sameEnd");
    expect(missing({ start, end, finish: "place" })).toBeUndefined();
  });
});

describe("defaultDate", () => {
  const today = "2027-01-01";
  const days = (s: string) =>
    [...s].map((c): Rain =>
      c === "d" ? "dry" : c === "s" ? "showers" : "wet",
    );

  it("takes the driest days from tomorrow", () => {
    expect(defaultDate(today, 3, days("dddwwddddwwwwwww"))).toBe("2027-01-06");
  });

  it("takes the earliest of equals", () => {
    expect(defaultDate(today, 2, days("dddddddddddddddd"))).toBe("2027-01-02");
  });

  it("leaves out the rough end of the forecast", () => {
    expect(defaultDate(today, 2, days("wwwwsswwwwwddddd"))).toBe("2027-01-05");
  });

  it("starts in a week without a forecast or for long trips", () => {
    expect(defaultDate(today, 3, undefined)).toBe("2027-01-08");
    expect(defaultDate(today, 14, days("dddddddddddddddd"))).toBe("2027-01-08");
  });
});
