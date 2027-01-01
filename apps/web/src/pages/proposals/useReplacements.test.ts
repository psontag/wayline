import type { GenerateRequest, Proposal } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { nextSearch } from "./useReplacements";

const proposal = (id: string) => ({ id }) as Proposal;
const request = (kmPerDay: number, avoid?: string[]) =>
  ({ kmPerDay, maxProposals: 5, ...(avoid && { avoid }) }) as GenerateRequest;

describe("nextSearch", () => {
  it("asks for as many as are missing, away from all known routes", () => {
    const next = nextSearch(
      [request(60, ["old"])],
      [proposal("a"), proposal("b")],
      ["old", "x", "x"],
    );
    expect(next).toEqual({
      prefix: "",
      ids: ["a", "b"],
      request: { ...request(60), maxProposals: 2, avoid: ["old", "x"] },
    });
  });

  it("takes one request at a time when there are several", () => {
    const requests = [request(60), request(80)];
    const missing = [proposal("1-a"), proposal("0-a"), proposal("1-b")];
    const next = nextSearch(requests, missing, []);
    expect(next).toMatchObject({
      prefix: "1-",
      ids: ["1-a", "1-b"],
      request: { kmPerDay: 80, maxProposals: 2 },
    });
  });

  it("has nothing to do when nothing is missing", () => {
    expect(nextSearch([request(60)], [], [])).toBeUndefined();
  });
});
