import { useNavigate } from "@tanstack/react-router";
import {
  AVG_SPEED_KMH,
  type Discarded,
  type GenerateRequest,
  type Place,
  plansWithWind,
  type Proposal,
  timeToHours,
  tripStats,
  windAt,
} from "@wayline/domain";
import { Toast } from "@wayline/ui";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDebouncedHover } from "../../components/useDebouncedHover";
import { useIsPhone } from "../../components/useIsPhone";
import { useDayWind } from "../../data/queries";
import { useFailedText } from "../../errors";
import { useAreaShape } from "../newTrip/useAreas";
import { type CardTag, ProposalList } from "./ProposalList";
import { type DirectionChoice, ProposalsMap } from "./ProposalsMap";
import { useDiscarded } from "./useDiscarded";
import { useGeneration } from "./useGeneration";
import { useOpenProposal } from "./useOpenProposal";
import { useReplacements } from "./useReplacements";
import { outlineOf, useRounds } from "./useRounds";

type Note = { id: string; message: string; onUndo?: () => void };

/** Waits this long before the map follows the pointer in the list. */
const HOVER_MS = 120;

/** Runs the search and shows its proposals: map and side panel. */
export function ProposalsView({
  request: search,
  also: alsoSearch,
  area,
  selected,
  onSelected,
  onRelax,
  startOf,
  wayOf,
  direction,
  settings,
}: {
  request: GenerateRequest;
  also?: GenerateRequest[] | undefined;
  /** Id of an area: only the few proposals that stay in it most are kept. */
  area?: string | undefined;
  selected: string | undefined;
  onSelected: (id: string) => void;
  onRelax: (request: GenerateRequest) => void;
  /** Where a proposal starts, and the train there. */
  startOf?: (proposal: Proposal) => string | undefined;
  /** First tag of a card: how the train comes in on a day trip. */
  wayOf?: (proposal: Proposal) => CardTag;
  /** Lets the user pick a direction on the map. */
  direction?: DirectionChoice;
  /** Header and search inputs, on top of the panel. */
  settings: ReactNode;
}) {
  const { t } = useTranslation("proposals");
  const navigate = useNavigate();
  const failedText = useFailedText();
  const [note, setNote] = useState<Note>();
  const discarded = useDiscarded((back, error) =>
    setNote({
      id: crypto.randomUUID(),
      message: failedText(
        t(back ? "discarded.backFailed" : "discarded.saveFailed"),
        error,
      ),
    }),
  );
  const discardedLines = discarded.routes?.map((r) => r.line);
  const rounds = useRounds(
    JSON.stringify([search, alsoSearch]),
    discardedLines,
  );
  const away = (r: GenerateRequest): GenerateRequest =>
    rounds.avoid.length ? { ...r, avoid: rounds.avoid } : r;
  const request = away(search);
  const also = alsoSearch?.map(away);
  const home = request.startStation?.coord;
  const windOn = plansWithWind(request) && !!home;
  const dayWind = useDayWind(windOn ? home : undefined, request.startDate);
  // Null makes the generation wait for the forecast.
  const wind = windOn ? (dayWind.isPending ? null : dayWind.data) : undefined;
  const areaOutline = useAreaShape(area);
  const run = useGeneration(
    request,
    // The discarded routes have to be known too.
    discardedLines ? wind : null,
    also,
    areaOutline,
    !area,
  );
  const replacements = useReplacements({
    run: run.key,
    done: run.status === "done",
    proposals: run.proposals,
    requests: [request, ...(also ?? [])],
    wind,
    discarded: discardedLines ?? [],
  });
  const proposals = replacements.shown;
  const generation = { ...run, proposals };
  // Wind in the middle of the ride, shown at the start.
  const middle =
    wind?.length &&
    windAt(
      wind,
      timeToHours(request.startTime) + request.kmPerDay / AVG_SPEED_KMH / 2,
    );
  const open = useOpenProposal();
  const [hovered, setHovered, clearHovered] =
    useDebouncedHover<string>(HOVER_MS);
  const [hoveredDay, setHoveredDay] = useState<number>();
  const isPhone = useIsPhone();

  // New cards move the list under a still pointer, and no pointer event says
  // so. The hover would stay on a card that is no longer there.
  const order = proposals.map((p) => p.id).join();
  const [shownOrder, setShownOrder] = useState(order);
  if (order !== shownOrder) {
    setShownOrder(order);
    clearHovered();
    setHoveredDay(undefined);
  }

  // The map zooms only to a proposal the user picked, not to the first one
  // selected on load.
  const [focused, setFocused] = useState<string>();
  // The request the user picked a proposal for.
  const asked = JSON.stringify(request);
  const [pickedFor, setPickedFor] = useState<string>();
  const picked = pickedFor === asked;
  const select = (id: string) => {
    setFocused(id);
    setPickedFor(asked);
    onSelected(id);
  };

  useEffect(() => {
    if (!focused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setFocused(undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focused]);

  // Select the first proposal as soon as it is there. While the search runs,
  // a better one may come first: it takes the selection until the user picks.
  const first = proposals[0]?.id;
  const known = proposals.some((p) => p.id === selected);
  const follow = generation.status === "running" && !picked;
  useEffect(() => {
    if (first && (!known || (follow && first !== selected))) {
      onSelected(first);
    }
  }, [first, known, follow, selected, onSelected]);

  const places: Place[] = [
    request.startStation,
    request.kind === "one-way" ? request.endStation : undefined,
  ].filter((p): p is Place => !!p);

  const onOpen = (proposal: Proposal) =>
    open.mutate(proposal, {
      onSuccess: (tripId) =>
        void navigate({
          to: "/trips/$tripId",
          params: { tripId },
          state: { fromProposals: true },
        }),
    });

  const bringBack = (route: Discarded) => {
    discarded.bringBack(route);
    const others = (discarded.routes ?? []).filter((r) => r.id !== route.id);
    rounds.broughtBack(
      route.line,
      others.map((r) => r.line),
    );
  };
  const discard = (proposal: Proposal, name: string) => {
    const route: Discarded = {
      id: crypto.randomUUID(),
      name,
      via: proposal.via.slice(0, 3),
      distance: tripStats(proposal.trip.stages).distance,
      line: outlineOf(proposal),
      createdAt: new Date().toISOString(),
    };
    if (proposal.id === selected) {
      const at = proposals.indexOf(proposal);
      const next = proposals[at + 1] ?? proposals[at - 1];
      if (next) onSelected(next.id);
    }
    discarded.discard(route);
    setNote({
      id: route.id,
      message: t("discarded.note"),
      onUndo: () => discarded.bringBack(route),
    });
  };

  return (
    // Phones: the map stays on top while the list scrolls below it.
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="relative h-1/4 shrink-0 lg:h-auto lg:min-h-0 lg:min-w-0 lg:flex-1">
        <ProposalsMap
          proposals={proposals}
          places={places}
          highlighted={hovered ?? selected}
          highlightedDay={hoveredDay}
          focused={focused === selected ? focused : undefined}
          onSelect={select}
          compact={isPhone}
          {...(middle && home && { wind: { ...middle, at: home } })}
          {...(direction &&
            home && { direction: { ...direction, from: home } })}
        />
      </div>
      <aside className="flex min-h-0 flex-1 flex-col border-t border-border bg-surface lg:w-panel lg:flex-none lg:border-t-0 lg:border-l">
        <ProposalList
          request={request}
          generation={generation}
          selected={selected}
          picked={picked}
          onSelect={select}
          onHover={setHovered}
          onHoverDay={setHoveredDay}
          onOpen={onOpen}
          opening={open.isPending ? open.variables.id : undefined}
          openError={
            open.isError
              ? failedText(t("card.openFailed"), open.error)
              : undefined
          }
          onRelax={onRelax}
          onDiscard={discard}
          replacing={replacements.searching}
          discarded={discarded.routes ?? []}
          onBringBack={bringBack}
          onShowOthers={() => rounds.showOthers(replacements.all)}
          {...(rounds.index > 0 && { onBack: rounds.back })}
          {...(startOf && { startOf })}
          {...(wayOf && { wayOf })}
          {...(also && { also })}
          settings={settings}
        />
      </aside>
      {note && (
        <Toast
          key={note.id}
          open
          onOpenChange={(on) => !on && setNote(undefined)}
          duration={8000}
          message={note.message}
          {...(note.onUndo && {
            action: { label: t("discarded.undo"), onClick: note.onUndo },
          })}
        />
      )}
    </div>
  );
}
