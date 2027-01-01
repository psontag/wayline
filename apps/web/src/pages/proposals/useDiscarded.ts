import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Discarded } from "@wayline/domain";
import { queryKeys } from "../../data/queries";
import { useServices } from "../../data/ServicesProvider";

const none: Discarded[] = [];

/**
 * The routes the user discarded. Changes show at once and go back if saving
 * them fails.
 */
export function useDiscarded(onError: (back: boolean, error: unknown) => void) {
  const { discarded: store } = useServices();
  const client = useQueryClient();
  const queryKey = queryKeys.discarded;
  // The search waits for the answer, so a failure has to come fast.
  const query = useQuery({
    queryKey,
    queryFn: () => store.list(),
    retry: false,
    networkMode: "always",
  });
  const set = (edit: (old: Discarded[]) => Discarded[]) => {
    void client.cancelQueries({ queryKey });
    client.setQueryData<Discarded[]>(queryKey, (old = none) => edit(old));
  };
  const add = (route: Discarded) => set((old) => [route, ...old]);
  const drop = (id: string) => set((old) => old.filter((r) => r.id !== id));

  const save = useMutation({
    mutationFn: ({ route, back }: { route: Discarded; back: boolean }) =>
      back ? store.remove(route.id) : store.add(route),
    // One after another, so a quick Undo comes after the discard.
    scope: { id: "discarded" },
    networkMode: "always",
    onError: (error, { route, back }) => {
      if (back) add(route);
      else drop(route.id);
      onError(back, error);
    },
  });

  return {
    /** Undefined while loading. Empty if loading failed. */
    routes: query.isPending ? undefined : (query.data ?? none),
    discard(route: Discarded) {
      add(route);
      save.mutate({ route, back: false });
    },
    bringBack(route: Discarded) {
      drop(route.id);
      save.mutate({ route, back: true });
    },
  };
}
