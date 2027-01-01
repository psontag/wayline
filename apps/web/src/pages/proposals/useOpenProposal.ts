import type { Proposal } from "@wayline/domain";
import { useMutation } from "@tanstack/react-query";
import { useLoadedHeadwind, useSaveTrip } from "../../data/queries";
import { useServices } from "../../data/ServicesProvider";

// Trips saved from proposals, so opening one again shows the same trip.
const savedTrips = new Map<string, string>();

/** Saves the proposal as a draft trip and returns the trip id. */
export function useOpenProposal() {
  const { trips } = useServices();
  const save = useSaveTrip();
  const headwindOf = useLoadedHeadwind();
  return useMutation({
    mutationFn: async (proposal: Proposal) => {
      const known = savedTrips.get(proposal.id);
      if (known) {
        const exists = await trips.get(known).then(
          () => true,
          () => false,
        );
        if (exists) return known;
      }
      const now = new Date().toISOString();
      const headwind =
        proposal.trip.stages.length === 1
          ? headwindOf(proposal.trip)
          : undefined;
      const saved = await save.mutateAsync({
        ...proposal.trip,
        status: "draft",
        ...(headwind !== undefined && { plannedWind: { headwind } }),
        // Kept, so a changed stage can go back to the proposal.
        proposed: proposal.trip.stages,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      });
      savedTrips.set(proposal.id, saved.id);
      return saved.id;
    },
  });
}
