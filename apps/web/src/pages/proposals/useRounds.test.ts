import { encodeLine, type Proposal } from "@wayline/domain";
import { describe, expect, it } from "vitest";
import { nextRound, outlineOf } from "./useRounds";

const proposal = (lon: number) =>
  ({
    trip: {
      stages: [
        {
          legs: [
            {
              geometry: encodeLine([
                [lon, 50],
                [lon, 50.1],
              ]),
              elevation: [],
            },
          ],
        },
      ],
    },
  }) as unknown as Proposal;

describe("nextRound", () => {
  const [a, b, c] = [proposal(9), proposal(10), proposal(11)];
  const first = { avoid: [[]], index: 0 };

  it("stays away from everything shown so far", () => {
    const second = nextRound(first, [a, b]);
    const third = nextRound(second, [c]);
    expect(third.index).toBe(2);
    expect(third.avoid[2]).toEqual([a, b, c].map(outlineOf));
  });

  it("drops the later lists when it goes on from an earlier one", () => {
    const second = nextRound(first, [a]);
    const again = nextRound({ ...second, index: 0 }, [a, b]);
    expect(again).toEqual({
      avoid: [[], [a, b].map(outlineOf)],
      index: 1,
    });
  });
});
