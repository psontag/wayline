import { type MouseEvent, useState } from "react";
import { idRange } from "./tripView";

const none: ReadonlySet<string> = new Set();

/** Selected trips out of `ids`, the trips in the list in their order. */
export function useSelection(ids: string[]) {
  const [on, setOn] = useState(false);
  const [all, setAll] = useState(none);
  const [anchor, setAnchor] = useState<string>();
  // Trips that left the list are not selected any more.
  const selected = ids.filter((id) => all.has(id));

  const set = (change: string[], add: boolean) => {
    const next = new Set(selected);
    for (const id of change) {
      if (add) next.add(id);
      else next.delete(id);
    }
    setAll(next);
  };

  return {
    /** Rows show their boxes and a click selects. */
    active: on || selected.length > 0,
    selected,
    has: (id: string) => selected.includes(id),
    set,
    /** Shift takes all rows since the last one. */
    toggle(id: string, event?: MouseEvent) {
      if (!ids.includes(id)) return;
      set(
        event?.shiftKey && anchor ? idRange(ids, anchor, id) : [id],
        !selected.includes(id),
      );
      setAnchor(id);
    },
    start: () => setOn(true),
    stop() {
      setOn(false);
      setAll(none);
      setAnchor(undefined);
    },
  };
}

export type Selection = ReturnType<typeof useSelection>;
