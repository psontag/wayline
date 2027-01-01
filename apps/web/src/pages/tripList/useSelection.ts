import { type MouseEvent, useCallback, useState } from "react";
import { idRange } from "./tripView";

const none: ReadonlySet<string> = new Set();

/** Selected trips out of `ids`, the trips in the list in their order. */
export function useSelection(ids: string[]) {
  const [all, setAll] = useState(none);
  const [anchor, setAnchor] = useState<string>();
  // Trips that left the list are not selected any more.
  const selected = ids.filter((id) => all.has(id));
  const clear = useCallback(() => {
    setAll(none);
    setAnchor(undefined);
  }, []);

  return {
    selected,
    has: (id: string) => selected.includes(id),
    select: (more: string[]) => setAll(new Set([...selected, ...more])),
    /** Shift takes all rows since the last one. */
    toggle(id: string, event: MouseEvent) {
      const next = new Set(selected);
      const range = event.shiftKey && anchor ? idRange(ids, anchor, id) : [id];
      for (const other of range) {
        if (selected.includes(id)) next.delete(other);
        else next.add(other);
      }
      setAll(next);
      setAnchor(id);
    },
    clear,
  };
}

export type Selection = ReturnType<typeof useSelection>;
