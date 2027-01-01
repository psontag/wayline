import { describe, expect, it } from "vitest";
import { directions, directionTo, headingOf } from "./direction";

describe("directionTo", () => {
  it("names the nearest of eight directions", () => {
    expect(directionTo([9, 50], [9, 51])).toBe("n");
    expect(directionTo([9, 50], [8.95, 51])).toBe("n");
    expect(directionTo([9, 50], [9.5, 50])).toBe("e");
    expect(directionTo([9, 50], [8.7, 49.8])).toBe("sw");
  });

  it("has none right at the start", () => {
    expect(directionTo([9, 50], [9.001, 50])).toBeUndefined();
  });

  it("turns clockwise from north", () => {
    expect(directions.map(headingOf)).toEqual([
      0, 45, 90, 135, 180, 225, 270, 315,
    ]);
  });
});
