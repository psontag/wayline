import { type Proposal, routeOutline } from "@wayline/domain";
import { useState } from "react";

/** avoid: for each list, the routes of all lists before it. */
type Rounds = { avoid: string[][]; index: number };

const first: Rounds = { avoid: [[]], index: 0 };

// By search, so going back from the editor shows the same list.
const kept = new Map<string, Rounds>();

/** The course of a proposal, for the planner to stay away from. */
export function outlineOf(proposal: Proposal): string {
  return routeOutline(proposal.trip.stages.flatMap((s) => s.legs));
}

/** The rounds after "Show others" on the shown list. */
export function nextRound(rounds: Rounds, shown: Proposal[]): Rounds {
  const { avoid, index } = rounds;
  return {
    avoid: [
      ...avoid.slice(0, index + 1),
      [...(avoid[index] ?? []), ...shown.map(outlineOf)],
    ],
    index: index + 1,
  };
}

/** Lists of one search. "Show others" adds one without the routes so far. */
export function useRounds(search: string) {
  const [, rerender] = useState(0);
  const rounds = kept.get(search) ?? first;
  const set = (next: Rounds) => {
    kept.set(search, next);
    rerender((n) => n + 1);
  };
  return {
    /** From 0. */
    index: rounds.index,
    avoid: rounds.avoid[rounds.index] ?? [],
    showOthers: (shown: Proposal[]) => set(nextRound(rounds, shown)),
    back: () => set({ ...rounds, index: Math.max(0, rounds.index - 1) }),
  };
}
