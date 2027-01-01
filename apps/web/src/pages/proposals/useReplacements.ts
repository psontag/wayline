import type { GenerateRequest, HourlyWind, Proposal } from "@wayline/domain";
import { useEffect, useRef, useState } from "react";
import { useServices } from "../../data/ServicesProvider";
import { outlineOf } from "./useRounds";

type Filled = {
  found: Proposal[];
  /** Ids of discarded proposals that were searched for. */
  tried: string[];
};

const none: Filled = { found: [], tried: [] };

// By run, so going back from the editor shows the same list.
const filled = new Map<string, Filled>();

/**
 * The next search: one new proposal for each discarded one that came from
 * the same request.
 */
export function nextSearch(
  requests: GenerateRequest[],
  missing: Proposal[],
  avoid: string[],
) {
  const indexOf = (p: Proposal) =>
    requests.length > 1 ? Number(p.id.split("-")[0]) : 0;
  const index = missing[0] && indexOf(missing[0]);
  const request = index === undefined ? undefined : requests[index];
  if (index === undefined || !request) return undefined;
  const ids = missing.filter((p) => indexOf(p) === index).map((p) => p.id);
  return {
    /** Of the ids of this request's proposals. See requestOf. */
    prefix: requests.length > 1 ? `${index}-` : "",
    ids,
    request: {
      ...request,
      maxProposals: ids.length,
      avoid: [...new Set([...(request.avoid ?? []), ...avoid])],
    },
  };
}

/**
 * Fills the gaps that discarded proposals leave in a finished run.
 * discarded: lines of all discarded routes.
 */
export function useReplacements({
  run,
  done,
  proposals,
  requests,
  wind,
  discarded,
}: {
  /** Key of the run. */
  run: string | undefined;
  done: boolean;
  proposals: Proposal[];
  requests: GenerateRequest[];
  wind: HourlyWind[] | null | undefined;
  discarded: string[];
}) {
  const { generator } = useServices();
  const { found, tried } = (run && filled.get(run)) || none;
  const all = [...proposals, ...found];
  const gone = new Set(discarded);
  const shown = all.filter((p) => !gone.has(outlineOf(p)));
  const missing = all.filter(
    (p) => gone.has(outlineOf(p)) && !tried.includes(p.id),
  );
  const next = done
    ? nextSearch(requests, missing, [...all.map(outlineOf), ...discarded])
    : undefined;

  // A new search stops the running one and its worker, so they wait.
  const busy = useRef(false);
  const [turn, setTurn] = useState(0);
  const controller = useRef<AbortController>(undefined);
  useEffect(() => {
    const ac = new AbortController();
    controller.current = ac;
    return () => ac.abort();
  }, [run]);

  const waiting = next?.ids.join();
  const latest = useRef({ next, wind });
  useEffect(() => {
    latest.current = { next, wind };
  });
  useEffect(() => {
    const { next, wind } = latest.current;
    const signal = controller.current?.signal;
    if (!run || !waiting || !next || !signal || busy.current) return;
    busy.current = true;
    const finish = (proposals: Proposal[]) => {
      const old = filled.get(run) ?? none;
      const idOf = (p: Proposal, i: number) =>
        `${next.prefix}new${old.found.length + i}-${p.id}`;
      filled.set(run, {
        found: [
          ...old.found,
          ...proposals.map((p, i) => ({ ...p, id: idOf(p, i) })),
        ],
        tried: [...old.tried, ...next.ids],
      });
    };
    generator
      .generate(next.request, { signal, ...(wind?.length ? { wind } : {}) })
      .then(
        (result) => finish(result.ok ? result.proposals : []),
        // The list stays shorter.
        () => !signal.aborted && finish([]),
      )
      .finally(() => {
        busy.current = false;
        setTurn((n) => n + 1);
      });
  }, [generator, run, waiting, turn]);

  return {
    /** Everything found, with the discarded ones. */
    all,
    shown,
    searching: !!next,
  };
}
