import { describe, expect, it } from "vitest";
import {
  connectionNeedsReservation,
  fromNow,
  isSoon,
  needsReservation,
  preferFewChanges,
} from "./trains";

describe("trains", () => {
  it("is soon from today to a week ahead", () => {
    const on = (date: string) =>
      isSoon({ from: "A", to: "B", time: `${date}T14:00` }, "2027-01-28T18:00");
    expect(on("2027-01-27")).toBe(false);
    expect(on("2027-01-28")).toBe(true);
    expect(on("2027-02-04")).toBe(true);
    expect(on("2027-02-05")).toBe(false);
    expect(isSoon({ from: "A", to: "B" }, "2027-01-28T18:00")).toBe(false);
  });

  it("looks for trains from now on when the planned time has passed", () => {
    const query = { from: "A", to: "B", time: "2027-01-28T14:00" };
    expect(fromNow(query, "2027-01-28T13:10")).toBe(query);
    expect(fromNow(query, "2027-01-28T15:48").time).toBe("2027-01-28T15:45");
    expect(fromNow(query, "2027-01-28T15:42").time).toBe("2027-01-28T15:40");
    expect(fromNow(query, "2027-01-29T15:42")).toBe(query);
    const arrive = { ...query, arrival: true };
    expect(fromNow(arrive, "2027-01-28T15:42")).toBe(arrive);
  });

  it("marks long-distance lines", () => {
    for (const line of [
      "ICE 591",
      "IC 2063",
      "EC 115",
      "RJX 63",
      "FLX 1",
      "FlixBus N1326",
    ]) {
      expect(needsReservation(line)).toBe(true);
    }
    for (const line of ["RE 10", "RB 27", "S 3", "Bus 12", "ICEBERG"]) {
      expect(needsReservation(line)).toBe(false);
    }
  });

  it("marks a connection with any long-distance leg", () => {
    expect(connectionNeedsReservation({ lines: ["RE 10", "ICE 591"] })).toBe(
      true,
    );
    expect(connectionNeedsReservation({ lines: ["RE 10", "RB 2"] })).toBe(
      false,
    );
  });

  it("prefers at most one change", () => {
    const options = [{ changes: 2 }, { changes: 1 }, { changes: 0 }];
    expect(preferFewChanges(options)).toEqual([{ changes: 1 }, { changes: 0 }]);
    expect(preferFewChanges([{ changes: 3 }])).toEqual([{ changes: 3 }]);
  });
});
