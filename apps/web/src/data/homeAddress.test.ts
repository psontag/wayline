import { describe, expect, it } from "vitest";
import { parseHomeAddress } from "./homeAddress";

describe("parseHomeAddress", () => {
  it("reads a stored address", () => {
    const home = { name: "Lange Straße 12, Bamberg", coord: [10.88, 49.89] };
    expect(parseHomeAddress(JSON.stringify(home))).toEqual(home);
  });

  it("ignores anything else", () => {
    expect(parseHomeAddress("")).toBeUndefined();
    expect(parseHomeAddress("Bamberg")).toBeUndefined();
    expect(parseHomeAddress('{"name":"Bamberg"}')).toBeUndefined();
  });
});
