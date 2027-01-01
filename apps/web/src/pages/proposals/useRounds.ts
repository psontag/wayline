import { type Proposal, routeOutline } from "@wayline/domain";
import { useState } from "react";

/**
 * avoid: for each list, the routes to stay away from. The first list avoids
 * the routes discarded before the search, later ones also all lists before.
 */
type Rounds = { avoid: string[][]; index: number };

const startWith = (discarded: string[]): Rounds => ({
  avoid: [discarded],
  index: 0,
});

// By search, so going back from the editor shows the same list, and a route
// discarded later doesn't start the search again.
const kept = new Map<string, Rounds>();

/** The course of a proposal, for the planner to stay away from. */
export function outlineOf(proposal: Proposal): string {
  return routeOutline(proposal.trip.stages.flatMap((s) => s.legs));
}

/** The rounds after "Show others" on a list. all: with its discarded ones. */
export function nextRound(rounds: Rounds, all: Proposal[]): Rounds {
  const { avoid, index } = rounds;
  return {
    avoid: [
      ...avoid.slice(0, index + 1),
      [...(avoid[index] ?? []), ...all.map(outlineOf)],
    ],
    index: index + 1,
  };
}

/**
 * Lists of one search. "Show others" adds one without the routes so far.
 * discarded: lines of the discarded routes, undefined while they load.
 */
export function useRounds(search: string, discarded: string[] | undefined) {
  const [, rerender] = useState(0);
  if (discarded && !kept.has(search)) kept.set(search, startWith(discarded));
  const rounds = kept.get(search) ?? startWith([]);
  const set = (next: Rounds) => {
    kept.set(search, next);
    rerender((n) => n + 1);
  };
  return {
    /** From 0. */
    index: rounds.index,
    avoid: rounds.avoid[rounds.index] ?? [],
    showOthers: (all: Proposal[]) => set(nextRound(rounds, all)),
    back: () => set({ ...rounds, index: Math.max(0, rounds.index - 1) }),
    /** Searches again if the search left out a route that is back now. */
    broughtBack(line: string, discarded: string[]) {
      if (!rounds.avoid[0]?.includes(line)) return;
      // Other searches left it out too.
      kept.clear();
      set(startWith(discarded));
    },
  };
}
