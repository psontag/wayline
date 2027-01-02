import type { GenerateRequest, Place } from "@wayline/domain";
import { dayRequests } from "@wayline/trips";
import { describe, expect, it } from "vitest";
import { dayDefaults, kmOptions, leaveAt, leaveTimes } from "./dayTrip";

const now = { date: "2027-01-01", time: "11:20" };
const tomorrow = "2027-01-02";
const start: Place = {
  name: "Karlsruhe Hauptbahnhof",
  kind: "station",
  coord: [8.4, 48.99],
};

describe("leaveAt", () => {
  it("leaves at 9:00 on another day", () => {
    expect(leaveAt(tomorrow, now)).toBe("09:00");
    expect(leaveAt(tomorrow, now, "11:00")).toBe("11:00");
  });

  it("leaves today at the next half hour", () => {
    expect(leaveAt(now.date, now)).toBe("11:30");
    expect(leaveAt(now.date, now, "11:00")).toBe("11:30");
    expect(leaveAt(now.date, now, "14:00")).toBe("14:00");
    expect(leaveAt(now.date, { ...now, time: "07:10" })).toBe("09:00");
  });

  it("has no time left late in the evening", () => {
    const late = { ...now, time: "20:10" };
    expect(leaveTimes(now.date, late)).toEqual([]);
    expect(leaveAt(now.date, late)).toBeUndefined();
  });
});

describe("kmOptions", () => {
  it("keeps five choices with another distance", () => {
    expect(kmOptions(60)).toEqual([40, 60, 80, 100, 120]);
    expect(kmOptions(75)).toEqual([40, 60, 75, 100, 120]);
    expect(kmOptions(150)).toEqual([40, 60, 80, 100, 150]);
  });
});

describe("dayRequests", () => {
  const trip = { ...dayDefaults, start, date: tomorrow, time: "09:00" };

  it("mixes rides by train and loops", () => {
    const requests = dayRequests({ ...trip, train: "any" });
    expect(requests.map((r) => [r.kind, r.maxProposals])).toEqual([
      ["one-way", 3],
      ["day-loop", 2],
    ]);
    expect(requests[0]).toMatchObject({
      startStation: { name: start.name },
      startDate: tomorrow,
      withWind: true,
    });
  });

  it("runs one search without a mix", () => {
    const kinds = (train?: "oneWay") =>
      dayRequests({ ...trip, ...(train && { train }) }).map((r) => [
        r.kind,
        r.maxProposals,
      ]);
    expect(kinds()).toEqual([["day-loop", undefined]]);
    expect(kinds("oneWay")).toEqual([["one-way", undefined]]);
  });

  it("only rides to the end, if there is one", () => {
    const end: Place = { name: "Pforzheim", kind: "town", coord: [8.7, 48.89] };
    const requests = dayRequests({ ...trip, end });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ kind: "one-way", endStation: end });
  });

  it("rides in a direction, unless there is an end", () => {
    const toward = "sw" as const;
    const end: Place = { name: "Pforzheim", kind: "town", coord: [8.7, 48.89] };
    const headings = (requests: GenerateRequest[]) =>
      requests.map((r) => r.heading);
    expect(headings(dayRequests({ ...trip, train: "any", toward }))).toEqual([
      225, 225,
    ]);
    expect(headings(dayRequests({ ...trip, end, toward }))).toEqual([
      undefined,
    ]);
  });
});
